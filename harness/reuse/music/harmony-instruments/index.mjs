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
const ctx=audio,buses={band:ctx.destination};
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const {epiano,bass,sax,kick}=(()=>{
function env(g, t, a, peak, d, hold = 0) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      if (hold) g.gain.setValueAtTime(peak, t + a + hold);
      g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 1e-3), t + a + hold + d);
      return t + a + hold + d;
    };
function tone(type, f, t, end, dest, detune = 0) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
      o.connect(dest); o.start(t); o.stop(end + 0.05); return o;
    };
function filt(type, f, q, dest) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; };
function amp(v, dest) { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; };
function epiano(midi, t, dur, vel = 1) {
      const g = amp(0, buses.band); env(g, t, 0.006, 0.09 * vel, dur, 0.02);
      const lp = filt('lowpass', 2600, 0.5, g);
      tone('triangle', hz(midi), t, t + dur + 0.1, lp);
      tone('sine', hz(midi) * 2, t, t + dur + 0.1, amp(0.25, lp), 3);
      tone('sine', hz(midi), t, t + dur + 0.1, amp(0.6, lp), -4);
    };
function bass(midi, t, dur, vel = 1) {
      const g = amp(0, buses.band); env(g, t, 0.004, 0.3 * vel, dur);
      const lp = filt('lowpass', 520, 1.2, g);
      tone('triangle', hz(midi), t, t + dur, lp);
      tone('sine', hz(midi), t, t + dur, amp(0.8, lp));
    };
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
    };
function kick(t, v = 1) {
      const g = amp(0, buses.band); env(g, t, 0.002, 0.55 * v, 0.28);
      const o = tone('sine', 120, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    };
return {epiano,bass,sax,kick};
})();

return seal({note(voice,midi,duration=.4,velocity=.8,delay=0){
 const voices={epiano,bass,sax};
 if(!Object.hasOwn(voices,voice)||!Number.isInteger(midi)||midi<24||midi>96||!Number.isFinite(duration)||duration<.1||duration>4)throw Error('Invalid note');
 if(!Number.isFinite(velocity)||velocity<0||velocity>1||!Number.isFinite(delay)||delay<0||delay>8)throw Error('Invalid timing or velocity');
 if(velocity)voices[voice](midi,ctx.currentTime+delay,duration,velocity);
 },kick(velocity=.8,delay=0){
 if(!Number.isFinite(velocity)||velocity<0||velocity>1||!Number.isFinite(delay)||delay<0||delay>8)throw Error('Invalid timing or velocity');
 if(velocity)kick(ctx.currentTime+delay,velocity);
 }});
}
