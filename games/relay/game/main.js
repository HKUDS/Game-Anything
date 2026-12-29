import {view} from './view.js'
import {init,tick,docks,tuned,codes,clamp,flash,unit,letters} from './rules.js'
import {cue,silence,toggle,ping,horn} from './sound.js'
const $=q=>document.querySelector(q),label=(q,v)=>{$(q).textContent=v},show=(q,on)=>{$(q).hidden=!on}
const draw=view($('canvas')),keys=new Set(),tone=id=>cue(id,document.body)
const langParam=new URLSearchParams(location.search).get('lang'),navLang=(navigator.language||'').toLowerCase()
let missed=null,s=init(),ready=true,paused=false,lang=langParam?langParam==='vi'?'vi':langParam==='en'?'en':'zh-CN':navLang.startsWith('vi')?'vi':navLang.startsWith('zh')?'zh-CN':'en',muted=false,auto=false,goal=null,held=0,toast='',until=0,manual=false
const tr=(zh,eng,vi)=>lang==='vi'?vi??eng:lang==='en'?eng:zh
function ui(){
 const home=s.status==='won',walk=s.mode==='walk',listen=s.mode==='listen',menu=ready||home||paused
 document.body.dataset.mode=ready?'ready':s.mode
 document.documentElement.lang=lang;document.title=tr('09 号中继站','Relay 09','Trạm tiếp sóng 09')
 label('#lang',lang==='zh-CN'?'EN':lang==='en'?'VI':'中文');$('#lang').ariaLabel=tr('切换语言','Switch language','Đổi ngôn ngữ');label('#sound',muted?tr('打开声音','Unmute','Bật tiếng'):tr('静音','Mute','Tắt tiếng'))
 label('#pause',tr('暂停','Pause','Tạm dừng'));show('#pause',!menu)
 show('main',menu);show('header',!menu);show('footer',!menu);show('#pin',!menu&&walk)
 show('#tune',!menu&&listen);show('#aim',!menu&&listen);show('#controls',!menu&&!walk)
 const reply=s.mode==='reply',guide=s.mode==='guide'
 show('#send',listen);show('#lane',guide&&!menu);show('#response',reply&&!menu)
 label('#left',reply?tr('短  •','Dot  •','Ngắn  •'):'←');label('#right',reply?tr('长  ━','Dash  ━','Dài  ━'):'→')
 if(reply){
  const signal=s.route[s.leg].signal
  $('#response').innerHTML=letters[signal]+'　'+codes[signal].split(' ').map((c,i)=>'<span class="'+(i<s.reply.length?'sent':i===s.reply.length?'current':'')+'">'+c+'</span>').join(' ')
 }
 if(menu){
  label('#tag',home?tr('09   /   IN PORT','09   /   IN PORT','09   /   ĐÃ CẬP BẾN'):paused?tr('09   /   PAUSED','09   /   PAUSED','09   /   ĐANG TẠM DỪNG'):tr('09   /   FOG SIGNALS','09   /   FOG SIGNALS','09   /   TÍN HIỆU TRONG SƯƠNG'))
  label('h1',home?tr('渔船靠岸了','Safe in port','Thuyền cá đã cập bến'):paused?tr('已暂停','On hold','Đang tạm dừng'):tr('09 号中继站','Relay 09','Trạm tiếp sóng 09'))
  label('p',paused?tr('航线还在，随时可以接着走。','Your course is saved for this pause.','Tuyến đường vẫn còn, lúc nào cũng đi tiếp được.'):home?tr(s.name+' 号来电：“灯看得很清楚。谢谢你！”',s.name+' is home. You read its name.',s.name+' gọi đến: “Nhìn thấy đèn rất rõ. Cảm ơn bạn!”')+'\n'+s.route.map(r=>letters[r.signal]+'  '+codes[r.signal]).join('     '):tr('“09 号，听得见吗？我们看不见岸了。”\n点亮三盏航标灯，接渔船回港。','A boat is lost in the fog.\nLight three buoys to guide it home.','“09 ơi, nghe thấy không? Chúng tôi không nhìn thấy bờ nữa.”\nThắp sáng ba đèn phao dẫn đường, đón thuyền cá về cảng.'))
  if(home)$('#go').setAttribute('data-ga-ui','restart')
  else $('#go').dataset.gaUi=paused?'resume':'start'
  label('#go',paused?tr('继续','Resume','Tiếp tục'):home?tr('再值一班','Another night','Trực thêm một ca nữa'):tr('接班  →','Step outside  →','Nhận ca  →'))
  return
 }
 label('#leg','09  /  '+s.name.slice(0,s.leg+Number(s.mode==='guide')).padEnd(3,'_').split('').join(' '))
 label('#task',walk?tr(['去右手边的信号台','去甲板左边的信号台','最后一盏，在右前方'][s.leg],'Reach the lit station',['Đến trạm tín hiệu bên tay phải','Đến trạm tín hiệu bên trái boong tàu','Đèn cuối cùng, ở phía trước bên phải'][s.leg]):listen?tr('哪盏灯在发这个信号？','Match the Morse signal','Đèn nào đang phát tín hiệu này?'):reply?tr('按长短回电','Echo the signal','Bấm ngắn dài để hồi đáp'):tr('把船稳在航道里','Counter the current','Giữ thuyền trong luồng tàu'))
 label('#pin',tr('去中继台','Walk here','Đến trạm tiếp sóng'));label('#send',tr('点灯','Light buoy','Thắp đèn'))
 if(listen){
  const r=s.route[s.leg]
  $('#pattern').innerHTML=letters[r.signal]+'  '+codes[r.signal].split(' ').map(c=>'<i class="'+(c==='•'?'':'long')+'"></i>').join('')
  $('#scale').innerHTML='<div id="needle"></div>'
  for(const l of r.lights){
   const b=document.createElement('button');b.textContent=String(1+r.lights.indexOf(l));b.style.left=(50+l.angle*1.25)+'%'
   b.onclick=()=>{manual=false;goal=l.angle};$('#scale').append(b)
  }
 }
 hint()
}
function hint(){
 if(tuned(s)!==missed)until=0
 const v=s.time<until?toast:s.mode==='walk'?tr('点击中继台，或用方向键移动','Tap the marker or use arrow keys','Chạm trạm tiếp sóng, hoặc dùng phím mũi tên để di chuyển'):s.mode==='reply'?tr('圆点按「短」，横线按「长」。','Repeat the pattern with Dot and Dash','Chấm tròn bấm «Ngắn», vạch ngang bấm «Dài».'):s.mode==='guide'?(Math.abs(s.steer)>=1.08?(s.steer>0?tr('往左开，回到蓝色航道。','Steer left to resume','Lái sang trái, quay lại luồng xanh.'):tr('往右开，回到蓝色航道。','Steer right to resume','Lái sang phải, quay lại luồng xanh.')):tr('左右拖动海面或按箭头，让船留在蓝色区域。','Drag or hold the arrows to stay in the blue lane','Kéo mặt biển sang trái phải hoặc bấm phím mũi tên, giữ thuyền trong vùng xanh.')):tuned(s)?tr('比一比上面的灯号。相同就点灯。','Light it if the patterns match','So với mã đèn ở trên. Giống nhau thì thắp đèn.'):tr('选一个浮标，听听它的长短音。','Select a buoy to hear its signal.','Chọn một phao, nghe tiếng ngắn dài của nó.')
 if($('#hint').textContent!==v)label('#hint',v)
}
function clear(){keys.clear();auto=false;held=0;goal=null}
function pause(){
 if(ready||s.status==='won')return
 paused=!paused;clear();silence(paused);ui()
}
function start(seed=1+Math.floor(Math.random()*120)){
 if(paused)return pause()
 clear();manual=false;ready=false;until=0;s=init(seed);silence(false);tone('start');ui()
}
function advance(dt,x,z,send=false){
 if(paused||ready||s.status!=='playing')return
 let prev=s.age
 const before=tuned(s)
 tick(s,dt,x,z,send)
 // Start at the first pulse when the receiver locks, even midway through a cycle.
 if(s.mode==='listen'&&tuned(s)&&before!==tuned(s)){s.age=dt;prev=0}
 if(dt>0&&((s.mode==='reply'&&!s.reply&&s.age<2)||s.mode==='listen')){
  const hit=tuned(s)
  if(hit){
   let offset=0
   for(const c of codes[hit.code].split(' ')){
    if(prev%3<offset&&s.age%3>=offset||offset===0&&(prev%3>s.age%3||prev===0))ping(c!=='•')
    offset+=(c==='•'?unit:3*unit)+unit
   }
  }
 }
 if(s.event==='retry'){
  toast=tr('刚才那声发错了。从头再来。','Listen and try again','Tiếng vừa rồi phát sai. Làm lại từ đầu.');missed=tuned(s);until=s.time+1.8;tone('costly');ui()
 }else if(s.event==='note'){until=0;ui()}
 else if(s.event==='tune'||s.event==='wrong'){
  toast=s.event==='wrong'?tr('节奏不对，再听听旁边那盏。','Different rhythm. Try another.','Nhịp không đúng, nghe thử đèn bên cạnh.'):tr('先对准一盏灯','Tune to a buoy first','Ngắm vào một đèn trước đã')
  missed=tuned(s);until=s.time+1.6;tone('costly')
 }else if(s.event){
  clear();until=0;tone(({listen:'sync',receive:'sync',lit:'success',home:'win',next:'step'})[s.event])
  if(s.event==='home')horn()
  ui()
 }
}
function replyKey(d){
 manual=false;ping(d>0);advance(0,0,0,d>0?'long':'short')
}
function send(){manual=false;if(s.mode==='listen')advance(0,0,0,true)}
function steer(){
 let x=held||Number(keys.has('right'))-Number(keys.has('left')),z=Number(keys.has('down'))-Number(keys.has('up'))
 if(auto){const [a,b]=docks[s.leg];x=a-s.x;z=b-s.z}
 if(goal!==null)x=clamp((goal-s.angle)*5,-1,1)
 return [x,z]
}
function frame(dt,t){
 if(!manual&&!ready&&!paused){
  let left=dt
  while(left>0){const d=Math.min(.016,left);advance(d,...steer());left-=d}
 }
 const pos=draw(s,t,ready,dt)
 if(ready||paused)return
 if(pos){$('#pin').style.left=clamp(pos[0],17,83)+'%';$('#pin').style.top=clamp(pos[1],27,82)+'%'}
 if(s.mode==='guide'){
  $('#ship').style.left=(50+s.steer*14)+'%'
  $('#rate').style.width=(100*s.progress)+'%'
  const changing=s.progress>.32&&s.progress<.46
  label('#drift',changing?tr('海流快转向了','Current turning soon','Dòng hải lưu sắp đổi hướng'):s.drift>0?tr('海流 →','Flow →','Hải lưu →'):tr('← 海流','← Flow','← Hải lưu'))
 }
 if(s.mode==='listen'){
  $('#needle').style.left=50+s.angle*1.25+'%'
  const h=tuned(s)
  for(const [i,b] of [...document.querySelectorAll('#scale button')].entries()){
   const l=s.route[s.leg].lights[i]
   b.classList.toggle('locked',l===h)
  }
  $('#aim').style.borderColor=h?'#71ffe7':'#ffcc88'
  $('#aim').style.boxShadow=h&&flash(h.code,s.age)?'0 0 25px #ffee9b':'none'
 }
 hint()
}
$('#go').onclick=()=>start();$('#lang').onclick=()=>{lang=lang==='zh-CN'?'en':lang==='en'?'vi':'zh-CN';until=0;ui()}
$('#sound').onclick=()=>{muted=toggle();silence(paused);ui()};$('#pause').onclick=pause
$('#pin').onclick=()=>{manual=false;auto=true};$('#send').onclick=send
for(const [q,d] of [['#left',-1],['#right',1]]){
 const b=$(q)
 b.onpointerdown=e=>{if(s.mode==='reply')return replyKey(d);manual=false;goal=null;pressedAt=s.time;held=d;b.setPointerCapture(e.pointerId)}
 b.onlostpointercapture=()=>{
   if(held&&s.time-pressedAt<.16){
    if(s.mode==='guide')s.steer=clamp(s.steer+d*3.9*(.16-(s.time-pressedAt)),-3.2,3.2)
    if(s.mode==='listen'){
      const lights=s.route[s.leg].lights.map(l=>l.angle).filter(a=>(a-s.angle)*d>1)
      if(lights.length)goal=d>0?lights[0]:lights.at(-1)
    }
   }
   held=0
 }
}
let origin,pressedAt=0
// A thumb can steer directly on the water, without covering the course indicator.
function rudder(x){
 if(s.mode==='guide'&&origin)held=clamp((x-origin[0])/Math.max(44,innerWidth*.1),-1,1)
}
$('canvas').onpointerdown=e=>{
 if(paused||ready)return
 manual=false;origin=[e.clientX,e.clientY,s.angle];auto=false
 e.target.setPointerCapture(e.pointerId)
}
$('canvas').onpointermove=e=>{
 if(!origin)return
 rudder(e.clientX)
 const [x,y,a]=origin
 if(s.mode==='listen')goal=clamp(a+(e.clientX-x)*85/innerWidth,-39,39)
 else if(s.mode==='walk'){
  keys.clear()
  if(Math.abs(e.clientX-x)>12)keys.add(e.clientX>x?'right':'left')
  if(Math.abs(e.clientY-y)>12)keys.add(e.clientY>y?'down':'up')
 }
}
$('canvas').onpointerup=e=>{
 if(!origin||Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>10||s.mode!=='listen')return
 const aspect=innerWidth/innerHeight
 const yaw=s.angle+Math.atan((e.clientX*2/innerWidth-1)*aspect*Math.tan((aspect<.85?69:39)*Math.PI/360))*180/Math.PI
 const lights=s.route[s.leg].lights
 const pick=lights.reduce((a,b)=>Math.abs(a.angle-yaw)<Math.abs(b.angle-yaw)?a:b)
 if(Math.abs(pick.angle-yaw)<7)goal=pick.angle
}
$('canvas').onlostpointercapture=()=>{origin=null;if(s.mode==='guide')held=0;keys.clear()}
const direction=k=>({w:'up',s:'down',a:'left',d:'right'})[k]||k.replace('arrow','')
addEventListener('keydown',e=>{
 const d=direction(e.key.toLowerCase())
 if(e.key==='Escape'&&!e.repeat)return pause()
 if(['Enter',' '].includes(e.key)){
  e.preventDefault();if(!e.repeat)ready||paused||s.status==='won'?start():send()
 }else if(['left','right','up','down'].includes(d)){
  if(s.mode==='reply'){if(!e.repeat&&(d==='left'||d==='right'))replyKey(d==='left'?-1:1);return}
  manual=false;auto=false;goal=null;keys.add(d)
 }
})
addEventListener('keyup',e=>keys.delete(direction(e.key.toLowerCase())))
addEventListener('blur',()=>{clear();origin=null})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused)pause()})
window.__GA__={version:1,state:()=>({...structuredClone(s),ready}),status:()=>ready?'ready':paused?'paused':s.status,
 reset(seed=1){paused=false;start(seed);manual=true},
 step(a){manual=true;advance(.1,Number(a==='right')-Number(a==='left'),Number(a==='down')-Number(a==='up'),['short','long'].includes(a)?a:a==='send');return s.status}}
ui()
let last=performance.now(),t=0
function loop(now){
 const dt=Math.min(.12,(now-last)/1000);last=now
 if(!paused){t+=dt;frame(dt,t)}
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
