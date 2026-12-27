// Enumerate a small decision graph using only the pinned local runtime. Cut
// branches are unknown. A losing example never means the game is unwinnable.
export function exploreStrategies(runtime,{limit=48,depth=6}={}) {
  const key=state=>JSON.stringify(state);
  const queue=[{state:runtime.initial,path:[]}],seen=new Set();
  const outcomes=new Map(),nodes=[],cycles=[];
  for(let i=0;i<queue.length && nodes.length<limit;i++) {
    const {state,path}=queue[i],id=key(state);
    if(seen.has(id)) continue;
    seen.add(id);
    const choices=runtime.available(state);
    if(!choices.length && !outcomes.has(state.outcome)) outcomes.set(state.outcome,path);
    const moves=[];
    if(path.length<depth) for(const action of choices) {
      const {after}=runtime.step(state,action);
      const trace=[...path,action];
      moves.push({action,after});
      if(seen.has(key(after))) cycles.push(trace);
      else queue.push({state:after,path:trace});
    }
    nodes.push({state,moves,cut:!!choices.length && !moves.length});
  }
  const truncated=nodes.some(n=>n.cut || n.moves.some(m=>!seen.has(key(m.after))));
  const summary={scope:'local-rule-only',states:nodes.length,truncated,
    endings:[...outcomes].map(([outcome,actions])=>({outcome,actions})),revisit:cycles[0]};
  return {nodes,summary};
}
