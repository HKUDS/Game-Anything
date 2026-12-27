import {validPayoff,inputEvidence} from './input-evidence.mjs';

const matrixHelp='Run compare_routes on game/index.html with setups:[[],[{point:[100,100]}]], routes:[[{point:[210,310]}],[{point:[420,310]}]]. Replace each array with actual steps. Test the SAME two tactics from two different playable starts. Publish numeric level, outcome and higher-is-better payoff (settlement for paid endings).';
const partHelp='Expose the installed interactive instance as window.__GA__.parts[id] before play. Call its input method on a real action and use the resulting value in rules. Run play_game with that action. The host repeats it with input muted and compares outcome, level, payoff and settlement.';
const directions=['left-dominates','right-dominates'];
export function matrixReview(result,levels){
  const {contrast,rows,comparable}=result;
  if(!comparable||contrast?.pattern==='inconclusive'||!rows)return {status:'needs-test',next:matrixHelp};
  const starts=rows.map(r=>r.startLevel);
  if(levels&&(!starts.every(Number.isSafeInteger)||starts[0]===starts[1]))
    return {status:'needs-test',next:'Reach two different numbered levels at the split. '+matrixHelp};
  const wins=rows.map(row=>row.routes.map(r=>r.inputEvidence.outcome));
  if(rows.some(row=>row.routes.some(r=>r.inputEvidence.progress?.repeatedSolutions?.length)))
    return {status:'rework',issue:'shared solution',next:'A winning solution key repeats across levels. Change what must be done, then repeat both tactics.'};
  const preferred=rows.map((row,i)=>{
    const progress=contrast.choices?.[i];
    if(progress&&progress[0]!==progress[1])return progress.indexOf(true);
    if(wins[i].includes('lost'))return -1;
    const paid=row.settlement.pattern!=='unverified';
    return directions.indexOf((paid?row.settlement:row.payoff).pattern);
  });
  const proof={starts,wins,preferred};
  if(preferred.every(i=>i>=0)&&preferred[0]!==preferred[1]){
    if(!contrast.choices?.every(row=>row[0]!==row[1])){
      const axes=rows.map(r=>Object.keys(r.routes[0][r.settlement.pattern==='unverified'?'payoff':'settlement']??{}).sort());
      if(JSON.stringify(axes[0])!==JSON.stringify(axes[1]))return {...proof,status:'needs-test',next:'Use consistent reward axes in both situations. '+matrixHelp};
    }
    return {...proof,status:'observed'};
  }
  if(preferred[0]!==-1&&preferred[0]===preferred[1])
    return {...proof,status:'rework',issue:'dominated tactic',next:'The same tactic advances or pays more in both situations. Change a cost, risk or reward so the other tactic has a real advantage in one. Repeat the matrix.'};
  if(levels&&contrast.shared?.length)
    return {...proof,status:'rework',issue:'shared solution',next:'One route still clears both levels without a demonstrated shift in advantage. Change the constraint, then test the old policy again. Different button positions do not count.'};
  return {...proof,status:'needs-test',next:'No clear reversal yet. Compare a decisive milestone where a different tactic advances or earns more in each situation. '+matrixHelp};
}

function values(o){
  if(inputEvidence(o).outcome==='unknown'||o.blocked?.length)return;
  const series=[];
  for(const s of o.states){
    if(s.stateTruncated)return;
    let v;
    try{v=JSON.parse(s.state)}catch{return}
    if(!['playing','won','lost'].includes(v?.outcome))return;
    const row={outcome:v.outcome};
    if(Number.isSafeInteger(v.level))row.level=v.level;
    for(const k of ['payoff','settlement'])if(validPayoff(v[k]))row[k]=Object.entries(v[k]).sort(([a],[b])=>a.localeCompare(b));
    series.push(JSON.stringify(row));
  }
  return series;
}
export function partReview(normal,repeat,muted,id,hits){
  const [a,b,c]=[normal,repeat,muted].map(values);
  const unknown=reason=>({id,status:'needs-test',next:reason+' '+partHelp});
  for(const [label,o] of [['Normal',normal],['Repeated',repeat],['Muted',muted]]){
    if(o.errors?.length)return unknown(label+' replay error: '+String(o.errors[0]).slice(0,180)+
      (label==='Muted'?' The muted input returns undefined. Read the instance state after input, keeping the prior signal on a no-op.':''));
  }
  if(!Number.isSafeInteger(hits)||hits<1)return unknown('No registered input calls intercepted.');
  if(!a||!b||!c)return unknown('Incomplete route. Publish outcome on every frame. Keep gameState small enough to avoid clipping.');
  if(normal.build!==repeat.build||normal.build!==muted.build)return unknown('Loaded file digests differ. Use the same dependencies for each run.');
  if(a.length!==c.length||JSON.stringify(a)!==JSON.stringify(b)||a[0]!==c[0])
    return unknown('Normal controls or starting states differ. Check timing, random seeds and animation locks.');
  const step=a.findIndex((v,i)=>v!==c[i])-1;
  if(step<0)return {id,hits,status:'rework',issue:'no rule effect on tested route',
    next:'Muting part input left every published benefit and milestone unchanged. Use a real module output to change a choice or reward, or demonstrate a different affected route. '+partHelp};
  return {id,hits,status:'observed',step,normal:JSON.parse(a[step+1]),muted:JSON.parse(c[step+1])};
}

// Private to one author connection. Never carry a pass across file edits.
export function designReview(design,version,required=[]){
  let revision,proof={};
  function review(update={}){
    const focus=new Set([...required,...design.goals().focus]);
    const depth=focus.has('depth');
    const matrix=depth||focus.has('strategy')||focus.has('levels'),asset=focus.has('assets');
    if(!matrix&&!asset)return;
    const current=version('game/index.html');
    if(!current||current!==revision){revision=current;proof={};}
    if(current&&update.version===current){
      if(update.matrix){
        proof.matrix=update.matrix;
        proof.shortcut??=update.matrix.repeatControls?.find(r=>r.outcome==='won');
      }
      if(update.part)proof.asset=update.part;
      if(update.hint)proof.hint=update.hint;
      if(update.sequence)proof.sequence=update.sequence;
      if(update.depth&&(update.depth.status!=='needs-test'||!proof.depth))proof.depth=update.depth;
      if(update.play)proof.play=update.play;
      if(update.repeated)proof.repeated=true;
    }
    const checks={};
    if(matrix)checks.matrix=proof.matrix?matrixReview(proof.matrix,focus.has('levels')):{status:'needs-test',unmeasured:true,next:matrixHelp};
    if(proof.shortcut&&focus.has('levels'))checks.shortcut={status:'rework',...proof.shortcut,
      next:'Repeated input won across levels. Change the rule so the player must adapt. Replay the same action after editing and repeat both tactics.'};
    if(depth){
      checks.depth=proof.depth??{status:'needs-test',next:'Run play_game to a win with point clicks or short keys, compact outcome and final settlement. Beat repeated actions, a single exception and strict alternation. Show costs without recommending moves.'};
      if(focus.has('levels')&&checks.depth.status==='observed'&&checks.matrix.status==='observed'){
        const missing=checks.matrix.starts.filter(n=>!checks.depth.levels.includes(n));
        if(missing.length)checks.depth={status:'needs-test',missing,visited:checks.depth.levels,
          next:'The winning play did not visit both compared levels. Verify that navigation actually worked, use the same entry and finish the full run. A chapter win does not prove the ending.'};
      }
      if(proof.hint)checks.guidance=proof.hint;
    }
    if(asset)checks.asset=proof.asset??{status:'needs-test',next:partHelp};
    if(proof.repeated&&focus.has('levels'))checks.solution={status:'rework',next:'The same published solution clears multiple levels. Edit the rule that made it reusable and rerun the old route.'};
    checks.play=proof.play??{status:'needs-test',next:'Run play_game with a real working input on this revision before inviting a guest.'};
    const pending=Object.values(checks).filter(c=>c.status!=='observed');
    return {status:pending.some(c=>c.status==='rework')?'rework':pending.length?'needs-test':'ready',
      checks,...(depth&&proof.sequence&&{sequenceAdvice:proof.sequence}),next:pending.map(c=>c.next),note:'Guest invitation waits for current evidence. Results cover these inputs and published values only.'};
  }
  return review;
}

// Try the first physical choice of each tactic on a new page. Bound this
// adversarial check to short games. A negative result is never a proof of depth.
export async function repeatControls(observer,ws,{entry,routes}){
  const candidates=routes.map(r=>r.find(s=>s?.point||s?.key&&!s.hold)).filter(Boolean);
  if(!candidates.length)return [];
  const choices=[...new Map(candidates.map(s=>{
    const action=s.point?{point:s.point}:{key:s.key};
    return [JSON.stringify(action),action];
  })).values()];
  const runs=await observer.pair(ws,choices.map(action=>({entry,steps:Array(12).fill(action)})));
  return runs.map(({observations:o},i)=>{
    const levels=new Set();
    for(const [n,s] of o.states.entries()){
      if(s.observed===false||s.stateError||s.stateTruncated||o.errors.length||o.blocked?.length)break;
      let v;
      try{v=JSON.parse(s.state)}catch{break}
      if(!Number.isSafeInteger(v?.level)||!['playing','won'].includes(v.outcome))break;
      if(v.outcome==='playing')levels.add(v.level);
      else{
        if(levels.size>1)return {action:choices[i],steps:n,levels:[...levels],outcome:'won'};
        break;
      }
    }
    return {action:choices[i],outcome:'not demonstrated'};
  });
}

// Keep both author-supplied starts. Isolate the marginal value of one
// preparatory input instead of asking the author to guess another long path.
// This suggestion earns no evidence until submitted as an ordinary matrix.
export function isolateChoice(args,check){
  if(check?.status!=='needs-test'||new Set(check.starts).size!==2)return;
  const [a,b]=args.routes.map(route=>route.find(s=>s?.point||s?.key&&!s.hold));
  if(!a||!b||JSON.stringify(a)===JSON.stringify(b))return;
  const routes=[[b],[a,b]];
  if(JSON.stringify(routes)===JSON.stringify(args.routes))return;
  return {request:{entry:args.entry,setups:args.setups,routes,frame:false},
    note:'If the first input prepares the second, compare the same action alone vs prepared. Verify that both inputs hit their intended controls in both situations. Repeat complete routes to check the ending.'};
}
