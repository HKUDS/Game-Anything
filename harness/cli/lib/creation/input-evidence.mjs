export function validPayoff(p){
  if(!p||typeof p!=='object'||Array.isArray(p))return false;
  const keys=Object.keys(p);
  return keys.length>0&&keys.length<=8&&keys.every(k=>k.length>0&&k.length<=48&&Number.isFinite(p[k]));
}

// Game-published outcomes are claims. A screenshot or completed input is not a win.
export function inputEvidence({steps=[],states=[],errors=[],blocked=false},stable=true){
  const end=states.at(-1);
  const complete=stable&&!blocked&&!errors.length&&states.length===steps.length+1&&
    states.every(s=>s.observed!==false&&!s.stateError);
  const published=s=>{
    if(!s||s.stateTruncated||s.stateError)return;
    try{return JSON.parse(s.state)}catch{return}
  };
  const outcome=complete?published(end)?.outcome:undefined;
  const unchanged=[],warnings=[];
  steps.forEach((step,i)=>{
    if(typeof step==='number'||step?.wait!==undefined||step?.hover||!step)return;
    const a=states[i],b=states[i+1];
    if(!a||!b||[a,b].some(s=>s.observed===false||s.stateError||s.textTruncated||s.stateTruncated))return;
    if(a.text===b.text&&a.state===b.state)unchanged.push(i);
    const prev=published(a),next=published(b);
    if(Number.isInteger(next?.undoRemaining)&&next.undoRemaining<0)warnings.push({step:i,issue:'negative undo balance'});
    if(next?.action==='undo'&&Number.isInteger(prev?.undoRemaining)&&next.undoRemaining!==prev.undoRemaining-1)
      warnings.push({step:i,issue:'check accepted undo cost'});
    if(next?.action==='move'&&Number.isInteger(prev?.undoRemaining)&&next.undoRemaining<prev.undoRemaining)
      warnings.push({step:i,issue:'ordinary move spent undo credit, check intended rule'});
  });
  const status=['won','lost','playing'].includes(outcome)?outcome:'unknown';
  const final=published(end);
  if(complete&&final?.payoff!==undefined&&!validPayoff(final.payoff))
    warnings.push({issue:'Cannot compare payoff. Publish 1–8 finite numeric benefits with short keys. Store route labels and descriptions outside payoff.'});
  if(status==='playing'&&Number.isSafeInteger(final.clicks)&&Number.isSafeInteger(final.budget)&&final.budget>0&&final.clicks>=final.budget)
    warnings.push({issue:'Click budget exhausted while still playing. Test recovery, reset and terminal rules.'});
  return {outcome:status,progress:routeProgress({steps,states},status),source:'game-published',
    unchanged,warnings,...(!complete?{check:'Incomplete or faulty observation. Fix errors and repeat.'}:
    unchanged.length?{check:'No text or state change at these zero-based inputs. Check stale coordinates, missed targets or canvas-only effects in frames.'}:{})};
}

// A win bounds the required input count from above. Forced moves and retries
// can inflate it. Never infer meaningful decisions or optimality from length.
export function routeProgress({states,steps},outcome){
  if(outcome==='unknown')return;
  let inputs=0,firstWin,initialLevel,level,winLevel;
  const solved=new Map(),repeatedSolutions=[];
  for(const [i,s] of states.entries()){
    const step=steps[i-1];
    if(typeof step==='string'||step&&(step.point||step.key||step.keys||step.drag||step.click||step.selector))inputs++;
    if(s.stateTruncated)continue;
    let value;
    try{value=JSON.parse(s.state)}catch{continue}
    // Some games publish won at each intermission. A later level invalidates
    // that earlier count as evidence of finishing the whole route.
    if(value?.outcome!=='won'||value.level!==winLevel)firstWin=undefined;
    if(value?.outcome==='won'){
      firstWin??=inputs;
      winLevel=value.level;
      const k=value.solutionKey;
      if(typeof k==='string'&&k.trim()&&Number.isSafeInteger(winLevel)){
        if(!solved.has(k))solved.set(k,winLevel);
        const previous=solved.get(k);
        if(previous!==winLevel&&!repeatedSolutions.some(r=>r[0]===previous&&r[1]===winLevel))
          repeatedSolutions.push([previous,winLevel]);
      }
    }
    if(Number.isSafeInteger(value?.level)){
      if(i===0)initialLevel=value.level;
      if(i===states.length-1)level=value.level;
    }
  }
  return {inputs,firstWin,initialLevel,level,repeatedSolutions};
}

// Coverage can include background animation. Correlate it with a changed
// game-declared signal and rule value, never infer causality from timing.
export function partLinks({states,components,errors,blocked,steps},parts){
  if(errors?.length||blocked?.length||steps.length+1!==states.length)return [];
  const read=s=>{
    if(!s||s.observed===false||s.stateError||s.stateTruncated)return;
    try{return JSON.parse(s.state)?.partEffect}catch{return}
  };
  const scalar=x=>Number.isFinite(x)||typeof x==='boolean'||typeof x==='string'&&x.length>0&&x.length<=64;
  return parts.filter(p=>p.status==='called'&&!['three','scene'].includes(p.id)).map(({id})=>{
    const windows=components.filter(c=>c.original&&c.selectedEntry&&c.file.split('/')[0]==='part-'+id)
      .flatMap(c=>c.inputWindows??[]);
    const changes=[];
    for(const {step} of windows){
      const a=read(states[step]),b=read(states[step+1]);
      if([a,b].every(x=>x?.id===id&&scalar(x.signal)&&scalar(x.rule))&&
        a.signal!==b.signal&&a.rule!==b.rule)changes.push({step,signal:[a.signal,b.signal],rule:[a.rule,b.rule]});
    }
    return {id,windows:windows.length,changes:changes.slice(0,3),source:'coverage + game claims, causality untested'};
  });
}
