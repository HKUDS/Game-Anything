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

export function create(__forgeContext={}){const __scope=makeAudioScope(__forgeContext.audio);const {window,document,localStorage,AudioContext,setTimeout,clearTimeout}=__scope;const __assets=new Map([]);const fetch=(url,...args)=>{if(!__assets.has(url))throw Error('Unpinned fetch');return globalThis.fetch(__assets.get(url),...args)};
// Small Web Audio synth: no files. One shared context, created on first user gesture.
let ctx = null, master = null, muted = false;

function unlock() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slide = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.4, at = 0, freq = 900 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}

const witnessVoices = {
  registrar: { freq: 245, gap: 0.13, type: 'sine', notes: [1, 1.07, 0.95] },
  dispatcher: { freq: 330, gap: 0.085, type: 'triangle', notes: [1.15, 0.88, 1.12, 0.83] },
  custodian: { freq: 150, gap: 0.19, type: 'triangle', notes: [1, 1, 0.78] },
  analyst: { freq: 285, gap: 0.10, type: 'sine', notes: [0.9, 1.23, 1.05, 0.95] },
};

const sfx = {
  tick() { tone(1400 + Math.random() * 300, 0.03, { type: 'square', vol: 0.025 }); },
  gavel() { noise(0.18, { vol: 0.9, freq: 500 }); tone(110, 0.2, { type: 'triangle', vol: 0.5 }); },
  objection() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, { type: 'sawtooth', vol: 0.12, at: i * 0.02 })); noise(0.12, { vol: 0.3, freq: 3000 }); },
  sustained() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.22, at: i * 0.07 })); },
  overruled() { tone(220, 0.45, { type: 'sawtooth', vol: 0.18, slide: 0.5 }); tone(233, 0.45, { type: 'sawtooth', vol: 0.12, slide: 0.5 }); },
  missed() { tone(330, 0.25, { type: 'triangle', vol: 0.18, slide: 0.7 }); },
  pass() { tone(660, 0.08, { type: 'sine', vol: 0.15 }); tone(880, 0.1, { type: 'sine', vol: 0.12, at: 0.06 }); },
  tension() { tone(98, 0.12, { type: 'square', vol: 0.06 }); },
  witness(id, length) {
    const voice = witnessVoices[id];
    if (!voice) return;
    const beats = Math.min(7, Math.max(3, Math.ceil(length / 12)));
    for (let i = 0; i < beats; i++) {
      tone(voice.freq * voice.notes[i % voice.notes.length], voice.gap * 0.8,
        { type: voice.type, vol: 0.095, at: i * voice.gap, slide: 0.91 });
    }
  },
  exhibit(full) {
    noise(0.32, { vol: 0.25, freq: 720 });
    tone(full ? 587 : 233, 0.35, { type: 'triangle', vol: 0.12, at: 0.12 });
  },
  verdict(win) { (win ? [392, 494, 587, 784] : [392, 370, 349, 262]).forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.22, at: i * 0.18 })); },
};

const __api={unlock,setMuted,isMuted,sfx};__api.play=(name,...args)=>{unlock();if(typeof sfx[name]!=='function')throw Error('Unknown sound');return sfx[name](...args)};
return Object.assign(__scope.guard(__api),{dispose:__scope.dispose});}
