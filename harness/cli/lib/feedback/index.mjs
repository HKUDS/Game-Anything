import { safeRelative } from '../reuse-files.mjs';
import { sameSource } from './contribution.mjs';
import { retrieveExperience } from './lessons.mjs';
import { checkVersion } from '../experience/analysis.mjs';
export * from './contribution.mjs';
export * from './lessons.mjs';

function assess(candidate, feedback) {
  const builds = new Map();
  for (const c of feedback.contributions ?? []) {
    checkVersion(c);
    if (!sameSource(candidate,{...c,id:c.resourceId}) || c.executed !== true || c.inherited || c.vendorOnly ||
        c.samePlayableFiles || !['disabled','replaced','hidden','muted'].includes(c.intervention) ||
        !/^sha256:[0-9a-f]{64}$/.test(c.controlBuild) || !Array.isArray(c.evidence) || !c.evidence.length ||
        !c.evidence.every(e => safeRelative(e?.path) && /^[a-f0-9]{64}$/.test(e.sha256)) ||
        !/^sha256:[0-9a-f]{64}$/.test(c.derivativeBuild)) continue;
    const effects = builds.get(c.derivativeBuild) ?? new Set();
    for (const key of ['visual','audio','mechanics','interaction','efficiency']) {
      const value = c.dimensions?.[key];
      if (value === 'improved' || value === 'regressed') effects.add(value);
    }
    builds.set(c.derivativeBuild,effects);
  }
  const votes = [...builds].map(([build,set]) => ({build,effects:[...set].sort()}));
  const score = votes.reduce((n,{effects}) => n + (effects.length === 1 ? effects[0] === 'improved' ? 1 : -1 : 0),0);
  const uses = (feedback.uses ?? []).filter(u => sameSource(candidate,u));
  return {score,votes, experiences:retrieveExperience(candidate,feedback),
    adopted:[...new Set(uses.filter(u => u.selected && !u.inherited).map(u => u.derivative?.buildDigest).filter(Boolean))]};
}

// Reorder only equally relevant peers. Preserve one slot for an untested
// alternative and never let a generic popularity signal override a match.
export function rankWithFeedback(candidates, feedback = {}) {
  checkVersion(feedback);
  if (feedback.version != null && feedback.version !== 1) throw new Error('Unsupported feedback version');
  const output = structuredClone(candidates);
  const assessments = new Map();
  if (![feedback.uses,feedback.contributions,feedback.experiences].some(rows => rows?.length)) return output;
  const groups = new Map();
  for (const [i,c] of output.entries()) {
    if (!c.matched?.length || c.compatibility === 'incompatible') continue;
    const key = JSON.stringify([c.compatibility,[...c.matched].sort(),c.score]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(i);
    const detail = assess(c,feedback);
    assessments.set(c,detail);
    if (detail.votes.length || detail.experiences.length || detail.adopted.length) c.feedback = detail;
  }
  for (const indices of groups.values()) {
    const peers = indices.map(i => output[i]);
    const fresh = peers.find(c => !assessments.get(c).votes.length && !assessments.get(c).adopted.length);
    peers.sort((a,b) => assessments.get(b).score - assessments.get(a).score);
    if (fresh && peers.some(c => assessments.get(c).score > 0) && peers.indexOf(fresh) > 1) {
      peers.splice(peers.indexOf(fresh),1);
      peers.splice(1,0,fresh);
      fresh.exploration = 'Untested peer with the same matches';
    }
    indices.forEach((i,j) => { output[i] = peers[j]; });
  }
  return output;
}

export function compareRecommendations(request,candidates,feedback) {
  const baseline = rankWithFeedback(candidates);
  const restored = rankWithFeedback(candidates,feedback);
  return {request,baseline,restored,changes:baseline.map((c,from) => {
    const to = restored.findIndex(r => sameSource(c,r));
    return {id:c.id,from,to,feedback:restored[to]?.feedback, exploration:restored[to]?.exploration};
  })};
}
export * from './trajectory.mjs';

import { analyzeGameplay } from '../experience/analysis.mjs';
import { compareBuilds } from '../experience/improvement.mjs';
import { saveLesson } from './local.mjs';
import { makeLesson } from './lessons.mjs';
export { evaluateInheritance } from './innovation.mjs';
export { retrieveLessons } from './retrieval.mjs';

export async function recordImprovement(before,after) {
  const result=compareBuilds(before,after);
  const context=after?.context;
  if(result.unavailable||!context?.workspace||context.enabled===false) return result;
  const problem=context.problem ?? analyzeGameplay(result.regressions.length?after:before).issues[0]?.problem;
  const lesson=makeLesson(result,{...context,problem,fix:context.fix ?? after.change});
  if(lesson) result.lesson=await saveLesson(context.workspace,lesson);
  return result;
}
