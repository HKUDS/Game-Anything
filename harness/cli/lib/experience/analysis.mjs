import { isDeepStrictEqual as equal } from 'node:util';
import { repeatedChoiceOrder } from '../../../core/input-failure.mjs';

export function evidenceOf(o) {
  return [...(o.evidence ?? []), ...(o.frames ?? [])].map(({path, sha256}) => ({path, sha256}));
}

// Combined records resolve against the parent of the individual run roots.
export function combinedEvidence(o) {
  if (!o.runId) return evidenceOf(o);
  if (!/^experience-[a-zA-Z0-9_-]+$/.test(o.runId)) throw new Error('Unsafe run identifier');
  return evidenceOf(o).map(e => ({...e,path:o.runId + '/' + e.path}));
}

export function checkVersion(o) {
  if (o?.schemaVersion != null && o.schemaVersion !== 1) throw new Error('Unsupported schema version');
}

const outcome = o => o.stateChanges?.at(-1)?.state;
const actions = o => o.initial?.route?.events ?? o.initial?.route?.steps?.map(({click,key}) => ({click,key}));
const measured = o => ['FAIL','PASS'].includes(o.result);
export function compareExperience(before, after, mode = 'revision') {
  const limitations = [], changes = [];
  for (const o of [before, after]) {
    checkVersion(o);
    if ((!measured(o) && !(mode === 'idle' && o.idle)) || !actions(o)?.length || !o.platform || o.platform === 'unknown') limitations.push('Incomplete route or device');
  }
  if(!sameRuntime(before,after,mode==='revision')) limitations.push('Different runtimeDigest');
  for (const key of ['platform','game']) {
    if (before[key] !== after[key]) limitations.push('Different ' + key);
  }
  const a = before.initial ?? {}, b = after.initial ?? {};
  if (!equal(a.viewport,b.viewport) || !equal(a.state,b.state) || a.route?.seed !== b.route?.seed)
    limitations.push('Different starting conditions');
  if (before.engine !== after.engine || before.task !== after.task) limitations.push('Different engine or task');
  if (mode === 'revision') {
    if (before.scenario !== after.scenario || !equal(a.route,b.route)) limitations.push('Different scenario or actions');
  } else {
    if (!['idle','decision','strategy'].includes(mode) || before.buildDigest !== after.buildDigest ||
        (a.state == null && a.route?.seed == null)) limitations.push('Uncontrolled experiment');
    if (mode === 'idle' && (!after.idle || after.events.length || before.idle || !equal(a.route,b.route))) limitations.push('Missing idle control');
    if (mode === 'strategy' && equal(actions(before),actions(after))) limitations.push('Same actions');
    if (mode === 'decision' && (actions(before)?.length !== actions(after)?.length ||
      actions(before)?.filter((v,i) => !equal(v,actions(after)?.[i])).length !== 1)) limitations.push('Expected one changed action');
  }
  if (limitations.length) return { comparable:false, changes, limitations:[...new Set(limitations)] };
  if (mode === 'revision' && before.result !== after.result) changes.push({ dimension:'route', effect:after.result === 'PASS' ? 'improved' : 'regressed' });
  for (const [dimension, read] of [['state',outcome], ['actions',o => o.stateChanges?.at(-1)?.controls],
    ['visible',o => o.stateChanges?.at(-1)?.visible], ['frame',o => o.frames?.at(-1)?.sha256]]) {
    if (read(before) != null && read(after) != null && !equal(read(before), read(after))) changes.push({dimension,effect:'observed'});
  }
  if (mode === 'idle') limitations.push('Passive progress can be intentional. Review idle or demo design.');
  if (a.state == null && a.route?.seed == null) limitations.push('Initial state and seed unverified');
  limitations.push('Frame differences alone do not establish readability or benefit');
  return { comparable:true, changes, limitations };
}

export function audioActivity(sample, design) {
  if (sample?.peak > 0) return 'signal';
  if (sample?.calls?.some(c => c.failed)) return 'failed';
  if (sample?.calls?.some(c => c.muted)) return 'muted';
  if (design === 'silent') return 'designed-silence';
  if (sample?.peak === 0) return 'sampled-silence';
  return sample?.calls?.length ? 'called' : 'unknown';
}

export function experienceSummary(o, replays = [o]) {
  checkVersion(o);
  const issues = new Map(), highlights = [], limitations = [...(o.limitations ?? [])];
  const add = (key, summary, step) => {
    if (!issues.has(key)) issues.set(key, { summary: o.platform + ' / ' + o.scenario + ' / step ' + step + ' · ' + summary,
      buildDigest:o.buildDigest, evidence:evidenceOf(o).slice(0,1).concat((o.frames ?? []).filter(f => f.step === step || f.phase === 'failure').slice(-1)), limitations });
  };
  for (const error of o.errors ?? []) add(/viewport|clip|intercepts|occlud/i.test(error) ? 'visibility' : 'route', error, o.events.length);
  if (o.result === 'FAIL' && !issues.size) add('route','Review the first incomplete transition',o.events.length);
  if (o.result === 'PASS') highlights.push('Preserve the verified transitions on ' + o.scenario);
  for (const s of o.stateChanges ?? []) {
    if (s.occluded?.length) add('visibility','Check overlap on ' + s.occluded.join(', '),s.step);
  }
  const audio = (o.audio ?? []).map(s => ({step:s.step, activity:audioActivity(s,o.audioDesign)}));
  for (const s of audio) if (s.activity === 'failed') add('audio','Check rejected audio trigger',s.step);
  if (!audio.length || audio.every(s => s.activity === 'unknown')) limitations.push('Audio output unknown');
  const runs = replays.filter(r => r.buildDigest === o.buildDigest && r.platform === o.platform && r.scenario === o.scenario);
  const hits = runs.map(r => repeatedChoiceOrder(r.events)).filter(groups => groups.length);
  if (hits.length) add('shortcut',hits.length + '/' + runs.length + ' repeated positions. Test blind choices before drawing conclusions',0);
  return { issues:[...issues.values()].slice(0,3), highlights, limitations, audio, shortcut:{hits,total:runs.length},
    timing:(o.stateChanges ?? []).map(s => ({step:s.step, sampledAtMs:s.at, inputs:s.inputs,
      confirmationWaitMs:o.events[s.step]?.confirmedAtMs != null ?
        o.events[s.step].confirmedAtMs - o.events[s.step].dispatchedAtMs : null,
      feedbackSampleMs:s.inputs?.length ? s.at - s.inputs[0].at : null})) };
}

export function recommendImprovements(o) {
  const { issues, highlights, limitations } = experienceSummary(o);
  return [...issues, ...highlights.map(summary => ({summary, evidence:evidenceOf(o).slice(-1), limitations}))].slice(0,3);
}

import { traceOf,sameRuntime,actions as routeActions } from './state.mjs';
import { visibilityGaps } from './visibility.mjs';
import { visualStatus } from './visual.mjs';
import { audioReport } from './audio.mjs';

export function analyzeGameplay(observation) {
  const trace=traceOf(observation);
  if(trace.unavailable) return trace;
  const issues=[], seen=new Set();
  function add(priority,step,problem,fix,expected) {
    if(seen.has(problem)) return;
    seen.add(problem);
    issues.push({problem,fix,priority,step,expected:expected||'Complete input without errors',
      actions:routeActions(trace).slice(0,step+1),evidence:trace.evidence});
  }
  if(trace.result==='FAIL' && !trace.errors.length) add(0,trace.steps.length-1,'Incomplete route','Inspect the last input',trace.steps.at(-1)?.expected);
  for(const error of trace.errors) add(0,trace.steps.length-1,error,
    /outside (?:of )?(?:the |a locked )?viewport|content clipped/i.test(error) ? 'Fit the result inside the viewport' :
    /intercepts pointer events/i.test(error) ? 'Remove the overlay blocking the target' :
    /visible partial match|expected exact visible text|missing .*visible/i.test(error) ?
      'Check the state transition and exact result text after this input' : 'Resolve the first failing input and replay',
    trace.steps.at(-1)?.expected);
  for(const frame of trace.frames ?? []) {
    const status=visualStatus(frame);
    if(['render-error','clipped','possibly-blank'].includes(status)) add(1,frame.step,status,'Inspect the captured frame and viewport','Visible unobstructed result');
  }
  trace.steps.forEach((step,i)=>{
    for(const control of step.controls?.controls ?? []) if(control.status==='occluded' &&
      [control.id,control.label].includes(step.action)) add(1,i,'Blocked input '+step.action,'Move the overlay away from the control','Reachable control');
    for(const [problem,fix] of visibilityGaps(step)) {
      if(problem==='Missing result text' && issues.some(issue=>issue.step===i &&
        /expected exact visible text|missing .*visible/i.test(issue.problem))) continue;
      add(2,i,problem,fix,step.expected || step.costText || 'Visible state change');
    }
  });
  const audio=audioReport(trace.audio,trace.silentByDesign);
  for(const row of audio) if(row.failed && !row.silentByDesign) add(3,row.step,'Audio trigger failed','Check audio activation on input','Successful start');
  return {trace,issues:issues.sort((a,b)=>a.priority-b.priority),audio,
    completed:trace.steps.filter(s=>s.expected && s.visible.some(v=>v.includes(s.expected))).map(s=>s.action)};
}
