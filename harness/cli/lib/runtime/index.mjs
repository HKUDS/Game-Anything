import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { file } from '../project/core/files.mjs';
import { requireThat } from '../project/core/index.mjs';
import { atomic } from '../project/core/files.mjs';
import { build, playOnce, scenario } from './runner.mjs';
import { detect, compileRuntime } from './build.mjs';

const projectActions = {
  inspect:'Discover source or packaged runtime capabilities without executing it.',
  verify:'Check save, continuation, replay and optional media on one player.',
  build:'Build a separate instrumented QA player.',
  run:'Run a route with optional assertions.',
  input:'Hold one or more actions for the specified ticks.',
  observe:'Read a scalar property after playback.',
  save:'Save selected state fields for a later session.',
  restore:'Load a saved snapshot and verify readback.',
  capture:'Retain a rendered PNG.',
  record:'Encode a PNG sequence as MP4.',
  telemetry:'Collect timed samples and memory counters.',
  start:'Launch a supervised background route.',
};
const jobs = {status:'Read job status.',logs:'Read retained player logs.',stop:'Cancel a running job.'};
const base=()=>path.resolve(process.env.GA_PROJECT_DATA || path.join(os.homedir(),'.ga'),'runtime');
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
function report(folder,value) {
  atomic(path.join(folder,'status.json'),JSON.stringify(value));
  return value;
}

function journal(action,id) {
  requireThat(/^[a-f0-9-]{36}$/.test(id),'Expected runtime job ID');
  const folder=path.join(base(),id);
  const current=read(path.join(folder,'status.json'));
  if (action==='logs') {
    const logs={};
    for (const name of ['player.log','unity.log','unreal.log','worker.log']) {
      const dest=path.join(folder,name);
      if (fs.existsSync(dest)) logs[name]=fs.readFileSync(dest,'utf8').slice(-64000);
    }
    return {id,status:current.status,logs,folder};
  }
  if (action==='stop' && ['running','queued'].includes(current.status)) {
    fs.writeFileSync(path.join(folder,'stop'),'');
    return {id,status:'cancellation-requested',folder};
  }
  return current;
}

function defaultScene(root) {
  if (!fs.existsSync(path.join(root,'project.godot'))) return undefined;
  const cfg=fs.readFileSync(file(root,'project.godot'),'utf8');
  return cfg.match(/^run\/main_scene="(res:\/\/[^"]+)"/m)?.[1];
}

function requestFor(root,action,opts) {
  const req=opts.input ?? {};
  const frames=Number(opts.frames ?? 1);
  const observe=opts.node && opts.property ? [{node:opts.node,property:opts.property,key:opts.property}] : [];
  const inputs=req.inputs ?? [{zone:'runtime',actions:opts.action ?? [],frames,observe}];
  const media=['capture','record'].includes(action) ? action : undefined;
  const save=opts.save ?? req.save ?? null;
  const snapshot=req.snapshot ?? (action==='save' ? observe : undefined);
  requireThat(action!=='save' || snapshot?.length,'Provide node and property or snapshot');
  requireThat(action!=='restore' || save,'Provide save');
  requireThat(action!=='observe' || inputs.some(b=>b.observe?.length),'Provide node and property or observations');
  const route={scene:opts.scene ?? req.scene ?? defaultScene(root),quality:opts.quality ?? req.quality ?? (media?'display':'headless'),
    stepMs:req.stepMs ?? 1000/60,seed:req.seed ?? 0,inputs,save,media,snapshot,saveVersion:req.saveVersion ?? 1,
    expected:req.expected ?? []};
  requireThat(typeof route.scene==='string' && route.scene && Number.isFinite(route.stepMs) &&
    Number.isInteger(frames) && frames>0 && Array.isArray(inputs) && Array.isArray(route.expected),'Expected scene and valid frames');
  requireThat(!req.inputs || (!opts.action && !opts.frames && !opts.node && !opts.property),
    'Use either action options or recorded inputs');
  requireThat((opts.node===undefined)===(opts.property===undefined),'Supply node and property together');
  if (route.expected.length) scenario(route);
  return {root,route,timeout:Number(opts.timeout ?? 120000),action};
}

export function executeJob(folder,{root,route,timeout,action}) {
  const id=path.basename(folder);
  const common={id,folder,action};
  report(folder,{...common,status:'running'});
  try {
    requireThat(Number.isSafeInteger(timeout) && timeout>=100 && timeout<=3600000,'Invalid timeout in ms');
    const pkg=build({root,engine:detect(root),scene:route.scene});
    const run=playOnce(pkg,route,undefined,false,{folder,timeout});
    const data={...common,...run,status:run.difference?'failed':'passed'};
    if (run.observed.save) {
      data.snapshot=path.join(folder,'save.json');
      atomic(data.snapshot,JSON.stringify(run.observed.save));
    }
    if (action==='save') requireThat(data.snapshot,'Runtime did not save state',5);
    return report(folder,data);
  } catch (e) {
    return report(folder,{...common,status:e.incident?.kind==='cancelled'?'cancelled':'failed',
      exit:e.exit ?? 2,message:e.message,incident:e.incident});
  }
}

function verifyRuntime(root,engine,opts) {
  const packaged=fs.existsSync(path.join(root,'ga-runtime.json'));
  requireThat(!opts.source || (!packaged && engine==='godot'),'source requires a Godot source project');
  const {first,continuation}=opts.input ?? {};
  requireThat(first?.snapshot?.length && continuation && !first.save && !continuation.save,
    'Provide first with snapshot and continuation without preloaded saves');
  for (const route of [first,continuation]) {
    scenario(route);
    requireThat(route.inputs.some(b=>b.actions?.length),'Verification needs an input action on both routes');
  }
  const compiled=packaged || opts.source ? null : compileRuntime(root,engine,{...opts,scene:first.scene});
  const player=compiled?.root ?? root;
  const result={schema:'ga.runtime.verify/1',engine,root:player,sourceDigest:compiled?.sourceDigest,packaged:!opts.source,steps:[],status:'failed'};
  const stages=[['save',first],['restore',continuation],['run',first]];
  if (opts.media) stages.push(['capture',first],['record',first]);
  let snapshot;
  for (const [action,input] of stages) {
    const run=runtime(action,player,{trusted:true,input,timeout:opts.timeout,
      quality:['capture','record'].includes(action)?'display':input.quality,
      save:action==='restore'?snapshot:undefined});
    const {id,folder,status,media,difference,message,incident}=run;
    const step={action,id,folder,status,media,difference,message,incident,frames:run.observed?.samples?.length};
    result.steps.push(step);
    if (status!=='passed') return {...result,exit:run.exit ?? 5};
    result.build ??= run.build;
    if (result.build!==run.build) return {...result,exit:4,message:'Player changed between checks'};
    if (action==='save') snapshot=read(run.snapshot);
  }
  return {...result,status:'passed'};
}

export function runtime(action,target,opts={}) {
  if (Object.hasOwn(jobs,action)) return journal(action,target);
  requireThat(Object.hasOwn(projectActions,action),'Unknown runtime operation');
  const root=fs.realpathSync(target);
  const engine=detect(root);
  if (action==='inspect') return {schema:'ga.runtime/1',engine,root,
    packaged:fs.existsSync(path.join(root,'ga-runtime.json')),actions:Object.keys(projectActions),
    jobs:Object.keys(jobs),defaultScene:defaultScene(root),
    input:{godot:'InputMap',unity:'Input System Keyboard',unreal:'FKey'}[engine],
    buildRequired:engine!=='godot' && !fs.existsSync(path.join(root,'ga-runtime.json')),qualities:['headless','display'],executionVerified:false};
  requireThat(opts.trusted===true,'Set trusted only for reviewed projects',3);
  if (action==='verify') return verifyRuntime(root,engine,opts);
  if (action==='build') return compileRuntime(root,engine,opts);
  const request=requestFor(root,action,opts);
  requireThat(Number.isSafeInteger(request.timeout) && request.timeout>=100 && request.timeout<=3600000,'Invalid timeout in ms');
  const id=randomUUID();
  const folder=path.join(base(),id);
  const rel=path.relative(root,folder);
  requireThat(rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'Use GA_PROJECT_DATA outside the project');
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  atomic(path.join(folder,'request.json'),JSON.stringify(request));
  if (action!=='start') return executeJob(folder,request);
  const queued=report(folder,{id,folder,status:'queued'});
  const log=fs.openSync(path.join(folder,'worker.log'),'wx',0o600);
  const proc=spawn(process.execPath,[fileURLToPath(new URL('worker.mjs',import.meta.url)),folder],
    {stdio:['ignore',log,log],detached:true});
  fs.closeSync(log);
  proc.unref();
  return queued;
}
