// Reviewed calculations that can survive a change of verb, scene or objective.
// The functions below are serialized into the game. They do not import a demo
// state machine or decide when a game ends.
const calculations={
  'weather-front':{
    examples:[{hour:12,storm:1},{hour:24,storm:0.5}],
    build:api=>function front({hour=12,storm=1,peak=18}={}) {
      const pressure=api.pressure({sea:{flav:['dry'],sys:[{tc:peak,amp:storm}]}},hour);
      return {pressure,launch:hour};
    }
  },
  'glider-uplift':{
    examples:[{hour:12,power:3},{hour:24,power:3}],
    build:api=>function thermal({hour=12,power=3,birth=6,duration=24,dusk=30}={}) {
      return {lift:api.strength({tDusk:dusk},{tb:birth,L:duration,W:power},hour)};
    },
    ports:{launch:'hour'}
  },
  'garden-transfer':{
    examples:[{amount:[6,0,0],from:0,to:1,quantity:1},{amount:[6,0,0],from:0,to:1,quantity:4}],
    build:api=>function transfer({amount=[6,0,0],capacity=[6,4,2],from=0,to=1,quantity=1}={}) {
      const cap=capacity.slice();
      if(!Number.isInteger(quantity)||quantity<1) throw Error('Use a positive integer quantity');
      cap[to]=Math.min(cap[to],amount[to]+quantity);
      const next=api.step(cap,amount,[0,0,0],from,to).amount;
      return {amount:next,moved:amount[from]-next[from]};
    }
  },
  'traffic-queues':{
    examples:[{arrivals:600,backlog:0,serviceSeconds:30},{arrivals:2400,backlog:0,serviceSeconds:30}],
    build:api=>function queue({arrivals=600,backlog=0,serviceSeconds=30}={}) {
      if(!(serviceSeconds>0 && serviceSeconds<90)) throw Error('Service must occupy part of the 90s cycle');
      const {q1,peak}=api.approach({cycle:90,junctions:[{queues:[backlog]}]},0,0,arrivals,serviceSeconds);
      return {backlog:q1,peak};
    },
    ports:{v:'arrivals'}
  },
  'bridge-truss':{
    examples:[{material:'timber',span:4,load:80},{material:'steel',span:4,load:80}],
    build:api=>function support({material='steel',span=4,load=80}={}) {
      const {compression,tension}=api.capacity(material,span);
      return {compression,tension,margin:compression-load};
    }
  }
};

export function mechanicsSource(plan,apis) {
  if(!plan.nodes.every(n=>Object.hasOwn(calculations,n.id)))return;
  const lines=[],steps=[],names=[],examples=[{},{}];
  for(const [i,node] of plan.nodes.entries()){
    const spec=calculations[node.id],name=spec.build(null).name;
    names.push(name);
    lines.push("import {create as create"+i+"} from './reuse/"+node.id+"/index.mjs';",
      'export const '+name+'=('+spec.build.toString()+')(create'+i+'());');
    for(const [j,input] of spec.examples.entries()) Object.assign(examples[j],input);
    for(const edge of plan.edges.filter(edge=>edge.receiverIndex===i)){
      const field=spec.ports?.[edge.input];
      if(!field)return;
      if(!calculations[plan.nodes[edge.senderIndex].id].examples.some(e=>Object.hasOwn(e,field)))
        for(const input of examples) delete input[field];
      steps.push('  context.'+field+'=result.'+edge.output+'*'+edge.factor+';');
    }
    steps.push('  Object.assign(result,'+name+'(context));');
  }
  const source=[...lines,'export function sample(input={}) {','  const context={...input},result={};',
    ...steps,'  return result;','}',''].join('\n');
  const observations=apis && examples.map(input=>{
    const context={...input},result={};
    for(const [i,node] of plan.nodes.entries()){
      const spec=calculations[node.id];
      for(const edge of plan.edges.filter(e=>e.receiverIndex===i))
        context[spec.ports[edge.input]]=result[edge.output]*edge.factor;
      Object.assign(result,spec.build(apis[i])(context));
    }
    return {input,result};
  });
  return {source,names,examples,observations};
}
