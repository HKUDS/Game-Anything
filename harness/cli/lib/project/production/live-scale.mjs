// Invoke from the team's existing deployment controller. One leader per
// game version. The deployer must compare the observed revision when scaling.
export function scaler(live,deployment,{min=limits.min,max=limits.max,capacity=limits.roomsPerWorker,
  utilization=.75,holdMs=60000,clock=()=>performance.now()}={}){
  if(![min,max,capacity].every(n=>Number.isSafeInteger(n)&&n>0)||min>max||
    !(utilization>0&&utilization<=1)||!Number.isSafeInteger(holdMs)||holdMs<0)
    throw Error('Invalid scaling policy');
  let lowSince,busy=false;
  return async function reconcile(){
    if(busy)throw Error('Scaling in progress');
    busy=true;
    try{
      const [{replicas,revision},groups]=await Promise.all([deployment.read(),live.metrics()]);
      if(!Number.isSafeInteger(replicas)||replicas<0||revision==null)throw Error('Invalid deployment state');
      const rooms=groups.reduce((n,g)=>n+g.rooms,0);
      const waiting=groups.reduce((n,g)=>n+g.waiting,0);
      if(!Number.isSafeInteger(rooms)||rooms<0||!Number.isSafeInteger(waiting)||waiting<0||waiting>rooms)
        throw Error('Invalid room gauges');
      const desired=Math.max(min,Math.min(max,Math.ceil(rooms/(capacity*utilization))));
      let target=replicas;
      if(desired<replicas&&!waiting){
        const now=clock();
        lowSince??=now;
        if(now-lowSince>=holdMs)target=replicas-1;
      }else{
        lowSince=undefined;
        if(desired>replicas)target=desired;
      }
      if(target!==replicas){
        await deployment.resize(target,revision);
        lowSince=undefined;
      }
      return {replicas,target,rooms,waiting,overloaded:rooms>max*capacity};
    }catch(e){lowSince=undefined;throw e;}
    finally{busy=false;}
  };
}
