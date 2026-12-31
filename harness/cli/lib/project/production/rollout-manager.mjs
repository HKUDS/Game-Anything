import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const digest=text=>createHash('sha256').update(text).digest('hex');
const check=(ok,message)=>{if(!ok)throw Error(message);};
export function rollout(file,validate,now=Date.now){
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS releases(version TEXT PRIMARY KEY,data TEXT,digest TEXT);
    CREATE TABLE IF NOT EXISTS rollout(id INTEGER PRIMARY KEY,stable TEXT,candidate TEXT,stage INTEGER);
    INSERT OR IGNORE INTO rollout VALUES(1,NULL,NULL,-1);
    CREATE TABLE IF NOT EXISTS gates(version TEXT PRIMARY KEY,policy TEXT,started INTEGER);
    CREATE TABLE IF NOT EXISTS observations(version TEXT,stage INTEGER,request TEXT,at INTEGER,ok INTEGER,ms INTEGER,
      PRIMARY KEY(version,request));
    CREATE INDEX IF NOT EXISTS by_stage ON observations(version,stage,ms);
    CREATE TABLE IF NOT EXISTS logs(at INTEGER,version TEXT,event TEXT,location TEXT);`);
  const state=()=>db.prepare('SELECT * FROM rollout WHERE id=1').get();
  const log=(version,event,location='')=>db.prepare('INSERT INTO logs VALUES(?,?,?,?)').run(now(),version,event,location);
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function stage(version,data,policy){
    const text=JSON.stringify(data);
    check(typeof version==='string'&&/^[a-zA-Z0-9._-]{1,80}$/.test(version)&&text&&
      Buffer.byteLength(text)<=1048576&&validate(JSON.parse(text))===true,'Invalid release');
    atomic(()=>{
      const {stable,candidate}=state();
      check(!candidate,'Finish the active rollout');
      if(policy){
        const {minimum,maxErrors,maxP95,holdMs}=policy;
        check(stable&&[minimum,maxP95].every(n=>Number.isSafeInteger(n)&&n>=1)&&
          Number.isSafeInteger(holdMs)&&holdMs>=0&&Number.isFinite(maxErrors)&&maxErrors>=0&&maxErrors<=1,
          'Invalid rollout gate or no stable baseline');
        db.prepare('INSERT INTO gates VALUES(?,?,?)').run(version,JSON.stringify({minimum,maxErrors,maxP95,holdMs}),now());
      }
      db.prepare('INSERT INTO releases VALUES(?,?,?)').run(version,text,digest(text));
      if(!stable)db.prepare('UPDATE rollout SET stable=?').run(version);
      else db.prepare('UPDATE rollout SET candidate=?,stage=0').run(version);
      log(version,stable?'staged':'baseline');
    });
  }
  function restore(version){
    db.exec('UPDATE rollout SET candidate=NULL,stage=-1');
    log(version,'rollback');
  }
  function checked(version){
    const row=db.prepare('SELECT * FROM releases WHERE version=?').get(version);
    check(row&&digest(row.data)===row.digest,'Unavailable or corrupt release');
    const data=JSON.parse(row.data);
    check(validate(structuredClone(data))===true,'Release incompatible with current game');
    return {version,data};
  }
  function health(){
    const {candidate,stage}=state();
    const row=db.prepare('SELECT * FROM gates WHERE version=?').get(candidate);
    if(!row)return null;
    const policy=JSON.parse(row.policy);
    const {n,errors}=db.prepare('SELECT count(*) n,coalesce(sum(1-ok),0) errors FROM observations WHERE version=? AND stage=?')
      .get(candidate,stage);
    const p95=n?db.prepare('SELECT ms FROM observations WHERE version=? AND stage=? ORDER BY ms LIMIT 1 OFFSET ?')
      .get(candidate,stage,Math.ceil(n*.95)-1).ms:null;
    const enough=n>=policy.minimum;
    const failed=enough&&(errors/n>policy.maxErrors||p95>policy.maxP95);
    return {candidate,stage,policy,n,errors,p95,failed,ready:enough&&!failed&&now()-row.started>=policy.holdMs};
  }
  function observe(version,expectedStage,request,ok,ms){
    check(typeof request==='string'&&request.length>0&&request.length<=128&&typeof ok==='boolean'&&
      Number.isSafeInteger(ms)&&ms>=0,'Invalid request sample');
    return atomic(()=>{
      const active=state();
      if(active.candidate!==version||active.stage!==expectedStage||
        !db.prepare('SELECT 1 FROM gates WHERE version=?').get(version))return false;
      const result=db.prepare('INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?,?)')
        .run(version,expectedStage,request,now(),Number(ok),ms);
      if(!result.changes)return false;
      const report=health();
      if(report.failed){
        log(version,'alert','health');
        restore(version);
      }
      return report;
    });
  }
  function advance(version,expectedStage){
    atomic(()=>{
      const {candidate,stage}=state();
      check(candidate&&candidate===version,'Stale rollout');
      check(expectedStage===undefined||stage===expectedStage,'Stale stage');
      checked(version);
      const report=health();
      if(report){
        check(expectedStage===stage&&report.ready,'Stage has insufficient healthy traffic or hold time');
        db.prepare('UPDATE gates SET started=? WHERE version=?').run(now(),version);
      }
      if(stage===config.stages.length-1){
        db.exec('UPDATE rollout SET stable=candidate,candidate=NULL,stage=-1');
        log(version,'accepted');
      }else{
        db.exec('UPDATE rollout SET stage=stage+1');
        log(version,'expanded');
      }
    });
  }
  function failure(version,error){
    const frame=String(error.stack??'').split('\n').find(l=>/^\s*at /.test(l))??'';
    const location=frame.match(/[\w.-]+:\d+:\d+/)?.[0]??'unknown';
    atomic(()=>{
      log(version,'crash',location);
      const count=db.prepare("SELECT count(*) n FROM logs WHERE event='crash' AND version=?").get(version).n;
      if(count>=config.failureLimit){
        if(count===config.failureLimit)log(version,'alert',location);
        if(state().candidate===version)restore(version);
      }
    });
  }
  function load(user){
    const {candidate,stable,stage}=state();
    const bucket=parseInt(digest(user).slice(0,8),16)%100;
    const version=candidate&&bucket<config.stages[stage]?candidate:stable;
    try{return checked(version);}
    catch(error){
      if(!candidate||version!==candidate)throw error;
      const fallback=atomic(()=>{
        const current=state();
        if(current.candidate===candidate){
          log(version,'alert','integrity');
          restore(version);
        }
        return current.stable;
      });
      return checked(fallback);
    }
  }
  function monitor(version){
    const handler=e=>failure(version,e);
    process.on('uncaughtExceptionMonitor',handler);
    return ()=>process.off('uncaughtExceptionMonitor',handler);
  }
  function revert(version,expectedStable){
    return atomic(()=>{
      const {stable,candidate}=state();
      check(!candidate&&stable===expectedStable&&stable!==version,'Stale baseline or active rollout');
      check(db.prepare("SELECT 1 FROM logs WHERE version=? AND event IN ('accepted','baseline')").get(version),
        'Expected a previously accepted release');
      checked(version);
      db.prepare('UPDATE rollout SET stable=?').run(version);
      log(version,'reverted',stable);
      return state();
    });
  }
  async function measure(user,request,work){
    check(typeof request==='string'&&request.length>0&&request.length<=128,'Invalid request ID');
    const before=state();
    const release=load(user);
    const start=performance.now();
    let ok=false;
    try{const value=await work(release);ok=true;return value;}
    finally{
      if(before.candidate===release.version)observe(release.version,before.stage,request,ok,Math.ceil(performance.now()-start));
    }
  }
  function metrics(){
    const report=health(),{stage}=state();
    const counts=db.prepare("SELECT event,count(*) n FROM logs GROUP BY event").all();
    return ['ga_rollout_stage '+stage,'ga_rollout_samples '+(report?.n??0),
      'ga_rollout_errors '+(report?.errors??0),'ga_rollout_p95_ms '+(report?.p95??0),
      ...counts.map(({event,n})=>'ga_release_events_total{event="'+event+'"} '+n)].join('\n')+'\n';
  }
  return {stage,advance,state,load,monitor,failure,revert,observe,measure,health,metrics,
    rollback:version=>atomic(()=>{check(version&&version===state().candidate,'Stale rollout');restore(version);}),
    logs:()=>db.prepare('SELECT * FROM logs ORDER BY rowid').all(),
    groups:()=>db.prepare("SELECT version,location,count(*) n FROM logs WHERE event='crash' GROUP BY version,location").all(),
    close:()=>db.close()};
}
