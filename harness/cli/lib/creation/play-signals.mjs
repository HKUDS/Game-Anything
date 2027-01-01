// Signals stay on the author side. A clock tick, animated frame or sound alone
// cannot establish that the player committed a move or understood the goal.
const physical=s=>!!(typeof s==='string'||s?.point||s?.click||s?.selector||s?.key||s?.keys||s?.drag);
const outcome=s=>['playing','lost','won'].includes(s?.outcome)?s.outcome:undefined;
const read=s=>{
  if(!s||s.observed===false||s.stateTruncated||s.stateError)return;
  try{return JSON.parse(s.state)}catch{return}
};
export function actions(steps,states){
  const records=[];
  for(const [i,step] of steps.entries()){
    const a=states[i],b=states[i+1];
    if(!b||!physical(step))continue;
    const before=read(a),after=read(b);
    const advance=['moves','turn','score','level','undoRemaining','budget','clicks'].filter(k=>
      Number.isFinite(before?.[k])&&Number.isFinite(after?.[k])&&before[k]!==after[k]);
    if(outcome(before)&&outcome(after)&&before.outcome!==after.outcome)advance.push('outcome');
    const unchanged=a&&a.observed!==false&&b.observed!==false&&!a.stateTruncated&&!b.stateTruncated&&
      !a.textTruncated&&!b.textTruncated&&!a.stateError&&!b.stateError&&a.text===b.text&&a.state===b.state;
    const accepted=Number.isSafeInteger(before?.moves)&&Number.isSafeInteger(after?.moves)&&after.moves>before.moves;
    records.push({step:i,at:b.at,advance,accepted,unchanged:!!unchanged});
  }
  return records;
}

export function openingSignals(records){
  const before=[];
  for(const row of records){
    if(row.accepted||row.advance.some(k=>k!=='clicks')){
      return {first:row,within30s:Number.isFinite(row.at)?row.at<=30000:null,
        priorInputs:before.length,unchanged:before.filter(a=>a.unchanged).map(a=>a.step)};
    }
    before.push(row);
  }
  return {first:null,within30s:null,priorInputs:before.length,unchanged:before.filter(a=>a.unchanged).map(a=>a.step)};
}

export function playSignals(steps,states,values){
  const records=actions(steps,states);
  const opening=openingSignals(records);
  let lost,retry,recovered;
  const feedback=[];
  for(let i=1;i<values.length;i++){
    const a=values[i-1],b=values[i];
    if(!lost&&outcome(b)==='lost')lost={step:i-1,level:Number.isSafeInteger(b.level)?b.level:undefined};
    if(lost&&!retry&&outcome(a)==='lost'&&outcome(b)==='playing'&&physical(steps[i-1]))
      retry={step:i-1,level:Number.isSafeInteger(b.level)?b.level:undefined,sameLevel:Number.isSafeInteger(lost.level)&&Number.isSafeInteger(b.level)?lost.level===b.level:null};
    const action=records.find(r=>r.step===i-1);
    if(!action)continue;
    if(retry&&i-1>retry.step&&!recovered&&outcome(b)&&b.outcome!=='lost'&&
      (action.accepted||action.advance.some(k=>k!=='clicks'))&&a?.outcome==='playing'&&retry.sameLevel!==false)
      recovered={step:i-1,outcome:b.outcome,level:Number.isSafeInteger(b.level)?b.level:undefined};
    const f=states[i].response;
    if(f&&feedback.length<8)feedback.push({step:i-1,changed:action.advance,...f});
  }
  const recovery=lost&&{lost,retry,recovered};
  return {opening,recovery,...(feedback.length&&{feedback})};
}

export function costsOf(final){
  return Object.fromEntries(['budget','cost','turn','moves','undoRemaining'].filter(k=>Number.isFinite(final?.[k])).map(k=>[k,final[k]]));
}

export function retest(before,after){
  if(!before||!after||before.outcome==='unknown'||after.outcome==='unknown')
    return {status:'incomplete'};
  const costs=Object.fromEntries(Object.keys(before.costs).filter(k=>Object.hasOwn(after.costs,k))
    .map(k=>[k,[before.costs[k],after.costs[k]]]));
  return {status:'observed',outcomes:[before.outcome,after.outcome],levels:[before.progress?.level,after.progress?.level],costs,
    recovery:[before.recovery?.recovered?.step??null,after.recovery?.recovered?.step??null]};
}
