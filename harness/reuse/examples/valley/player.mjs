import {contains} from '../../community/hub-contains/behavior.mjs'
import {level,simulate,chapters,comparePlans} from './levels.mjs'
import {illustrator} from './art.mjs'
import {createChiptune} from './parts/music.mjs'
import {createCuePlayer} from './parts/cues.mjs'

const $=s=>document.querySelector(s)
const draw=illustrator($('canvas')),cleared=new Set()
let id,n,l,plan,full=true,result,start,duration,running,muted=false,ctx,cues,music
let truckX,braked,warning,lastFrame,edited,impact
function sound(name){
  if(muted||!window.AudioContext)return
  ctx??=new AudioContext()
  ctx.resume()
  cues??=createCuePlayer({context:ctx,gain:.6})
  music??=createChiptune({context:ctx,gain:.38})
  if(name==='run'){
    music.stop()
    if(full)music.schedule({steps:16,bpm:103+id*5,transpose:n*2})
    else cues.play('send')
  }else cues.play(name)
}
function button(parent,text,fn){
  const b=document.createElement('button')
  b.textContent=text;b.onclick=fn;$(parent).append(b)
  return b
}
function active(b,v){b.setAttribute('aria-pressed',String(v))}
chapters.forEach(([name],i)=>button('nav',name,()=>openLevel(i,0)))
for(let i=0;i<3;i++)button('#track',i+1,()=>openLevel(id,i))
function openLevel(i,j){
  id=i;n=j;l=level(i,j)
  history.replaceState(null,'','#'+(id+1)+'-'+(n+1))
  plan=id===6?[l.a.length-1,l.a.length]:id===1?[1]:id===2?[3]:id===3?[3]:[0]
  $('#choices').replaceChildren()
  l.options.forEach((text,k)=>{
    const b=button('#choices',text,()=>{
      if(id===6)plan[k<l.a.length?0:1]=k
      else if(id>1)plan=[k]
      else if(plan.includes(k))plan=plan.filter(v=>v!==k)
      else plan=plan.concat(k).slice(-(l.limit??Infinity))
      if(id===0&&running&&full){
        result=simulate(id,n,plan,true,truckX)
        edited=true;warning=false;update()
        sound(result.pass?'good':'tool')
      }else{clear();sound('add')}
    })
    if(id===6&&k===l.a.length)b.className='split'
    if(id===1){b.className='line';b.textContent+=' '+l.loads[k]+(l.peak[k]?'+'+l.peak[k]:'')}
  })
  $('#routes').replaceChildren()
  $('canvas').style.cursor=id<3?'pointer':'default'
  clear()
}
function clear(){
  running=false;result=null;impact=null;music?.stop()
  update()
}
function update(){
  if($('details').open)design()
  const [,name,goal,base,advanced]=chapters[id]
  $('h1').textContent=name+' · '+l.title
  $('#hint').textContent=l.hint
  for(const [key,idx] of [['nav',id],['#track',n],['#choices',null]]){
    Array.from($(key).children).forEach((b,i)=>{
      active(b,idx===null?plan.includes(i):i===idx)
      if(key==='#track')b.classList.toggle('cleared',cleared.has(id*3+i))
    })
  }
  active($('#basic'),!full);active($('#full'),full)
  $('#run').disabled=running&&!(id===0&&full)
  $('#run').textContent=running?'演示中…':result?'再试一次':['发车 →','营业 →','起飞 →','开炉 →','放行 →','出发 →','试印 →'][id]
  if(id===0&&full&&running)$('#run').textContent=braked?'继续开 →':'刹车'
  $('#next').hidden=!full||running||!result?.pass
  $('#message').textContent=running?(full?advanced:base):result?
    (result.pass?'通过 · ':'未通过 · ')+result.detail:goal
  if(id===0&&full&&running)$('#message').textContent=braked?'已刹车 · 点桥梁调换钢夹，再继续开':warning?'木梁即将断裂！点闪烁处加固':result.pass?'桥身稳定 · 正在过河':'盯紧前方木梁，留意红色警报'
  $('#compare').textContent=full?advanced:base
  if(result&&!running){
    const other=simulate(id,n,plan,!full)
    $('#compare').textContent=(id===0&&edited?'按最终配装重新出发 · ':'同一方案 · ')+(full?'基础规则':'加入组件')+(other.pass?'通过':'失败')+' · '+other.detail
  }
  $('#score').textContent='已过关 '+cleared.size+' / '+chapters.length*3
}
function design(){
  if(!$('#routes').childElementCount){
    const rows=comparePlans(id,n)
    const basic=rows.filter(r=>r.basic).length,wins=rows.filter(r=>r.full).length
    $('#count').textContent='共 '+rows.length+' 种方案 · 基础规则可过 '+basic+' 种 · 加入组件可过 '+wins+' 种'
    $('#guide').textContent=[
      '固定钢材预算，换车重和桥跨。双轴经过时会逐根检验，失败处标红。青色是已经加固的部分。',
      '店铺数逐关增加。只改总功率上限容易让分组失去意义，所以各家在晚高峰增加的用电量也不同。下列方案列出橙线店铺。',
      '山脊逐关抬高。试着对比直飞和盘旋，观察航迹与最低净空。',
      '第一关学习插单，第二关原客也快等不住，第三关要兼顾两杯快单。红围巾表示正在制作。',
      '一个周期只有 8 秒绿灯可分。提高一侧占比会挤占另一侧，优先照顾长队。',
      '每过 10 分钟，空间站就会移过一段角度。后两关逐步收窄金色接驳区。',
      '第一题固定一个部件，之后扩大字盘。基础版只报对错，试印版能指出可保留的部件。'
    ][id]
    for(const row of rows){
      const text=row.plan.map(i=>l.options[i]).join(' + ')||(id?'全部蓝线':'不加固')
      const b=button('#routes',(row.full?'✓ ':'× ')+text,()=>{
        plan=[...row.plan];full=true;clear()
        $('#controls').scrollIntoView({block:'center'})
      })
      b.dataset.win=row.full
      b.dataset.key=row.plan.join(',')
    }
  }
  const key=plan.slice().sort((a,b)=>a-b).join(',')
  for(const b of $('#routes').children)active(b,b.dataset.key===key)
}
$('details').ontoggle=()=>{if($('details').open)design()}
function play(){
  result=simulate(id,n,plan,full)
  start=performance.now();running=true
  lastFrame=start;truckX=-1.8;braked=false;warning=false;edited=false;impact=null
  duration=[3000,2300,4000,3200,4100,3200,1400][id]
  update();sound('run')
}
function compare(mode){
  if(full===mode)return
  full=mode
  if(result)play()
  else update()
}
$('canvas').onclick=e=>{
  const rect=e.currentTarget.getBoundingClientRect()
  const x=(e.clientX-rect.left)*1120/rect.width,y=(e.clientY-rect.top)*460/rect.height
  let index=-1
  if(id===0){
    const {nodes,slots,bays}=l.site,scale=700/(bays*4)
    let nearest=28
    l.groups.forEach((g,i)=>g.forEach(k=>{
      const {a,b}=slots[k],from=nodes[a],to=nodes[b]
      const dx=(to.x-from.x)*scale,dy=(from.y-to.y)*scale
      const px=x-210-from.x*scale,py=y-288+from.y*scale
      const u=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy)))
      const distance=Math.hypot(px-u*dx,py-u*dy)
      if(distance<nearest){nearest=distance;index=i}
    }))
  }else if(id===1||id===2){
    index=l.options.findIndex((_,i)=>{
      const cx=id===1?560+190*(i-(l.options.length-1)/2):[193,319,438,1056][i]
      const w=id===1?92:55
      return contains([[cx-w,50,cx+w,397]],x,y)
    })
  }
  if(index>=0)$('#choices').children[index].click()
}
$('#basic').onclick=()=>compare(false)
$('#full').onclick=()=>compare(true)
$('#audio').onclick=()=>{
  muted=!muted
  $('#audio').textContent=muted?'♪ 已静音':'♪ 声音开'
  if(muted)music?.stop()
  cues?.setMuted(muted)
  if(!muted)sound('good')
}
$('#reset').onclick=()=>openLevel(id,n)
$('#run').onclick=()=>{
  if(id===0&&full&&running){
    braked=!braked;update();sound(braked?'remove':'send')
  }else play()
}
$('#next').onclick=()=>openLevel((id+Number(n===2))%chapters.length,(n+1)%3)
function frame(now){
  let u=result?Math.min(1,Math.max(0,(now-start)/duration)):0
  if(id===0&&result){
    const end=result.x+(result.pass?2:0)
    if(running){
      const near=full&&!result.pass&&end-truckX<=3.5
      if(near&&!warning){warning=true;update();sound('ask')}
      const dt=Math.min(.075,Math.max(0,now-lastFrame)/1000)
      if(!braked)truckX=Math.min(end,truckX+dt*(near?1.12:6))
      lastFrame=now
    }
    u=truckX>=end?1:0
    result.position=truckX
    result.warning=warning&&u===0
    result.braked=braked
  }
  if(running&&u===1){
    impact=now
    running=false
    if(full&&result.pass)cleared.add(id*3+n)
    sound(result.pass?'win':'lose');update()
  }
  draw(id,l,plan,result,u,now/1000,impact===null?-1:(now-impact)/1000,full)
  requestAnimationFrame(frame)
}
const match=location.hash.match(/^#([1-7])-([1-3])$/)
openLevel(match?match[1]-1:0,match?match[2]-1:0)
requestAnimationFrame(frame)
