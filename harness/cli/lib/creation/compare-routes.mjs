// Use the host's ordinary replay handles. A pair has no extra history store.
import {inputEvidence,validPayoff} from './input-evidence.mjs';
import {comparePlayEvidence} from './play-evidence.mjs';
import {hostInputs,hostWorkspace} from './workspace.mjs';

export function routeTool(play){
  const {entry,device,steps,frame,replay}=play.inputSchema.properties;
  const pair=items=>({type:'array',minItems:2,maxItems:2,items});
  return {name:'compare_routes',annotations:play.annotations,
    description:'Use setups:[A,B] with routes:[X,Y] to test both tactics in both situations (four independent plays, text by default). Otherwise compare two input sequences in fresh isolated pages. Optional prefix runs before both branches. Use play_game step format, e.g. routes:[[{point:[100,200]}],[{point:[400,200]}]]. Bare numbers wait. Supply entry and routes, or repeat the returned replayRequest after editing. Results show observed starting fields, endpoints, elapsed times and errors. Identical observations do not guarantee identical random seeds or hidden state.',
    inputSchema:{type:'object',required:['entry'],properties:{entry,device,frame,prefix:steps,setups:pair(steps),routes:pair(steps),replay:pair(replay)},additionalProperties:false}};
}

function summary(s){
  if(!s||s.observed===false)return null;
  return {ms:s.at,text:s.text?.slice(-480),state:s.state?.slice(-480),
    clipped:!!(s.textTruncated||s.stateTruncated||s.text?.length>480||s.state?.length>480)};
}

// Compare only explicitly declared benefits on the same scale. A larger
// number must be better on every axis. No guessed weights or resource signs.
function benefits(sample,field='payoff'){
  if(!sample||sample.observed===false||sample.stateError||sample.stateTruncated)return;
  try{
    const p=JSON.parse(sample.state)?.[field];
    if(validPayoff(p))return p;
  }catch{}
}
export function compareBenefits([a,b],matched){
  if(!matched||!a?.payoff||!b?.payoff||a.inputEvidence.outcome==='unknown'||
    a.inputEvidence.outcome!==b.inputEvidence.outcome||a.inputEvidence.progress?.level!==b.inputEvidence.progress?.level||
    a.inputEvidence.outcome==='lost')return {pattern:'unverified'};
  const keys=Object.keys(a.payoff);
  if(keys.length!==Object.keys(b.payoff).length||keys.some(k=>!Object.hasOwn(b.payoff,k)))return {pattern:'unverified'};
  const left=keys.filter(k=>a.payoff[k]>b.payoff[k]),right=keys.filter(k=>b.payoff[k]>a.payoff[k]);
  return {left,right,pattern:left.length&&right.length?'tradeoff':left.length?'left-dominates':right.length?'right-dominates':'equal'};
}

function signal(sample){
  if(!sample||sample.observed===false||sample.stateTruncated||sample.textTruncated||sample.stateError)return;
  let value;
  try{value=JSON.parse(sample.state)}catch{/* text-only observation */}
  return {text:sample.text,state:sample.state,controls:sample.controls,level:value?.level,outcome:value?.outcome};
}

function classify(rows,starts,comparable){
  const unclear={pattern:'inconclusive',next:'Check distinct playable setups, state, input effects and comparable starts. Inspect frames before judging strategy.'};
  if(!comparable||starts.some(([a,b])=>!a||!b||JSON.stringify(a)!==JSON.stringify(b)||['won','lost'].includes(a.outcome))||
    JSON.stringify(starts[0][0])===JSON.stringify(starts[1][0]))return unclear;
  const choices=rows.map(({routes},i)=>routes.map(({inputEvidence:e})=>{
    if(e.outcome==='unknown')return null;
    if(e.outcome==='won')return true;
    if(e.outcome==='lost')return false;
    const from=starts[i][0].level,to=e.progress?.level;
    return Number.isSafeInteger(from)&&Number.isSafeInteger(to)?to>from:null;
  }));
  if(choices.flat().includes(null))return unclear;
  const shared=[0,1].filter(i=>choices.every(row=>row[i]));
  if(shared.length)return {pattern:'shared-progress',choices,shared,next:'The same column wins or advances in both setups. Check costs and repeat the old policy before claiming a new decision.'};
  if(choices.every(row=>row.includes(true)))return {pattern:'switched-progress',choices,next:'Different columns win or advance. Verify the cue, tactic identity and tradeoff. A coordinate change alone can produce this pattern.'};
  return {pattern:'missing-progress',choices,next:'At least one setup has no demonstrated progress. Check reachability, missed inputs and route length.'};
}

export async function compareRoutes(ws,input,book,observer,check,originsOut){
  if(input.setups!==undefined){
    const {entry,device,setups,routes,frame=false,...extra}=input;
    if(Object.keys(extra).length||![setups,routes].every(x=>Array.isArray(x)&&x.length===2&&x.every(Array.isArray))||
      setups.some(s=>s.length>32)||routes.some(r=>!r.length)||JSON.stringify(hostInputs(setups[0]))===JSON.stringify(hostInputs(setups[1])))
      throw Error('Use setups:[[],[{point:[100,200]}]], routes:[[{point:[200,300]}],[{point:[400,300]}]]. Four arrays of steps, no prefix or replay. Replace examples with real controls.');
    const pairs=[],origins=[];
    for(const prefix of setups){
      const result=await compareRoutes(ws,{entry,device,frame,prefix,routes},book,observer,undefined,origins);
      pairs.push({row:JSON.parse(result.content[0].text),images:result.content.slice(1)});
    }
    const rows=pairs.map(p=>p.row);
    rows.forEach((row,i)=>row.startLevel=origins[i][0]?.level);
    const matrix=rows.map(row=>row.routes.map(r=>r.inputEvidence.outcome));
    const comparable=rows.every(row=>row.complete&&row.matchingBuildDigest&&row.observedStartDifferences?.length===0)&&
      rows[0].routes[0].build===rows[1].routes[0].build;
    const contrast=classify(rows,origins,comparable);
    const payoffs=rows.map(r=>r.payoff);
    const matchingAxes=JSON.stringify(Object.keys(rows[0].routes[0].payoff??{}).sort())===JSON.stringify(Object.keys(rows[1].routes[0].payoff??{}).sort());
    if(comparable&&matchingAxes&&payoffs[0].pattern===payoffs[1].pattern&&payoffs[0].pattern.endsWith('-dominates'))
      contrast.next+=' One route dominates both on all declared benefits. Test a situation where the other has a real advantage or cut it.';
    const settlements=rows.map(r=>r.settlement);
    for(const s of settlements)if(s.next&&!contrast.next.includes(s.next))contrast.next+=' '+s.next;
    const design=comparable?check?.observe(entry,device,rows[0].routes[0].build,rows.flatMap(row=>row.routes.map(r=>r.inputEvidence)),contrast):undefined;
    const result={matrix,comparable,contrast,payoffs,settlements,design,rows,
      replayRequest:{entry,device,setups,routes,frame},
      costs:rows.map(row=>row.routes.map(r=>r.inputEvidence.costs)),
      note:'Rows are setups, columns are tactics. Outcomes are game claims. Check that the setup reached its intended situation and controls still mean the same thing. Compare visible consequences and explain why the preferred choice changes.'};
    return {content:[{type:'text',text:JSON.stringify(result)},...pairs.flatMap(p=>p.images)]};
  }
  const {entry,device,frame=true,prefix=[],routes,replay,...extra}=input;
  if(typeof entry!=='string'||!entry||typeof frame!=='boolean'||Object.keys(extra).length||
     !Array.isArray(prefix)||Boolean(routes)===Boolean(replay))throw Error('Choose entry and either two routes or two replay handles.');
  const work=hostWorkspace(ws,entry);
  let args,handles=[];
  if(replay){
    if(prefix.length||!Array.isArray(replay)||replay.length!==2)throw Error('Replay the pair without changing its prefix.');
    handles=replay.map(id=>typeof id==='string'&&/^[1-9][0-9]*$/.test(id)?Number(id):id);
    if(handles.some(id=>!(Number.isSafeInteger(id)&&id>0)&&!(typeof id==='string'&&id)))throw Error('Invalid replay handle.');
    args=handles.map(id=>book.resolve({entry,replay:id,device,frame},work));
    if(args[0].device!==args[1].device)throw Error('Use routes for the same device.');
  }else{
    if(!Array.isArray(routes)||routes.length!==2||routes.some(r=>!Array.isArray(r)))throw Error('Supply two arrays of play_game steps.');
    args=routes.map(r=>({entry,device,frame,steps:[...prefix,...r]}));
  }
  const [left,right]=args.map(a=>hostInputs(a.steps));
  let shared=0;
  while(shared<Math.min(left.length,right.length)&&left[shared]===right[shared])shared++;
  if(shared===left.length&&shared===right.length)throw Error('Choose two different routes.');
  const prior=handles.map(id=>book.trace?.(work,id,entry));
  const samples=await observer.pair(ws,args);
  originsOut?.push(samples.map(s=>signal(s.observations.states[prefix.length])));
  const starts=samples.map(s=>s.observations.states[shared]);
  const fields=['text','state','controls','stateSource','stateError','textTruncated','stateTruncated'];
  const observed=starts.every(s=>s&&s.observed!==false);
  const differences=observed?fields.filter(k=>JSON.stringify(starts[0][k])!==JSON.stringify(starts[1][k])):null;
  const rows=samples.map(({observations,image,captures},i)=>{
    const r=book.record(observations,handles[i],work,image,captures);
    const c=handles.length?r.comparison:undefined;
    return {inputEvidence:inputEvidence(r),payoff:benefits(r.states.at(-1)),settlement:benefits(r.states.at(-1),'settlement'),handle:r.sessionId??r.runId,build:r.build,jpeg:r.jpeg,errors:r.errors,
      requested:r.steps.length,completed:Math.max(0,r.states.length-1),start:summary(starts[i]),end:summary(r.states.at(-1)),
      ...(c&&{previous:{build:c.beforeBuild,sameInputs:c.sameInputs,complete:c.completed,
        changedBuild:c.buildChanged,retest:c.retest,endpoint:c.priorAtSplit,errors:c.priorErrors}})};
  });
  const result={replayRequest:{entry,replay:rows.map(r=>r.handle),frame},device:samples[0].observations.device,
    sharedInputs:shared,observedStartDifferences:differences,matchingBuildDigest:rows[0].build===rows[1].build,
    complete:rows.every(r=>!r.errors.length&&r.requested===r.completed&&r.end),routes:rows};
  const matched=result.complete&&result.matchingBuildDigest&&differences?.length===0;
  if(handles.length){
    if(prior.every(Boolean)){
      const {rows:traces,...comparison}=comparePlayEvidence({
        before:{old:prior[0],alternative:prior[1]},
        after:{old:samples[0].observations,alternative:samples[1].observations}
      });
      result.playEvidence=comparison;
    }
    const pair=rows.map(r=>r.previous?.retest);
    const ready=matched&&rows.every(r=>r.previous?.changedBuild&&r.previous?.retest?.status==='observed')&&
      rows[0].previous.build===rows[1].previous.build;
    result.retest={status:ready?'observed':'incomplete',routes:pair,
      next:ready?'Compare the old plan with its alternative at the same milestone. Check target identity, initial resources and paid costs before judging the revision.':'Check both original routes, builds and starting conditions before attributing a change.'};
  }
  result.payoff=compareBenefits(rows,matched);
  const won=rows.every(r=>r.inputEvidence.outcome==='won');
  result.settlement=compareBenefits(rows.map(r=>({...r,payoff:r.settlement})),matched&&won);
  if(result.payoff.pattern==='tradeoff'&&result.settlement.pattern!=='tradeoff')
    result.settlement.next=won?'Resource differences may wash out. Compare visible rewards actually paid by both wins (gameState.settlement), or demonstrate a later choice that changes.':'Finish both routes and verify which benefit changes a later decision or visible reward.';
  if(result.settlement.pattern.endsWith('-dominates'))
    result.settlement.next='One win pays at least as much on every declared reward. Verify risk or opportunity cost before claiming a tradeoff.';
  if(result.payoff.pattern.endsWith('-dominates'))result.payoff.next='One tactic pays more with no declared downside. Find a compensating benefit or remove the inferior option.';
  if(check&&result.matchingBuildDigest)
    result.design=check.observe(entry,result.device,rows[0].build,rows.map(r=>r.inputEvidence));
  if(result.design&&result.settlement.next)result.design.next.unshift(result.settlement.next);
  return {content:[{type:'text',text:JSON.stringify(result)},...samples.flatMap(({image},i)=>image?
    [{type:'text',text:'Route '+(i+1)+' endpoint'},{type:'image',mimeType:'image/jpeg',data:image}]:[])]};
}
