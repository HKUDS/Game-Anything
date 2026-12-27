// Each completed contract banks its payout. A collapse forfeits unbanked
// salvage. Probe before cutting or save the inspection bonus.
import {createSupports as defaultSupports} from '../load-bearing/index.mjs'
export function createSalvage({createSupports=defaultSupports,contracts=[
  {load:-.65,quota:2,rates:[5,1,3,4,2]},
  {load:.7,quota:2,rates:[3,5,2,1,6]},
  {load:0,quota:3,rates:[5,2,1,3,6]}
]}={}){
  if(!contracts.length||!contracts.every(c=>Math.abs(c.load)<=2&&Number.isInteger(c.quota)&&
    c.quota>0&&c.quota<=4&&(c.quota<4||Math.abs(c.load*10/11-Math.round(c.load*10/11))<=.19)&&c.rates?.length===5&&c.rates.every(r=>Number.isFinite(r)&&r>=0)))
    throw RangeError('Expected five post payouts and a reachable quota')
  const posts=[-2,-1,0,1,2].map(x=>[x,0,.38,1.4])
  let stage,bank,pending,probed,status,deck
  function begin(){
    const {load}=contracts[stage]
    deck=createSupports({posts,loads:[[load,0,10],[0,0,1]]})
    pending=0;probed=false;status='playing'
    return snapshot()
  }
  function reset(){stage=bank=0;return begin()}
  function snapshot(){
    const {quota,rates}=contracts[stage],s=deck.snapshot()
    const remaining=rates.flatMap((value,id)=>s.removed.includes(id)?[]:
      [{id,value,safe:probed?deck.marginAfter(id)>=0:undefined}])
    return {...s,stage,status,quota,bank,pending,probed,remaining,
      canBank:status==='playing'&&s.removed.length>=quota}
  }
  function step(action){
    const s=snapshot()
    if(status!=='playing')throw Error('Reset the finished run')
    if(action==='probe'&&!probed)probed=true
    else if(action==='bank'&&s.canBank){
      bank+=pending+(probed?0:2);pending=0
      if(stage+1<contracts.length){stage++;return begin()}
      status='won'
    }else{
      const post=s.remaining.find(p=>p.id===action)
      if(!post)throw RangeError('Choose an available post, probe or bank')
      if(deck.breakPost(action).margin<0){pending=0;status='lost'}
      else pending+=post.value
    }
    return snapshot()
  }
  reset()
  return {step,reset,snapshot,advance:dt=>deck.advance(dt)}
}
