// Multiple independent supervisors on one host. The shared local SQLite
// database is the sole authority. Never place it on a network filesystem.
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {fleet,config,roomEndpoint} from './fleet-server.mjs';

if(process.send&&process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2]==='--supervisor'){
  const pool=fleet(process.argv[3],process.argv[4]||undefined);
  process.on('disconnect',()=>process.exit());
  process.on('message',async({id,op,args})=>{
    try{
      if(!['read','turn','metrics','sweep','close'].includes(op))throw Error('Unknown operation');
      const value=await pool[op](...args);
      process.send({id,value},()=>{if(op==='close')process.exit();});
    }catch(error){process.send({id,error:error.message});}
  });
}

export function cluster(file,{count=2,game,guard,timeoutMs=config.timeoutMs+5000}={}){
  if(!Number.isInteger(count)||count<2||count>8||!file||file===':memory:'||
     !Number.isSafeInteger(timeoutMs)||timeoutMs<=config.timeoutMs)throw Error('Invalid host configuration');
  const nodes=new Set(),owners=new Map(),busy=new Set();
  let draining=false,cursor=0;
  function start(){
    const script=fileURLToPath(import.meta.url);
    const child=fork(script,['--supervisor',file,game instanceof URL?fileURLToPath(game):game??''],{execArgv:[]});
    const pending=new Map();
    let exited,healthy=false;
    const exit=new Promise(resolve=>{exited=resolve;});
    const node={pid:child.pid,exit,call(op,...args){
      return new Promise((resolve,reject)=>{
        if(!child.connected)return reject(Error('Supervisor lost'));
        const id=randomUUID();
        const timer=setTimeout(()=>child.kill('SIGKILL'),timeoutMs);
        pending.set(id,{resolve,reject,timer});
        child.send({id,op,args},err=>{if(err)child.kill('SIGKILL');});
      });
    }};
    nodes.add(node);
    child.on('message',({id,value,error})=>{
      const job=pending.get(id);
      if(!job)return;
      healthy=true;
      pending.delete(id);clearTimeout(job.timer);
      if(error)job.reject(Error(error));else job.resolve(value);
    });
    function gone(){
      if(!nodes.delete(node))return;
      for(const [room,host] of owners)if(host===node)owners.delete(room);
      for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error('Supervisor lost'));}
      exited();
      // A process which failed during boot never spawns a replacement loop.
      if(healthy&&!draining&&nodes.size<count)start();
    }
    child.once('exit',gone);
    child.on('error',()=>{if(!child.pid)gone();else child.kill();});
    return node;
  }
  for(let i=0;i<count;i++)start();
  async function turn(room,rev,seat,action,requestId){
    if(draining||busy.has(room))throw Error('Unavailable room');
    if(typeof requestId!=='string'||!requestId)throw Error('Invalid turn request ID');
    busy.add(room);
    try{
      const candidates=[...nodes];
      if(!candidates.length)throw Error('No supervisors. Repair the pool.');
      const index=cursor++%candidates.length;
      const order=new Set([owners.get(room),...candidates.slice(index),...candidates.slice(0,index)]);
      for(let pass=0;pass<2;pass++){
        const targets=pass===0?order:[...nodes].filter(n=>!order.has(n));
        for(const node of targets){
          if(!node||!nodes.has(node))continue;
          try{
            const result=await node.call('turn',room,rev,seat,action,requestId);
            owners.delete(room);
            if(!result.end)owners.set(room,node);
            if(owners.size>count*config.max*config.roomsPerWorker)owners.delete(owners.keys().next().value);
            return result;
          }catch(error){
            if(!['At capacity','Supervisor lost','Worker lost'].includes(error.message))throw error;
            owners.delete(room);
          }
        }
      }
      throw Error('At capacity');
    }finally{busy.delete(room);}
  }
  return {turn,
    endpoint(resolveSeat,view){return roomEndpoint(this,guard,resolveSeat,view);},
    async read(room){
      for(const n of nodes){
        try{return await n.call('read',room);}
        catch(e){if(e.message!=='Supervisor lost')throw e;}
      }
      throw Error('No supervisors. Repair the pool.');
    },
    pids:()=>[...nodes].map(n=>n.pid),
    metrics:()=>Promise.all([...nodes].map(async n=>({pid:n.pid,...await n.call('metrics')}))),
    repair(){
      if(draining)throw Error('Draining');
      while(nodes.size<count)start();
    },
    drain(){draining=true;},
    async close(){
      draining=true;
      if(busy.size)throw Error('Drain turns before closing');
      await Promise.all([...nodes].map(async n=>{
        try{await n.call('close');}catch(e){if(e.message!=='Supervisor lost')throw e;}
        await n.exit;
      }));
    }};
}
