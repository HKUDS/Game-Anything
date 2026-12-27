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

export function create(__forgeContext={}){
 const __scope=makeAudioScope(__forgeContext.audio),FAST=false,AC=__scope.audio;let muted=false;
 function beep(f, ms, type = 'triangle', vol = 0.06, slide = 0) {
    if (FAST || !AC) return;
    try {
      if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), v = AC.createGain();
      o.type = type; o.frequency.value = f;
      if (slide) o.frequency.linearRampToValueAtTime(f + slide, AC.currentTime + ms / 1000);
      v.gain.value = vol; v.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + ms / 1000);
      o.connect(v).connect(AC.destination); o.start(); o.stop(AC.currentTime + ms / 1000);
    } catch { /* audio is optional */ }
  }
 const api={beep:(...args)=>{if(!muted)return beep(...args)},unlock:()=>__scope.audio.resume(),setMuted(value){muted=!!value;__scope.audio.destination.gain.value=muted?0:1},get muted(){return muted}};
 return Object.assign(__scope.guard(api),{dispose:__scope.dispose});
}
