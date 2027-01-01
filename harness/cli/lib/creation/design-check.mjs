import {coaching,designReading} from './design-reading.mjs';

// Per author connection. Keep only results from the last observed build and
// device. Never add author goals or diagnoses to a guest request.
export function designCheck(saved,save){
  let target=0,focus=[],genre,key,seen;
  const goals=()=>({genre,focus,minActions:target});
  if(saved?.genre&&!designReading(saved).isError)configure(saved,false);
  function configure(args,persist=true){
    if(args.genre!==genre){target=0;focus=[];key=undefined}
    genre=args.genre;
    target=args.minActions??target;
    focus=[...new Set(args.focus??focus)];
    if(persist)save?.(goals());
    return goals();
  }
  function observe(entry,device,build,evidence,contrast){
    const id=JSON.stringify([entry,device??'desktop',build]);
    if(key!==id||!build){
      seen={outcomes:[]};
      key=id;
    }
    for(const {outcome,progress,winningPatterns} of evidence){
      if(!seen.outcomes.includes(outcome))seen.outcomes.push(outcome);
      if(winningPatterns?.length)seen.winningPatterns=winningPatterns;
      if(progress?.repeatedSolutions?.length)seen.repeatedSolutions=progress.repeatedSolutions;
      if(progress?.firstWin!==undefined)seen.fewestWinningInputs=Math.min(seen.fewestWinningInputs??Infinity,progress.firstWin);
    }
    if(contrast)seen.contrast=contrast;
    const next=[];
    for(const e of evidence){
      const first=e.opening;
      if(first?.unchanged.length||first?.within30s===false)
        next.push('Inspect the goal and target before the first rule change. Check pauses, unchanged inputs and canvas motion. Improve one cue without revealing the answer, then compare a fresh player within 30 seconds.');
      if(e.recovery&&!e.recovery.recovered)
        next.push(e.recovery.retry?.sameLevel===false?'Retry returned to a different level. Check the intended checkpoint and retained costs.':'Capture the loss, retry, then make a different consequential move. Confirm the same level and resource costs.');
      if(e.feedback?.some(f=>f.failed||f.muted||f.changed.length===0&&f.triggers))
        next.push('Check the matching input frame and sound against the rule. An audio trigger without a rule change may be a denial or a false success.');
    }
    if(evidence.some(e=>e.recovery?.recovered))seen.recoveryObserved=true;
    if(evidence.some(e=>e.feedback?.some(f=>f.nextFrameMs>100||f.firstTriggerMs>100)))
      next.push('Inspect the slow input window at normal speed. Compare acknowledgment with the rule and intended timing before changing an animation.');
    if(seen.winningPatterns){
      const within=seen.winningPatterns.find(p=>p.period);
      const across=seen.winningPatterns.find(p=>p.fromLevel!==undefined);
      if(within)next.push(`On level ID ${within.level}, a block of ${within.period} inputs repeated ${within.repeats} times before a reported clear.`);
      if(across)next.push(`Level IDs ${across.fromLevel} and ${across.level} reported clears with the same ${across.count} inputs.`);
      next.push('Check timing and targets before inferring the same strategy. If repetition is unintended, change one visible constraint and replay the old and alternate plans at the same budget.');
    }
    if(seen.repeatedSolutions)
      next.push('The game published the same winning solution across levels. Check whether a memorized plan works unchanged and test a competing plan.');
    if(target&&seen.fewestWinningInputs<target)
      next.push('A reported win uses fewer inputs than requested. Confirm it ends the intended objective. Remove the shortcut through a consequential choice, then replay it.');
    if(target&&seen.fewestWinningInputs===undefined)
      next.push('No win recorded here. Try a complete winning route with inspect_scene before inviting a player.');
    if(focus.length&&!seen.contrast)
      next.push('Use compare_routes with two setups and two tactics on this build, or compare equivalent actions manually when controls move.');
    if(seen.contrast)next.push(seen.contrast.next);
    if(!genre)next.push('For design work use design_reading with the nearest genre and relevant focus areas.');
    const guidance=[];
    if(seen.winningPatterns||seen.repeatedSolutions||seen.contrast?.pattern==='shared-progress')guidance.push(coaching('levels'));
    if(target&&seen.fewestWinningInputs<target)guidance.push(coaching('strategy'));
    return {...seen,genre,focus,minActions:target||undefined,next:[...new Set(next)],guidance:guidance.filter(Boolean)};
  }
  return {configure,observe,goals};
}
