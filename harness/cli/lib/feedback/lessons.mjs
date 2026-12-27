import { compareExperience, combinedEvidence, checkVersion } from '../experience/analysis.mjs';
import { sha256 } from '../reuse-files.mjs';
import { changedFiles } from './trajectory.mjs';
import { sameSource } from './contribution.mjs';

const unique = rows => [...new Map(rows.map(row => [JSON.stringify(row),row])).values()];
export function extractExperience(before,after) {
  const comparison = compareExperience(before,after);
  if (!comparison.comparable || !combinedEvidence(before).length || !combinedEvidence(after).length) return [];
  const sources = unique([before,after].flatMap(o => o.resourceCalls.map(({id,revision,kind}) => {
    const receipt = o.sources?.modules?.find(m => m.id === id && m.revision === revision && m.installed);
    return {id,revision,kind,game:receipt?.game,entry:receipt?.entry};
  })));
  const appliesTo = [after.platform,after.scenario,after.engine,after.task].filter(Boolean);
  const files = changedFiles(before,after).map(f => f.path);
  const changes = comparison.changes.filter(c => c.dimension !== 'frame');
  if (!changes.length && after.result === 'FAIL') changes.push({dimension:'route', effect:'unresolved'});
  return changes.map(({dimension,effect}) => {
    const key = JSON.stringify([appliesTo,sources,dimension,files]);
    const observation = [dimension,effect,before.buildDigest,after.buildDigest].join(' ');
    return {schemaVersion:1, id:'lesson-' + sha256(key).slice(0,24), appliesTo, sources, dimension, effect,
      before:before.buildDigest, after:after.buildDigest, files, observation,
      suggestion:effect === 'improved' ? 'Replay the corrected transition on the same device before reusing it.' :
        effect === 'observed' ? 'Check the changed ' + dimension + ' against the intended outcome.' :
        'Recheck the transition at step ' + after.events.length + ' before applying this change.',
      evidence:unique([...combinedEvidence(before),...combinedEvidence(after)]), confidence:'single-case', scope:'local',
      limitations:comparison.limitations, counterexamples:['regressed','unresolved'].includes(effect) ? [observation] : []};
  });
}

export function mergeExperience(rows) {
  const groups = new Map();
  for (const row of rows) {
    checkVersion(row);
    const key = JSON.stringify([row.scope,row.id,row.appliesTo,row.sources,row.expiresAt]);
    const old = groups.get(key);
    if (!old) { groups.set(key,structuredClone(row)); continue; }
    old.evidence = unique([...old.evidence,...row.evidence]);
    old.counterexamples = unique([...old.counterexamples,...row.counterexamples]);
    if (old.effect !== row.effect || old.suggestion !== row.suggestion || row.confidence === 'conflicting') {
      old.confidence = 'conflicting';
      old.counterexamples = unique([...old.counterexamples,row.observation]);
      old.suggestion = 'Conflicting outcomes. Repeat the comparison before reuse.';
    }
  }
  return [...groups.values()];
}

export function retrieveExperience(candidate, feedback = {}) {
  const context = new Set(feedback.context ?? []);
  return mergeExperience((feedback.experiences ?? []).filter(r =>
    (!r.expiresAt || (feedback.asOf && Date.parse(r.expiresAt) > Date.parse(feedback.asOf))) &&
    r.appliesTo?.length && r.appliesTo.every(tag => context.has(tag)) &&
    r.sources?.some(s => sameSource(s,candidate)) && r.evidence?.length
  )).map(r => ({...r, reason:'Exact source revision and ' + r.appliesTo.join(', ')}));
}

import { identityKey } from './contribution.mjs';
import { digest,object } from '../experience/state.mjs';

export function makeLesson(result,context) {
  const positive=Object.values(result.dimensions).includes('improved');
  if((!positive&&!result.regressions.length)||!context.problem?.trim()||!context.fix?.trim()) return;
  const {engine,tags=[],origins=[],counterexamples=[],expiresAt}=context;
  const scope={platform:result.after.platform,caseId:result.after.caseId,tags};
  if(engine) scope.engine=engine;
  if(['blocked-target','unstable-target'].includes(context.kind)) scope.interaction=context.kind;
  const lesson={schemaVersion:2,scope:'local',context:scope,origins,problem:context.problem,fix:context.fix,
    counterexamples:[...counterexamples,...result.regressions],evidence:result.evidence,
    builds:[result.before.buildDigest,result.after.buildDigest],outcome:result.regressions.length?'regressed':'improved',
    expiresAt:expiresAt ?? new Date(Date.now()+90*86400000).toISOString()};
  if(context.transition) lesson.transition=context.transition;
  if(!validLesson(lesson)) throw Object.assign(Error('Invalid lesson'),{code:'INVALID_SOURCE'});
  return lesson;
}
const nonblank=x=>typeof x==='string'&&x.trim();
export function validLesson(l) {
  return l?.schemaVersion===2 && l.scope==='local' && object(l.context) &&
    [l.context.platform,l.context.caseId,l.problem,l.fix].every(nonblank) &&
    ['improved','regressed'].includes(l.outcome) && typeof l.expiresAt==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(l.expiresAt) && Number.isFinite(Date.parse(l.expiresAt)) &&
    [l.context.tags,l.counterexamples].every(a=>Array.isArray(a)&&a.every(nonblank)) &&
    Array.isArray(l.origins)&&l.origins.every(identityKey) &&
    Array.isArray(l.evidence)&&l.evidence.length>0&&l.evidence.every(digest);
}
