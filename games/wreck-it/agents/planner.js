// The static preview is the in-game X-ray heuristic at the original pose.
// The browser confirms each move with the full rigid-body simulation.
const buildings = layouts.map(({site,items,targetIds,floors,beat}, index) => {
  const all = []
  for (const [id,f,kind,x,y,z,w,l,m,wall] of items) {
    all[id] = {id,f,kind,x,y,z,w,l,m,wall,deck:kind==='deck'}
  }
  const parts=targetIds.map(id=>all[id])
  const posts=parts.filter(i=>i.kind==='post')
  const present=all.filter(Boolean)
  // Model.goals uses i.id as a direct index. Its balance loop only needs
  // the attached mass and the contact patches, so iterate the compact list.
  all[Symbol.iterator]=()=>present.values()
  return {index:site,items:all,parts,posts,floors,beat,mission:missions[index],
    body(i){return {translation:()=>i,worldCom:()=>i}}}
})
const preview = s => Object.assign(new Preview(),buildings[s.level-1],{out:s.out})
function fresh(level) {
  const s={level,out:[],submitted:false,failed:false,reward:0,xray:false,hits:0,score:0,eligible:false}
  s.goals=summary(preview(s))
  return s
}
function summary(model) {
  return model.goals.map(({n,need})=>({n,need}))
}
function margins(model) {
  return Array.from({length:model.site?.floors ?? model.floors},(_,f)=>model.balance(f).margin)
}
function goalFor(model, part) {
  const k=model.mission[3](part)?1:model.mission[6](part)?2:0
  if (model.index===9 && k===2 && model.upperCounts[part.f-1]>=5) return 0
  return k
}
function observe(s) {
  const m=preview(s)
  return {turn:s.turn,level:s.level,score:m.score,remaining:Math.max(0,48-s.turn),
    eligible:m.eligible,goals:summary(m),margins:margins(m),
    parts:m.parts.filter(p=>!s.out.includes(p.id)).map(p=>({
      id:p.id,kind:p.kind,floor:p.f+1,x:p.x,z:p.z,goal:goalFor(m,p),margin:m.balance(p.f,p.id).margin
    }))}
}
function status(s) {
  if(s.submitted) return 'won'
  return s.failed||s.turn>=48?'lost':'playing'
}
function actions(s) {
  if(status(s)!=='playing')return []
  const m=preview(s)
  const list=m.parts.filter(p=>!s.out.includes(p.id)).map(p=>({
    id:'remove-'+p.id,type:'remove',label:(p.f+1)+'F '+p.kind+' #'+p.id
  }))
  if(m.eligible)list.push({id:'finish',label:'Accept contract'})
  list.push({id:'wait',idle:true,label:'Wait'})
  return list
}
function progress(s) {
  if(s.submitted)return 1
  return preview(s).goals.reduce((n,g)=>n+Math.min(g.n/g.need,1)*0.45,0)
}
function tags(s,a) {
  if(!a.id.startsWith('remove-')) return []
  const m=preview(s),p=m.items[Number(a.id.slice(7))]
  const correct=goalFor(m,p)>0
  const safe=m.balance(p.f,p.id).margin>=0
  const result=['K3:'+(correct?'follow':'violate')]
  if(bearing(p))result.push('K2:'+(safe?'follow':'violate'))
  if(!bearing(p)&&correct)result.push('K1:follow')
  if(bearing(p)&&!safe)result.push('K1:violate')
  return result
}
function apply(s,a) {
  const before=progress(s)
  if(a.id==='finish')s.submitted=preview(s).eligible
  if(a.id.startsWith('remove-')){
    s.out.push(Number(a.id.slice(7)))
    s.failed=margins(preview(s)).some(x=>x<0)
  }
  const m=preview(s)
  s.score=m.score
  s.goals=summary(m)
  s.eligible=m.eligible
  s.reward=s.failed?-1:progress(s)-before
}
const levelFor=seed=>1+((seed>>>0)%8)
window.GAME_RULES={
  init:seed=>fresh(levelFor(seed)),status,actions,progress,tags,apply,
  phase:s=>buildings[s.level-1].beat,
  env:{observe,reward:s=>s.reward,
    task:({difficulty,seed})=>({level:2*difficulty-1+(seed%2)}),
    setup:(s,task)=>Object.assign(s,fresh(task.spec.level)),
    verify(s) {
      const outcome=status(s)
      if(outcome==='playing')return null
      const m=preview(s)
      return {success:outcome==='won'&&m.eligible&&!s.failed,outcome,score:m.score,metrics:{removed:s.out.length}}
    },
    counterfactual:s=>[1,2].map(n=>({...s,_rng:(s._rng^n)>>>0}))
  }
}
