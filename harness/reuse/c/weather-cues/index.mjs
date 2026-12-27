export function create(ctx){
const input=ctx.audio;if(!input?.createGain)throw Error('Provide an AudioContext');
let disposed=false,muted=false;const nodes=new Set(),timers=new Set(),bus=input.createGain();bus.connect(input.destination);
const audio=new Proxy(input,{get(target,key){if(key==='destination')return bus;if(key==='resume'&&typeof target.startRendering==='function')return ()=>Promise.resolve();const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;return (...args)=>{const result=value.apply(target,args);if(['createOscillator','createBufferSource'].includes(key))nodes.add(result);return result;};}});
function Context(){return audio;}
const window={AudioContext:Context,webkitAudioContext:Context},localStorage={getItem:()=>null,setItem:()=>{}};
const setTimeout=(fn,ms)=>{const timer=globalThis.setTimeout(fn,ms);timers.add(timer);return timer;};
const raw=(()=>{// Synthesised sound: wind and rain beds that follow the sky, thunder, the flag rope and the verdict.
// Starts on the first user gesture; muted state is remembered for this tab only.
(() => {
  let ctx = null, master = null, wind = null, rain = null, muted = false;
  function noiseBuffer(c) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3; }
    return b;
  }
  function bed(type, freq) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    return { g, f };
  }
  function start() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    wind = bed('bandpass', 420); rain = bed('highpass', 1800);
  }
  function tone(freq, t0, dur, type = 'triangle', vol = 0.18) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime + t0);
    g.gain.setValueAtTime(0, ctx.currentTime + t0);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + t0 + dur);
    o.connect(g); g.connect(master); o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.05);
    return o;
  }
  const S = {
    start,
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get muted() { return muted; },
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; },
    weather(force, precip) {
      if (!ctx) return;
      const now = ctx.currentTime;
      wind.g.gain.setTargetAtTime(0.02 + force * 0.025, now, 0.6);
      wind.f.frequency.setTargetAtTime(300 + force * 90, now, 0.6);
      rain.g.gain.setTargetAtTime(precip === 'rain' ? 0.16 : precip === 'thunder' ? 0.24 : 0, now, 0.5);
    },
    thunder() {
      if (!ctx) return;
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
      const g = ctx.createGain(); const t = ctx.currentTime;
      g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + 2.5);
    },
    hoist() {
      if (!ctx) return;
      const o = tone(500, 0, 0.5, 'sawtooth', 0.05); o.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.45);
      tone(1320, 0.45, 0.25, 'triangle', 0.12);
    },
    snap() { if (ctx) { tone(220, 0, 0.12, 'square', 0.08); tone(660, 0.05, 0.18, 'triangle', 0.1); } },
    hit() { if (ctx) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.5, 'triangle', 0.16)); },
    miss() { if (ctx) { tone(196, 0, 0.6, 'sawtooth', 0.09); tone(147, 0.18, 0.8, 'sawtooth', 0.09); } },
  };
  window.SkyAudio = S;
})();
;return typeof sfx!=='undefined'?sfx:window.SkyAudio;})();
const cues=Object.keys(raw).filter(k=>typeof raw[k]==='function'&&!['unlock','start','resume','toggle','set'].includes(k));
return {cues,play(name,...args){if(disposed)throw Error('Sound kit disposed');if(!cues.includes(name))throw Error('Unknown sound cue');raw.start?.();return raw[name](...args);},mute(on=true){muted=Boolean(on);bus.gain.value=muted?0:1;return muted;},get muted(){return muted;},dispose(){if(disposed)return;disposed=true;timers.forEach(clearTimeout);for(const node of nodes){try{node.stop();}catch{}try{node.disconnect();}catch{}}bus.disconnect();}};
}