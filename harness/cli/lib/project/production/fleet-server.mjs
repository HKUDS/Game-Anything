import {fork} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Trusted coordinator API. The authenticated backend decides membership and seat.
// Only the coordinator writes durable state. Children run pure turn reducers.
export function fleet(file,game=new URL('./arena.mjs',import.meta.url),{idleMs=300000,now=Date.now,guard}={}){
  if(!Number.isSafeInteger(idleMs)||idleMs<1)throw Error('Invalid idle timeout');
  const modulePath=game instanceof URL?fileURLToPath(game):path.resolve(game);
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, rev INTEGER, snapshot TEXT);
    CREATE TABLE IF NOT EXISTS turns(room TEXT,seat INTEGER,request TEXT,rev INTEGER,action TEXT,PRIMARY KEY(room,seat,request))`);
  const pool=new Set(), owners=new Map(), busy=new Set(), ending=new Set();
  const lastUse=new Map();
  let closed=false,draining=false;
  function spawn(){
    const child=fork(new URL('./shard.mjs',import.meta.url),[modulePath],{execArgv:[]});
    const worker={child,rooms:new Set(),jobs:new Map()};
    pool.add(worker);
    child.on('message',({id,error,result})=>{
      const job=worker.jobs.get(id);
      if(!job)return;
      worker.jobs.delete(id);clearTimeout(job.timer);
      if(error)job.reject(Error(error));else job.resolve(result);
    });
    child.on('error',()=>child.kill());
    child.once('exit',()=>{
      if(!pool.delete(worker))return;
      for(const job of worker.jobs.values()){
        clearTimeout(job.timer);job.reject(Error('Worker lost'));
      }
      if(closed)return;
      for(const room of worker.rooms)owners.delete(room);
      while(!draining&&pool.size<config.min)spawn();
      if(!draining)for(const room of worker.rooms)assign(room);
    });
    return worker;
  }
  function assign(room){
    if(owners.has(room))return owners.get(room);
    let worker=[...pool].sort((a,b)=>a.rooms.size-b.rooms.size)[0];
    if(!worker||worker.rooms.size>=config.roomsPerWorker){
      if(pool.size>=config.max)throw Error('At capacity');
      worker=spawn();
    }
    worker.rooms.add(room);owners.set(room,worker);
    return worker;
  }
  function retire(worker){
    pool.delete(worker);
    const stopped=once(worker.child,'exit');
    ending.add(stopped);
    stopped.then(()=>ending.delete(stopped));
    worker.child.kill();
  }
  function release(room){
    lastUse.delete(room);
    const worker=owners.get(room);
    if(!worker)return;
    owners.delete(room);worker.rooms.delete(room);
    if(!worker.rooms.size&&pool.size>config.min)retire(worker);
  }
  function sweep(){
    const cutoff=now()-idleMs;
    for(const [room,at] of lastUse)if(at<=cutoff&&!busy.has(room))release(room);
  }
  function read(room){
    const row=db.prepare('SELECT * FROM rooms WHERE id=?').get(room);
    if(!row)return;
    const {version,state,end}=JSON.parse(row.snapshot);
    return {rev:row.rev,version,state,end};
  }
  async function turn(room,rev,seat,action,requestId){
    if(closed||draining||typeof room!=='string'||!room||room.length>200||busy.has(room))throw Error('Unavailable room');
    if(requestId!==undefined&&(typeof requestId!=='string'||!requestId||requestId.length>128))
      throw Error('Invalid turn request ID');
    sweep();
    if(action===undefined)throw Error('Missing action');
    const payload=JSON.parse(JSON.stringify(action));
    const saved=read(room);
    if((saved?.rev??0)!==rev){
      if(requestId&&saved?.rev===rev+1){
        const last=JSON.parse(db.prepare('SELECT snapshot FROM rooms WHERE id=?').get(room).snapshot).last;
        if(last?.requestId===requestId&&last.seat===seat&&last.action===JSON.stringify(payload))return saved;
      }
      throw Error('Stale revision');
    }
    if(saved?.end)throw Error('Inactive room');
    if(requestId&&db.prepare('SELECT 1 FROM turns WHERE room=? AND seat=? AND request=?').get(room,seat,requestId))
      throw Error('Turn request ID reused');
    const worker=assign(room);
    busy.add(room);
    try{
      const id=randomUUID();
      const result=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>worker.child.kill('SIGKILL'),config.timeoutMs);
        worker.jobs.set(id,{resolve,reject,timer});
        worker.child.send({id,saved,seat,action:payload},error=>{
          if(error)worker.child.kill();
        });
      });
      if(requestId)result.last={seat,requestId,action:JSON.stringify(payload)};
      const data=JSON.stringify(result);
      db.exec('BEGIN IMMEDIATE');
      let committed;
      try{
        const change=saved
          ?db.prepare('UPDATE rooms SET rev=rev+1,snapshot=? WHERE id=? AND rev=?').run(data,room,rev)
          :db.prepare('INSERT OR IGNORE INTO rooms VALUES(?,1,?)').run(room,data);
        if(!change.changes)throw Error('Stale revision');
        if(requestId)db.prepare('INSERT INTO turns VALUES(?,?,?,?,?)').run(room,seat,requestId,rev,JSON.stringify(payload));
        committed=read(room);
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error;}
      if(result.end)release(room);
      else lastUse.set(room,now());
      return committed;
    }catch(error){
      if(!lastUse.has(room))release(room);
      throw error;
    }finally{busy.delete(room);}
  }
  for(let i=0;i<config.min;i++)spawn();
  const endpoint=(resolveSeat,view)=>roomEndpoint({read,turn},guard,resolveSeat,view);
  return {turn,read,endpoint,sweep,
    workers:()=>[...pool].map(w=>({pid:w.child.pid,rooms:[...w.rooms]})),
    metrics:()=>({workers:pool.size,rooms:owners.size,inflight:busy.size,
      capacity:config.max*config.roomsPerWorker,draining}),
    drain(){draining=true;},
    unload(room){if(busy.has(room))throw Error('Busy');release(room);},
    async close(){
      if(busy.size)throw Error('Drain turns before closing');
      closed=true;
      for(const w of pool)retire(w);
      db.close();await Promise.all(ending);
    }
  };
}

// Use the backend identity, never a seat from the client. A game-specific
// projection keeps hidden information out of the HTTP response.
export function roomEndpoint({read,turn},guard,resolveSeat,view){
  return async(user,{room,rev,action,requestId})=>{
    if(typeof room!=='string'||!room||room.length>200)throw Object.assign(Error('Invalid room'),{status:400});
    const seat=resolveSeat(user,room);
    if(!Number.isSafeInteger(seat)||seat<0)throw Object.assign(Error('Not seated'),{status:403});
    let snapshot;
    try{snapshot=action===undefined?await read(room):await turn(room,rev,seat,action,requestId);}
    catch(error){
      if(error.message==='Illegal turn')guard?.observe(user,'illegal-turn');
      const status={'Illegal turn':400,'Turn request ID reused':409,'Invalid turn request ID':400,'Stale revision':409,'Inactive room':409,
        'Unavailable room':409,'At capacity':503,'Worker lost':503}[error.message];
      if(status)error.status=status;
      throw error;
    }
    if(!snapshot)return {rev:0};
    return {rev:snapshot.rev,end:snapshot.end,state:view(snapshot.state,seat)};
  };
}
