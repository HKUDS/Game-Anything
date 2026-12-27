import { comparable,valid,actions } from './state.mjs';
import { decision } from './decision.mjs';

export async function runStrategies({play,seed,score,alternative,randomSeed=1}) {
  let x=randomSeed>>>0;
  const policies={idle:()=>null,fixed:a=>a[0],
    random:a=>a[Math.floor(((x=(Math.imul(x,1664525)+1013904223)>>>0)/2**32)*a.length)],
    greedy:(a,s)=>a.reduce((best,v)=>score(v,s)>score(best,s)?v:best),alternative};
  const runs=[];
  for(const [strategy,choose] of Object.entries(policies)) {
    try { runs.push({...await play({seed,choose,strategy}),strategy,randomSeed}); }
    catch(e) { runs.push({strategy,seed,randomSeed,failure:e.message}); }
  }
  return {runs,...compareStrategies(runs)};
}
export function compareStrategies(runs=[]) {
  const differences=[], diagnostics=[], trials=[];
  const base=runs.find(valid);
  for(const [index,t] of runs.entries()) {
    const ok=comparable(base,t)&&!t.errors.length&&(t.steps.length||t.idleMs>0);
    if(!ok) diagnostics.push({index,reason:t?.failure||t?.errors?.join(', ')||'Uncontrolled or unplayed'});
    else {
      trials.push({index,strategy:t.strategy,route:actions(t),outcome:t.steps.at(-1)?.after ?? t.idleState,
        seed:t.run.initial.seed,evidence:t.evidence,won:t.won});
      for(const j of trials.slice(0,-1)) {
        const d=decision(runs[j.index],t);
        if(d) differences.push({pair:[j.index,index],...d});
      }
    }
  }
  if(!differences.some(d=>d.consequences.length)) diagnostics.push('No isolated decision effect established');
  if(trials.some(t=>['fixed','idle'].includes(t.strategy)&&t.won===true)) diagnostics.push('Possible blind shortcut on observed seed');
  const comparisons=trials.slice(1).map(t=>({pair:[trials[0].index,t.index],
    routes:[trials[0].route,t.route],outcomes:[trials[0].outcome,t.outcome]}));
  return {differences,diagnostics,trials,comparisons,total:runs.length,controlled:trials.length};
}
