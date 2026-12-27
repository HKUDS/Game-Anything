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

  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  const mod = (n, m) => ((n % m) + m) % m;
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  // Diatonic step (0 = do4) in a key (semitones above C) -> MIDI.
  const stepMidi = (p, key) => 60 + key + 12 * Math.floor(p / 7) + MAJ[mod(p, 7)];

  function create() {
    let ctx = null, master, out, buses = {}, noiseBuf, verb, muted = false;
    try { muted = localStorage.getItem('cadence-mute') === '1'; } catch (e) { /* storage blocked */ }

    function boot() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
      out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      comp.connect(out);
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp);
      // Short street slap-back reverb from a generated impulse.
      verb = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 1.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      verb.buffer = ir;
      const verbGain = ctx.createGain(); verbGain.gain.value = 0.22; verb.connect(verbGain).connect(master);
      for (const [name, v] of Object.entries({ band: 0.85, crowd: 0.5, sfx: 0.8 })) {
        const g = ctx.createGain(); g.gain.value = v; g.connect(master);
        const send = ctx.createGain(); send.gain.value = name === 'band' ? 0.5 : 0.25; g.connect(send).connect(verb);
        buses[name] = g;
      }
      const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return ctx;
    }
    // Build the context and its buffers before the first tap (it starts suspended), so the tap
    // itself only has to resume it.
    function prepare() { boot(); }
    function unlock() {
      const c = boot();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    }
    const ready = () => ctx && ctx.state === 'running';
    const now = () => (ctx ? ctx.currentTime : 0);

    // ---- primitives ----
    function env(g, t, a, peak, d, hold = 0) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      if (hold) g.gain.setValueAtTime(peak, t + a + hold);
      g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 1e-3), t + a + hold + d);
      return t + a + hold + d;
    }
    function tone(type, f, t, end, dest, detune = 0) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
      o.connect(dest); o.start(t); o.stop(end + 0.05); return o;
    }
    function noise(t, end, dest) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      s.connect(dest); s.start(t, Math.random()); s.stop(end + 0.05); return s;
    }
    function filt(type, f, q, dest) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; }
    function amp(v, dest) { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; }

    // ---- instruments ----
    function epiano(midi, t, dur, vel = 1) {
      const g = amp(0, buses.band); env(g, t, 0.006, 0.09 * vel, dur, 0.02);
      const lp = filt('lowpass', 2600, 0.5, g);
      tone('triangle', hz(midi), t, t + dur + 0.1, lp);
      tone('sine', hz(midi) * 2, t, t + dur + 0.1, amp(0.25, lp), 3);
      tone('sine', hz(midi), t, t + dur + 0.1, amp(0.6, lp), -4);
    }
    function bass(midi, t, dur, vel = 1) {
      const g = amp(0, buses.band); env(g, t, 0.004, 0.3 * vel, dur);
      const lp = filt('lowpass', 520, 1.2, g);
      tone('triangle', hz(midi), t, t + dur, lp);
      tone('sine', hz(midi), t, t + dur, amp(0.8, lp));
    }
    function sax(midi, t, dur, vel = 1) {
      const g = amp(0, buses.band);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * vel, t + 0.05);
      g.gain.setValueAtTime(0.075 * vel, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
      const lp = filt('lowpass', 1500, 2, g);
      lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2200, t + 0.12); lp.frequency.linearRampToValueAtTime(1400, t + dur);
      const o = tone('sawtooth', hz(midi), t, t + dur, lp);
      const o2 = tone('square', hz(midi), t, t + dur, amp(0.25, lp), 5);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; const depth = amp(0, o.detune);
      depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(14, t + 0.35);
      lfo.connect(depth); depth.connect(o2.detune); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    function kick(t, v = 1) {
      const g = amp(0, buses.band); env(g, t, 0.002, 0.55 * v, 0.28);
      const o = tone('sine', 120, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    }
    function snare(t, v = 1) {
      const g = amp(0, buses.band); env(g, t, 0.001, 0.22 * v, 0.16);
      noise(t, t + 0.18, filt('bandpass', 1900, 0.8, g));
      const g2 = amp(0, buses.band); env(g2, t, 0.001, 0.12 * v, 0.08); tone('triangle', 185, t, t + 0.1, g2);
    }
    function hat(t, v = 1) {
      const g = amp(0, buses.band); env(g, t, 0.001, 0.07 * v, 0.045);
      noise(t, t + 0.06, filt('highpass', 7200, 0.7, g));
    }
    function crash(t, v = 1) {
      const g = amp(0, buses.band); env(g, t, 0.002, 0.2 * v, 1.6);
      noise(t, t + 1.7, filt('highpass', 4800, 0.5, g));
    }

    // ---- public: play one bar of the band ----
    // bar: { chordPcs: [pc...], bassStep, sopStep, key, tempo, cadence, fault, vamp, first }
    function playBar(t, bar) {
      if (!ready()) return;
      const beat = 60 / bar.tempo;
      const key = bar.key;
      // Keys: close voicing in G3..G4 under the tune.
      const voicing = bar.chordPcs.map((pc) => { let m = 55 + mod(pc + key - 55, 12); return m; }).sort((a, b) => a - b);
      const vel = bar.vamp ? 0.7 : 1;
      voicing.forEach((m) => epiano(m, t, beat * 1.6, vel));
      voicing.forEach((m) => epiano(m, t + beat * 1.5, beat * 0.4, 0.55 * vel));
      voicing.forEach((m) => epiano(m, t + beat * 3, beat * 0.8, 0.7 * vel));
      // Bass: root on 1, a lighter repeat on 3, octave pickup on the "and" of 4.
      const b = stepMidi(bar.bassStep, key) - 12;
      bass(b, t, beat * 1.8);
      bass(b, t + beat * 2, beat * 1.2, 0.7);
      bass(b + 12, t + beat * 3.5, beat * 0.45, 0.45);
      // Sax sings the melody note on the downbeat.
      sax(stepMidi(bar.sopStep, key) + 12, t + 0.01, beat * 2.6, 1);
      // Drums.
      for (let i = 0; i < 8; i++) hat(t + i * beat / 2 + (i % 2 ? beat * 0.08 : 0), i % 2 ? 0.6 : 1);
      kick(t); kick(t + beat * 2, 0.8); snare(t + beat); snare(t + beat * 3);
      if (bar.cadence === 'pac' || bar.first) crash(t, bar.cadence === 'pac' ? 1 : 0.5);
    }
    // Count-in: four rim clicks.
    function countIn(t, tempo) {
      if (!ready()) return;
      const beat = 60 / tempo;
      for (let i = 0; i < 4; i++) { const g = amp(0, buses.sfx); env(g, t + i * beat, 0.001, i ? 0.12 : 0.18, 0.05); tone('square', i ? 1600 : 2100, t + i * beat, t + i * beat + 0.06, filt('bandpass', 1800, 4, g)); }
    }

    // ---- sfx ----
    function tick(f = 1) {
      if (!ready()) return;
      const t = now() + 0.005;
      const g = amp(0, buses.sfx); env(g, t, 0.001, 0.2, 0.04);
      noise(t, t + 0.05, filt('bandpass', 3200 * f, 2, g));
      const g2 = amp(0, buses.sfx); env(g2, t, 0.002, 0.14, 0.05); tone('triangle', 1200 * f, t, t + 0.06, g2);
    }
    // A soft preview pluck of the chord on press (heard immediately, before the downbeat).
    function preview(pcs, key) {
      if (!ready()) return;
      const t = now() + 0.01;
      pcs.forEach((pc, i) => { const m = 67 + mod(pc + key - 67, 12); const g = amp(0, buses.sfx); env(g, t + i * 0.018, 0.003, 0.05, 0.25); tone('triangle', hz(m), t, t + 0.35, g); });
    }
    function coins(n) {
      if (!ready()) return;
      const t = now() + 0.02;
      for (let i = 0; i < Math.min(8, n); i++) {
        const tt = t + i * 0.07 + Math.random() * 0.02;
        const g = amp(0, buses.sfx); env(g, tt, 0.001, 0.09, 0.18);
        tone('sine', 2100 + Math.random() * 300, tt, tt + 0.2, g); tone('sine', 2780 + Math.random() * 300, tt + 0.03, tt + 0.2, g);
      }
    }
    function cheer(size = 1, t0) {
      if (!ready()) return;
      const t = t0 ?? now();
      const g = amp(0, buses.crowd);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 * size, t + 0.25); g.gain.exponentialRampToValueAtTime(0.002, t + 1.4 + size);
      noise(t, t + 1.6 + size, filt('bandpass', 1100, 0.6, g));
      for (let i = 0; i < 4 + 4 * size; i++) {
        const tt = t + Math.random() * 0.6, gg = amp(0, buses.crowd); env(gg, tt, 0.05, 0.03, 0.5);
        const o = tone('sawtooth', 380 + Math.random() * 300, tt, tt + 0.6, filt('bandpass', 1400, 3, gg));
        o.frequency.linearRampToValueAtTime(700 + Math.random() * 300, tt + 0.4);
      }
    }
    function boo(t0) {
      if (!ready()) return;
      const t = t0 ?? now();
      for (let i = 0; i < 3; i++) {
        const g = amp(0, buses.crowd); env(g, t + i * 0.05, 0.08, 0.06, 0.7);
        const o = tone('sawtooth', 150 + i * 23, t + i * 0.05, t + 0.9, filt('lowpass', 600, 2, g)); o.frequency.linearRampToValueAtTime(95 + i * 15, t + 0.8);
      }
    }
    // Sour note: a detuned falling horn.
    function sour(t0) {
      if (!ready()) return;
      const t = t0 ?? now();
      const g = amp(0, buses.sfx); env(g, t, 0.01, 0.12, 0.5, 0.1);
      const lp = filt('lowpass', 1200, 6, g);
      const a = tone('sawtooth', 330, t, t + 0.7, lp); a.frequency.exponentialRampToValueAtTime(190, t + 0.6);
      const b = tone('sawtooth', 349, t, t + 0.7, lp); b.frequency.exponentialRampToValueAtTime(200, t + 0.6);
    }
    function sting(kind, t0) {
      if (!ready()) return;
      const t = t0 ?? now();
      const notes = kind === 'won' ? [60, 64, 67, 72, 76] : kind === 'lost' ? [67, 63, 60, 55] : [72, 79];
      notes.forEach((m, i) => { const g = amp(0, buses.sfx); env(g, t + i * 0.11, 0.01, 0.14, 0.5); tone(kind === 'lost' ? 'triangle' : 'square', hz(m), t + i * 0.11, t + i * 0.11 + 0.6, filt('lowpass', 2400, 1, g)); });
    }

    function setMuted(m) {
      muted = m;
      try { localStorage.setItem('cadence-mute', m ? '1' : '0'); } catch (e) { /* storage blocked */ }
      if (!out) return;
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(m ? 0 : 1, t + 0.02);
    }
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
    });
    return { prepare, unlock, ready, now, playBar, countIn, tick, preview, coins, cheer, boo, sour, sting, setMuted, get muted() { return muted; }, get ctx() { return ctx; } };
  }
  window.BandAudio = { create, stepMidi, MAJ };

const __published=window["BandAudio"]; const __api=typeof __published.create==='function'?__published.create():__published;
return Object.assign(__scope.guard(__api),{dispose:__scope.dispose});}
