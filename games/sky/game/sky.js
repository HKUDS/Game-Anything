import {T,v,scene,canvas,camera,group,box,cyl,orb,rock,line,mesh,ring,glow,lit,mat,batch,world,look,run,ui,tr,tone,chime,portrait,time,pi,tau,point,w,h,rng,ease,clamp,label,project,$} from './core.js'
import {valley,envelope} from './valley.js'
const weather=valley(),balloon=group(),hot=envelope(balloon),scarlet=0xd64e31,cream=0xfff6d0
const others=[[-14,11,-47],[13,14,-62],[12,8,-38]].map(([x,y,z],i)=>{
 const g=group(scene,x,y,z);g.scale.setScalar(.49+i*.08)
 box(g,0x905233,0,.1,0,2,1.5,1.5);return envelope(g)
})
const launchPad=group(scene,0,6.9,0)
for(let i=0;i<20;i++){
 const x=i*.52-5
 box(launchPad,[0x5d3526,0x7c4e35,0x925d41][i%3],x,0,3,.505,.2,8.5)
 for(const z of [-.84,1.8])cyl(launchPad,0x38312e,x,.105,z,.033,.02)
}
for(let side of [-1,1]){
 const post=side*3.4
 cyl(launchPad,0x814b34,post,.1,-1,.145,3.2)
 for(let i=0;i<6;i++)ring(launchPad,0xc8955d,post,1.18+i*.053,-1,.154,.032)
 for(let i=0;i<94;i++){
  const x=side*(2.46+rng()*2.6),z=-1.7+rng()*1.72,h=.12+rng()*1.3
  line(launchPad,0xa79b47,[x,-.2,z],[x+.1,h,z],.019)
  for(let j=0;j<5;j++)orb(launchPad,i%8?0xf6ce77:0xe7482b,x+.1+.063*Math.sin(j*3),h+j*.036,z,.032,.083,.033).rotation.z=.47*Math.sin(j*3)
  orb(launchPad,0x759a33,x+.16,h*.44,z,.05,h*.36,.06).rotation.z=.48
 }
}
batch(launchPad)
const basket=group(balloon)
const leather=0x6d3424,brass=0xe5a143
for(let d of [-1,1]){
 cyl(basket,0x563421,d*.38,2.05,0,.17,.28)
 for(let j=0;j<4;j++)ring(basket,brass,d*.38,1.95+j*.067,0,.178,.021)
}
cyl(basket,leather,0,2.21,0,.972,.18)
for(const side of [-1,1]){
 box(basket,0x754222,0,-.54,side*1.14,3.12,1.38,.098)
 box(basket,0x76411e,side*1.53,-.54,0,.11,1.38,2.29)
 line(basket,leather,[-1.56,.209,side*1.196],[1.56,.209,side*1.196],.125)
 line(basket,leather,[side*1.56,.209,-1.196],[side*1.56,.209,1.196],.125)
 for(let j=0;j<16;j++){
  const y=-1.19+j*.087,c=[0xc07b3b,0xd89753,0xac6634,0xcc8844][j%4]
  for(let n=-11;n<=11;n++){
   const z=side*(1.197+((n+j)&1)*.021)
   line(basket,c,[n*.134-.067,y,z],[n*.134+.067,y,z],.044)
  }
  line(basket,c,[side*1.608,y,-1.14],[side*1.608,y,1.14],.041)
 }
 for(let n=-8;n<=8;n++)line(basket,0x995525,[side*1.63,-1.22,n*.131],[side*1.63,.15,n*.131],.022)
 for(const d of [-1,1]){
  orb(basket,leather,side*1.56,.2,d*1.196,.131,.131,.131)
  box(basket,leather,side*1.39,-.52,d*1.26,.156,1.46,.075)
  for(let y of [-1.14,.013])orb(basket,brass,side*1.39,y,d*1.304,.038,.039,.019)
  for(let k=0;k<5;k++)ring(basket,brass,side*(1.437-k*.018),.344+.044*k,d*(1.07-k*.012),.048,.018)
 }
}
box(basket,leather,0,-1.23,0,3.31,.13,2.54)
batch(basket)
box(balloon,0xfffcde,0,-.52,1.27,1.22,.78,.06)
for(let j of [-1,1])line(balloon,0xc44925,[0,-.64,1.32],[j*.59,-.19,1.32],.038)
const pilot=group(balloon,0,.42,.08)
orb(pilot,0x106484,0,.03,.68,.43,.44,.32)
orb(pilot,0xec4b28,0,.33,.68,.38,.116,.36)
line(pilot,0xec4b28,[-.17,.33,.96],[-.28,.02,1.09],.084)
orb(pilot,0xffc289,0,.74,.68,.42,.44,.42)
orb(pilot,0x174660,0,1.02,.68,.49,.33,.51)
for(const d of [-1,1]){
 orb(pilot,0x361d1e,d*.14,.75,1.067,.042,.057,.054)
 orb(pilot,0xfff9da,d*.14-.01,.77,1.118,.014,.014,.009)
 line(pilot,0x9a4234,[d*.085,.602,1.076],[0,.57,1.075],.014)
 orb(pilot,0x432c20,d*.216,1.04,1.081,.186,.178,.11)
 orb(pilot,0x91c5c8,d*.216,1.04,1.146,.147,.139,.072)
 orb(pilot,0xffffff,d*.216-.052,1.1,1.206,.038,.024,.018)
 orb(pilot,0xef9075,d*.234,.65,1.01,.063,.027,.036)
 orb(pilot,0x173248,d*.415,.81,.67,.098,.194,.19)
 box(balloon,0x764731,d*1.46,-.47,1.26,.1,1.58,.09)
}
line(pilot,0x13334b,[-.08,1.05,1.13],[.08,1.05,1.13],.043)
const cap=group(pilot)
for(let i=-4;i<=4;i++)orb(cap,0x523023,i*.084,.927+.07*Math.cos(i),.974-Math.abs(i)*.021,.091,.078,.105)
for(let d of [-1,1]){
 orb(cap,0xa3612b,d*.469,.82,.67,.064,.151,.16)
 orb(cap,0xe5ac68,d*.519,.82,.67,.021,.082,.088)
 line(cap,0x9d552e,[d*.37,1,.84],[d*.47,.86,.59],.043)
}
batch(cap)
const collar=group(pilot)
for(let i=0;i<8;i++)orb(collar,0xffbc55,-.275+i*.078,.32,1.009-Math.abs(3.5-i)*.019,.016,.021,.017)
batch(collar)
orb(balloon,0xac3023,0,-.634,1.352,.118,.108,.044)
orb(balloon,brass,0,-.634,1.391,.049,.049,.01)
for(let d of [-1,1])line(balloon,0xd6a46b,[d*.59,-.868,1.314],[d*.22,-.51,1.314],.009)
line(pilot,0x127090,[-.32,.14,.65],[-.49,.072,1.15],.129)
orb(pilot,0xffc38b,-.49,.065,1.19,.151,.125,.149)
const arm=group(pilot,.34,.15,.68)
cyl(arm,0x127090,0,.29,.05,.12,.58);orb(arm,0xffc38b,0,.64,.05,.14,.15,.15)
const paper=group(scene)
function fold(a,b,d,col){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...d],3));geo.computeVertexNormals()
 mesh(paper,geo,mat(col,{side:T.DoubleSide}))
}
for(const f of [-1,1]){
 const nose=[0,.04,-1.22],tip=[f*.93,.17,.77],tail=[f*.09,0,.44]
 fold(nose,tip,tail,f===1?0xfffbea:0xffefca)
 fold(nose,tail,[0,-.38,.69],0xca8c63)
 fold([.34*f,.093,-.45],[.68*f,.15,.35],[.46*f,.133,.07],0xe74730)
}
const linePast=Array.from({length:31},()=>orb(scene,lit(0xffcf73),0,0,0,.054,.054,.054))
const preview=Array.from({length:13},()=>orb(scene,lit(0xffffff),0,0,0,.051,.051,.051))
// An articulated windsock bends towards the downwind side of the launch point.
const sock=group(scene)
cyl(sock,0x85503a,0,1.04,0,.042,2.1)
orb(sock,0xf6b64c,0,2.12,0,.083,.083,.083)
let joint=group(sock,0,2.063,0)
const fabric=[]
for(let k=0;k<7;k++){
 const segment=group(joint)
 const tube=cyl(segment,k%2?0xfff7df:0xe44925,.097,0,0,.19-k*.014,.206,.204-k*.014)
 tube.rotation.z=-pi/2
 fabric.push(segment)
 joint=group(segment,.194,0,0)
}
const wind=Array.from({length:10},(_,i)=>{
 const g=group(),c=lit(0xfff5c4,{transparent:true,opacity:.59})
 for(let j=0;j<8;j++){
  const y=j=>.05*Math.sin(j*.72+i)
  line(g,c,[j*.12,y(j),0],[(j+1)*.12,y(j+1),0],.014)
 }
 return batch(g)
})
const trips=[[0,8,23,0],[3.8,9.1,25,1.65],[-3,8.5,27,-2.35],[1,10,31,-2.2],[-2,9.5,32,2.25]]
// A feather sits on the ideal arc. Catching it asks for more accuracy than delivery.
const feather=group(),gold=lit(0xffca38),ivory=lit(0xfff6ad)
line(feather,ivory,[0,-.64,0],[0,.59,0],.024)
for(let i=0;i<11;i++)for(const d of [-1,1]){
 const a=.18*Math.sin((i+1)*pi/12)
 line(feather,i%4?gold:ivory,[0,-.4+i*.084,0],[d*a,-.23+i*.084,0],.042)
}
feather.scale.setScalar(1.28)
glow(feather,0xff9e21,0,0,-.05,2.25,.46)
for(let i=0;i<4;i++){
 const star=group(feather,i%2?.35:-.33,.48-i*.29,.07)
 line(star,ivory,[-.069,0,0],[.069,0,0],.012)
 line(star,ivory,[0,-.11,0],[0,.11,0],.012)
}
const dust=Array.from({length:18},(_,i)=>orb(scene,i%2?ivory:gold,0,0,0,.03,.03,.03))
const quills=new Set()
let grabbed=false,burst=-10,anchor=null
let nearMiss=0,leg,aim,mode,age,flight,previous,attempts,why,drag=false
const origin=v(0,8.2,0)
function at(t,dir=aim){
 const [, , ,force]=trips[leg]
 return v(dir.x*t+.5*force*t*t,origin.y+dir.y*t-1.03*t*t,-t*10-leg*7)
}
function load(n){
 if(n===0){quills.clear();attempts=0}
 leg=n;nearMiss=0;const [x,y,z]=trips[n];balloon.position.set(x,y,-z-n*7);launchPad.position.z=-n*7
 const t=z/10,F=trips[n][3]
 feather.position.copy(at(t*.58,{x:x/t-F*t/2,y:(y-origin.y)/t+1.03*t}))
 grabbed=false;burst=-10
 mode='aim';aim={x:0,y:2.1};previous=null;age=0;flight=0;why=null;menu()
}
function launch(){
 if(mode!=='aim')return
 grabbed=false;mode='flying';age=0;attempts++;tone(380,.46,.032);tone(523,.45,.031,.1);menu()
}
function menu(){
 const [x,y,z,F]=trips[leg],end=mode==='caught'&&leg===4
 ui(tr('山谷邮差','Air Mail','Thư bay'),(leg+1)+' / 5    ·    '+(!F?tr('无风','Calm','Không gió'):F>0?tr('风往右吹 →','Wind →','Gió thổi sang phải →'):tr('← 风往左吹','← Wind','← Gió thổi sang trái'))+(quills.size?tr('  ·  金羽毛 '+quills.size,'  ·  Feathers '+quills.size,'  ·  Lông vũ vàng '+quills.size):''),
 mode==='aim'?why?why():(nearMiss?tr('金色是上次的航迹，白点是这次的。','Gold shows the last flight. White shows the new one.','Màu vàng là đường bay lần trước, chấm trắng là lần này.'):tr('拖动瞄准信封，顺路捡根金羽毛。','Aim for the basket. Try to catch the feather too.','Kéo để ngắm phong bì thư, tiện đường nhặt một chiếc lông vũ vàng.')):mode==='flying'?'':mode==='miss'?why?why():'':end?tr('五封信都送到了！一路捡到 '+quills.size+' 根金羽毛。','All five delivered! '+quills.size+' golden feathers.','Cả năm lá thư đều đã giao đến! Dọc đường nhặt được '+quills.size+' chiếc lông vũ vàng.'):tr(['“收到了！下一封送去绿气球。”','“是外婆寄来的！”','“信封里还有一朵干花。”','“最后一封信，给橙色气球上的人。”'][leg],['“Got it! The green balloon is next.”','“It’s from Grandma!”','“There’s a pressed flower inside!”','“The last letter goes to the orange balloon.”'][leg],['“Nhận được rồi! Lá tiếp theo gửi đến khinh khí cầu xanh lá.”','“Là bà ngoại gửi đến đấy!”','“Trong phong bì còn có một bông hoa khô.”','“Lá thư cuối cùng, gửi người trên khinh khí cầu cam.”'][leg]),
 mode==='aim'?[[tr('放飞','Launch','Thả bay'),launch,true,'go']]:mode==='caught'?[[end?tr('再送一次','Play again','Gửi lại lần nữa'):tr('下一封','Next letter','Lá thư tiếp theo'),()=>load((leg+1)%5),true,'next']]:[])
}
function frame(dt){
 age+=dt;weather(time,leg);hot(time,leg);others.forEach((fn,i)=>fn(time,i+1))
 const [x,y,z,F]=trips[leg],duration=z/10
 if(mode==='flying'){
  const pass=duration*.58
  if(flight<pass&&age>=pass&&at(pass).distanceTo(feather.position)<.54){
   grabbed=true;burst=time;tone(880,.55);tone(1320,.46,.03,.1)
  }
  flight=Math.min(age,duration)
  if(flight>=duration){
   const a=at(duration),dx=a.x-x,dy=a.y-y,ok=Math.abs(dx)<1.78&&Math.abs(dy)<1.47
   mode=ok?'caught':'miss';age=0
   if(ok){if(grabbed)quills.add(leg);chime()}
   else{
    nearMiss++;previous={...aim}
    why=()=>Math.abs(dx)>Math.abs(dy)?dx>0?tr('飞到右边去了。朝左挪一点。','Aim a little left.','Bay lệch sang phải rồi. Dịch sang trái một chút.'):tr('偏左了。朝右挪一点。','Aim a little right.','Lệch sang trái rồi. Dịch sang phải một chút.'):dy>0?tr('太高了，把机头压低一点。','Aim lower.','Cao quá, hạ mũi máy bay xuống một chút.'):tr('没飞够高。把机头抬一点。','Aim higher.','Bay chưa đủ cao. Nâng mũi máy bay lên một chút.')
    tone(196,.7)
   }
   menu()
  }
 }
 if(mode==='miss'&&age>1.22){mode='aim';flight=0;menu()}
 feather.visible=mode==='aim'||mode==='flying'&&!grabbed&&flight<duration*.58+.19
 feather.rotation.z=-.53+.18*Math.sin(time*3)
 const fade=clamp((time-burst)/.8)
 dust.forEach((o,i)=>{
  o.visible=fade<1
  if(!o.visible)return
  const a=i*2.4,r=(.55+i%4*.3)*fade
  o.position.copy(feather.position).add(v(Math.cos(a)*r,Math.sin(a)*r,1-10*fade))
  o.scale.setScalar(.067*(1-fade))
 })
 const p=at(flight),glide=mode==='caught'?ease(age/1.2):0,back=portrait?7.5:5.4
 const pull=mode==='caught'?ease(age/2.5):0
 p.y=Math.max(.38,p.y)
 paper.position.copy(p)
 if(glide)paper.position.lerp(balloon.position.clone().add(v(0,.3,1)),glide)
 paper.scale.setScalar(1-glide*.87);paper.visible=glide<.95
 paper.rotation.set(Math.atan2(aim.y-2.06*flight,10),-Math.atan2(aim.x+F*flight,10),-.1*aim.x+.044*Math.sin(time*3),'YXZ')
 const u=flight/duration,off=(1-u)*(1.54+.16*Math.sin(time*.43))+(portrait?.9:2.68)*Math.sin(u*pi)+glide*(portrait?.48:1.51)
 look(p.x*.84+off,p.y+1.25+1.1*u+pull-.42*glide,p.z+back+pull*10+glide*1.7, p.x*.8+(portrait?x*.15*(1-u):0),p.y+.7+u*.42+pull*3.7-.22*glide,p.z-6,portrait?58:51)
 
 pilot.rotation.z=.047*Math.sin(time*2.1)
 pilot.rotation.y=.14*Math.sin(time*1.63)
 arm.rotation.z=-.83+.48*Math.sin(time*(mode==='caught'?12:3))
 balloon.rotation.z=.043*Math.sin(time*1.75)
 preview.forEach((o,j)=>{o.visible=mode==='aim';o.position.copy(at((j+1)*duration*(.05+.008*Math.min(3,nearMiss))))})
 linePast.forEach((o,i)=>{o.visible=mode==='aim'&&!!previous;if(o.visible)o.position.copy(at(i/30*duration,previous))})
 sock.visible=mode==='aim'
 sock.position.set((F<0?1:-1)*(portrait?1.23:2.82),7,-1.18-leg*7)
 sock.rotation.y=F<0?pi:0
 fabric.forEach((piece,i)=>{
   piece.rotation.z=i===0?(F?-.41/Math.abs(F):-1.41):.107*Math.sin(time*5.3-i*.77)
   piece.rotation.y=.066*Math.sin(time*3-i*.84)
 })
 wind.forEach((g,i)=>{
  g.visible=!!F&&mode==='aim';g.position.set(((time*F*.21+i*.56)%1+1)%1*21-10,6+i%7*1.4,-4-i*.72-leg*7);g.rotation.y=F<0?pi:0
 })
}
function adjust(e){
 aim.x=clamp((e.clientX/w-.5)*12,-5.6,5.6);aim.y=clamp(2.4+(.5-e.clientY/h)*9,-1,6)
 if(anchor){aim.x=clamp(anchor.x+(e.clientX-anchor.u)*12/w,-5.6,5.6);aim.y=clamp(anchor.y-(e.clientY-anchor.v)*9/h,-1,6)}
 if(why){why=null;menu()}
}
canvas.onpointerdown=e=>{if(mode==='miss'){mode='aim';flight=0;menu();return}if(mode!=='aim')return;const [x,y]=project(paper.position);anchor=Math.hypot(e.clientX-x,e.clientY-y)<Math.min(w,h)*.17?{...aim,u:e.clientX,v:e.clientY}:null;drag=true;canvas.setPointerCapture(e.pointerId);adjust(e)}
canvas.onpointermove=e=>{if(drag&&mode==='aim')adjust(e)}
canvas.onlostpointercapture=()=>drag=false
addEventListener('keydown',e=>{
 if(e.code==='Space'&&mode==='aim'&&e.target.tagName!=='BUTTON'){e.preventDefault();launch()}
 if(mode==='aim'&&e.key.startsWith('Arrow')){
 aim.x=clamp(aim.x+.18*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),-5.6,5.6)
 aim.y=clamp(aim.y+.18*((e.key==='ArrowUp')-(e.key==='ArrowDown')),-1,6)
 }
})
run({ui:menu,frame,reset(){attempts=0;load(0)},status:()=>leg===4&&mode==='caught'?'won':'playing',state:()=>({leg,aim,mode,attempts,feathers:quills.size})})
