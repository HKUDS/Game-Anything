import {projectPath} from '../creation/workspace.mjs';
// Local receipts bind exposure and an explicit choice to one failing build.
// Never infer a choice from a later PASS or award component/causal credit.
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {projectContext,latestReplay} from '../flow/context.mjs';
import {retrieveLessons} from './retrieval.mjs';

function read(dir,name) {
  try {
    const {data,checksum}=JSON.parse(readFileSync(regularFile(dir,name)));
    if(checksum===sha256(JSON.stringify(data))) return data;
  } catch(error) { if(error.code!=='ENOENT') throw error; }
}

function write(dir,name,data) {
  const tmp=path.join(dir,randomUUID());
  writeFileSync(tmp,JSON.stringify({data,checksum:sha256(JSON.stringify(data))}),{flag:'wx',mode:0o600});
  renameSync(tmp,path.join(dir,name));
  return data;
}

async function current(project,env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const root=path.resolve(project);
  const json=file=>JSON.parse(readFileSync(regularFile(root,file)));
  const {context,buildDigest}=projectContext(root,json('production/flow.json').request,{env});
  const latest=latestReplay(root,context.workspace,json('ga.json'),buildDigest);
  if(!latest || latest.result!=='FAIL' || !latest.kind || !latest.traceId) return;
  const dir=path.join(context.workspace,projectPath(root));
  const rows=(await retrieveLessons(context)).filter(row=>row.advisable &&
    row.context.interaction===latest.kind && !row.builds?.includes(buildDigest));
  return {dir,rows,baseline:latest.traceId,build:buildDigest,kind:latest.kind};
}

// Pass only the rows actually presented by the CLI (including its display cap).
export async function recordLessonExposure(project,lessons,env=process.env) {
  if(!lessons?.length) return [];
  const state=await current(project,env);
  if(!state) return [];
  const {dir,rows,baseline,build,kind}=state;
  return rows.filter(row=>lessons.some(l=>l.lessonId===row.lessonId)).map(({lessonId})=>
    write(dir,'shown-'+lessonId+'.json',{status:'shown',lessonId,baseline,build,kind}));
}

export async function selectLesson(project,lessonId,env=process.env) {
  const state=await current(project,env);
  if(!state?.rows.some(row=>row.lessonId===lessonId)) return {status:'unavailable'};
  const shown=read(state.dir,'shown-'+lessonId+'.json');
  if(shown?.baseline!==state.baseline || shown.lessonId!==lessonId) return {status:'not-shown'};
  return write(state.dir,'selection.json',{...shown,status:'selected'});
}

export function assessSelection(dir,summary) {
  const choice=read(dir,'selection.json');
  if(!choice || choice.status!=='selected' || choice.build===summary.build) return;
  const pair=summary.comparison;
  const matched=pair?.baseline===choice.baseline && summary.before===choice.build &&
    summary.after===summary.build && pair.kind===choice.kind && pair.changed.length>0;
  const improved=matched && summary.result==='PASS' && summary.dimensions.interaction==='improved' &&
    !Object.values(summary.dimensions).includes('regressed') && pair.outcome==='improved';
  const status=improved?'replayed-improvement':matched?'no-improvement':'unverified';
  const receipt={...choice,status,after:summary.build,traceId:summary.traceId,
    scope:matched?pair.scope:undefined,causality:'unverified'};
  write(dir,'decision-'+sha256(JSON.stringify(receipt))+'.json',receipt);
  return write(dir,'selection.json',receipt);
}
