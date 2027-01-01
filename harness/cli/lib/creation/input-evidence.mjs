import {playSignals,costsOf} from './play-signals.mjs';

export function validPayoff(p){
  if(!p||typeof p!=='object'||Array.isArray(p))return false;
  const keys=Object.keys(p);
  return keys.length>0&&keys.length<=8&&keys.every(k=>k.length>0&&k.length<=48&&Number.isFinite(p[k]));
}

// Game-published outcomes are claims. A screenshot or completed input is not a win.
export function inputEvidence({steps=[],states=[],errors=[],blocked=false},stable=true){
  const end=states.at(-1);
  const complete=stable&&!(Array.isArray(blocked)?blocked.length:blocked)&&!errors.length&&states.length===steps.length+1&&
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
  const patterns=complete?winningPatterns(steps,states.map(published)):[];
  const signals=complete?playSignals(steps,states,states.map(published)):{};
  const progress=routeProgress({steps,states},status);
  const costs=status==='unknown'?undefined:costsOf(final);
  return {outcome:status,...signals,costs,...(patterns.length&&{winningPatterns:patterns}),progress,source:'game-published',
    unchanged,warnings,...(!complete?{check:'Incomplete or faulty observation. Fix errors and repeat.'}:
    unchanged.length?{check:'No text or state change at these zero-based inputs. Check stale coordinates, missed targets or canvas-only effects in frames.'}:{})};
}

// Compare discrete controls only, never timings or game-supplied solution IDs.
// A local win can end a level without establishing an overall outcome.
function winningPatterns(steps,frames){
  const patterns=[],solved=new Map();
  let controls=[];
  for(const [i,state] of frames.entries()){
    if(!Number.isSafeInteger(state?.level))return [];
    const {level,outcome,win}=state;
    if(outcome!==undefined&&!['playing','won'].includes(outcome))return [];
    if(typeof win!=='boolean'&&outcome===undefined)return [];
    if(outcome==='won'&&win===false)return [];
    const cleared=outcome==='won'||win===true;
    const previous=frames[i-1];
    if(!previous||previous.level!==level){
      // Skip the level-advance input. Avoid counting retries or partial levels.
      if(cleared||state.busy||previous&&!solved.has(previous.level))return [];
      controls=[];
      continue;
    }
    if(solved.has(level)){
      if(!cleared)return [];
      continue;
    }
    const step=steps[i-1];
    const action=step?.wait??step?.selector??step?.click??step;
    if(step?.stroke)return [];
    if(typeof action==='string')controls.push(['selector',action]);
    else if(action?.key&&!action.hold)controls.push(['key',action.key]);
    else if(action?.point)controls.push(['point',action.point]);
    else if(typeof action!=='number'&&!(action?.capture&&Object.keys(action).length===1))return [];
    if(!cleared||state.busy)continue;
    const inputs=controls.map(c=>JSON.stringify(c));
    const count=inputs.length;
    if(count>=4){
      for(let period=1;period<=count/2;period++){
        if(count%period||!inputs.every((v,j)=>v===inputs[j%period]))continue;
        patterns.push({level,period,repeats:count/period});
        break;
      }
    }
    const sequence=JSON.stringify(inputs);
    for(const [fromLevel,other] of solved){
      if(count>=2&&other===sequence){
        patterns.push({level,fromLevel,count});
        break;
      }
    }
    solved.set(level,sequence);
  }
  return patterns;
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
