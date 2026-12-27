import { identityKey } from './contribution.mjs';

// A step records actual port values, in order. Never execute a conversion string.
export function verifiedEdges(trace,credits,target) {
  const {nodes,edges,status}=trace.composition;
  if(status!=='executed') return [];
  function resolve(id,index) {
    const matches=nodes.flatMap((n,i)=>n.id===id?[i]:[]);
    return matches.length===1 && index==null ? matches[0] : matches.includes(index)?index:undefined;
  }
  return edges.flatMap((edge,index)=>{
    const a=resolve(edge.sender,edge.senderIndex), b=resolve(edge.receiver,edge.receiverIndex);
    if(!credits[a]?.executed||!credits[b]?.executed||identityKey(nodes[a])===identityKey(nodes[b])||
      edge.receiver!==target) return [];
    const scale=edge.conversion==='identity'?1:Number(/^multiply by (-?\d+(?:\.\d+)?)$/.exec(edge.conversion)?.[1]);
    if(!Number.isFinite(scale)||!scale) return [];
    return trace.steps.flatMap((s,step)=>{
      const events=s.ports ?? [];
      const write=events.findIndex(e=>e.node===a&&e.output===edge.output&&e.phase===edge.phase&&Number.isFinite(e.value));
      return write>=0 && events.slice(write+1).some(e=>e.node===b&&e.input===edge.input&&e.phase===edge.phase&&
        e.value===events[write].value*scale) && s.calls.includes(edge.sender)&&s.calls.includes(edge.receiver)
        ? [{index,step,sender:a,receiver:b}]:[];
    });
  });
}
