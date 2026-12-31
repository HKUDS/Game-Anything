import {studio,id,int,str,obj,list,check,json,unique,digest} from '../../cli/lib/project/production/common.mjs';

const flag=int(0,1);
const fields={
  experiment:id,seed:int(),windowDays:int(1,365),threshold:int(1),mode:{...str,pattern:'^(randomized|observational)$'},
  population:list(obj({id,priorSessions:int(),priorFailures:int()}),2,100000),
  outcomes:list(obj({id,arm:{...str,pattern:'^[AB]$'},days:int(0,365),returned:flag}),0,100000)
};
function assign(rows,seed){
  const sorted=[...rows].sort((a,b)=>a.id<b.id?-1:1);
  // Fisher-Yates over a frozen roster, independent of submitted outcomes.
  for(let i=sorted.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor(seed/4294967296*(i+1));
    [sorted[i],sorted[j]]=[sorted[j],sorted[i]];
  }
  return sorted.map(({id},i)=>({id,arm:i%2?'B':'A'}));
}
function compare(rows){
  const tally=arm=>{
    const group=rows.filter(r=>r.arm===arm),n=group.length;
    const returns=group.reduce((s,r)=>s+r.returned,0);
    return {n,returns,retention:n?returns/n:null};
  };
  const A=tally('A'),B=tally('B');
  const difference=A.n&&B.n?B.retention-A.retention:null;
  return {A,B,difference};
}
// Under the sharp null, condition on the arm sizes and total number of returns.
function randomization({A,B}){
  const n=A.n+B.n,r=A.returns+B.returns;
  const log=[0];
  for(let i=1;i<=n;i++)log.push(log[i-1]+Math.log(i));
  const choose=(m,k)=>log[m]-log[k]-log[m-k];
  const distance=x=>Math.abs(n*x-r*B.n);
  let tail=0,total=0;
  for(let x=Math.max(0,r-A.n);x<=Math.min(r,B.n);x++){
    const p=Math.exp(choose(r,x)+choose(n-r,B.n-x)-choose(n,B.n));
    if(distance(x)>=distance(B.returns))tail+=p;
    total+=p;
  }
  return tail/total;
}

export const study=studio('study','qa','build',fields,input=>{
  const {population,outcomes,mode,threshold,windowDays,seed,experiment}=input;
  unique(population.map(p=>p.id),'participant');
  unique(outcomes.map(o=>o.id),'outcome');
  const randomized=mode==='randomized';
  const assignment=randomized?assign(population,seed):[];
  const expected=new Map(assignment.map(r=>[r.id,r.arm]));
  const roster=new Map(population.map(p=>[p.id,p]));
  for(const o of outcomes){
    check(roster.has(o.id),'Unregistered outcome');
    check(!randomized||expected.get(o.id)===o.arm,'Allocation drift '+o.id);
    check(o.days<=windowDays,'Outside window');
  }
  const rows=outcomes.filter(o=>o.days===windowDays).map(o=>({...roster.get(o.id),...o}));
  const complete=rows.length===population.length;
  const overall=compare(rows);
  const groups={new:p=>p.priorSessions<threshold,regular:p=>p.priorSessions>=threshold,
    priorFailure:p=>p.priorFailures>0,noPriorFailure:p=>p.priorFailures===0};
  const segments=Object.entries(groups).map(([name,filter])=>{
    const selected=rows.filter(filter);
    return {name,...compare(selected),churn:selected.length?selected.filter(p=>!p.returned).length/selected.length:null};
  });
  const {frozenDesign,...plan}=input;
  const design=digest({...plan,outcomes:[]});
  const frozen=frozenDesign===design;
  const warnings=[];
  if(!complete||!randomized)warnings.push('Descriptive only. Observational or incomplete follow-up.');
  if(randomized&&outcomes.length&&!frozen)
    warnings.push('Descriptive only. Missing or changed frozenDesign. Check the original allocation before exposure.');
  const report={experiment,design,windowDays,missing:population.length-rows.length,overall,segments,
    segmentInterpretation:'Exploratory association only. Prior behavior was not assigned.',
    inference:complete&&randomized&&frozen?{estimand:'Assigned B minus A retention',twoSidedP:randomization(overall),
      assumptions:'Requires frozen random allocation before exposure, no interference and full follow-up. Delivery not verified.'}:null};
  return {assets:{'allocation.json':json({experiment,design,assignment}),'study.json':json(report)},
    warnings};
});
// Optional for the initial allocation and old descriptive reports.
study.operations.build.input.properties.frozenDesign={type:'string',pattern:'^[a-f0-9]{64}$'};
