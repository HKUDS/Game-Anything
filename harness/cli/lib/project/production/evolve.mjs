// All clocks are absolute integer ticks. Preserve event IDs across restarts.
export function evolve(rules,snapshot,events,until){
  // Keep the exact policy with the save so the offline browser can check it too.
  if(snapshot.rules&&JSON.stringify(snapshot.rules)!==JSON.stringify(rules))
    throw Error('Changed society rules. Use the saved rules or migrate the snapshot explicitly');
  const state=structuredClone(snapshot);
  state.rules=structuredClone(rules);
  const {actors,links,memories,consumed,world}=state;
  const link=(actor,target)=>links.find(l=>l.actor===actor&&l.target===target);
  const log=[];
  const index=new Map(rules.events.map(r=>[r.id,r]));
  const seen=new Set([...consumed,...memories.map(m=>m.id)]);
  if(until<state.tick||until-state.tick>10000)throw Error('Invalid simulation interval');
  let previous=state.tick;
  for(const e of events){
    if(seen.has(e.id)||e.tick<previous||e.tick<=state.tick||e.tick>until||
       !actors.includes(e.actor)||!actors.includes(e.target)||e.target===e.actor||!index.has(e.kind))
      throw Error('Invalid or duplicate event '+e.id);
    seen.add(e.id);
    previous=e.tick;
  }
  function apply(e,origin){
    const rule=index.get(e.kind);
    let edge=link(e.actor,e.target);
    if(!edge){
      edge={actor:e.actor,target:e.target,trust:0};
      links.push(edge);
    }
    edge.trust=Math.max(-100,Math.min(100,edge.trust+rule.trust));
    world.stock=Math.max(0,world.stock+rule.stock);
    if(world.stock>1e12)throw Error('World stock exceeds the save limit');
    world.danger=Math.max(0,Math.min(100,world.danger+rule.danger));
    const memory={...e,importance:rule.importance};
    memories.push(memory);
    const own=memories.filter(m=>m.actor===e.actor);
    if(own.length>rules.capacity){
      const weakest=own.reduce((a,b)=>a.importance<=b.importance?a:b);
      memories.splice(memories.indexOf(weakest),1);
    }
    log.push({...e,origin,trust:edge.trust,...world});
  }
  let cursor=0;
  while(state.tick<until){
    state.tick++;
    world.stock=Math.max(0,world.stock-rules.upkeep);
    while(events[cursor]?.tick===state.tick){
      const e=events[cursor++];
      apply(e,'input');
      consumed.push(e.id);
    }
    for(const r of rules.triggers){
      const last=state.cooldowns.find(c=>c.id===r.id);
      if(last&&state.tick-last.tick<r.interval)continue;
      if(world.stock>r.maxStock||world.danger<r.minDanger||
        (link(r.actor,r.target)?.trust??0)<r.minTrust)continue;
      if(r.remember!=='any'&&!memories.some(m=>m.actor===r.actor&&m.target===r.target&&m.kind===r.remember))continue;
      apply({id:'auto_'+r.id+'_'+state.tick,tick:state.tick,actor:r.actor,target:r.target,kind:r.kind},'trigger');
      if(last)last.tick=state.tick;
      else state.cooldowns.push({id:r.id,tick:state.tick});
    }
  }
  return {state,log};
}
export function recall(state,actor,target){
  const trust=state.links.find(l=>l.actor===actor&&l.target===target)?.trust??0;
  const memories=state.memories.filter(m=>m.actor===actor&&m.target===target)
    .sort((a,b)=>b.importance-a.importance||b.tick-a.tick);
  return {trust,memories,world:{...state.world}};
}
