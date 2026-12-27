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
    for(const {outcome,progress} of evidence){
      if(!seen.outcomes.includes(outcome))seen.outcomes.push(outcome);
      if(progress?.repeatedSolutions?.length)seen.repeatedSolutions=progress.repeatedSolutions;
      if(progress?.firstWin!==undefined)seen.fewestWinningInputs=Math.min(seen.fewestWinningInputs??Infinity,progress.firstWin);
    }
    if(contrast)seen.contrast=contrast;
    const next=[];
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
    if(seen.repeatedSolutions||seen.contrast?.pattern==='shared-progress')guidance.push(coaching('levels'));
    if(target&&seen.fewestWinningInputs<target)guidance.push(coaching('strategy'));
    return {...seen,genre,focus,minActions:target||undefined,next,guidance:guidance.filter(Boolean)};
  }
  return {configure,observe,goals};
}
