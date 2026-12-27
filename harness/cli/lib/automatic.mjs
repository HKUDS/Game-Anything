import {projectFolder,projectPath,retainPlayable} from './creation/workspace.mjs';
import {gradeProbe} from './experience/grade-probe.mjs';
import {assessAgency} from './experience/agency.mjs';
import {exploreUI} from './experience/explore-ui.mjs';
import {forbidsQuiz,quizConflict,separateBrief} from './discovery/intent.mjs';
// Local creation only. Report explicit requirement conflicts separately from gameplay diagnostics.
import { assessSelection } from './feedback/adoption.mjs';
export { recordLessonExposure, selectLesson } from './feedback/adoption.mjs';
import path from 'node:path';
import { lstatSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { playableIdentity } from './blind.mjs';
import { regularFile, sha256 } from './reuse-files.mjs';
import { runtimeDigest } from './preview-runtime.mjs';
import { lessonWorkspace,replayKey,reusableReplay,replayPlatform,latestReplay } from './flow/context.mjs';
import { learnFromReplay } from './learning.mjs';
import { observeExperience } from './experience/index.mjs';
import { platformViewport } from './presentation.mjs';
import { gameEntryURL, openBrowser, serve } from '../../core/runtime.mjs';
import { comparisonRuntimeDigest } from './reuse-observe.mjs';

function read(base,file) {
  try { return JSON.parse(readFileSync(regularFile(base,file))); }
  catch(e) { if(e.code!=='ENOENT') throw e; }
}

// When no authored route exists, sample opening control hit testing only.
// Never interpret that as player success, game progression or source credit.
async function opening(root,manifest,platform,buildDigest) {
  const server=await serve(root,{scope:manifest.entry.split('/')[0]});
  let browser;
  try {
    browser=await openBrowser('chromium',{manifest});
    const viewport=platformViewport(manifest,platform);
    const page=await browser.newPage({viewport,hasTouch:platform!=='desktop',serviceWorkers:'block'});
    await page.context().routeWebSocket('**/*',socket=>socket.close());
    await page.context().route('**/*',r=>new URL(r.request().url()).origin===new URL(server.base).origin?r.continue():r.abort());
    const faults=[];
    page.on('pageerror',()=>faults.push('script-error'));
    await page.goto(gameEntryURL(server.base,manifest.entry),{timeout:8000});
    await page.waitForTimeout(500);
    const sample=()=>page.evaluate(()=>Array.from(document.querySelectorAll('button,[role=button],[data-ga-action]')).flatMap(el=>{
      if(el.disabled || !el.checkVisibility() || el.closest('[inert]')) return [];
      const r=el.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;
      if(!r.width || !r.height || x<0 || y<0 || x>=innerWidth || y>=innerHeight) return [];
      const id=el.dataset.gaAction || el.id;
      return id?[{id,blocked:!el.contains(document.elementFromPoint(x,y))}]:[];
    }).slice(0,32));
    const first=await sample();
    await page.waitForTimeout(240);
    const last=await sample();
    if(faults.length || !first.length || JSON.stringify(first)!==JSON.stringify(last))
      return {reason:faults.length?'Opening script error':'No stable opening controls or declared play route'};
    const controls=first.map(x=>sha256(x.id));
    const blocked=first.filter(x=>x.blocked).length;
    const shot=sha256(await page.screenshot());
    return {schemaVersion:1,buildDigest,runtimeDigest:runtimeDigest(manifest),
      comparisonRuntimeDigest:comparisonRuntimeDigest(manifest),platform,scenario:'opening-hit-test',
      initial:{viewport,state:{controls},route:{steps:[{id:'hit-test'}]}},
      events:[{id:'hit-test'}],stateChanges:[{phase:'step-0',state:{blocked}}],
      evidence:[{sha256:shot},{sha256:sha256(JSON.stringify(first))}],
      result:blocked?'FAIL':'PASS',errors:blocked?['occluded opening control']:[]};
  } finally { await browser?.close(); await server.close(); }
}

// A successful opening hit-test does not answer a gameplay constraint.
// Give verification one independent attempt after inconclusive preview data.
export function retryAgency(summary,stage,request) {
  return stage==='verify' && summary?.stage!=='verify' && summary?.result==='PASS' &&
    summary.agency?.status==='unknown' && forbidsQuiz(request);
}

export async function automaticReplay(project,stage,env=process.env) {
  let claim;
  try {
    const root=path.resolve(project);
    if(env.GA_LESSONS_DISABLED==='1') return {status:'disabled'};
    const flow=read(root,'production/flow.json');
    if(!flow) return {status:'isolated',reason:'No creation flow'};
    const manifest=read(root,'ga.json');
    if(!manifest?.entry) return {status:'pending',reason:'No playable entry'};
    const workspace=lessonWorkspace(root,env);
    if(workspace===root || !lstatSync(workspace).isDirectory())
      return {status:'isolated',reason:'No separate installed author workspace'};
    const dir=projectFolder(root,workspace);
    const fingerprints=new Map();
    const build=playableIdentity(root,manifest,fingerprints).digest;
    const platform=replayPlatform(manifest,flow.request);
    const route=manifest.play?.steps?.length ? 'play':'opening-hit-test';
    const key=replayKey(build,manifest,platform,route);
    const latest=read(dir,'latest.json');
    if(latest?.key===key && latest.summary?.requestHash===sha256(flow.request ?? '') && reusableReplay(latest.summary) &&
        !retryAgency(latest.summary,stage,flow.request) && latest.receipt===sha256(JSON.stringify(latest.summary)))
      return {...latest.summary,cached:true};
    if(!latest && stage==='next') return {status:'pending',reason:'Waiting for first preview or check'};
    // serve, next and verify can race on the same bytes. Only coalesce the
    // optional turn replay. A stale claim never blocks a future attempt.
    if(flow.version===9 && /回合|轮次|\bturns?\b|\brounds?\b/i.test(flow.request)) {
      const file=path.join(dir,'sampling-'+key);
      try {
        writeFileSync(file,'',{flag:'wx',mode:0o600});
        claim=file;
      } catch(error) {
        if(error.code!=='EEXIST') throw error;
        const mtime=lstatSync(file,{throwIfNoEntry:false})?.mtimeMs;
        if(mtime && Date.now()>=mtime && Date.now()-mtime<60000)
          return {status:'pending',reason:'Local turn replay already running'};
      }
    }
    const observation=route==='play'
      ? await observeExperience(root,{platform,evidenceDir:dir,automatic:true})
      : await opening(root,manifest,platform,build);
    const {explicitQuiz,content}=separateBrief(flow.request ?? '');
    let agency=assessAgency(observation,{explicitQuiz});
    // An authored replay remains authoritative for actual failures and recovery.
    // Never compare automatically chosen inputs as a repair across two builds.
    if (!explicitQuiz && observation.result!=='FAIL' && agency.status==='unknown' &&
        (route!=='play' || forbidsQuiz(flow.request) || stage==='serve' || stage==='validate')) {
      const paired=await exploreUI(root,manifest,platform,{deadline:Math.min(Date.now()+15000,
        env.GA_DEADLINE_MS ? Number(env.GA_DEADLINE_MS)-Number(env.GA_RESERVE_MS??0) : Infinity)});
      if (paired.reason) agency.reason=paired.reason;
      else {
        agency=assessAgency(paired);
        const paths=[paired,...paired.alternatives].map(o=>({events:o.events,states:o.stateChanges.map(s=>s.state),evidence:o.evidence}));
        const record=JSON.stringify({build,platform,paths,comparison:paired.comparison});
        const file='paired-'+sha256(record)+'.json';
        if (!lstatSync(path.join(dir,file),{throwIfNoEntry:false}))
          writeFileSync(path.join(dir,file),record,{flag:'wx',mode:0o600});
        agency.record=file;
      }
    }
    if ((content || forbidsQuiz(flow.request)) && !explicitQuiz && ['unknown','quiz-only'].includes(agency.status) && observation.result!=='FAIL') {
      const grade=await gradeProbe(root,manifest,platform,{deadline:env.GA_DEADLINE_MS ?
        Number(env.GA_DEADLINE_MS)-Number(env.GA_RESERVE_MS??0) : Infinity});
      if (grade.status==='quiz-only') agency=grade;
    }
    observation.fingerprints ??= Object.fromEntries(fingerprints);
    const result=observation.reason ? {status:'unavailable',reason:observation.reason} :
      await learnFromReplay(root,observation,env);
    const summary={...result,agency,requestHash:sha256(flow.request ?? ''),stage,platform,route,build,runtime:runtimeDigest(manifest),result:observation.result ?? "NOT_RUN",
      ...(observation.runId && {runId:observation.runId}),
      ...(observation.errors?.length && {issue:result.problem ?? 'Replay failed'})};
    if(flow.version===9 && summary.result==='PASS' && !explicitQuiz && /回合|轮次|\bturns?\b|\brounds?\b/i.test(flow.request)) {
      try {
        const {sampleStrategies,strategyAdvice}=await import('./creation/playtest.mjs');
        const deadline=Math.min(Date.now()+16000,Number(env.GA_DEADLINE_MS||Infinity)-Number(env.GA_RESERVE_MS||0));
        const {previousRoute}=await import('./creation/portfolio.mjs');
        const prior=previousRoute(root,flow.request,env);
        const trial=await sampleStrategies(root,manifest,flow.request,platform,build,deadline,prior);
        if(trial && playableIdentity(root,manifest).digest===build) {
          summary.strategy=trial;
          summary.strategyAdvice=strategyAdvice(trial,flow.lang==='zh-CN');
          const prev=latest?.summary;
          if(prev?.strategy && prev.build!==build && prev.requestHash===summary.requestHash &&
             prev.platform===platform && latest.receipt===sha256(JSON.stringify(prev))) {
            summary.strategyComparison={before:prev.build,after:build,matched:prev.strategy.runs.flatMap(run=>{
              const replay=trial.runs.find(r=>JSON.stringify(r.moves)===JSON.stringify(run.moves));
              return replay?[{moves:run.moves,before:run.end,after:replay.end}]:[];
            })};
          }
        }
      } catch { /* Optional play tests cannot change formal verification. */ }
    }
    if (agency.status==='quiz-only') {
      summary.issue=agency.reason;
      summary.fix=agency.fix;
      agency.scope ??= 'sample';
      summary.needsRevision=quizConflict(flow.request,agency);
    }
    try {
      const adoption=assessSelection(dir,summary);
      if(adoption) summary.adoption=adoption;
    } catch { summary.adoption={status:'unavailable'}; }
    try {
      const {recordAgency}=await import('./feedback/agency-memory.mjs');
      const retention=recordAgency(root,dir,summary,env);
      if (retention) summary.agencyMemory=retention.status;
    } catch { summary.agencyMemory='unavailable'; }
    if(summary.result==='PASS' && flow.version===9 && ['serve','shots','validate','create','next'].includes(stage) &&
       lstatSync(path.join(root,'game/reuse/sources.json'),{throwIfNoEntry:false})?.isFile()) {
      const {compareOpening}=await import('./creation/history.mjs');
      const comparison=await compareOpening(root,env,true);
      if(comparison) summary.openingComparison=comparison.status;
    }
    try { await retainPlayable(root,dir,manifest,summary,env,fingerprints); }
    catch { summary.recovery='unavailable'; }
    const tmp=path.join(dir,randomUUID());
    writeFileSync(tmp,JSON.stringify({key,summary,receipt:sha256(JSON.stringify(summary))}),{flag:'wx',mode:0o600});
    renameSync(tmp,path.join(dir,'latest.json'));
    return summary;
  } catch(error) { return {status:'unavailable',reason:error.message.slice(0,240)}; }
  finally { if(claim) try { unlinkSync(claim); } catch { /* advisory only */ } }
}

// Default author lookup. Explicit reports keep precedence. The reader
// still checks the actual build, source bytes, route and observation.
export function automaticEvidence(project,env=process.env) {
  if (env.GA_LESSONS_DISABLED==='1') return;
  const root=path.resolve(project);
  try {
    const workspace=lessonWorkspace(root,env,{create:false});
    if(workspace===root) return;
    const dir=projectPath(root);
    const manifest=read(root,'ga.json');
    const latest=latestReplay(root,workspace,manifest,playableIdentity(root,manifest).digest);
    const id=latest?.runId;
    if(!/^experience-[a-zA-Z0-9_-]+$/.test(id)) return;
    const run=dir+'/'+id;
    regularFile(workspace,run+'/qa/reuse/observation.json');
    return path.join(workspace,run);
  } catch { return; }
}
