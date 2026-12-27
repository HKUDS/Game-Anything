import { boundedReplay, replayDeadline } from '../flow/budget.mjs';
import { digest } from './state.mjs';
import { isDeepStrictEqual as equal } from 'node:util';

// No state merging: public snapshots may hide timers and future random draws.
export async function searchRoutes({ replay, endings=[], maxRuns=128, maxDepth=12, proofs=[], root, deadlineMs=Infinity }) {
  if (![maxRuns,maxDepth].every(n=>Number.isSafeInteger(n)&&n>=0)) throw RangeError('Invalid search bound');
  const deadline = Math.min(deadlineMs, replayDeadline(root));
  if (deadline !== Infinity && !Number.isSafeInteger(deadline)) throw RangeError('Invalid search deadline');
  const queue=[[]], reached=[], failures=[], seen=new Set();
  let runs=0, truncated=false, stopReason;
  async function execute(route) {
    if (Date.now() >= deadline) {
      stopReason = 'budget_exhausted';
      return;
    }
    runs++;
    try { return await boundedReplay(signal => replay([...route], { signal }), deadline); }
    catch(e) { if (e.reason === 'budget_exhausted') stopReason = e.reason; failures.push({route,error:e.message}); }
  }
  while(!stopReason && queue.length && runs<maxRuns) {
    const route=queue.shift(), result=await execute(route);
    if (!result) continue;
    if (result.ending != null) {
      if (!seen.has(result.ending) && runs<maxRuns) {
        const repeat=await execute(route);
        if (stopReason) break;
        if (repeat?.ending===result.ending && equal(result.state,repeat.state)) {
          seen.add(result.ending);
          reached.push({route,...result,repeatEvidence:repeat.evidence});
        } else failures.push({route,error:'Unstable replay'});
      } else if (!seen.has(result.ending)) truncated=true;
      continue;
    }
    if (route.length>=maxDepth) { truncated=true; continue; }
    for(const action of result.available ?? []) {
      if(queue.length>=maxRuns-runs) { truncated=true; break; }
      queue.push([...route,action]);
    }
  }
  const unreachable=proofs.filter(p=>p.reason && Array.isArray(p.evidence) && p.evidence.length && p.evidence.every(digest) && !seen.has(p.ending));
  return {runs,maxRuns,maxDepth,...(stopReason && {stopReason}),truncated:!!stopReason||truncated||!!queue.length,reached,failures,unreachable,
    uncovered:endings.filter(e=>!seen.has(e)&&!unreachable.some(p=>p.ending===e))};
}
