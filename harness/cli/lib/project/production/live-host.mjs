import pg from 'pg';
import {pathToFileURL} from 'node:url';
import {realtime} from './realtime.mjs';

const [, ,mode,source,name]=process.argv;
if(!process.env.DATABASE_URL||!['install','run'].includes(mode)||!source||!name)
  throw Error('Set DATABASE_URL and use node live-host.mjs install|run ./game.mjs game-name');
const game=await import(pathToFileURL(source));
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:3000,
  statement_timeout:3000,idle_in_transaction_session_timeout:5000});
function report(e){console.error('Live worker operation failed',e.code??e.name);}
pool.on('error',report);
const engine=realtime(pool,game,{name,ttlMs:Number(process.env.ROOM_TTL_MS??30000),capacity:Number(process.env.ROOM_LIMIT??32),leaseMs:Number(process.env.LEASE_MS??2000)});
try{
  if(mode==='install')await engine.install();
  else{
    const stop=new AbortController();
    for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>stop.abort());
    console.log(engine.worker);
    await engine.run(stop.signal,report);
  }
}finally{await pool.end();}
