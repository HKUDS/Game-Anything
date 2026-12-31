// Trusted gateway and workers use the same versioned game and a pg.Pool.
// No client-supplied seat, clock, lease or game code.
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

function check(value,message){
  if(!value)throw Error(message);
}
const sqlTime="extract(epoch from clock_timestamp())*1000";
const pack=value=>JSON.stringify(value,(_,v)=>{
  check(v!==undefined&&!(typeof v==='number'&&!Number.isFinite(v)),'Invalid game data');
  return v;
});

export function realtime(pool,game,{name,leaseMs=2000,capacity=32,ttlMs=30000,maxInputsPerTick=8,guard=()=>true}={}){
  const {ms,seats}=game;
  check(game.mode==='live'&&Number.isInteger(ms)&&ms>=10&&ms<=1000&&
    Number.isSafeInteger(ttlMs)&&ttlMs>=1000&&Number.isInteger(seats)&&seats>=1&&seats<=64&&game.version&&
    typeof name==='string'&&/^[\w-]{1,80}$/.test(name)&&Number.isInteger(leaseMs)&&leaseMs>=3*ms&&
    Number.isInteger(capacity)&&capacity>0&&capacity<=1024&&Number.isInteger(maxInputsPerTick)&&maxInputsPerTick>0,'Invalid live configuration');
  const title=pack([name,game.version,ms,seats,ttlMs]),worker=randomUUID(),local=new Map();
  async function install(){
    await pool.query(`CREATE TABLE IF NOT EXISTS ga_live(
      room uuid PRIMARY KEY, title text NOT NULL, players jsonb NOT NULL, state jsonb NOT NULL,
      inputs jsonb NOT NULL, rev integer DEFAULT 0, next_ms double precision NOT NULL,
      owner uuid, epoch integer DEFAULT 0, expires double precision DEFAULT 0,
      ended boolean DEFAULT false, skipped bigint DEFAULT 0);
      ALTER TABLE ga_live ADD COLUMN IF NOT EXISTS created_ms double precision DEFAULT (${sqlTime}),
        ADD COLUMN IF NOT EXISTS departed integer;
      CREATE INDEX IF NOT EXISTS ga_available ON ga_live(title,expires) WHERE NOT ended`);
  }
  async function create(players){
    check(Array.isArray(players)&&players.length===seats&&new Set(players).size===seats&&
      players.every(p=>typeof p==='string'&&p.length&&p.length<=128),'Invalid players');
    const room=randomUUID();
    await pool.query(`INSERT INTO ga_live(room,title,players,state,inputs,next_ms)
      VALUES($1,$2,$3,$4,$5,${sqlTime}+$6::int)`,
      [room,title,pack(players),pack(game.initial()),pack(players.map(()=>({ack:0}))),ms]);
    return room;
  }
  async function locked(room,fn){
    const c=await pool.connect();
    // pg removes its idle error listener while a transaction owns the client.
    let broken;
    const onDisconnect=error=>{broken??=error;};
    c.on('error',onDisconnect);
    try{
      await c.query('BEGIN');
      const {rows:[r]}=await c.query('SELECT * FROM ga_live WHERE room=$1 AND title=$2 FOR UPDATE',[room,title]);
      check(r,'Unknown room');
      const result=await fn(c,r);
      if(broken)throw broken;
      await c.query('COMMIT');
      return result;
    }catch(e){
      if(broken)throw broken;
      try{await c.query('ROLLBACK');}catch(error){broken??=error;}
      throw e;
    }finally{
      c.off('error',onDisconnect);
      c.release(broken);
    }
  }
  async function request(user,{room,op='sync',seq,rev,action,seat}){
    check(typeof room==='string'&&/^[a-f0-9-]{36}$/.test(room)&&seat===undefined,'Invalid request');
    function snapshot(r){
      const index=r?.players.indexOf(user)??-1;
      check(index>=0,'Access denied');
      return {room,seat:index,rev:r.rev,ack:r.inputs[index].ack,view:game.view(structuredClone(r.state),index),
        result:r.departed==null?game.result(r.state):{left:r.departed},epoch:r.epoch};
    }
    if(op==='sync'){
      const {rows:[r]}=await pool.query(`SELECT *,(${sqlTime})::float8 AS now FROM ga_live WHERE room=$1 AND title=$2`,[room,title]);
      const current=snapshot(r);
      if(r.ended||r.now-(r.inputs[current.seat].seen??r.created_ms)<ttlMs/3)return current;
    }else check(op==='input'&&Number.isSafeInteger(seq)&&seq>0&&action!==undefined&&Buffer.byteLength(pack(action))<=2048,'Invalid input');
    return locked(room,async(c,r)=>{
      const i=r.players.indexOf(user);
      check(i>=0,'Access denied');
      const last=r.inputs[i];
      const now=(await c.query('SELECT ('+sqlTime+')::float8 AS ms')).rows[0].ms;
      if(op==='sync'){
        if(!r.ended&&now-(last.seen??r.created_ms)<ttlMs){
          last.seen=now;
          await c.query('UPDATE ga_live SET inputs=$2 WHERE room=$1',[room,pack(r.inputs)]);
        }
        return snapshot(r);
      }
      if(seq===last.ack){
        check(isDeepStrictEqual(action,last.action),'Conflicting retry');
        return snapshot(r);
      }
      check(!r.ended&&now-(last.seen??r.created_ms)<ttlMs&&seq===last.ack+1,'Invalid sequence');
      check(Number.isSafeInteger(rev)&&rev>=0&&rev<=r.rev&&r.rev-rev<=4,'Stale input');
      check(game.valid(structuredClone(r.state),i,action)&&guard(user,{room,rev,seq,action})===true,'Rejected move');
      check((last.count??0)<maxInputsPerTick,'Input budget exceeded');
      r.inputs[i]={ack:seq,action,pending:true,seen:now,count:(last.count??0)+1};
      await c.query('UPDATE ga_live SET inputs=$2 WHERE room=$1',[room,pack(r.inputs)]);
      return snapshot(r);
    });
  }
  async function claim(){
    if(local.size>=capacity)return;
    const {rows:[lease]}=await pool.query(`UPDATE ga_live SET owner=$2,epoch=epoch+1,expires=${sqlTime}+$3::int
      WHERE room=(SELECT room FROM ga_live WHERE title=$1 AND NOT ended AND expires<=${sqlTime}
      ORDER BY expires LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING room,epoch`,[title,worker,leaseMs]);
    if(lease)local.set(lease.room,lease.epoch);
    return lease;
  }
  async function tick({room,epoch}){
    const keep=await locked(room,async(c,r)=>{
      if(r.owner!==worker||r.epoch!==epoch||r.ended)return false;
      const now=(await c.query('SELECT ('+sqlTime+')::float8 AS ms')).rows[0].ms;
      if(r.expires<=now)return false;
      const departed=r.inputs.findIndex(v=>now-(v.seen??r.created_ms)>=ttlMs);
      if(departed>=0){
        await c.query(`UPDATE ga_live SET ended=true,departed=$4,rev=rev+1
          WHERE room=$1 AND owner=$2 AND epoch=$3 AND expires>${sqlTime}`,[room,worker,epoch,departed]);
        return false;
      }
      if(now<r.next_ms)return true;
      // Bound catch-up. Pending inputs are consumed only on the first step.
      let count=0,skipped=0;
      while(r.next_ms<=now&&count++<5&&!r.ended){
        const moves=r.inputs.map((v,i)=>{
          if(!v.pending)return null;
          delete v.pending;delete v.count;
          return game.valid(structuredClone(r.state),i,v.action)?v.action:null;
        });
        r.state=game.reduce(r.state,moves,r.rev++);
        r.next_ms+=ms;
        r.ended=game.result(r.state)!=null;
      }
      if(r.next_ms<=now){
        skipped=1+Math.floor((now-r.next_ms)/ms);
        r.next_ms+=skipped*ms;
      }
      const result=await c.query(`UPDATE ga_live SET state=$4,inputs=$5,rev=$6,next_ms=$7,
        ended=$8,expires=${sqlTime}+$9::int,skipped=skipped+$10
        WHERE room=$1 AND owner=$2 AND epoch=$3 AND expires>${sqlTime}`,
        [room,worker,epoch,pack(r.state),pack(r.inputs),r.rev,r.next_ms,r.ended,leaseMs,skipped]);
      return !!result.rowCount&&!r.ended;
    });
    if(!keep&&local.get(room)===epoch)local.delete(room);
    return keep;
  }
  async function run(signal,onError){
    while(!signal.aborted){
      const start=Date.now();
      try{
        await claim();
        const jobs=await Promise.allSettled(Array.from(local,([room,epoch])=>tick({room,epoch})));
        for(const job of jobs)if(job.status==='rejected')onError(job.reason);
      }catch(e){onError(e);}
      await new Promise(done=>setTimeout(done,Math.max(5,ms/2-(Date.now()-start))));
    }
    await pool.query('UPDATE ga_live SET expires=0,owner=NULL WHERE owner=$1',[worker]);
    local.clear();
  }
  async function metrics(){
    return (await pool.query(`SELECT owner,count(*)::int AS rooms,sum(skipped)::int AS skipped,
      count(*) FILTER (WHERE expires<=${sqlTime})::int AS waiting
      FROM ga_live WHERE title=$1 AND NOT ended GROUP BY owner`,[title])).rows;
  }
  return {install,create,request,claim,tick,run,metrics,worker};
}
