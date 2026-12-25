import {diagnose,summarize} from './incidents.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { build, machine, playOnce, scenario, replayBuild } from '../runtime/runner.mjs';
import { digest, requireThat } from '../project/core/index.mjs';

export function play({ build:spec, route }) {
  const pkg = build(spec,route.scene);
  const frozen = scenario(route);
  const run = playOnce(pkg, frozen);
  return { schema:'ga.play/1', status:run.difference ? 'failed' : 'passed', machine:machine(), route:frozen, ...run };
}

export function reproduce({ report, build:spec, route, reference, seeds=reference?.seeds, attempts=seeds?.length ?? reference?.attempts ?? 2, minimize=false, minimizeFrames=false, control, destination }) {
  requireThat(typeof report === 'string' && report.trim(), 'Expected player report');
  if (!route) return { schema:'ga.repro/1', report, status:'unreproduced', attempts:0, failures:0 };
  requireThat(Number.isInteger(attempts) && attempts >= 1 && attempts <= 1000,'Expected 1–1000 attempts');
  requireThat(typeof minimizeFrames === 'boolean' && (!minimizeFrames || (minimize === true && attempts >= 2 &&
    Array.isArray(route.inputs) && route.inputs.length && route.inputs.every(b=>Number.isSafeInteger(b?.frames) && b.frames>0 &&
      Array.isArray(b.actions)))), 'minimizeFrames requires minimize:true, two or more attempts and timed action blocks');
  const pkg = build(spec,route.scene);
  const frozen = scenario(route,{allowPresenceOnly:true});
  const schedule=seeds ?? Array(attempts).fill(frozen.seed);
  requireThat(Array.isArray(schedule) && schedule.length===attempts &&
    schedule.every(s=>Number.isSafeInteger(s) && s>=-2147483648 && s<=2147483647),'Expected one int32 seed per run');
  const device = machine();
  const fingerprint = digest({ build:pkg.id, frozen, device, seeds:schedule });
  if (reference) requireThat(reference.schema === 'ga.repro/1' && reference.failures > 0 &&
    reference.fingerprint === digest({build:reference.build, frozen, device, ...(reference.seeds && {seeds:reference.seeds})}), 'Baseline route or machine changed',4);
  if (reference?.seeds) requireThat(reference.seeds.every((v,i)=>v===schedule[i]),
    'Replay every baseline seed in order',4);
  function probe(request) {
    try { return playOnce(pkg,request); }
    catch (error) {
      if (!error.incident) throw error;
      return { build:pkg.id, incident:error.incident, analysis:diagnose(error.incident), difference:{kind:error.incident.kind} };
    }
  }
  const runs=schedule.map(seed=>({...probe({...frozen,seed}),seed}));
  const failures = runs.filter(r => r.difference);
  const result = { schema:'ga.repro/1', fingerprint, report, machine:device, build:pkg.id, route:frozen,
    status:failures.length ? 'failed' : reference ? 'passed' : 'unreproduced',
    attempts, seeds:schedule, statistics:summarize(runs), failures:failures.length, runs, baseline:reference?.fingerprint };
  if (!failures.length && reference?.statistics?.intermittent &&
      result.statistics.interval95[1]>=reference.statistics.interval95[0]) result.status='partial';
  const signature = run => run.analysis?.signature ?? digest([run.difference]);
  if (minimize) requireThat(schedule.every(s=>s===frozen.seed),'Minimize a single failing seed at a time');
  if (minimize && attempts > 1 && failures.length === attempts && runs.every(r => signature(r) === signature(runs[0]))) {
    requireThat(control, 'Minimizing needs a passing control build');
    const healthy = build(control,route.scene);
    requireThat(!playOnce(healthy,frozen).difference, 'Control also fails the original route', 5);
    result.control = healthy.id;
    let inputs = frozen.inputs;
    function reproduces(shorter,index) {
      const request = {...frozen,inputs:shorter};
      try {
        if (playOnce(healthy,request).difference) return false;
        return [1,2].every(()=>signature(probe(request)) === signature(runs[0]));
      } catch (error) {
        if (![5,7].includes(error.exit)) throw error;
        (result.skippedReductions ??= []).push({index,reason:error.message});
        return false;
      }
    }
    for (let i=inputs.length-1, budget=32; i>=0 && budget>0; i--) {
      if (inputs[i]?.observe?.length || (inputs.length===1 && (pkg.driver || pkg.packaged))) continue;
      budget--;
      const shorter = inputs.filter((_,j) => j !== i);
      if (reproduces(shorter,i)) inputs = shorter;
    }
    if (minimizeFrames) {
      // Only accept measured successes. Non-monotonic games can have shorter, untested solutions.
      const trials = [];
      for (let i=inputs.length-1; i>=0 && trials.length<32; i--) {
        let low=1;
        while (low<inputs[i].frames && trials.length<32) {
          const frames=low+Math.floor((inputs[i].frames-low)/2);
          const shorter=inputs.with(i,{...inputs[i],frames});
          const accepted=reproduces(shorter,i);
          trials.push({index:i,frames,accepted});
          if (accepted) inputs=shorter;
          else low=frames+1;
        }
      }
      result.frameTrials=trials;
    }
    result.reducedInputs = inputs;
  }
  if (destination) {
    const dir=fs.realpathSync(destination);
    const rel=path.relative(pkg.root,dir);
    requireThat(rel==='..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel),'Keep evidence outside the build');
    const folder=fs.mkdtempSync(path.join(dir,'repro-'));
    result.folder=folder;
    const write=(name,data)=>fs.writeFileSync(path.join(folder,name),JSON.stringify(data,null,2),{mode:0o600,flag:'wx'});
    const recorded=replayBuild(pkg);
    write('report.json',result);
    write('replay.json',{build:recorded,route:frozen,report,attempts,seeds:schedule});
    if (result.reducedInputs) write('minimal.json',{build:recorded,report,attempts,
      route:{...frozen,inputs:result.reducedInputs}});
    write('manifest.json',{fingerprint,build:pkg.id,files:pkg.files,command:pkg.command,runner:pkg.runner});
    runs.forEach((run,i)=>{
      if (run.incident) fs.cpSync(run.incident.folder,path.join(folder,'incident-'+i),{recursive:true});
    });
  }
  return result;
}
