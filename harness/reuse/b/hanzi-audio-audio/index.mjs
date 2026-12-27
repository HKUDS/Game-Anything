// Resource ownership around original Web Audio closures. The host context stays open.
function makeAudioScope(real){
 if(!real||typeof real.createGain!=='function')throw Error('ctx.audio must be an AudioContext');
 let disposed=false,suspended=false;
 const nodes=new Set(),timers=new Set(),listeners=[];
 const bus=real.createGain();bus.connect(real.destination);
 const offline=typeof real.startRendering==='function';
 const audio=new Proxy(real,{get(target,key){
  if(key==='destination')return bus;
  if(key==='state')return suspended?'suspended':offline?'running':target.state;
  if(key==='resume')return ()=>{suspended=false;bus.gain.value=1;return offline?Promise.resolve():target.resume()};
  if(key==='suspend')return ()=>{suspended=true;bus.gain.value=0;return Promise.resolve()};
  if(key==='close')return ()=>{dispose();return Promise.resolve()};
  const value=Reflect.get(target,key,target);
  if(typeof value!=='function')return value;
  return (...args)=>{if(disposed)throw Error('Audio resource disposed');const result=value.apply(target,args);if(String(key).startsWith('create')&&typeof result?.connect==='function')nodes.add(result);return result;};
 }});
 function AudioContext(){return audio;}
 function delay(fn,ms,...args){const id=globalThis.setTimeout(()=>{timers.delete(id);if(!disposed)fn(...args)},ms);timers.add(id);return id;}
 function clear(id){timers.delete(id);globalThis.clearTimeout(id);}
 const document=new Proxy(globalThis.document??{}, {get(target,key){
  if(key==='addEventListener')return (type,fn,options)=>{target.addEventListener?.(type,fn,options);listeners.push([target,type,fn,options]);};
  const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
 }});
 const saved=new Map();const localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))};
 const window={AudioContext,webkitAudioContext:AudioContext,requestIdleCallback:fn=>delay(fn,0),__GA_AUDIO_PROBE__:undefined};
 function guard(api){
  const out={};
  for(const [key,d] of Object.entries(Object.getOwnPropertyDescriptors(api))){
   if(typeof d.value==='function'){const fn=d.value;d.value=(...args)=>{if(disposed)throw Error('Audio resource disposed');return fn(...args)};}
   else if(d.value&&Object.getPrototypeOf(d.value)===Object.prototype)d.value=guard(d.value);
   Object.defineProperty(out,key,d);
  }
  return out;
 }
 function dispose(){if(disposed)return;disposed=true;for(const id of timers)globalThis.clearTimeout(id);timers.clear();for(const [target,type,fn,options] of listeners)target.removeEventListener(type,fn,options);for(const node of nodes){try{node.stop?.()}catch{}try{node.disconnect()}catch{}}bus.disconnect();nodes.clear();}
 return {audio,AudioContext,window,document,localStorage,setTimeout:delay,clearTimeout:clear,guard,dispose};
}

export function create(__forgeContext={}){const __scope=makeAudioScope(__forgeContext.audio);const {window,document,localStorage,AudioContext,setTimeout,clearTimeout}=__scope;const __assets=new Map([["assets/style-ink-and-paper/contact.ogg","data:audio/ogg;base64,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"]]);const fetch=(url,...args)=>{if(!__assets.has(url))throw Error('Unpinned fetch');return globalThis.fetch(__assets.get(url),...args)};

  let ctx = null, master = null, muted = false, wood = null, ambientTimer = 0;
  const PENTA = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    fetch('assets/style-ink-and-paper/contact.ogg').then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
      .then((buf) => { wood = buf; }).catch(() => {});
    return ctx;
  }
  function env(node, t0, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(freq, dur, type = 'sine', peak = 0.3, when = 0, bend = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * bend), t0 + dur);
    env(g, t0, 0.005, dur, peak); o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, filterFreq, peak = 0.25, when = 0, q = 0.8, type = 'bandpass') {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = filterFreq; f.Q.value = q;
    env(g, t0, 0.01, dur, peak); src.connect(f); f.connect(g); g.connect(master); src.start(t0);
  }
  function pluck(freq, when = 0, peak = 0.12) {
    tone(freq, 1.2, 'triangle', peak, when); tone(freq * 2, 0.5, 'sine', peak * 0.4, when);
  }
  const SFX = {
    pick() { if (wood && ctx) { const s = ctx.createBufferSource(); s.buffer = wood; const g = ctx.createGain(); g.gain.value = 0.5; s.connect(g); g.connect(master); s.start(); } else tone(900, 0.08, 'square', 0.12); tone(1250, 0.05, 'sine', 0.08); },
    brush() { noise(0.35, 2400, 0.25, 0, 0.6); noise(0.25, 900, 0.12, 0.1, 0.5); },
    stamp() { tone(110, 0.35, 'sine', 0.6, 0, 0.5); noise(0.12, 300, 0.5, 0, 0.7, 'lowpass'); },
    coins() { [0, 0.07, 0.15].forEach((w, i) => { tone(1800 + i * 240, 0.18, 'sine', 0.12, w + 0.15); tone(2700 + i * 300, 0.1, 'sine', 0.06, w + 0.17); }); },
    wrong() { tone(196, 0.5, 'sawtooth', 0.12, 0, 0.8); tone(185, 0.5, 'sawtooth', 0.1, 0.02, 0.8); },
    splat() { noise(0.4, 500, 0.45, 0, 0.5, 'lowpass'); tone(90, 0.3, 'sine', 0.3, 0, 0.6); },
    walk() { [0, 0.18, 0.36].forEach((w) => noise(0.08, 700, 0.18, w)); tone(160, 0.4, 'triangle', 0.1, 0.1, 0.7); },
    clear() { noise(0.5, 1200, 0.18, 0, 0.4, 'lowpass'); },
    grind() { noise(0.3, 600, 0.1, 0, 0.4); },
    win() { [0, 2, 4, 5, 7].forEach((k, i) => pluck(PENTA[k % 8] * (k > 6 ? 2 : 1), i * 0.14, 0.18)); },
    lose() { [5, 3, 1, 0].forEach((k, i) => pluck(PENTA[k] / 2, i * 0.22, 0.16)); },
  };
  function ambient() {
    clearTimeout(ambientTimer);
    if (!muted && ctx) pluck(PENTA[Math.floor(Math.random() * PENTA.length)] / (Math.random() < 0.5 ? 1 : 2), 0, 0.05);
    ambientTimer = setTimeout(ambient, 1800 + Math.random() * 2600);
  }
  // Build the (suspended) context at load: constructing it can block the main thread, so never do it inside a tap.
  try { ensure(); } catch { /* audio is optional */ }
  window.GAAudio = {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); if (!ambientTimer) ambient(); },
    play(name) { if (!muted && SFX[name]) { try { SFX[name](); } catch { /* audio is optional */ } } },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.7; },
    get muted() { return muted; },
  };

const __published=window["GAAudio"]; const __api=typeof __published.create==='function'?__published.create():__published;
return Object.assign(__scope.guard(__api),{dispose:__scope.dispose});}
