// Attach to a dedicated HTTP(S) server before listen(). Authenticate a
// short-lived game ticket in the first frame. No URL credentials.
import {WebSocketServer} from 'ws';

export function gateway(server,live,{authenticate,origins=[],interval=50,limit=1000,
  allowPrivateTest=false,observe=()=>{}}){
  if(typeof authenticate!=='function'||!Number.isInteger(interval)||interval<10||
     !Number.isInteger(limit)||limit<1)throw Error('Invalid gateway options');
  const hub=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
  const totals={rejected:0,slow:0,snapshots:0,inputs:0,errors:0};
  const policy=new Set(['Rejected move','Conflicting retry','Input budget exceeded']);
  const denied=new Set(['Access denied','Invalid request','Invalid input','Invalid sequence','Stale input',...policy]);
  function upgrade(req,socket,head){
    if(req.url!=='/ga/live'||(!req.socket.encrypted&&!allowPrivateTest)||hub.clients.size>=limit||
      (req.headers.origin!==undefined&&!origins.includes(req.headers.origin)))return socket.destroy();
    hub.handleUpgrade(req,socket,head,ws=>hub.emit('connection',ws));
  }
  server.on('upgrade',upgrade);
  hub.on('connection',ws=>{
    let user,room,reading=false,writing=false,rev=-1,ack=-1,epoch=-1,pong=true;
    let budget=100,since=performance.now();
    const controller=new AbortController();
    const login=setTimeout(()=>ws.terminate(),5000);
    function send(data){
      if(ws.readyState!==1)return;
      if(ws.bufferedAmount>131072){totals.slow++;ws.terminate();return;}
      ws.send(JSON.stringify(data));
    }
    function publish(state,force=false){
      if(state.result!=null)clearInterval(timer);
      if(state.rev<rev||state.ack<ack||state.epoch<epoch)return;
      if(!force&&rev===state.rev&&ack===state.ack&&epoch===state.epoch)return;
      ({rev,ack,epoch}=state);
      totals.snapshots++;send({type:'snapshot',...state});
    }
    async function refresh(){
      if(!user||reading||writing||ws.readyState!==1)return;
      reading=true;
      try{publish(await live.request(user,{room}));}
      catch{totals.errors++;ws.close(1011);}
      finally{reading=false;}
    }
    const timer=setInterval(refresh,interval);
    const ping=setInterval(()=>{
      if(!pong)return ws.terminate();
      if(ws.readyState===1){pong=false;ws.ping();}
    },15000);
    ws.on('pong',()=>{pong=true;});
    ws.on('close',()=>{clearTimeout(login);clearInterval(timer);clearInterval(ping);controller.abort();});
    ws.on('error',()=>ws.terminate());
    ws.on('message',async(raw,binary)=>{
      const now=performance.now();
      budget=Math.min(100,budget+(now-since)*.06);since=now;
      if(binary||--budget<0||writing){totals.rejected++;return ws.close(1008);}
      writing=true;
      try{
        let msg;
        try{msg=JSON.parse(raw);}catch{return ws.close(1008);}
        if(!user){
          if(typeof msg?.ticket!=='string'||!msg.ticket||typeof msg.room!=='string')return ws.close(1008);
          const actor=await authenticate(msg.ticket,msg.room,controller.signal);
          if(!actor||typeof actor!=='string'||controller.signal.aborted)return ws.close(1008);
          // A verified ticket can arrive while the room store is failing over.
          // Retry service failures, but keep membership and input denials terminal.
          let state;
          try{state=await live.request(actor,{room:msg.room});}
          catch(error){
            if(denied.has(error?.message)){totals.rejected++;return ws.close(1008);}
            totals.errors++;return ws.close(1011);
          }
          room=msg.room;user=actor;clearTimeout(login);publish(state,true);
        }else{
          if(msg?.op!=='input'||Object.keys(msg).some(k=>!['op','seq','rev','action'].includes(k)))return ws.close(1008);
          publish(await live.request(user,{...msg,room}),true);totals.inputs++;
        }
      }catch(error){
        if(!user){totals.rejected++;ws.close(1008);}
        else if(denied.has(error.message)){
          totals.rejected++;
          if(policy.has(error.message)){
            try{await observe(user,error.message);}catch{totals.errors++;}
          }
          send({type:'rejected',reason:error.message});
        }else{totals.errors++;ws.close(1011);}
      }finally{writing=false;}
    });
  });
  return {
    metrics:()=>({...totals,connections:hub.clients.size}),
    close(){
      server.off('upgrade',upgrade);
      for(const ws of hub.clients)ws.terminate();
      hub.close();
    }
  };
}
