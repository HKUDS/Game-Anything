// Adapted from Wait-Again's MIT Clinic Scheduler, game/rules.js.
// Original source, exact archive and provenance are adjacent to this file.
// The caller supplies all jobs, labels, station count and timing. No timers or DOM.
const clone=value=>structuredClone(value);
const remaining=job=>Math.max(0,job.work-job.progress);
const byState=(s,state)=>s.jobs.filter(job=>job.state===state);

// Original service ordering: urgency, patience, remaining work, then source order.
function forService(jobs){
  return jobs.slice().sort((a,b)=>(b.urgent-a.urgent)||(a.patience-b.patience)||
    (remaining(a)-remaining(b))||(a.order-b.order));
}
function candidate(s,cfg){
  if(s.stations.some(id=>id===null))return;
  const challenger=forService(byState(s,'ready'))[0];
  if(!challenger)return;
  let victim,station;
  s.stations.forEach((id,index)=>{
    const job=s.jobs.find(job=>job.id===id);
    const urgentOverRoutine=challenger.urgent&&!job.urgent;
    const criticalOverCalm=!job.urgent&&challenger.patience<=cfg.criticalPatience&&
      job.patience>challenger.patience+cfg.patienceGap&&remaining(job)>=cfg.minRemaining;
    if((urgentOverRoutine||criticalOverCalm)&&(!victim||remaining(job)>remaining(victim)||
      (remaining(job)===remaining(victim)&&job.patience>victim.patience))){victim=job;station=index;}
  });
  if(victim)return {victim,challenger,station};
}

export function createScheduler({jobs,stations=1,settings={}}){
  if(!Array.isArray(jobs)||!jobs.length||!Number.isInteger(stations)||stations<1)
    throw Error('Supply jobs and a positive integer station count');
  const cfg={criticalPatience:4,patienceGap:2,minRemaining:2,maxStrikes:2,urgentPenalty:2,routinePenalty:1,...settings};
  if(Object.values(cfg).some(v=>!Number.isFinite(v)||v<0)||cfg.maxStrikes===0)
    throw Error('Scheduler settings must be finite and nonnegative, with maxStrikes above zero');
  if(new Set(jobs.map(job=>job.id)).size!==jobs.length)throw Error('Each job needs a distinct id');
  const s={tick:0,stations:Array(stations).fill(null),jobs:jobs.map((job,order)=>({
    id:job.id,label:job.label??String(job.id),order,work:job.work,progress:job.progress??0,
    patience:job.patience,urgent:!!job.urgent,state:job.state??'ready',station:job.station??null
  })),strikes:0,completed:0,departed:0,events:[],status:'playing'};
  for(const job of s.jobs){
    if(job.id===undefined||!Number.isFinite(job.work)||job.work<=0||!Number.isFinite(job.progress)||
      job.progress<0||job.progress>job.work||!Number.isFinite(job.patience)||job.patience<0||
      !['ready','running','done'].includes(job.state))throw Error('Invalid job');
    if(job.state==='running'){
      if(!Number.isInteger(job.station)||job.station<0||job.station>=stations||s.stations[job.station]!==null)
        throw Error('Running jobs need distinct available stations');
      s.stations[job.station]=job.id;
    }else job.station=null;
    if(job.state==='done')s.completed++;
  }
  function actions(){
    if(s.status!=='playing')return [];
    const ready=forService(byState(s,'ready'))[0];
    const result=ready?s.stations.flatMap((id,station)=>id===null?[{id:'dispatch-'+station,type:'dispatch',station,job:ready.id}]:[]):[];
    const c=candidate(s,cfg);
    if(c)result.push({id:'preempt',type:'preempt',station:c.station,job:c.challenger.id,paused:c.victim.id});
    return [...result,{id:'tick',type:'wait'}];
  }
  function step(id){
    const move=actions().find(action=>action.id===id);
    if(!move)throw Error('Choose an available action');
    s.events=[];
    const acted=new Set();
    if(move.type==='dispatch'||move.type==='preempt'){
      const job=s.jobs.find(job=>job.id===move.job);
      if(move.type==='preempt'){
        const victim=s.jobs.find(job=>job.id===move.paused);
        victim.state='ready';victim.station=null;acted.add(victim.id);
        s.events.push({kind:'preempt-out',job:victim.id,progress:victim.progress});
      }
      job.state='running';job.station=move.station;s.stations[move.station]=job.id;acted.add(job.id);
      s.events.push({kind:move.type,job:job.id,station:move.station});
    }
    // Scheduling consumes one turn. Every running job advances, including a new assignment.
    for(const job of byState(s,'running')){
      job.progress+=1;
      if(job.progress>=job.work){
        job.progress=job.work;job.state='done';s.stations[job.station]=null;job.station=null;s.completed++;
        s.events.push({kind:'done',job:job.id});
      }
    }
    // Paused work is preserved. Waiting jobs spend patience, except those just moved.
    for(const job of byState(s,'ready')){
      if(acted.has(job.id))continue;
      job.patience=Math.max(0,job.patience-1);
      if(job.patience===0){
        job.state='left';s.departed++;s.strikes=Math.min(cfg.maxStrikes,s.strikes+(job.urgent?cfg.urgentPenalty:cfg.routinePenalty));
        s.events.push({kind:'walkout',job:job.id});
      }
    }
    s.tick++;
    if(s.strikes>=cfg.maxStrikes)s.status='lost';
    else if(s.jobs.every(job=>job.state==='done'||job.state==='left'))s.status='finished';
    return snapshot();
  }
  function snapshot(){return clone(s);}
  return {actions,step,snapshot,settings:clone(cfg)};
}
