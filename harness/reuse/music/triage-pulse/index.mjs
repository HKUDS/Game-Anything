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
const muted=false,clipBuf=null,ctx=()=>audio,K={S:{events:[]},api:{status:()=>''}};
function tone(f, at, dur, type = 'square', vol = 0.06) {
    const a = audio, o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.value = f;
    v.gain.setValueAtTime(vol, a.currentTime + at); v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
    o.connect(v).connect(a.destination); o.start(a.currentTime + at); o.stop(a.currentTime + at + dur + 0.02);
  }
function sound(id) {
    if (muted || !ctx()) return;
    if (id === 'assess') { tone(660, 0, 0.08, 'triangle'); tone(880, 0.07, 0.1, 'triangle'); }
    else if (id === 'vitals') { tone(990, 0, 0.07, 'sine', 0.08); tone(990, 0.25, 0.07, 'sine', 0.08); }
    else if (id === 'wait') tone(330, 0, 0.12, 'triangle', 0.04);
    else if (clipBuf) { const src = audio.createBufferSource(); src.buffer = clipBuf; src.connect(audio.destination); src.start(); }
    else tone(520, 0, 0.09);
    setTimeout(() => {
      if (!audio || muted) return;
      if (K.S.events.some((e) => e.kind === 'crash')) { for (let k = 0; k < 3; k++) { tone(880, k * 0.3, 0.14, 'sawtooth', 0.05); tone(660, k * 0.3 + 0.15, 0.14, 'sawtooth', 0.05); } }
      const st = K.api.status();
      if (st === 'won') [523, 659, 784, 1046].forEach((f, k) => tone(f, k * 0.12, 0.2, 'triangle', 0.06));
    }, 0);
  }

return seal({play(id){K.S.events=id==='crash'?[{kind:id}]:[];K.api.status=()=>id;sound(id)}});
}
