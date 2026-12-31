// Browser / Node 22. Keep in-memory retries across gateway replacement.
export function liveClient({url,room,ticket,onState,onError,allowPrivateTest=false}){
  const endpoint=new URL(url);
  if((endpoint.protocol!=='wss:'&&!(allowPrivateTest&&endpoint.protocol==='ws:'))||
    endpoint.pathname!=='/ga/live'||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)
    throw Error('Invalid live endpoint');
  let ws,state,pending,retry,timer,timeout,closed=false,backoff=200,ready=false;
  function send(){
    if(!ready||!pending)return;
    ws.send(JSON.stringify(pending));
    clearTimeout(timeout);
    timeout=setTimeout(()=>ws.close(),5000);
  }
  function move(action){
    if(!ready||pending||state.result!=null)return false;
    pending={op:'input',seq:state.ack+1,rev:state.rev,action:structuredClone(action)};
    send();return true;
  }
  function close(){
    closed=true;ready=false;
    clearTimeout(timer);clearTimeout(timeout);clearTimeout(retry);ws?.close();
  }
  function connect(){
    if(closed)return;
    ws=new WebSocket(endpoint);
    const current=ws;
    timer=setTimeout(()=>current.close(),6000);
    current.onopen=async()=>{
      try{
        const value=await ticket();
        if(!closed&&current===ws&&current.readyState===1)current.send(JSON.stringify({room,ticket:value}));
      }catch(e){if(current===ws){close();onError(e);}}
    };
    current.onmessage=({data})=>{
      if(closed||current!==ws)return;
      const event=JSON.parse(data);
      if(event.type==='rejected'){pending=null;clearTimeout(timeout);onError(Error(event.reason));return;}
      if(event.type!=='snapshot'||event.room!==room)return;
      if(state&&(event.rev<state.rev||event.ack<state.ack||event.epoch<state.epoch)){
        close();onError(Error('State regressed'));return;
      }
      clearTimeout(timer);
      const first=!ready;
      state=event;ready=true;backoff=200;
      if(pending&&state.ack>=pending.seq){pending=null;clearTimeout(timeout);}
      if(first&&pending)send();
      onState(structuredClone(state));
    };
    current.onclose=({code})=>{
      if(closed||current!==ws)return;
      ready=false;clearTimeout(timer);clearTimeout(timeout);
      if(code===1008){close();onError(Error('Access denied'));return;}
      retry=setTimeout(connect,backoff+Math.random()*100);
      backoff=Math.min(5000,backoff*2);
    };
  }
  connect();
  return {move,close,connected:()=>ready};
}
