// No solution tables. Prefer outstanding targets with the widest projected margin.
export function act({observation:o,legal}) {
  if (legal.some(a=>a.id==='finish')) return 'finish'
  const cost=p=> (p.kind==='window'||p.kind==='partition'?5:0)+p.margin+0.02*p.floor
  const options=o.parts.filter(p=>p.goal && o.goals[p.goal-1].n<o.goals[p.goal-1].need)
  options.sort((a,b)=>cost(b)-cost(a))
  return options.length?'remove-'+options[0].id:'wait'
}
