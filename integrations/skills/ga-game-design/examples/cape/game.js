const el=s=>document.querySelector(s),go=el('#go'),mirror=el('#mirror');
const mobile=matchMedia('(pointer:coarse),(max-width:700px)');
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
  el('#pause').hidden=ready||done;el('#pause').textContent=racing?'暂停':'继续';
  mirror.hidden=!done;
  el('#keys').textContent=mobile.matches?'自动油门　左右转向　带刹入弯，松开加速':'自动油门　← → / A D 转向　空格刹车漂移　松开加速　R 重跑';
  go.textContent=ready?'发车　▶':done?'再跑一场':'继续比赛';
  el('#turn span').textContent='';el('#record').textContent='';
  el('#call').textContent=done?(s.place===1?'冠军！':'第 '+s.place+' 名')+'　'+stamp(s.t):mode==='pause'?'已暂停':'';
  if(done){
    let best=s.t;
    try{
      const key='cape.best.'+s.direction;
      best=Math.min(Number(localStorage.getItem(key))||s.t,s.t);
      localStorage.setItem(key,best);
    }catch{}
    el('#record').textContent='最佳 '+stamp(best)+'　·　碰撞 '+s.hits+' 次';
    [392,523,659,784].forEach((n,i)=>note(n,.4,i*.14));
    mirror.textContent=s.direction===1?'镜像赛道':'原版赛道';
  }
  if(gain)gain.gain.setTargetAtTime(enabled&&racing?.043:0,audio.currentTime,.04);
}
function start(dir=s.direction){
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
  enabled=!enabled;unlock();el('#sound').textContent=enabled?'音效 开':'音效 关';
  if(gain)gain.gain.setTargetAtTime(enabled&&mode==='race'?.043:0,audio.currentTime,.03);
};
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(!(e.code in keys)&&!['ArrowUp','KeyW','KeyR','Enter','Escape','KeyP'].includes(e.code))return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='KeyR'){start();return}
  if(e.code==='Escape'||e.code==='KeyP'){pause();return}
  if(mode!=='race'){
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
  [...s.racers,s].forEach((r,i)=>marks[i].style.left=min(100,100*r.z/finish)+'%');
  const bend=bends.find(([a,b])=>a-s.z<110&&s.z<b-20);
  const banner=el('#turn span');
  if(bend){
    const [a,b,k]=bend;
    banner.textContent=(k*s.direction<0?'◀ 左':'右 ▶')+(abs(k)>.85?' 急弯':' 弯')+(a>s.z?'　'+Math.ceil((a-s.z)/10)*10+' m':'');
  }else banner.textContent=finish-s.z<200?'终点　'+Math.ceil(finish-s.z)+' m':'';
  el('#call').textContent=s.impact>.32?'碰撞！':abs(s.x)>6?'驶回路面':s.sliding?'漂移　'+round(s.charge*100)+'%':s.boost>0?'涡轮加速！':s.t<2.1?'冲线争第一！':s.z>105&&s.z<245&&!s.brake?(mobile.matches?'转向时按刹车，松开加速':'转向时按空格，松开加速'):'';
}
function frame(now){
  const dt=min(.1,(now-previous)/1000);previous=now;
  if(mode!=='pause')anim+=dt;
  if(mode==='race'){
    const actions=new Set([...contacts.values(),...Array.from(pressed,code=>keys[code])]);
    const input={left:actions.has('left'),right:actions.has('right'),brake:actions.has('brake')};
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
transition('ready');requestAnimationFrame(frame);
