export function create(ctx){
const input=ctx.audio;if(!input?.createGain)throw Error('Provide an AudioContext');
let disposed=false,muted=false;const nodes=new Set(),timers=new Set(),bus=input.createGain();bus.connect(input.destination);
const audio=new Proxy(input,{get(target,key){if(key==='destination')return bus;if(key==='resume'&&typeof target.startRendering==='function')return ()=>Promise.resolve();const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;return (...args)=>{const result=value.apply(target,args);if(['createOscillator','createBufferSource'].includes(key))nodes.add(result);return result;};}});
function Context(){return audio;}
const window={AudioContext:Context,webkitAudioContext:Context},localStorage={getItem:()=>null,setItem:()=>{}};
const setTimeout=(fn,ms)=>{const timer=globalThis.setTimeout(fn,ms);timers.add(timer);return timer;};
const raw=(()=>{// Synthesised workshop sounds (Web Audio, no files). Every cue is short and quiet.
(() => {
  let ctx = null, master = null, muted = false;
  try { muted = localStorage.getItem('bg-mute') === '1'; } catch { /* storage blocked */ }
  function make() {
    if (ctx) return ctx;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C(); master = ctx.createGain(); master.gain.value = 0.32; master.connect(ctx.destination);
    return ctx;
  }
  function ac() {
    const c = make();
    if (c && c.state === 'suspended') c.resume();
    return c;
  }
  // Opening an audio device can take a long time on some machines; do it while the page loads
  // (the context starts suspended) so the first tap only resumes it.
  setTimeout(() => { try { make(); } catch { /* no audio */ } }, 0);
  function tone(freq, dur, { type = 'sine', gain = 0.4, slide = 0, delay = 0 } = {}) {
    const c = ac(); if (!c || muted) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, { gain = 0.3, freq = 900, q = 0.8, delay = 0, sweep = 1 } = {}) {
    const c = ac(); if (!c || muted) return;
    const t = c.currentTime + delay, n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep !== 1) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }
  window.SFX = {
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem('bg-mute', muted ? '1' : '0'); } catch { /* ignore */ } return muted; },
    unlock() { ac(); },
    pour() { noise(0.28, { gain: 0.25, freq: 500, sweep: 2.4 }); tone(320, 0.12, { type: 'sine', gain: 0.18, slide: 1.8, delay: 0.12 }); tone(420, 0.1, { gain: 0.14, slide: 1.6, delay: 0.2 }); },
    dial(up) { tone(up ? 1250 : 980, 0.05, { type: 'square', gain: 0.07 }); tone(up ? 1500 : 820, 0.04, { type: 'triangle', gain: 0.08, delay: 0.035 }); },
    level() { tone(784, 0.35, { type: 'triangle', gain: 0.2 }); tone(1175, 0.5, { type: 'sine', gain: 0.15, delay: 0.08 }); },
    lever() { tone(110, 0.18, { type: 'sawtooth', gain: 0.18, slide: 0.6 }); noise(0.12, { gain: 0.3, freq: 2400 }); },
    roar() { noise(1.1, { gain: 0.35, freq: 220, q: 0.5, sweep: 3 }); },
    chime() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.18, delay: 0.09 * i })); },
    coin() { tone(1900, 0.09, { type: 'square', gain: 0.06 }); tone(2500, 0.18, { type: 'sine', gain: 0.12, delay: 0.06 }); },
    puff() { noise(0.7, { gain: 0.55, freq: 160, q: 0.4, sweep: 0.4 }); tone(70, 0.5, { type: 'sawtooth', gain: 0.25, slide: 0.5 }); },
    sad() { tone(392, 0.25, { type: 'triangle', gain: 0.16 }); tone(330, 0.4, { type: 'triangle', gain: 0.16, delay: 0.2 }); },
    stoke() { noise(0.4, { gain: 0.2, freq: 300, sweep: 1.6 }); },
  };
})();
;return typeof sfx!=='undefined'?sfx:window.SFX;})();
const cues=Object.keys(raw).filter(k=>typeof raw[k]==='function'&&!['unlock','start','resume','toggle','set'].includes(k));
return {cues,play(name,...args){if(disposed)throw Error('Sound kit disposed');if(!cues.includes(name))throw Error('Unknown sound cue');raw.start?.();return raw[name](...args);},mute(on=true){muted=Boolean(on);bus.gain.value=muted?0:1;return muted;},get muted(){return muted;},dispose(){if(disposed)return;disposed=true;timers.forEach(clearTimeout);for(const node of nodes){try{node.stop();}catch{}try{node.disconnect();}catch{}}bus.disconnect();}};
}