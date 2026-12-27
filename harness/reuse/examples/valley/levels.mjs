// Plans are immutable inputs. Both views replay the same plan from the same initial state.
import {DATA,R as press,rack,target} from './parts/type.mjs'
import {layout,truckTest,TRUCKS} from './parts/truss.mjs'
import {lineCalc,lampState} from './parts/lamps.mjs'
import {createGlider} from '../../community/hub-glider/glider.mjs'
import {ground} from '../../community/hub-ground/behavior.mjs'
import {strength} from '../../community/hub-strength/behavior.mjs'
import {thermalClimbs} from '../../community/hub-thermal-climbs/behavior.mjs'
import {createScheduler} from '../../community/playcraft/scheduler.mjs'
import {driveLane} from '../../community/hub-drive-lane/behavior.mjs'
import {greens} from '../../community/hub-greens/behavior.mjs'
import {solveKepler} from '../../community/hub-solve-kepler/behavior.mjs'
import {hohmann} from './parts/transfer.mjs'

export const chapters=[
 ['渡河','山谷来信','发车后，点闪烁的梁移装钢夹。来不及就刹车。','把货重均摊在整座桥上','逐米移动双轴载荷，计算杆件受力和屈曲'],
 ['点灯','星夜市集','点击店铺切换蓝、橙线路。让两路都撑过晚高峰。','只看开店时的用电','按时启动电器，过载的整条街会熄灯'],
 ['飞行','借风归巢','选一处暖流盘旋，在日落前越过山脊。标注的数值越大，升力越强。','三处气流都提供固定升力','盘旋有时间成本，气流会随黄昏减弱'],
 ['茶屋','最后一班车','决定何时暂停大壶茶，先做快单。小圆点是还能等的回合。','不插单，客人一直等','暂停保留进度，等太久的客人会离开'],
 ['路口','绿灯接力','分配东西向绿灯占比。一个周期内，让两个方向的车都通过。','按绿灯时间匀速放行','计入换灯损失、排队、刹车与起步'],
 ['入轨','月台以外','挑选出发窗口。让飞船和空间站同时抵达金色交会点。','空间站在交会点等待','按椭圆轨道飞行，空间站同时绕行'],
 ['活字','纸灯字铺','选一枚左字模、一枚右字模，合成缺的字。','只判断是否命中答案','试印出错时，分辨错字和无法成字的组合']
]
export function level(id,n){
  if(id===0){
    const [bays,h,kind,limit]=[[5,3,'pickup',1],[4,4,'van',2],[5,4,'dump',3]][n]
    const site={bays,truck:TRUCKS[kind],...layout(bays,h)}
    const groups=['左斜梁','右斜梁','上横梁','桥面','立柱'].map((_,i)=>site.slots.flatMap((s,k)=>
      [k===bays,k===bays+1,s.kind==='top',s.kind==='bottom',s.kind==='vertical'][i]?[k]:[]))
    return {site,options:['左斜梁','右斜梁','上横梁','桥面','立柱'],groups,limit,
      title:['山地皮卡','邮政货车','矿场重卡'][n],hint:site.truck.weight+' kN · 可加固 '+limit+' 组'}
  }
  if(id===1){
    const loads=[[4,3,5],[4,3,5,4],[3,4,3,5,3]][n],peak=[[4,0,0],[0,4,2,0],[5,0,4,0,0]][n]
    const cap=[9,12,14][n]
    return {loads,peak,cap,options:['面包','花店','茶馆','杂货','书店'].slice(0,loads.length),
      title:['烤箱预热','茶宴','灯会'][n],hint:'每路上限 '+cap+' A · 标签为常用量＋晚高峰'}
  }
  if(id===2){
    const winds=[[6,2,3],[2,6,3],[3,4,8]][n],ridge=[435,485,610][n]
    const terrain={base:65,a1:24,a2:31,a3:12,p1:1,p2:0,p3:2,field:50,goal:7000,ridgeX:3650,ridgeH:ridge}
    return {terrain,winds,options:['西坡','林间','山脚','直飞'],title:['晨风','逆风','暮色'][n],hint:'起飞高度 370 m · 盘旋 42 秒'}
  }
  if(id===3){
    const [work,patience,rush,second]=[[4,2,1,0],[4,4,2,0],[5,3,2,3]][n]
    const jobs=[{id:'茶',work,progress:1,patience:[7,1,6][n],state:'running',station:0},
      {id:'奶',work:rush,urgent:true,patience}]
    if(second)jobs.push({id:'果',work:1,patience:second,urgent:true})
    return {jobs,options:['现在插单','等 1 回合','等 2 回合','做完再接'],title:['赶车','不耐烦的茶客','两张快单'][n],hint:'一只炉子 · 全部送达才过关'}
  }
  if(id===4){
    const counts=[[8,3],[5,6],[3,8]][n]
    return {counts,title:['早高峰','午间','散场'][n],options:[25,35,50,65,75].map(x=>x+'%'),hint:'东西 '+counts[0]+' 辆 · 南北 '+counts[1]+' 辆'}
  }
  if(id===6){
    const state={_rng:1000,events:[]}
    press.env.setup(state,{difficulty:n})
    state.at=[0,5,12][n]
    const order=target(state),{a,b}=rack(state)
    const options=[...a,...b].map(k=>DATA.tiles[k].glyph)
    return {state,order,a,b,options,title:['晨茶','午市','夜灯'][n],
      hint:'补全「'+order.word+'」 · '+DATA.tiles[order.a].zh+' 旁'}
  }
  const r=7000,R=[11000,14500,18000][n],a=(r+R)/2,e=(R-r)/(r+R)
  const {tof}=hohmann(r,R),omega=Math.sqrt(398600.4418/R**3)
  const start=[.32,1.1,.55][n],tol=[.4,.32,.14][n]
  const options=Array.from({length:4+n},(_,i)=>i*10+' 分')
  return {options,start,tol,r,R,a,e,tof,omega,title:['近地站','远航','深空接驳'][n],hint:'航程 '+Math.round(tof/60)+' 分 · 容差 ±'+Math.round(tol*180/Math.PI)+'°'}
}
export function simulate(id,n,plan,full=true,startX=0){
  const l=level(id,n)
  if(id===0){
    const {site,groups,limit}=l
    const steel=plan.flatMap(i=>groups[i])
    const mats=site.slots.map((_,k)=>steel.includes(k)?'steel':'timber')
    const result=truckTest(site,mats,!full,startX)
    const {pass,x,broken}=result
    return {pass,mats,x,broken,detail:pass?(startX>0?'抢修成功 · ':'全程通过 · ')+site.bays*4+' m':
      (full?x+' m 处失稳':'静载失稳')+' · '+(l.options[groups.findIndex(g=>g.includes(broken[0]))]??'腹杆')+'需要补强'}
  }
  if(id===1){
    const els=l.loads.map((v,i)=>({R:120/v,app:l.peak[i]?{from:1,to:2,R:120/l.peak[i]}:null}))
    const lines=[false,true].map(on=>({branches:els.flatMap((_,i)=>on===plan.includes(i)?[[i]]:[])}))
    const states=[0,1].map(t=>lines.map(line=>{
      const {amps,volts}=lineCalc({els},line,full?t:0)
      return {amps:Math.round(amps),lit:amps<=l.cap+1e-8&&line.branches.every(([i])=>lampState(els[i],volts[i])==='lit')}
    }))
    const pass=states[1].every(v=>v.lit)
    return {pass,states,detail:states[1].map((v,i)=>(i?'橙 ':'蓝 ')+v.amps+' A'+(v.lit?'':' 跳闸')).join(' · ')}
  }
  if(id===2){
    const {terrain:T,winds}=l,wind=[0,-3,-4][n],xs=[920,1810,2650]
    const air=({x,time})=>winds.reduce((s,W,i)=>s+(Math.abs(x-xs[i])<185?
      strength({tDusk:340},{tb:-130,L:480,W},time):0),0)
    const g=createGlider({speed:100,altitude:370,wind,air:full?air:({x})=>xs.some(a=>Math.abs(x-a)<185)?6:0,centring:()=>-wind})
    let turn=-1,clearance=Infinity
    const frames=[]
    for(let i=0;i<=340;i++){
      const s=g.snapshot()
      const x=s.x,h=s.altitude
      frames.push({x,h,angle:s.angle,bank:s.bank})
      clearance=Math.min(clearance,h-ground(T,x))
      if(clearance<=0||x>=T.goal)break
      if(turn<0&&x>=xs[plan[0]]){turn=i;g.controls({bank:45})}
      if(i-turn===42&&turn>=0)g.controls({bank:0})
      g.step(1)
    }
    const pass=frames.at(-1).x>=T.goal&&clearance>0
    return {pass,frames,detail:(pass?'最小净空 '+Math.floor(clearance)+' m':clearance<=0?'在 '+Math.round(frames.at(-1).x)+' m 处触山':'错过日落')+' · 有效爬升 '+thermalClimbs(frames.map(f=>f.h))+' 次'}
  }
  if(id===3){
    const game=createScheduler({jobs:l.jobs.map(j=>full?j:{...j,patience:99}),settings:{maxStrikes:1}})
    const frames=[game.snapshot()]
    while(frames.at(-1).status==='playing'){
      const choices=game.actions().map(a=>a.id)
      const pause=full&&plan[0]<3&&frames.at(-1).tick>=plan[0]
      frames.push(game.step(pause&&choices.includes('preempt')?'preempt':choices.includes('dispatch-0')?'dispatch-0':'tick'))
    }
    const s=frames.at(-1)
    return {pass:!s.departed,frames,detail:s.completed+' / '+l.jobs.length+' 单送达 · '+(s.departed?s.jobs.find(j=>j.state==='left').id+' 客离开':s.tick+' 回合')}
  }
  if(id===4){
    const cycle=16,[east,,north]=greens({cycle,junctions:[{share:parseInt(l.options[plan[0]])}]},0)
    let lanes=l.counts.map(count=>Array.from({length:count},(_,i)=>({u:-1-i*3,len:1.5,v:0})))
    const frames=[]
    for(let i=0;i<cycle*20;i++){
      const t=i/20,green=[t<east,t>=east+4&&t<east+4+north]
      lanes=lanes.map((cars,k)=>full?driveLane(cars,[0],.05,green[k]?'green':'red'):
        cars.map(c=>({...c,u:c.u+(green[k]||c.u>0?.55:0)})))
      frames.push({lanes,green})
    }
    const left=lanes.map(c=>c.filter(v=>v.u<0).length)
    return {pass:left.every(v=>!v),frames,detail:'滞留 · 东西 '+left[0]+' 辆 / 南北 '+left[1]+' 辆'}
  }
  if(id===6){
    const {state,order,a,b}=l
    const left=a[plan[0]],right=b[plan[1]-a.length]
    if(!full){
      const pass=left===order.a&&right===order.b
      return {pass,detail:pass?'正确':'错误',glyph:pass?'✓':'×'}
    }
    for(const part of ['a-'+left,'b-'+right]){
      const action=press.actions(state).find(v=>v.id===part)
      press.apply(state,action)
    }
    const {kind,made}=state.events[0]
    const pass=kind==='right'
    return {pass,glyph:made||'？',detail:pass?order.word.replace('□',made)+' · 收到 '+state.coins+' 枚铜钱':
      (made?'试印出了「'+made+'」':'字库里没有这个组合')+' · '+(left===order.a?'保留左边，换右边':'先找表示「'+DATA.tiles[order.a].zh+'」的偏旁')}
  }
  const {start,omega,tof,e,tol}=l
  const frames=Array.from({length:121},(_,i)=>{
    const u=i/120
    return {E:full?solveKepler(Math.PI*u,e):Math.PI*u,angle:full?start+omega*(plan[0]*600+tof*u):Math.PI}
  })
  const gap=Math.abs(Math.atan2(Math.sin(frames.at(-1).angle-Math.PI),Math.cos(frames.at(-1).angle-Math.PI)))
  return {pass:gap<=tol,frames,detail:'交会偏差 '+(gap*180/Math.PI).toFixed(1)+'°'}
}

// A plan is a distinct setup before pressing Play. Toggle order and restarts do
// not inflate the denominator. Keep the generator separate from the evaluator.
export function plans(id,n){
  const {options,limit,a,b}=level(id,n)
  if(id===6)return a.flatMap((_,i)=>b.map((_,j)=>[i,a.length+j]))
  if(id>1)return options.map((_,i)=>[i])
  return Array.from({length:2**options.length},(_,mask)=>
    options.map((_,i)=>i).filter(i=>mask>>i&1)).filter(p=>!limit||p.length<=limit)
}

export function comparePlans(id,n){
  return plans(id,n).map(plan=>({
    plan,basic:simulate(id,n,plan,false).pass,full:simulate(id,n,plan).pass
  }))
}
