import { build, machine, playOnce, scenario, replayBuild, validRange } from '../runtime/runner.mjs';
import { digest, requireThat } from '../project/core/index.mjs';
import {openSession} from '../runtime/session.mjs';

export function explore(request) {
  const search=expand(request);
  if (request.continuous) return follow(search);
  let state=search.next();
  while (!state.done) {
    const {pkg,replay}=state.value;
    let result;
    try { result=playOnce(pkg,replay); }
    catch (e) { state=search.throw(e); continue; }
    state=search.next(result);
  }
  return state.value;
}

async function follow(search) {
  let state=search.next();
  const {pkg,replay}=state.value;
  const session=openSession(replayBuild(pkg),{trusted:true,scene:replay.scene,quality:replay.quality,
    stepMs:replay.stepMs,seed:replay.seed});
  const events=[];
  try {
    while (!state.done) {
      const route=state.value.replay;
      let step;
      try {
        step=await session.step({...route,save:route.inputs.length===1?route.save:null,inputs:route.inputs.slice(-1)});
      } catch (e) { state=search.throw(e); break; }
      events.push(...step.observed.events);
      state=search.next({observed:{events}});
    }
  } finally { await session.close(); }
  const failedExit=session.exit?.code!==0;
  return {...state.value,...(failedExit && {status:'failed'}),session:{folder:session.folder,pid:session.pid,exit:session.exit}};
}

// Branch search replays prefixes. A continuous run chooses one action per observation.
function* expand({ build:spec, route, actions, observe, frames=10, depth=3, limit=32, precision=.01,
  continuous=false, stall=3, invariants=[], goals=[], stopOnGoal=true }) {
  requireThat(Array.isArray(actions) && actions.length && actions.every(a=>typeof a==='string' && a) &&
    new Set(actions).size===actions.length && Array.isArray(observe) && observe.length &&
    observe.every(o=>typeof o.key==='string' && o.key) && new Set(observe.map(o=>o.key)).size===observe.length,
    'Expected unique actions and named observables');
  requireThat([frames,depth,limit,stall].every(n=>Number.isSafeInteger(n) && n>0) && depth<=64 && limit<=1000 &&
    Number.isFinite(precision) && precision>0,'Invalid exploration limits');
  for (const rule of invariants) requireThat(observe.some(o=>o.key===rule.key) &&
    validRange(rule), 'Expected a monitored range');
  requireThat(Array.isArray(goals) && goals.every(g=>observe.some(o=>o.key===g.key) && validRange(g)),
    'Goals require observed numeric ranges');
  const distance=(last,g)=>{
    const v=last.find(e=>e.key===g.key).value;
    requireThat(Number.isFinite(v),'Goal measurement is not numeric',5);
    return Math.max(0,(g.min ?? v)-v,v-(g.max ?? v))/(g.scale ?? 1);
  };
  requireThat(goals.every(g=>g.scale===undefined || (Number.isFinite(g.scale) && g.scale>0)),'Invalid goal scale');
  const performance=new Map(actions.map(a=>[a,{uses:0,gain:0}]));
  function nextAction() {
    const rank=a=>{
      const {uses,gain}=performance.get(a);
      return uses===0 ? Infinity : gain/uses+precision/Math.sqrt(uses);
    };
    return [...actions].sort((a,b)=>rank(b)-rank(a))[0];
  }
  const transitions=new Set(), tested=new Set(), reached=new Set();
  let closest=null, solution=null;
  const pkg=build(spec,route.scene);
  const base=scenario({...route,inputs:[],expected:[{key:'initial',value:0}]});
  const queue=[{inputs:[],repeated:0}];
  const states=new Set(), attempts=[], findings=[];
  const stateId=values=>digest(values.map(v=>typeof v==='number'?Math.round(v/precision):v));
  let truncated=false;
  outer: while (queue.length) {
    if (goals.length) queue.sort((a,b)=>a.score-b.score || a.inputs.length-b.inputs.length);
    const node=queue.shift();
    for (const action of continuous?[nextAction()]:actions) {
      if (attempts.length>=limit) { truncated=true; break outer; }
      const inputs=[...node.inputs,{zone:action,actions:[action],frames,observe}];
      const replay={...base,inputs,expected:[]};
      const ordinal=attempts.length;
      function repro(report,rule) {
        const expected=inputs.flatMap((block,i)=>block.observe.map(({key})=>
          i===inputs.length-1 && key===rule?.key ? {key,...(rule.min!==undefined && {min:rule.min}),
            ...(rule.max!==undefined && {max:rule.max})} : {key,present:true}));
        return {report,build:replayBuild(pkg),route:{...replay,expected}};
      }
      try {
        const {observed}=yield {pkg,replay};
        const events=observed.events;
        requireThat(events.length===inputs.length*observe.length &&
          events.every((e,i)=>e.key===observe[i%observe.length].key && Object.hasOwn(e,'value')),
          'Incomplete exploration trace',5);
        const last=events.slice(-observe.length);
        const id=stateId(last.map(e=>e.value));
        const repeated=node.id===id ? node.repeated+1 : 0;
        const fresh=!states.has(id);
        states.add(id);
        const trace={...replay,expected:events.map(({key,value})=>({key,value}))};
        const scores=goals.map(g=>distance(last,g));
        scores.forEach((v,i)=>{ if (!v) reached.add(i); });
        const score=scores.reduce((a,b)=>a+b,0);
        if (goals.length && (!closest || score<closest.score)) closest={ordinal,score};
        const stats=performance.get(action);
        stats.uses++;
        stats.gain+=(node.score ?? score)-score;
        tested.add(action);
        transitions.add(JSON.stringify([node.id ?? null,action,id]));
        attempts.push({id,action,route:trace,from:node.id ?? null,...(goals.length && {score})});
        for (const {key,min,max} of invariants) {
          const value=last.find(e=>e.key===key).value;
          if (!Number.isFinite(value)||value<min||value>max)
            findings.push({ordinal,kind:'range',key,value,min,max,
              repro:repro('Range violation: '+key,{key,min,max})});
        }
        if (goals.length && score===0 && solution===null && !findings.some(f=>f.ordinal===ordinal)) {
          solution=ordinal;
          if (stopOnGoal) break outer;
        }
        if (repeated>=stall) findings.push({ordinal,kind:'possible-stall',repeated});
        else if (inputs.length<depth && (continuous || fresh || (repeated && node.action===action)))
          queue.push({inputs,id,repeated,action,score});
      } catch (e) {
        if (![5,7].includes(e.exit)) throw e;
        attempts.push({action,route:replay});
        findings.push({ordinal,kind:e.incident?.kind ?? 'invalid-trace',incident:e.incident,message:e.message,
          ...(e.incident && {repro:repro(e.message)})});
      }
    }
  }
  const coverage={actions:tested.size,totalActions:actions.length,untested:actions.filter(a=>!tested.has(a)),
    transitions:transitions.size,reachedGoals:[...reached],totalGoals:goals.length};
  return {coverage,closest,solution,schema:'ga.explore/1',build:pkg.id,machine:machine(),states:states.size,attempts,findings,truncated,
    status:findings.some(f=>f.kind!=='possible-stall')?'failed':findings.length||truncated||(goals.length && solution===null)?'partial':'passed'};
}
