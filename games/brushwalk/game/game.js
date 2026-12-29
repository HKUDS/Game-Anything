import {album} from './postcard.js'
import {makeTouch} from './touch.js'
import * as T from './assets/three/three.module.js'
import {makeBird} from './bird.js'
import {makeFlowers} from './flowers.js'
import {makeVillage} from './village.js'
import {landmarks} from './landmarks.js'
import {orchard} from './orchard.js'
import {landscape,height} from './land.js'

import {panorama,works,route,span,current,paintWork} from './journey.js'
const $=id=>document.getElementById(id)
const {sin,min,max}=Math,clamp=T.MathUtils.clamp
const langParam=new URLSearchParams(location.search).get('lang'),navLang=(navigator.language||'').toLowerCase()
let lang=langParam?langParam==='vi'?'vi':langParam==='en'?'en':'zh-CN':navLang.startsWith('vi')?'vi':navLang.startsWith('zh')?'zh-CN':'en'
const tr=(cn,eng,vi)=>lang==='vi'?vi??eng:lang==='en'?eng:cn
document.documentElement.lang=lang
const notes={
 house:tr('黄墙挨着深蓝的天空。用手遮住天空，墙看起来还那么亮吗？','Cover the deep blue sky. Does the house still look as bright?','Tường vàng kề bầu trời xanh thẫm. Lấy tay che bầu trời đi — bức tường còn sáng như vậy không?'),
 harvest:tr('看看弯腰割麦的人。旁边哪一捆麦子也弯成了这样？','Trace the bend of the reaper’s back. Can you find that curve in the sheaves?','Nhìn người gặt lúa đang cúi lưng. Bó lúa nào bên cạnh cũng cong như thế?'),
 crows:tr('几笔黑色就画出了一只乌鸦。哪几只正把翅膀抬起来？','A few dark strokes make a crow. Which crows are lifting their wings?','Chỉ vài nét đen đã thành một con quạ. Con nào đang nâng cánh lên?'),
 sower:tr('播种人一扬手，种子会落在哪儿？','Which way does the sower reach? Trace the arc of the seeds in the air.','Người gieo hạt vung tay — hạt giống sẽ rơi ở đâu?'),
 cafe:tr('从黄色灯光下走到蓝色的街上。哪些颜色让你觉得暖和？','Move from the golden terrace to the blue street. Which colours feel warm?','Đi từ dưới ánh đèn vàng ra con phố xanh. Màu nào khiến bạn thấy ấm?'),
 flowers:tr('花瓶上半截和下半截用了两种黄。哪种黄也藏在花瓣里？','Look at the two yellows on the vase. Which one can you find in the petals?','Nửa trên và nửa dưới của bình hoa dùng hai sắc vàng khác nhau. Sắc vàng nào cũng ẩn trong cánh hoa?'),
 iris:tr('满眼都是蓝紫色。那朵白鸢尾在哪儿？','One flower wears white among the blue irises. Can you find it?','Khắp nơi là xanh tím. Bông diên vĩ trắng ở đâu?'),
 almond:tr('顺着杏树枝往上看。花朵之间，露出一小块一小块的蓝天。','Trace a dark branch and look for pockets of blue sky between the blossoms.','Lần theo cành hạnh nhìn lên. Giữa những bông hoa, từng mảng trời xanh nhỏ lộ ra.'),
 wheat:tr('麦浪横着铺开，柏树直往上长。天上的云呢？','Trace the wheat sideways and the cypress upwards. What shapes has the wind made in the clouds?','Sóng lúa trải ngang, cây bách vươn thẳng lên. Còn mây trên trời thì sao?'),
 bridge:tr('桥上的木梁是直的，水里的倒影却断成了一小笔一小笔。','Follow the straight beams, then look for their broken reflections in the water.','Dầm gỗ trên cầu thẳng tắp, bóng phản chiếu dưới nước lại vỡ thành từng nét nhỏ.'),
 stars:tr('从一颗星星出发，顺着浅蓝色的笔触绕个圈。你绕到了哪里？','Start at a star and trace a curve of pale blue. Where does it take you?','Bắt đầu từ một ngôi sao, lần theo nét cọ xanh nhạt vẽ một vòng. Bạn vòng tới đâu?'),
 river:tr('岸上的灯是小小的金点，落到河里就变成了长长的金线。','Tiny gold lights on the bank turn into long golden threads on the river.','Đèn trên bờ là những chấm vàng nhỏ, rơi xuống sông thành những sợi vàng dài.')
}
const viTitles={flowers:'Hoa hướng dương',iris:'Hoa diên vĩ',almond:'Hoa hạnh nở',bridge:'Cầu Langlois ở Arles',house:'Ngôi nhà vàng',wheat:'Cánh đồng lúa mì với cây bách',harvest:'Bó lúa và người gặt',crows:'Cánh đồng lúa mì với bầy quạ',sower:'Người gieo hạt lúc hoàng hôn',cafe:'Quán cà phê sân thượng về đêm',stars:'Đêm đầy sao',river:'Đêm đầy sao trên sông Rhône'}
const nameOf=i=>lang==='vi'?viTitles[route[i].id]||works[i][0]:lang==='en'?works[i][0]:works[i][7]||works[i][0]
const directions={idle:[0,0],right:[1,0],left:[-1,0],up:[0,1],down:[0,-1]}
const world=$('world'),scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.12,238)
const renderer=new T.WebGLRenderer({canvas:world,antialias:true,alpha:false})
const bird=makeBird(T)
scene.add(bird.root)
const touch=makeTouch(T,scene,bird,height),postcard=album(tr)
let gesture=-10,returnToFlight=false
$('letter').onclick=()=>{
 returnToFlight=mode==='playing'
 if(returnToFlight)pause()
 postcard.paint()

 $('post').showModal()
}
$('back').onclick=()=>$('post').close()
$('post').onclose=()=>{if(returnToFlight)start()}

const scenery=panorama(T),places=landmarks(T,scene,height)
let quality=1,slowFrames=0,land,flowers,village,trees,t=0,last=0,mode='ready',previousMode='ready',index=0,manual=false,drag=null,paint=true,loaded=false
const keys=new Set()
function initial(distance=0){
 return {distance,x:0,y:route[current(distance)].id==='stars'?6:4,bank:0,climb:0,turn:0,elapsed:0,status:'playing'}
}
const requested=new URLSearchParams(location.search).get('scene')
const entry=route.findIndex(({id})=>id===requested)
let s=initial(max(0,entry)*span)
let speed=1
const copy=o=>JSON.parse(JSON.stringify(o))
const music=$('music'),card=$('listening')
// Local static servers may not support Range requests. A blob keeps gallery jumps seekable.
const source=music.dataset.url
if(source.startsWith('data:'))music.src=source
else fetch(source).then(r=>{
 if(!r.ok)throw Error('music unavailable')
 return r.blob()
}).then(blob=>{
 music.src=URL.createObjectURL(blob)
 if(mode==='playing')syncMusic()
}).catch(()=>{music.src=source;if(mode==='playing')syncMusic()})
const program=[
 [tr('爱德华·格里格','Edvard Grieg','Edvard Grieg'),tr('《晨景》','Morning Mood','«Buổi sáng»'),'./assets/Edvard_Grieg_portrait_(cropped).jpg',tr('听，长笛吹完这一句，双簧管就接上了。','Listen to the flute and oboe take turns singing the same tune.','Nghe này, sáo thổi xong câu này thì kèn ô-boa nối tiếp ngay.')],
 [tr('埃里克·萨蒂','Erik Satie','Erik Satie'),tr('《第一号吉姆诺佩蒂》','Gymnopédie No. 1','«Gymnopédie số 1»'),'./assets/Ericsatie.jpg',tr('跟着钢琴轻轻数，一、二、三。','Count softly with the piano. One, two, three.','Đếm khẽ theo tiếng đàn piano: một, hai, ba.')]
]
let sound=true,track=-1,hideCard
function showMusic(){
 const n=Number(music.currentTime>=187.5)
 if(n===track||!sound||music.paused||mode!=='playing')return
 track=n
 const [name,title,face,hint]=program[n]
 card.querySelector('img').src=face
 card.querySelector('b').textContent=name
 card.querySelector('span').textContent='♫ '+title
 card.querySelector('p').textContent=hint
 card.hidden=false
 clearTimeout(hideCard)
 hideCard=setTimeout(()=>{card.hidden=true},10500)
}
function syncMusic(){
 const active=sound&&mode==='playing'&&!manual
 $('mute').style.display=sound?'none':''
 $('sound').ariaLabel=sound?tr('关闭音乐','Mute music','Tắt nhạc'):tr('打开音乐','Play music','Bật nhạc')
 $('sound').setAttribute('aria-pressed',String(sound))
 if(!active){music.pause();card.hidden=true;track=-1;return}
 if(!music.src)return
 music.currentTime=(s.distance/6)%300
 music.play().catch(e=>{
  if(e.name!=='AbortError'){sound=false;syncMusic()}
 })
}
music.addEventListener('playing',showMusic)
music.addEventListener('timeupdate',showMusic)
$('sound').onclick=()=>{sound=!sound;syncMusic()}
$('lang').onclick=()=>{const url=new URL(location.href);url.searchParams.set('lang',lang==='zh-CN'?'en':lang==='en'?'vi':'zh-CN');location.href=url.href}
function update(dt,dx,dy){
 const before=s.distance/6%300
 s.distance+=dt*6*speed
 const now=s.distance/6%300
 if(!manual&&!music.paused&&((before<183.5&&now>=183.5)||now<before)&&Math.abs(music.currentTime-now)>2){
  music.currentTime=now
 }
 const k=1-Math.exp(-6*dt)
 s.bank+=(dx-s.bank)*k;s.climb+=(dy-s.climb)*k
 s.x=clamp(s.x+dx*dt*6.5,-9,9);s.y=clamp(s.y+dy*dt*5.5,3.25,15)
 s.turn++;s.elapsed+=dt;
}
function setMode(next){
 mode=next
 postcard.toggle(mode)
 syncMusic()
 document.documentElement.dataset.gaState=document.body.dataset.state=mode
 const flying=mode==='playing'
 $('pause').hidden=$('speed').hidden=!flying
 $('restart').hidden=mode!=='paused'
 $('restart').setAttribute('aria-label',tr('重新开始','Restart','Bắt đầu lại'))
 $('signature').hidden=!flying
 document.querySelector('main').hidden=flying||mode==='book'
 $('book').hidden=mode!=='book'
 if(!flying){
  const ready=mode==='ready'
  $('go').dataset.gaUi=ready?'start':'resume'
  $('go').textContent=ready?tr('起飞　↗','Take flight　↗','Cất cánh　↗'):tr('继续飞　↗','Resume　↗','Bay tiếp　↗')
  document.querySelector('h1').textContent=ready?document.title:tr('停在这儿','Rest your wings','Dừng lại ở đây')
  document.querySelector('#intro p').textContent=ready?tr('从向日葵田起飞，跟着格里格和萨蒂的乐曲，飞过十二幅画。','Fly through twelve paintings with Grieg and Satie','Cất cánh từ cánh đồng hoa hướng dương, theo nhạc của Grieg và Satie bay qua mười hai bức tranh.'):nameOf(current(s.distance))
  $('how').textContent=tr('拖动或按方向键转弯。贴着花飞，翅膀会染上花的颜色。','Drag or use arrows. Skim the flowers to colour your wings.','Kéo hoặc dùng phím mũi tên để rẽ. Bay sát những bông hoa, cánh sẽ nhuộm màu hoa.')
 }
 keys.clear();drag=null;paint=true
}
function start(){
 if(!loaded||mode==='book')return
 manual=false;setMode('playing');world.focus()
}
function pause(){if(mode==='playing')setMode('paused');else if(mode==='paused')start()}
$('restart').onclick=()=>{postcard.reset();gesture=-10;s=initial();manual=false;setMode('ready');$('go').focus()}
$('go').onclick=start;$('pause').onclick=pause
$('speed').onclick=()=>{
 speed=speed===1?2:speed===2?4:speed===4?.5:1
 $('speed').textContent=speed+'×'
}
$('seek').max=works.length-1
$('seek').oninput=()=>page(Number($('seek').value))
$('prev').onclick=()=>page((index+works.length-1)%works.length)
$('next').onclick=()=>page((index+1)%works.length)
async function page(i){
 index=i
 const name=nameOf(i),year=works[i][1],id=route[i].id
 $('seek').value=i
 $('seek').setAttribute('aria-valuetext',name)
 document.querySelector('h2').textContent=name
 $('label').textContent=tr('文森特·梵高','Vincent van Gogh','Vincent van Gogh')+(year?'　/　'+year:'')
 $('notice').textContent=notes[id]
 const [composer,piece]=program[Number(i>=8)]
 $('score').textContent='♫ '+composer+'  '+piece
 $('visit').textContent=i===current(s.distance)?tr('回到画里　↗','Return　↗','Quay lại tranh　↗'):tr('从这里飞　↗','Fly from here　↗','Bay từ đây　↗')
 const canvas=document.createElement('canvas')
 canvas.id='art';canvas.role='img';canvas.ariaLabel=name
 if(['flowers','wheat','stars'].includes(id)){
  const name=id
  const pic=new Image();pic.src='./assets/'+name+'.webp'
  await pic.decode()
  canvas.width=pic.width;canvas.height=pic.height
  canvas.getContext('2d').drawImage(pic,0,0)
 }else await paintWork(canvas,i)
 if(index===i)$('art').replaceWith(canvas)
}
$('gallery').onclick=()=>{if(!loaded||mode==='book')return;previousMode=mode;setMode('book');page(current(s.distance));$('close').focus()}
$('close').onclick=()=>{setMode(previousMode);$('gallery').focus()}
$('visit').onclick=()=>{
 if(index!==current(s.distance)){s.distance=index*span;postcard.seek()}
 setMode('ready');start()
}
const mapping={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}
window.addEventListener('keydown',e=>{
 if($('post').open)return
 if(e.ctrlKey||e.altKey||e.metaKey)return
 if(mode==='book'){if(e.code==='Escape')$('close').click()
  else if(e.target!==$('seek')&&e.code==='ArrowLeft')$('prev').click()
  else if(e.target!==$('seek')&&e.code==='ArrowRight')$('next').click()
  else if(e.code==='Tab'){
   const buttons=[...$('book').querySelectorAll('button,input')]
   e.preventDefault();buttons[(buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
  }
  return}
 const id=mapping[e.code]
 if(id){
  e.preventDefault()
  if(mode==='ready')start()
  if(mode==='playing'){keys.add(id);manual=false;drag=null}
 }else if(!e.repeat){
  if(e.code==='Escape')pause()
  if(e.code==='KeyR'&&loaded){postcard.reset();gesture=-10;s=initial();manual=false;setMode('ready')}
  if(['Space','Enter'].includes(e.code)&&e.target.tagName!=='BUTTON'){e.preventDefault();mode==='playing'?pause():start()}
 }
})
window.addEventListener('keyup',e=>keys.delete(mapping[e.code]))
window.addEventListener('blur',()=>{if(mode==='playing'&&!manual)pause()})
world.onpointerdown=e=>{
 if(mode==='ready')start()
 if(mode!=='playing')return
 gesture=t;manual=false;world.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,px:e.clientX,py:e.clientY,sx:s.x,sy:s.y,x:s.x,y:s.y}
}
world.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 drag.x=clamp(drag.sx+22*(e.clientX-drag.px)/min(680,innerWidth),-9,9)
 drag.y=clamp(drag.sy-17*(e.clientY-drag.py)/min(530,innerHeight),3.25,15)
}
world.onlostpointercapture=()=>drag=null
const pollen=new T.BufferGeometry(),dust=new Float32Array(360*3)
pollen.setAttribute('position',new T.BufferAttribute(dust,3))
const glow=document.createElement('canvas')
glow.width=glow.height=64
const gc=glow.getContext('2d'),aura=gc.createRadialGradient(32,32,0,32,32,32)
aura.addColorStop(0,'#ffffff');aura.addColorStop(.25,'#ffefaba0');aura.addColorStop(1,'#ffe99900')
gc.fillStyle=aura;gc.fillRect(0,0,64,64)
const sparks=new T.Points(pollen,new T.PointsMaterial({color:0xffef9f,size:.25,map:new T.CanvasTexture(glow),blending:T.AdditiveBlending,transparent:true,opacity:.85,depthWrite:false}))
sparks.frustumCulled=false;scene.add(sparks)
function draw(){
 const z=-s.distance,mobile=camera.aspect<.9
 // A gentle thermal carries the swallow over the valley, even with hands off.
 const style=scenery(s.distance)
 const drift=T.MathUtils.lerp(sin(s.distance*.033)*3.7,-4,style.house)*(1-Math.abs(s.x)/9)
 // The draft through a drawbridge gently guides the wings clear of the beams.
 const guide=places(s.distance,t)
 const x=(s.x+drift)*(1-.90*guide),lift=(1-Math.cos(s.distance*.041))*.64
 const climbIntoBranches=style.blossom*max(0,10-s.y)
 const y=T.MathUtils.lerp(s.y+height(x,z)*.73+lift+climbIntoBranches+style.town*1.75+style.water*.83+style.cafe,6+.08*s.y,guide)
 const tilt=mode==='ready'?.05*sin(t):s.bank+.19*Math.cos(s.distance*.033)
 bird.root.position.set(x,y+.08*sin(t*2),z);bird.update(t+1.6,tilt,s.climb)
 const back=mobile?8.7:6.45
 const lookRight=mobile
  ?.185*style.sunflower-.186*style.harvest+.09*style.sunset-.42*style.house-.28*style.cafe
  :-.245*style.house-.12*style.cafe
 camera.position.set(.95*x-tilt*.42-back*Math.tan(lookRight),y+back*(mobile?.24:.225)-style.blossom*.88,z+back)
 camera.rotation.set(-.074+s.climb*.094+style.blossom*.158,-tilt*.155-.06*sin(s.distance*.037)-lookRight,tilt*.065,'YXZ')
 const power=mode==='playing'&&!manual?1-T.MathUtils.smoothstep(t-gesture,2.6,4):0
 const contact=touch(bird.root.position,current(s.distance),t,power)
 if(mode==='playing'&&!manual)postcard.trace(bird.root.position,current(s.distance),contact)
 flowers(t,z,style.sample)
 village(t,z,style.sample,style.night)
 trees(t,z,style)
 for(let i=0;i<360;i++){
  const k=i*3,a=i*19.87
  dust[k]=sin(a)*16+sin(t+i);dust[k+1]=1+(i*13.37)%13+sin(a+t)*.7;dust[k+2]=z+4-((i*3.873-s.distance%49+49)%49)
 }
 pollen.attributes.position.needsUpdate=true
 const i=current(s.distance)
 if($('place').textContent!==nameOf(i)){
  $('place').textContent=nameOf(i)
  $('year').textContent=works[i][1]
 }
 $('signature').style.opacity=Math.min(1,Math.abs(s.distance/span%1-.5)*7)
 sparks.material.size=.19+.21*style.night
 land(t,z,camera,style)
 renderer.render(scene,camera)
}
function resize(){
 camera.aspect=innerWidth/innerHeight
 camera.fov=camera.aspect<.9?65:54
 camera.updateProjectionMatrix()
 renderer.setPixelRatio(quality*min(1.55,devicePixelRatio,1620/max(innerWidth,innerHeight)))
 renderer.setSize(innerWidth,innerHeight,false)
 paint=true
}
function loop(now){
 const dt=min(.12,max(0,(now-last)*.001));last=now
 if(!manual&&(mode==='playing'||mode==='ready')){
  if(mode==='playing'&&quality>.7&&document.visibilityState==='visible'){
   slowFrames=dt>.055?slowFrames+1:max(0,slowFrames-1)
   if(slowFrames>=14){quality*=.8;slowFrames=0;resize()}
  }
  t+=dt
  if(mode==='playing'){
   const dx=drag?clamp((drag.x-s.x)*2,-1,1):Number(keys.has('right'))-Number(keys.has('left'))
   const dy=drag?clamp((drag.y-s.y)*2,-1,1):Number(keys.has('up'))-Number(keys.has('down'))
   if(keys.size||drag)gesture=t
   update(dt,dx,dy)
  }
  paint=true
 }
 if(paint&&mode!=='book'){draw();paint=false}
 requestAnimationFrame(loop)
}
function restore(snapshot){
 manual=true;s=copy(snapshot);t=s.elapsed;setMode(s.status)
}
async function boot(){
 document.documentElement.lang=lang;document.title=tr('飞进梵高的画','A flight through Van Gogh','Bay qua tranh Van Gogh')
 $('lang').textContent=lang==='zh-CN'?'EN':lang==='en'?'VI':'中文';$('lang').ariaLabel=tr('切换语言','Switch language','Đổi ngôn ngữ')
 document.querySelector('#gallery span').textContent=tr('看原画','Paintings','Tranh gốc')
 $('gallery').ariaLabel=tr('看原画','See paintings','Xem tranh gốc');$('pause').ariaLabel=tr('暂停','Pause','Tạm dừng');$('sound').ariaLabel=tr('打开声音','Sound on','Bật tiếng')
 $('close').ariaLabel=tr('关闭画册','Close','Đóng album tranh');$('book').ariaLabel=tr('梵高画册','Gallery','Album tranh Van Gogh');world.ariaLabel=tr('拖动或使用方向键控制燕子，松手随风飞行。','Steer with arrows or drag.','Kéo hoặc dùng phím mũi tên điều khiển chim én, thả tay để bay theo gió.')
 for(const [key,text] of Object.entries({prev:tr('上一幅','Previous','Tranh trước'),next:tr('下一幅','Next','Tranh tiếp theo'),seek:tr('浏览画作','Browse paintings','Duyệt tranh'),speed:tr('飞行速度','Flight speed','Tốc độ bay')}))$(key).ariaLabel=text
 $('go').textContent=tr('正在打开画册…','Opening the canvas…','Đang mở album tranh…')

 land=landscape(T,scene,renderer);flowers=makeFlowers(T,scene,height);village=makeVillage(T,scene,height);trees=orchard(T,scene)
 resize();window.addEventListener('resize',resize)
 setMode('ready');draw()
 window.__GA__={
  version:1,reset:()=>restore(initial()),state:()=>copy(s),snapshot:()=>copy(s),restore,status:()=>s.status,
  phase:()=>'flight',progress:()=>s.distance/span/works.length%1,
  artwork:()=>works[current(s.distance)][5],
  actionTags(action){
   const id=typeof action==='string'?action:action?.id
   return id==='idle'?['glide']:id==='up'||id==='down'?['altitude']:['turn']
  },
  legalActions:()=>Object.keys(directions).map(id=>({id,idle:id==='idle'})),
  step(action){
   const id=typeof action==='string'?action:action?.id
   if(!Object.hasOwn(directions,id))return false
   manual=true;update(.2,...directions[id]);t=s.elapsed;paint=true
   if(mode!==s.status)setMode(s.status)
   return true
  }
 }
 loaded=true;$('go').disabled=false;requestAnimationFrame(loop)
}
boot().catch(error=>{$('go').textContent=tr('没能打开画册，请刷新页面。','Reload to try again','Không mở được album tranh, hãy tải lại trang.');console.error(error)})
