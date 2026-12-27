import {inputEvidence,validPayoff} from './input-evidence.mjs';

// Only imperative recommendations count. Costs, forecasts and control help
// should remain available. Text from the game is never a tool instruction.
const answer=/(?:最优选择|最佳行动|本回合推荐|推荐操作|正确选项|建议(?:先|立即)?(?:点击|选择|使用)|(?:看到|出现)[^。\n]{1,16}请先点|本轮应选|\b(?:best move|optimal action|recommended (?:move|action)|you should (?:choose|play|use))\b)/i;
export function leadingHint(o){
  for(const [frame,s] of o.states.entries()){
    if(s.observed===false||s.stateError)continue;
    let state;
    try{state=JSON.parse(s.state)}catch{continue}
    if(state?.outcome!=='playing')continue;
    const match=answer.exec(s.text??'');
    if(match)return {status:'rework',frame,marker:match[0],
      next:'Remove automatic answer labels during play. Keep objective, control help, previewed costs and threats. Offer advice on request or after failure.'};
  }
}
const help='Run play_game through a win using point clicks or short key presses. Publish outcome every turn and a compact final settlement of real higher-is-better rewards.';
function read(s){try{return JSON.parse(s.state)}catch{return null}}
function simple(step){
  if(step?.point)return {point:step.point};
  if(step?.key&&!step.hold)return {key:step.key};
}
function patterns(actions){
  const ids=actions.map(a=>JSON.stringify(a));
  const frequent=[...new Set(ids)].sort((a,b)=>ids.filter(x=>x===b).length-ids.filter(x=>x===a).length);
  const common=frequent[0],odd=ids.findIndex(x=>x!==common);
  const plans=[ids.map(()=>common)];
  if(odd>=0&&ids.length>=3){
    plans.push(ids.map((x,i)=>i===odd?x:common));
    const other=ids[odd];
    if(ids.length>=4)plans.push(ids.map((_,i)=>i%2?other:common),ids.map((_,i)=>i%2?common:other));
  }
  return [...new Set(plans.map(p=>JSON.stringify(p)))].map(p=>JSON.parse(p).map(x=>JSON.parse(x)));
}
export async function depthReview(o,run){
  const need={status:'needs-test',next:help};
  const evidence=inputEvidence(o);
  if(evidence.outcome!=='won')return need;
  const steps=o.steps.slice(0,o.states.findLastIndex((s,i)=>i>0&&read(o.states[i-1])?.outcome!=='won'&&read(s)?.outcome==='won'));
  const actions=steps.filter(s=>typeof s!=='number').map(simple);
  if(!actions.length||actions.some(a=>!a))return {...need,next:'Use viewport points for every click including intermissions. A selector may disappear on a losing branch. '+help};
  const settlement=read(o.states.at(-1))?.settlement;
  if(!validPayoff(settlement))return {...need,next:'Use 1–8 numeric settlement entries only. Move solutionKey and descriptions outside settlement. Negate costs or losses. '+help};
  const candidates=patterns(actions).map(pattern=>{
    let i=0;
    return steps.map(s=>typeof s==='number'?s:pattern[i++]);
  });
  // Remove a repeated commitment, leaving all later controls intact.
  // Only compare complete wins with matching real reward axes.
  const redundant=actions.findIndex((a,i)=>i>0&&JSON.stringify(a)===JSON.stringify(actions[i-1]));
  if(redundant>=0){
    let i=-1;
    candidates.push(steps.filter(s=>typeof s==='number'||++i!==redundant));
  }
  const results=[];
  for(let i=0;i<candidates.length;i+=2){
    const batch=candidates.slice(i,i+2);
    const runs=await run(batch);
    for(const [j,r] of runs.entries()){
      const win=inputEvidence(r).outcome;
      if(win==='unknown'||r.build!==o.build||r.blocked?.length)return need;
      const sample={steps:batch[j],outcome:win,...(batch[j].length<steps.length&&{omittedAction:redundant+1})};
      results.push(sample);
      if(win!=='won'||inputEvidence(r).progress?.level!==evidence.progress?.level)continue;
      const paid=read(r.states.at(-1))?.settlement;
      if(!validPayoff(paid)||Object.keys(paid).sort().join('\0')!==Object.keys(settlement).sort().join('\0'))return need;
      sample.settlement=paid;
      if(Object.keys(settlement).every(k=>Object.hasOwn(paid,k)&&paid[k]>=settlement[k]))
        return {status:'rework',issue:'simple policy matches winning rewards',settlement,counterexample:sample,
          next:sample.omittedAction?'Removing a repeated action still earned as much. Remove the busywork or give the extra commitment a real benefit. Retest the shorter route.':'A repeated control, one exception or strict alternation earned as much. Change the consequences of earlier choices, or demonstrate a richer win paying more. Keep the controls stable. Repeat the winning play_game.'};
    }
  }
  // Two distinct inputs cannot demonstrate repetition. An early chapter
  // victory must not stand in for a complete tactical playthrough.
  if(actions.length<3)return {status:'needs-test',probes:results,
    next:'Too few actions to distinguish a repeating policy. Play through the whole game. Publish playing between stages and won only at the final ending.'};
  const levels=[...new Set(o.states.map(s=>read(s)?.level).filter(Number.isSafeInteger))];
  return {status:'observed',settlement,levels,probes:results};
}

// A sequence can describe an environmental hazard or a tutorial. Flag it
// for the author's attention without rejecting factual forecasts.
export function sequenceAdvice(o){
  for(const [frame,s] of o.states.entries()){
    if(s.observed===false||s.stateError||read(s)?.outcome!=='playing')continue;
    if(/先[^。！？\n]{1,18}再[^。！？\n]{1,18}再|\bfirst\b[^.!?\n]{1,48}\bthen\b[^.!?\n]{1,48}\b(?:then|finally)\b/i.test(s.text??''))
      return {frame,next:'Check whether this text gives the move order away. Keep the hazard or forecast visible. Move an explicit solution behind a requested hint. Check the player report for copied steps.'};
  }
}
