const el=s=>document.querySelector(s),go=el('#go'),mirror=el('#mirror');
const mobile=matchMedia('(pointer:coarse),(max-width:700px)');
let msg,short=false;
let s=race(),mode='ready',previous=0,acc=0,anim=0;
const pressed=new Set(),contacts=new Map();
const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowDown:'brake',KeyS:'brake',Space:'brake'};
let audio,engine,gain,enabled=true;
function unlock(){
  if(!enabled||!window.AudioContext)return;
  if(!audio){
    audio=new AudioContext();
    engine=audio.createOscillator();engine.type='sawtooth';
    const filter=audio.createBiquadFilter();filter.frequency.value=245;
    gain=audio.createGain();gain.gain.value=0;
    engine.connect(filter).connect(gain).connect(audio.destination);engine.start();
  }
  audio.resume();
}
function note(freq,len=.14,delay=0){
  if(!audio||!enabled)return;
  const osc=audio.createOscillator(),vol=audio.createGain(),at=audio.currentTime+delay;
  osc.type='triangle';osc.frequency.value=freq;vol.gain.setValueAtTime(.095,at);
  vol.gain.exponentialRampToValueAtTime(.001,at+len);osc.connect(vol).connect(audio.destination);
  osc.start(at);osc.stop(at+len);osc.onended=()=>{osc.disconnect();vol.disconnect()};
}
function stamp(t){
  const ms=Math.round(t*1000);
  return String(Math.floor(ms/60000)).padStart(2,'0')+':'+(ms%60000/1000).toFixed(3).padStart(6,'0');
}
function clearControls(){
  pressed.clear();contacts.clear();
  document.querySelectorAll('[data-key]').forEach(b=>b.classList.remove('on'));
}
function transition(next){
  clearControls();mode=next;
  const racing=mode==='race',done=mode==='done',ready=mode==='ready';
  el('#launch').hidden=racing;el('#title').hidden=!ready;
  el('#hud').hidden=ready;el('#speed').hidden=!racing;el('#touch').hidden=!racing;
  const pick=mode==='pick';
  el('#hud').hidden=ready||pick;
  el('#pause').hidden=ready||done||pick;
  el('#pause').textContent=racing?msg.pause:msg.resume;
  mirror.hidden=!done||short;
  go.hidden=pick;
  el('#sprint').hidden=!ready;
  el('#leftLane').hidden=el('#rightLane').hidden=!pick;
  el('#home').hidden=racing||ready;
  el('#home').textContent=pick?msg.back:msg.home;
  el('#keys').textContent=mobile.matches?msg.touch:msg.keys;
  go.textContent=ready?msg.go:done?msg.again:msg.resume;
  el('#turn span').textContent=done&&short?msg.sprintDone:'';
  el('#record').textContent='';
  el('#call').textContent=done?(s.place===1?msg.first:msg.place.replace('{n}',s.place))+'　'+stamp(s.t):pick?msg.pick:mode==='pause'?msg.paused:'';
  if(done){
    let best=s.t;
    try{
      const key='cape.best.'+(short?'sprint':s.direction);
      best=Math.min(Number(localStorage.getItem(key))||s.t,s.t);
      localStorage.setItem(key,best);
    }catch{}
    el('#record').textContent=msg.best+' '+stamp(best)+'　·　'+msg.hits+' '+s.hits;
    [392,523,659,784].forEach((n,i)=>note(n,.4,i*.14));
    mirror.textContent=s.direction===1?msg.mirror:msg.normal;
  }
  if(gain)gain.gain.setTargetAtTime(enabled&&racing?.043:0,audio.currentTime,.04);
}
// A rolling start on the final straight. The right lane has slower traffic.
function grid(){
  s=race();s.z=finish-180;s.v=55;
  s.racers.forEach((r,i)=>{
    r.z=s.z+[14,21,28,38,44][i];
    r.lane=r.x=[.2,3.8,1,4.1,.4][i];
    r.v=r.cap=[39,40,42,44,43][i];
  });
}
function choose(){
  short=true;grid();transition('pick');
}
function pass(side){
  unlock();grid();s.pass=side;acc=0;transition('race');note(880);
}
el('#sprint').onclick=choose;
el('#leftLane').onclick=()=>pass(-1);
el('#rightLane').onclick=()=>pass(1);
el('#home').onclick=()=>{short=false;s=race();transition('ready')};
function start(dir=s.direction){
  if(short){choose();return}
  unlock();s=race(dir);acc=0;transition('race');note(440);note(880,.23,.1);
}
function pause(){
  if(mode==='race')transition('pause');
  else if(mode==='pause'){unlock();transition('race')}
}
go.onclick=()=>mode==='pause'?pause():start();
mirror.onclick=()=>start(-s.direction);
el('#pause').onclick=pause;
el('#sound').onclick=()=>{
  enabled=!enabled;unlock();el('#sound').textContent=enabled?msg.soundOn:msg.soundOff;
  if(gain)gain.gain.setTargetAtTime(enabled&&mode==='race'?.043:0,audio.currentTime,.03);
};
addEventListener('keydown',e=>{
  if(!msg)return;
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(!(e.code in keys)&&!['ArrowUp','KeyW','KeyR','Enter','Escape','KeyP'].includes(e.code))return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='KeyR'){start();return}
  if(e.code==='Escape'||e.code==='KeyP'){pause();return}
  if(mode==='pick'&&['left','right'].includes(keys[e.code])){
    pass(keys[e.code]==='left'?-1:1);return;
  }
  if(mode!=='race'){
    if((e.code==='Enter'||e.code==='Space')&&document.activeElement.matches('button:not([hidden])')){
      document.activeElement.click();return;
    }
    if(['ArrowUp','KeyW','Space','Enter'].includes(e.code))go.click();
    return;
  }
  if(keys[e.code])pressed.add(e.code);
});
addEventListener('keyup',e=>pressed.delete(e.code));
for(const b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{
    if(mode!=='race')return;
    b.setPointerCapture(e.pointerId);contacts.set(e.pointerId,b.dataset.key);b.classList.add('on');
  };
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
    contacts.delete(e.pointerId);
    if(!Array.from(contacts.values()).includes(b.dataset.key))b.classList.remove('on');
  };
}
addEventListener('blur',()=>{if(mode==='race')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='race')pause()});
const marks=Array.from({length:6},()=>el('#track').appendChild(document.createElement('i')));
function hud(){
  el('#rank').textContent=s.place;
  el('#clock').textContent=stamp(s.t);
  el('#km').textContent=Math.round(s.v*3.6);
  el('#fill').style.width=100*max(s.charge,s.boost/1.5)+'%';
  [...s.racers,s].forEach((r,i)=>marks[i].style.left=min(100,100*(short?(r.z-finish+180)/180:r.z/finish))+'%');
  const bend=bends.find(([a,b])=>a-s.z<110&&s.z<b-20);
  const banner=el('#turn span');
  if(bend){
    const [a,b,k]=bend;
    banner.textContent=(abs(k)>.85?msg.sharp+' ':'')+(k*s.direction<0?msg.left:msg.right)+(a>s.z?' '+Math.ceil((a-s.z)/10)*10+' m':'');
  }else banner.textContent=finish-s.z<200?msg.finish+' '+max(0,Math.ceil(finish-s.z))+' m':'';
  el('#call').textContent=s.impact>.32?msg.hit:abs(s.x)>6?msg.recover:s.sliding?msg.drift+' '+round(s.charge*100)+'%':s.boost>0?msg.boost:s.t<2.1?(short?msg.passing:msg.goal):s.z>105&&s.z<245&&!s.brake?(mobile.matches?msg.tipTouch:msg.tip):'';
}
function frame(now){
  const dt=min(.1,(now-previous)/1000);previous=now;
  if(mode!=='pause')anim+=dt;
  if(mode==='race'){
    const actions=new Set([...contacts.values(),...Array.from(pressed,code=>keys[code])]);
    const input={left:actions.has('left'),right:actions.has('right'),brake:actions.has('brake')};
    if(short&&s.t<.4&&!input.left&&!input.right)input[s.pass===1?'right':'left']=true;
    const hits=s.hits,boost=s.boost,slide=s.sliding;
    acc+=dt;
    while(acc>=step){advance(s,input);acc-=step}
    if(s.hits>hits)note(83,.33);
    if(s.boost>boost){note(494);note(990,.25,.08)}
    if(!slide&&s.sliding)note(300,.2);
    if(engine)engine.frequency.setTargetAtTime(35+s.v*.7+(s.v%15)*2.4,audio.currentTime,.045);
    hud();if(s.done)transition('done');
  }
  scene(s,anim,mode==='ready');requestAnimationFrame(frame);
}
async function boot(){
  const asked=new URLSearchParams(location.search).get('lang');
  const lang=asked?.startsWith('vi')?'vi':asked?.startsWith('zh')?'zh-CN':asked?.startsWith('en')?'en'
    :navigator.language?.startsWith('vi')?'vi':navigator.language?.startsWith('zh')?'zh-CN':'en';
  msg=await (await fetch('./i18n/'+lang+'.json')).json();
  document.documentElement.lang=lang;
  document.title=msg.title;
  el('h1').textContent=msg.title;
  el('#title b').textContent=msg.subtitle;
  canvas.setAttribute('aria-label',msg.road);
  el('#sound').textContent=msg.soundOn;
  for(const id of ['sprint','leftLane','rightLane'])el('#'+id).textContent=msg[id];
  for(const button of document.querySelectorAll('[data-key]')){
    button.setAttribute('aria-label',msg[button.dataset.key]);
    if(button.dataset.key==='brake')button.textContent=msg.brake;
  }
  transition('ready');document.body.hidden=false;requestAnimationFrame(frame);
}
boot();
