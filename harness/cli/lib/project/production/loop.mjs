// Actions are legal only at their declared stage. Keep state JSON serializable.
export function play(design, actions) {
  const {initial, goal, turns, loop}=design;
  let stage=loop[0].from, stock=initial;
  const trace=[];
  for(const id of actions){
    const rule=loop.find(r=>r.id===id&&r.from===stage);
    if(!rule || stock<rule.cost || trace.length>=turns || stock>=goal)
      throw Error('Illegal action '+id+' at turn '+(trace.length+1));
    stock+=rule.reward-rule.cost;
    stage=rule.to;
    trace.push({id,stage,stock});
  }
  return {trace,stage,stock,won:stock>=goal,available:stock>=goal||trace.length===turns?[]:
    loop.filter(r=>stage===r.from&&stock>=r.cost).map(r=>r.id)};
}
