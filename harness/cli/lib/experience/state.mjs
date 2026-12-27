import { isDeepStrictEqual as equal } from 'node:util';
import { sha256 } from '../reuse-files.mjs';

export const digest = x => typeof x === 'string' && /^(sha256:)?[a-f0-9]{64}$/.test(x);
export const unavailable = (reason,code='NOT_COMPARABLE') => ({unavailable:true,code,reason});
export const actions = trace => trace.steps.map(s=>s.action);
export const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = a => Array.isArray(a) && a.every(s=>typeof s === 'string' && s.length);
export function valid(t) {
  const r = t?.run;
  return t?.schemaVersion === 2 && digest(r?.buildDigest) && strings([r.caseId,r.platform]) &&
    object(r.initial) && t.evidence?.length && Array.isArray(t.evidence) && t.evidence.every(digest) &&
    strings(t.errors) && Array.isArray(t.steps) && t.steps.every(s=>strings([s?.action]) &&
      object(s.before) && object(s.after) && [s.available,s.visible,s.calls].every(strings));
}
// Historical observations must still agree on the full runtime digest.
export function sameRuntime(a,b,revision) {
  const full=x=>x.runtimeDigest ?? x.runtime;
  if(revision && [a,b].every(x=>digest(full(x)) && digest(x.comparisonRuntimeDigest)))
    return a.comparisonRuntimeDigest===b.comparisonRuntimeDigest;
  return full(a)===full(b);
}
export function comparable(a,b,sameBuild=true) {
  return valid(a) && valid(b) && a.run.platform !== 'unknown' && sameRuntime(a.run,b.run,!sameBuild) &&
    (Object.entries(a.run.initial).some(([k,v])=>k!=='viewport' && v!=null) ||
      (!sameBuild && digest(a.routeDigest) && a.routeDigest===b.routeDigest && a.run.initial.viewport)) &&
    ['caseId','platform','initial','seed','engine','viewport','stochastic',...(sameBuild?['buildDigest']:[])].every(k=>equal(a.run[k],b.run[k])) &&
    (!a.run.stochastic && !b.run.stochastic || a.run.initial.seed != null);
}
export function traceOf(o) {
  if (o?.schemaVersion === 2) return valid(o) ? o : unavailable('Incomplete trace or evidence');
  if (o?.schemaVersion !== 1) return unavailable('Expected R1 observation or R2 trace');
  const {route, ...initial} = o.initial ?? {};
  if (route?.seed != null) initial.seed = route.seed;
  const run = {buildDigest:o.buildDigest,caseId:o.scenario,platform:o.platform,initial,
    engine:o.engine,runtimeDigest:o.runtimeDigest,comparisonRuntimeDigest:o.comparisonRuntimeDigest};
  let previous = o.opening ?? initial;
  const steps = [];
  for (const sample of o.stateChanges ?? []) {
    if (!sample.phase?.startsWith('step-') && sample.phase !== 'failure') continue;
    const i = steps.length, event = o.events?.[i] ?? route?.steps?.[i];
    const action = event?.click ?? event?.key ?? event?.id ??
      (event && JSON.stringify(route?.events?.[i] ?? event));
    if (!action) continue;
    const snapshot = s=>object(s.state)?s.state:{};
    steps.push({action,before:snapshot(previous),after:snapshot(sample),available:previous.available ?? previous.controls ?? [],
      nextAvailable:sample.available,visibleBefore:previous.visible,visible:sample.visible?[sample.visible]:[],
      intervals:sample.intervals,calls:(o.resourceCalls ?? []).filter(c=>c.step===i).map(c=>c.id),settlements:sample.settlements,
      controls:previous.actions,expected:event.expect,frame:o.frames?.find(f=>f.phase===sample.phase)});
    previous=sample;
  }
  const final=o.stateChanges?.at(-1), last=steps.at(-1);
  if(last?.after.busy===true && final?.phase==='after' && final.state?.busy===false) {
    last.immediate=last.after;
    last.after=final.state;
    last.nextAvailable=final.available;
    last.visible=final.visible?[final.visible]:[];
    last.settledFrame=o.frames?.at(-1);
  }
  const evidence = [...(o.evidence ?? []),...(o.frames ?? [])].map(e=>e?.sha256);
  if(!evidence.every(digest)) return unavailable('Malformed evidence digest');
  // A legacy excerpt may have no receipt. Bind its bytes only, never claim a screenshot.
  const t = {schemaVersion:2,run,steps,routeDigest:route && sha256(JSON.stringify(route)),errors:o.errors,result:o.result,silentByDesign:o.audioDesign==='silent',audio:o.audio,frames:o.frames,
    evidence:evidence.length?evidence:[sha256(JSON.stringify(o))],limitations:[...(o.limitations ?? []),
      ...(!evidence.length?['Observation bytes only']:[]),...(!steps.length?['No sampled actions']:[])]};
  return valid(t)?t:unavailable('Malformed observation');
}
