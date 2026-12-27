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
const ctx=audio,ensure=()=>ctx,master=ctx.createGain();master.gain.value=.5;master.connect(ctx.destination);
function noise(dur, freq, q, gain, when = 0) {
    if (!ensure()) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(ctx.currentTime + when);
  }
function tone(freq, dur, type = 'triangle', gain = 0.2, when = 0, glide = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
const cues = {
    paper: () => { noise(0.18, 2400, 0.8, 0.5); tone(660, 0.12, 'triangle', 0.06); },
    cull: () => { noise(0.25, 900, 1.2, 0.5); tone(220, 0.25, 'sine', 0.12, 0.02, 0.7); },
    release: () => { tone(330, 0.9, 'sine', 0.12, 0, 1.6); tone(495, 0.9, 'sine', 0.06, 0.25, 1.5); },
    hay: () => { noise(0.4, 700, 0.6, 0.45); },
    seed: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, i * 0.06)); },
    season: () => { noise(0.6, 400, 0.4, 0.35); [392, 523, 659].forEach((f, i) => tone(f, 0.5, 'sine', 0.07, 0.05 + i * 0.09)); },
    howl: () => { tone(300, 1.4, 'sine', 0.1, 0.1, 1.9); tone(310, 1.2, 'sine', 0.05, 0.3, 1.7); },
    danger: () => { tone(196, 0.5, 'square', 0.04); tone(185, 0.5, 'square', 0.04, 0.25); },
    win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.6, 'triangle', 0.1, i * 0.12)); },
    lose: () => { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.7, 'sine', 0.1, i * 0.18)); },
  };

return seal({play(name){if(Object.hasOwn(cues,name))cues[name]()}});
}
