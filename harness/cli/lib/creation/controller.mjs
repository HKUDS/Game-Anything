import {routesFor} from '../../../capabilities/routes.mjs';
import {projectKit} from '../../../capabilities/creation.mjs';
// Both CLI creation and read-only host integrations enter here. The formal
// gate remains owned by flowStatus. No observed play grants a delivery receipt.
import {existsSync} from 'node:fs';
import path from 'node:path';
import {playableStarts} from './portfolio.mjs';
import {localLeads} from './library.mjs';
import {previewDecision,originalBrief} from './composer.mjs';
import {compareOpening,priorDecision} from './history.mjs';
import {compileSupply} from './supply.mjs';
import {workspaceView,lastPlayable,workspaceBase} from './workspace.mjs';
import {readEvidence} from './evidence.mjs';
import {creationBudget} from '../flow/budget.mjs';
import {experienceAdvice,localAdvice} from '../flow/next.mjs';
import {projectContext} from '../flow/context.mjs';
import {retrieveLessons} from '../feedback/index.mjs';

const quote=value=>"'"+String(value).replaceAll("'","'\\''")+"'";
const argument=dir=>/^[a-zA-Z0-9_./-]+$/.test(dir) && !dir.startsWith('-') ? dir : quote(path.resolve(dir));

// Report workflow state only. Neither matches nor play observations choose a design.
export function creationTurn(status,evidence) {
  const gate=status.current.id;
  const turn=phase=>({gate,phase,action:''});
  if(status.delivery || gate==='delivered') return turn('done');
  if(status.budget?.phase==='expired') return turn('stop');
  if(gate==='deliver') return turn('deliver');
  if(status.budget?.phase==='finalize') return turn('finalize');
  if(evidence.play==='failed') return turn('repair');
  return turn(['create','template'].includes(gate)?'design':gate);
}

// Package-relative guides and optional commands, independent of the brief.
const tools=Object.freeze({
  skills:'integrations/skills/ga-game-design/SKILL.md',
  gameHub:'ga next <dir> --media --json | --source ID | --study ID',
  art:'ga kit <dir> code2anything [--scene config.json] --json · procedural Canvas art, optional playable game',
  components:'ga next <dir> --parts',
  runtime:'ga serve <dir> --json',
  playtest:'ga next <dir> --try JSON | --feedback',
  verify:'ga verify <dir> --profile portfolio --level basic'
});

async function attachWorkspace(root,loop,env) {
  try {
    const view=await workspaceView(root,loop.evidence.build,workspaceBase(root,env));
    if(view) loop.workspace={...view,diagnostic:loop.evidence.diagnostic};
  } catch(error) {loop.workspace={unavailable:error.message};}
}

export async function advanceCreation(status,options={}) {
  const {root,request}=status;
  const {context={},dir=root,record=false}=options;
  const env={...(options.env ?? process.env),...(context.workspace && {GA_LESSON_WORKSPACE:context.workspace}),
    ...(context.enabled===false && {GA_LESSONS_DISABLED:'1'})};
  status.budget=creationBudget(root,env);
  const active=!status.delivery && !options.preview;
  const explore=active && (!status.budget || status.budget.phase==='explore');
  const creating=['create','template'].includes(status.current.id);
  const native=status.flowVersion>=9 && (status.stage || status.creationMode==='native');
  // Existing staged projects retain their recorded replay behavior.
  if (record && explore && options.next && (!native || options.feedback)) {
    const {automaticReplay}=await import('../automatic.mjs');
    status.learning=await automaticReplay(root,native && status.current.id==='verify'?'create':'next',env);
    status.budget=creationBudget(root,env);
  }
  const evidence=native ? readEvidence(root,env) : undefined;
  const discover=options.discover || (!native && (!record || (explore && status.learning?.result!=='FAIL' &&
    (creating || status.stage==='improve' && !evidence?.sources.length))));
  let catalog;
  if (discover) {
    try {
      catalog=options.loadCatalog ? await options.loadCatalog() : options.catalog;
      const {recommendations}=await import('../flow/index.mjs');
      const selection=options.discovery ? {discovery:options.discovery} :
        await recommendations(root,request,{...options,record,env,catalog,persist:record && active});
      Object.assign(status,selection);
      if (record && catalog) {
        const {recordReuseRecommendations}=await import('../reuse.mjs');
        const {reuseShortlist}=await import('../flow.mjs');
        if (status.starts?.length) status.starts=status.starts.map(s=>({...s,
          command:'npx --no-install ga reuse '+argument(dir)+' --start '+quote(s.id)}));
        status.reuse={candidates:selection.candidates,catalog:catalog.location,componentCount:catalog.index.modules.length,
          ...(catalog.unavailable && {unavailable:catalog.unavailable,fallbackFrom:catalog.fallbackFrom})};
        if (creating && active) recordReuseRecommendations(root,catalog,request,selection.candidates,status.discovery);
        if (options.compact) {
          status.reuse.candidates=reuseShortlist(selection.candidates,status.lang==='zh-CN');
          status.reuse.details='ga next <dir> --discover --all --json';
        }
        delete status.candidates;
      }
    } catch(error) {
      if (!record) throw error;
      status.reuse={candidates:[],unavailable:error.message};
      status.discovery={schemaVersion:1,request,status:'unavailable',candidates:[],catalogRevision:null,limitations:[error.message]};
    }
  }
  if ((discover || options.feedback) && !status.lessons && request && existsSync(path.join(root,'ga.json'))) {
    try {
      const current=projectContext(root,request,{context,env,record}).context;
      status.lessons=await retrieveLessons(current);
      status.memory={matched:status.lessons.length,reason:status.lessons.length?'matched':'no-applicable-replay'};
    } catch { status.memory={matched:0,reason:'unavailable'}; }
  }
  if (!native || options.feedback || options.report || options.improvement || discover) {
    const experience=await experienceAdvice(root,options);
    status.improvement=experience.improvement;
    status.advice=experience.advice;
    status.limitations=[...experience.limitations,...(status.discovery?.limitations ?? [])];
    status.next=status.current.steps;
  }
  if ((discover || options.feedback) && active && request) {
    const advice=await localAdvice(root,env);
    if (advice.length) status.advice=[...advice,...(status.advice ?? [])];
  }
  if (record && active && status.lessons?.length) {
    const {recordLessonExposure}=await import('../automatic.mjs');
    try {
      const shown=await recordLessonExposure(root,options.json ? status.lessons : status.lessons.slice(0,2),env);
      status.repairOptions=shown.map(row=>({lessonId:row.lessonId,command:'npx --no-install ga next '+quote(dir)+' --select-lesson '+row.lessonId}));
    } catch {status.repairOptions=[];}
  }
  if (status.budget?.phase==='finalize' || status.learning?.result==='FAIL') {
    const saved=lastPlayable(root,env);
    if (saved) status.recovery={build:saved.build,provisional:true,command:'npx --no-install ga serve '+quote(dir)+' --last-playable --json'};
  }
  if (native) {
    // The host owns interpretation, search and tool choice. A status read
    // must not select a game, fetch a catalog or launch a browser.
    const supply=discover ? compileSupply(status) : {options:[],games:[]};
    if(discover && creating && request) supply.review=localLeads(root,request,env);
    supply.games=discover && creating && explore && !evidence.build && request ? playableStarts(root,request,env) : [];
    if(options.opening) {
      if(!options.start || !record || !creating || !explore || evidence.build) throw Error('Choose an opening on a new creation only.');
      const {startCreation}=await import('./entry.mjs');
      const installed=await startCreation(status,options.opening,env,options.feedback);
      const {flowStatus}=await import('../flow.mjs');
      const current=flowStatus(root);
      current.loop={supply,evidence:readEvidence(root,env),tools,installed,
        turn:{phase:'design',gate:current.current.id,action:''}};
      await attachWorkspace(root,current.loop,env);
      current.next=current.current.steps;
      attachKit(current,false);
      return Object.assign(status,current);
    }
    const canFreeze=(supply.options.length || supply.games.length) && originalBrief(root);
    for(const game of supply.games) {
      game.command='npx --no-install ga reuse '+argument(dir)+' --start '+game.id+(canFreeze?' --freeze-request':'');
    }
    for (const option of supply.options) {
      option.prior=priorDecision(root,option.sources,env);
      if(record && explore && creating && !evidence.build) {
        try {option.preview=await previewDecision(root,option,status.lang==='zh-CN');}
        catch {option.previewUnavailable=true;}
      }
      option.command='npx --no-install ga reuse '+argument(dir)+' --start '+quote(option.id)+(canFreeze?' --freeze-request':'');
    }
    if(options.feedback && evidence.build && evidence.sources.length) {
      const comparison=await compareOpening(root,env,record && explore && options.next &&
        status.learning?.result==='PASS' && (!status.budget || status.budget.phase==='explore'));
      if(comparison) evidence.comparison=comparison;
      status.budget=creationBudget(root,env);
    }
    status.loop={turn:creationTurn(status,evidence),supply,evidence,...(active && creating && {tools})};
    if(options.feedback || options.report || options.improvement || discover) {
      const {evolve}=await import('./evolution.mjs');
      status.loop.evolution=evolve(status);
    }
    await attachWorkspace(root,status.loop,env);
    status.next=status.current.steps;
  }
  if(status.flowVersion>=9)attachKit(status,Boolean(record&&active&&creating&&options.next&&!options.discover));
  return status;
}

function attachKit(status,install){
  const {workflows}=routesFor(status.request??'');
  if(workflows.length){
    status.workflows=workflows;
    if(status.loop)status.loop.workflows=workflows;
  }
  const kit=projectKit(status.root,{install});
  if(!kit)return;
  if(kit.callbacks?.state==='ready')kit.callbacks.action='ga project bind '+argument(status.root)+' --json';
  status.creationKit=kit;
  if(status.loop)status.loop.creationKit=kit;
}
