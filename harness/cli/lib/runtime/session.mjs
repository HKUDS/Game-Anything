import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {isDeepStrictEqual} from 'node:util';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {requireThat} from '../project/core/index.mjs';
import {atomic} from '../project/core/files.mjs';
import {build,replayBuild,installBuild,playerCommand,playerRequest,scenario,validateObservation} from './runner.mjs';
import {mediaResult} from './evidence.mjs';

// Each request owns one frame interval. Publish only after the previous interval is acknowledged.
export function openSession(spec,{scene,quality='headless',stepMs=1000/60,seed=0,trusted,timeout=120000}={}) {
  requireThat(trusted===true,'Review the project before opening a session',3);
  requireThat(typeof scene==='string' && scene && Number.isSafeInteger(seed) &&
    Number.isSafeInteger(timeout) && timeout>=100 && timeout<=3600000,'Invalid session settings');
  const pkg=build(spec,scene);
  requireThat(pkg.driver || pkg.packaged,'Sessions require a built-in adapter',3);
  const base=path.resolve(process.env.GA_PROJECT_DATA || path.join(os.homedir(),'.ga'),'runtime');
  const rel=path.relative(pkg.root,base);
  requireThat(rel==='..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel),'Keep sessions outside the build');
  fs.mkdirSync(base,{recursive:true,mode:0o700});
  const folder=fs.mkdtempSync(path.join(base,'session-'));
  const file=n=>path.join(folder,n);
  const checkpoint={schema:'ga.session/1',build:replayBuild(pkg),settings:{scene,quality,stepMs,seed},completed:0};
  const publish=()=>atomic(file('checkpoint.json'),JSON.stringify(checkpoint));
  publish();
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ga-session-'));
  const cwd=path.join(tmp,'build');
  const input=file('input.json'), receipt=file('receipt.json'), frames=file('frames');
  let child,exit,finished,busy=false,closed=false,sequence=0;
  function start(wire) {
    installBuild(pkg,cwd);
    const {command,env}=playerCommand(pkg,wire,cwd,tmp,folder,input,receipt,frames);
    const log=fs.openSync(file('player.log'),'wx',0o600);
    try {
      child=spawn(command[0],command.slice(1),{cwd,env:{...env,GA_SESSION:folder},
        detached:process.platform!=='win32',stdio:['ignore',log,log]});
    } finally { fs.closeSync(log); }
    finished=new Promise(resolve=>{
      child.once('error',e=>{exit={reason:e.message};});
      child.once('close',(code,signal)=>{
        exit ??= {code,signal};
        atomic(file('exit.json'),JSON.stringify(exit));
        resolve();
      });
    });
  }
  async function close() {
    if (closed) return finished;
    closed=true;
    if (child && !exit) {
      atomic(file('stop'),'1');
      // Unity can spend more than two seconds shutting down Mono and the input backend.
      const timer=setTimeout(()=>{
        if (!exit && child.pid) {
          try { process.kill(process.platform==='win32'?child.pid:-child.pid,'SIGKILL'); }
          catch (e) { if (e.code!=='ESRCH') child.kill('SIGKILL'); }
        }
      },pkg.engine==='unity' ? 10000 : 2000);
      await finished;
      clearTimeout(timer);
    }
    fs.rmSync(tmp,{recursive:true,force:true});
  }
  async function step({inputs,save=null,snapshot,saveVersion=1,expected=[],media}) {
    requireThat(!closed && !busy,'Closed or busy session',4);
    const route=structuredClone({scene,quality,stepMs,seed,inputs,save,snapshot,saveVersion,expected,media});
    if (expected.length) scenario(route);
    const wire=playerRequest(pkg,route,true);
    busy=true;
    try {
      const seq=sequence++,begin=Date.now();
      const dir=file(String(seq));
      fs.mkdirSync(dir);
      atomic(path.join(dir,'route.json'),JSON.stringify(route));
      if (media) fs.mkdirSync(frames);
      // A later completion marker cannot authorize reuse of a previous observation.
      if (seq>0 && fs.existsSync(receipt)) fs.unlinkSync(receipt);
      atomic(input,JSON.stringify(wire));
      if (!child) start(wire);
      else atomic(file('go-'+seq),'1');
      while (!fs.existsSync(file('done-'+seq))) {
        requireThat(!exit && !closed,'Session player exited: '+JSON.stringify(exit),5);
        requireThat(Date.now()-begin<timeout,'Session player timed out',7);
        await delay(4);
      }
      requireThat(fs.existsSync(receipt),'Missing session receipt',5);
      let observed;
      try { observed=JSON.parse(fs.readFileSync(receipt,'utf8')); }
      catch { requireThat(false,'Invalid session receipt',5); }
      const difference=validateObservation(pkg,route,observed);
      if (media) fs.renameSync(frames,path.join(dir,'frames'));
      const result={sequence:seq,pid:child.pid,build:pkg.id,observed,difference,
        status:difference?'failed':'passed',elapsedMs:Date.now()-begin,
        media:media?mediaResult(dir,wire):undefined};
      atomic(path.join(dir,'result.json'),JSON.stringify(result));
      if (!difference && checkpoint.completed===seq) {
        checkpoint.completed++;
        publish();
      }
      return result;
    } catch (error) {
      await close();
      error.incident={folder,exit,signal:exit?.signal,kind:error.exit===7?'timeout':
        exit?.signal || (exit?.code ? 'exit-'+exit.code : 'invalid-receipt')};
      atomic(file('failure.json'),JSON.stringify({sequence:sequence-1,message:error.message,incident:error.incident}));
      throw error;
    } finally { busy=false; }
  }
  return {step,close,folder,get pid(){return child?.pid;},get exit(){return exit;}};
}

// Re-execute the verified prefix on the original build. Leave the failed step for the caller.
export async function resumeSession(folder,{trusted,timeout}={}) {
  requireThat(trusted===true,'Review the session journal and player before resuming',3);
  const read=name=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'));
  const {schema,build:spec,settings,completed}=read('checkpoint.json');
  requireThat(schema==='ga.session/1' && /^[a-f0-9]{64}$/.test(spec?.buildId) &&
    Number.isSafeInteger(completed) && completed>0,'No verified session prefix',4);
  function readStep(i) {
    const route=read(i+'/route.json');
    const prior=read(i+'/result.json');
    requireThat(prior.sequence===i && prior.status==='passed' && prior.build===spec.buildId &&
      Object.entries(settings).every(([key,value])=>route[key]===value),'Session record mismatch at step '+i,4);
    return {route,prior};
  }
  const last=readStep(completed-1).prior.observed;
  requireThat(last.events.length || last.save?.fields?.length,'Last step has no observable state to verify',5);
  const session=openSession(spec,{...settings,trusted,timeout});
  try {
    for (let i=0;i<completed;i++) {
      const {route,prior}=readStep(i);
      const next=await session.step(route);
      const state=r=>[r.observed.events,r.observed.save,r.observed.loadedSave];
      requireThat(next.status==='passed' && isDeepStrictEqual(state(next),state(prior)),
        'Session diverged at step '+i,5);
    }
    atomic(path.join(session.folder,'resumed.json'),JSON.stringify({from:fs.realpathSync(folder),completed}));
    return session;
  } catch (error) {
    await session.close();
    error.recoveryFolder=session.folder;
    throw error;
  }
}
