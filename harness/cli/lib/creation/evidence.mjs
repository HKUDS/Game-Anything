import {projectPath} from '../creation/workspace.mjs';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {playableIdentity} from '../blind.mjs';
import {latestReplay,lessonWorkspace} from '../flow/context.mjs';
import {automaticEvidence} from '../automatic.mjs';
import {inspectReuse} from '../reuse.mjs';
import {reuseFeedback} from '../reuse-observe.mjs';
import {regularFile} from '../reuse-files.mjs';

/** Read current local evidence without executing a game or changing records. */
export function readEvidence(root,env=process.env) {
  root=path.resolve(root);
  const result={build:null,play:'missing',sources:[],limitations:[]};
  const limit=message=>{if(!result.limitations.includes(message))result.limitations.push(message)};
  let manifest;
  try {
    root=realpathSync(root);
    manifest=JSON.parse(readFileSync(regularFile(root,'ga.json')));
    result.build=playableIdentity(root,manifest).digest;
  } catch {
    limit('No readable current playable build.');
    return result;
  }
  const order={missing:0,unknown:1,route:2,graded:3,decision:4,failed:5};
  const play=value=>{if(order[value]>order[result.play])result.play=value};
  const sources=new Map();
  const source=(row,called=false)=>{
    const revision=row.revision??row.buildDigest;
    if(typeof row.id!=='string' || typeof revision!=='string') return;
    const key=JSON.stringify([row.id,revision]);
    if(called || !sources.has(key)) sources.set(key,{id:row.id,revision,execution:called?'called':'installed'});
  };
  try {
    for(const row of inspectReuse(root).modules) {
      if(row.installed) source(row);
      else limit('Installed source integrity failed for '+row.id+'.');
    }
  } catch {limit('Reuse installation records are unreadable or invalid.')}
  const workspace=lessonWorkspace(root,env,{create:false});
  const latest=env.GA_LESSONS_DISABLED==='1'?undefined:latestReplay(root,workspace,manifest,result.build);
  if(latest) {
    const {runId,route,platform,build,runtime,result:status}=latest;
    result.diagnostic={runId,route,platform,build,runtime,status};
    if(latest.result==='FAIL') play('failed');
    else if(latest.agency?.status==='quiz-only') play('graded');
    else if(latest.agency?.status==='decision-observed') play('decision');
    else if(latest.result==='PASS' && latest.route==='play' && manifest.play?.steps?.length) play('route');
    else play('unknown');
    if(latest.agency?.scope==='sample') limit('Grading evidence covers a sample, not every stage.');
  } else if(workspace!==root && existsSync(path.join(workspace,projectPath(root),'latest.json'))) {
    play('unknown');
    limit(env.GA_LESSONS_DISABLED==='1'?'Automatic learning is disabled.':'Automatic observation is stale or invalid for this build, runtime or request.');
  }
  const reports=[undefined];
  if(latest) {
    const external=automaticEvidence(root,{...env,GA_LESSON_WORKSPACE:workspace});
    if(external) reports.push(external);
  }
  for(const evidenceDir of reports) {
    try {
      const report=reuseFeedback(root,{evidenceDir});
      if(report.observation) {
        if(report.observation.result==='FAIL' || report.observation.cases.some(c=>c.status==='FAIL')) play('failed');
        else if(report.observation.result==='PASS' && ['play','ui'].includes(report.observation.route)) play('route');
        else play('unknown');
        for(const row of report.modules) if(row.installed && row.executedDuringInput) source(row,true);
        if(report.starter?.executedDuringInput) source(report.starter,true);
        else if(report.starter?.samePlayableFiles===true) source(report.starter);
      } else if(report.evidenceStatus!=='missing') {
        play('unknown');
        limit('Reuse observation is '+report.evidenceStatus+'.');
      }
    } catch {limit('A reuse observation could not be validated.')}
  }
  result.sources=[...sources.values()].sort((a,b)=>a.id.localeCompare(b.id)||a.revision.localeCompare(b.revision));
  limit('Installation and input calls do not establish useful gameplay contribution.');
  return result;
}
