// Estimate replayed effort only for two actual retries of the same lost level.
// Exclude the restart control, waits and camera movement. Coordinates alone
// cannot establish intent or whether the retry was fun.
export function retryEvidence(timeline){
  const runs=[];
  let previous,run;
  for(const row of timeline){
    const state=row.published;
    if(!Number.isSafeInteger(state?.level)||row.restart){previous=undefined;run=undefined;continue}
    if(state.outcome==='playing'&&previous?.outcome==='lost'&&previous.level===state.level){
      run={level:state.level,start:row.attempt,actions:[]};
      runs.push(run);
    }else if(run){
      if(state.level!==run.level||!['playing','lost','won'].includes(state.outcome))run=undefined;
      else{
        for(const a of row.actions)if(!a.hover)run.actions.push(a);
        if(state.outcome!=='playing')run=undefined;
      }
    }
    previous=state;
  }
  const evidence=[];
  for(let i=1;i<runs.length;i++){
    const a=runs[i-1],b=runs[i];
    if(a.level!==b.level)continue;
    let count=0;
    while(count<Math.min(a.actions.length,b.actions.length)){
      const x=a.actions[count],y=b.actions[count];
      if(x.point&&y.point?Math.hypot(x.point[0]-y.point[0],x.point[1]-y.point[1])>10:JSON.stringify(x)!==JSON.stringify(y))break;
      count++;
    }
    if(count>=2)evidence.push({level:a.level,starts:[a.start,b.start],samePrefix:count});
  }
  if(evidence.length)return {matches:evidence.slice(-4),next:'Two retries repeated the opening inputs within 10 pixels. Check the frames. If these are solved chores, restore the last decision with its original costs. Keep failures and strategic commitments meaningful.'};
}
