// Audio adapter. Keep the host context running; own only this instance's bus,
// source nodes and timers. Completed voices must not accumulate in looping music.
export function channel(real){
 if(!real?.createGain)throw Error('Expected ctx.audio');
 const bus=real.createGain(),voices=new Set(),timers=new Set();
 bus.connect(real.destination);
 const audio=new Proxy(real,{get(target,key){
  if(key==='destination')return bus;
  if(key==='state'&&real.startRendering)return 'running';
  const value=target[key];
  if(typeof value!=='function')return value;
  return (...args)=>{
   const node=value.apply(target,args);
   if(key==='createOscillator'||key==='createBufferSource'){
    voices.add(node);node.addEventListener('ended',()=>voices.delete(node),{once:true});
   }
   return node;
  };
 }});
 let done=false;
 function delay(fn,ms){
  const id=globalThis.setTimeout(()=>{timers.delete(id);if(!done)fn()},ms);
  timers.add(id);return id;
 }
 function repeat(fn,ms){
  const id=globalThis.setInterval(()=>{if(!done)fn()},ms);
  timers.add(id);return id;
 }
 function clear(id){
  if(timers.delete(id)){globalThis.clearTimeout(id);globalThis.clearInterval(id)}
 }
 function seal(api){
  const controls={...api,setMuted(value){bus.gain.value=value?0:1}};
  const out={};
  for(const [key,fn] of Object.entries(controls)){
   out[key]=(...args)=>{if(done)throw Error('Audio disposed');return fn(...args)};
  }
  out.dispose=()=>{
   if(done)return;
   done=true;
   for(const id of timers)clear(id);
   for(const voice of voices){try{voice.stop()}catch{}voice.disconnect()}
   voices.clear();bus.disconnect();
  };
  return out;
 }
 return {audio,seal,setTimeout:delay,setInterval:repeat,clearInterval:clear};
}

export function create(host){
const {audio,seal,setTimeout,setInterval,clearInterval}=channel(host.audio);
const still=()=>false;
function sfx(kind, k = 50) {
    if (!audio || audio.state !== 'running' || still()) return;
    const now = audio.currentTime;
    const tone = (freq, dur, type = 'square', vol = 0.04, slide = 0) => {
      const o = audio.createOscillator(), v = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
      v.gain.setValueAtTime(vol, now); v.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(v).connect(audio.destination); o.start(now); o.stop(now + dur + 0.02);
    };
    if (kind === 'tick') tone(220 + k * 6, 0.035, 'square', 0.025);
    else if (kind === 'good') { tone(523, 0.12, 'square', 0.04); setTimeout(() => tone(784, 0.16, 'square', 0.04), 90); }
    else if (kind === 'ok') tone(440, 0.1, 'triangle', 0.05);
    else if (kind === 'pay') { tone(660, 0.08, 'square', 0.03); setTimeout(() => tone(990, 0.1, 'square', 0.03), 70); }
    else if (kind === 'spill') tone(180, 0.35, 'sawtooth', 0.05, -120);
    else if (kind === 'dead') tone(300, 0.9, 'sawtooth', 0.06, -260);
    else if (kind === 'belt') tone(90, 0.25, 'triangle', 0.04, 30);
    else if (kind === 'card' || kind === 'cards') tone(1200, 0.03, 'square', 0.02);
  }

return seal({sfx});
}
