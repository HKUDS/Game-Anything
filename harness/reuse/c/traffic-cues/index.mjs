export function create(ctx){
const input=ctx.audio;if(!input?.createGain)throw Error('Provide an AudioContext');
let disposed=false,muted=false;const nodes=new Set(),timers=new Set(),bus=input.createGain();bus.connect(input.destination);
const audio=new Proxy(input,{get(target,key){if(key==='destination')return bus;if(key==='resume'&&typeof target.startRendering==='function')return ()=>Promise.resolve();const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;return (...args)=>{const result=value.apply(target,args);if(['createOscillator','createBufferSource'].includes(key))nodes.add(result);return result;};}});
function Context(){return audio;}
const window={AudioContext:Context,webkitAudioContext:Context},localStorage={getItem:()=>null,setItem:()=>{}};
const setTimeout=(fn,ms)=>{const timer=globalThis.setTimeout(fn,ms);timers.add(timer);return timer;};
const raw=(()=>{// Tiny WebAudio synth: no files. Clicks, a ticking tower clock, horns, a green-wave chime, ceremony stings.
let ctx = null;
let master = null;
let muted = false;
try { muted = localStorage.getItem('greenwave.muted') === '1'; } catch { /* storage blocked */ }

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, start, len, { type = 'square', gain = 0.12, slide = 0 } = {}) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + len + 0.02);
}

const sfx = {
  unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); },
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    try { localStorage.setItem('greenwave.muted', muted ? '1' : '0'); } catch { /* storage blocked */ }
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  },
  click() { tone(880, 0, 0.06, { type: 'triangle', gain: 0.1 }); tone(1320, 0.04, 0.05, { type: 'triangle', gain: 0.06 }); },
  denied() { tone(220, 0, 0.12, { type: 'square', gain: 0.05 }); },
  tick() { tone(1600, 0, 0.03, { type: 'sine', gain: 0.05 }); },
  run() { [0, 0.09, 0.18, 0.27].forEach((s, i) => tone(520 + i * 90, s, 0.08, { type: 'triangle', gain: 0.07 })); },
  horn() { tone(392, 0, 0.22, { type: 'square', gain: 0.06 }); tone(330, 0.02, 0.22, { type: 'square', gain: 0.05 }); },
  jam() { for (let i = 0; i < 5; i++) { tone(300 + (i % 2) * 70, i * 0.11, 0.16, { type: 'square', gain: 0.06 }); } },
  wave() { [0, 0.08, 0.16, 0.26].forEach((s, i) => tone([659, 784, 988, 1319][i], s, 0.22, { type: 'sine', gain: 0.1 })); },
  open() { [0, 0.12, 0.24].forEach((s, i) => tone([523, 659, 784][i], s, 0.3, { type: 'triangle', gain: 0.1 })); },
  win() { [0, 0.14, 0.28, 0.42, 0.6].forEach((s, i) => tone([523, 659, 784, 1047, 1319][i], s, 0.35, { type: 'triangle', gain: 0.1 })); },
  lose() { tone(330, 0, 0.5, { type: 'sawtooth', gain: 0.07, slide: -180 }); tone(247, 0.35, 0.7, { type: 'sawtooth', gain: 0.07, slide: -120 }); },
};
;return typeof sfx!=='undefined'?sfx:window.sfx;})();
const cues=Object.keys(raw).filter(k=>typeof raw[k]==='function'&&!['unlock','start','resume','toggle','set'].includes(k));
return {cues,play(name,...args){if(disposed)throw Error('Sound kit disposed');if(!cues.includes(name))throw Error('Unknown sound cue');raw.start?.();return raw[name](...args);},mute(on=true){muted=Boolean(on);bus.gain.value=muted?0:1;return muted;},get muted(){return muted;},dispose(){if(disposed)return;disposed=true;timers.forEach(clearTimeout);for(const node of nodes){try{node.stop();}catch{}try{node.disconnect();}catch{}}bus.disconnect();}};
}