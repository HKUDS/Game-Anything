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
 const __scope=makeAudioScope(__forgeContext.audio),{AudioContext}=__scope;
 const pi=Math.PI,tau=pi*2;
let seed=195
function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
let ctx,out,room,muted=false
const samples=new Map()
function activate(){
 if(!ctx){
  ctx=new AudioContext()
  out=ctx.createGain();out.gain.value=muted?0:.55
  const limit=ctx.createDynamicsCompressor()
  out.connect(limit);limit.connect(ctx.destination)
  room=ctx.createConvolver()
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*1.83),ctx.sampleRate)
  for(let c=0;c<2;c++){
   const a=ir.getChannelData(c)
   for(let i=0;i<a.length;i++)a[i]=i<.021*ctx.sampleRate?0:(rng()-.5)*(1-i/a.length)**3.7
  }
  room.buffer=ir
  const wet=ctx.createGain();wet.gain.value=.24;room.connect(wet);wet.connect(out)
 }
 if(ctx.state==='suspended')ctx.resume()
}
function pluck(f,vol=1,delay=0){
 if(muted||!ctx)return
 if(!samples.has(f)){
  const sr=ctx.sampleRate,b=ctx.createBuffer(1,Math.floor(sr*3),sr),a=b.getChannelData(0)
  for(let k=1;k<14;k++){
   const w=tau*f*k*Math.sqrt(1+.000067*k*k)/sr
   const damping=Math.exp(-(2.2+.21*k*k)/sr)
   let gain=.44*Math.sin(pi*k*.23)/k**1.53,x=0,y=Math.sin(w),coef=2*Math.cos(w)
   for(let i=0;i<a.length&&Math.abs(gain)>1e-6;i++){
    a[i]+=y*gain;const z=y*coef-x;x=y;y=z;gain*=damping
   }
  }
  for(let i=0;i<a.length;i++)a[i]*=Math.min(1,i/(sr*.004),(a.length-i)/(sr*.1))
  samples.set(f,b)
 }
 const src=ctx.createBufferSource(),g=ctx.createGain()
 src.buffer=samples.get(f);g.gain.value=vol;src.connect(g);g.connect(out);g.connect(room);src.start(ctx.currentTime+delay)
}
const quiet=()=>muted
function sing(f){
 if(!ctx||muted)return
 const now=ctx.currentTime
 for(const [k,amp] of [[1,.32],[2,.084],[3,.042],[4,.017]]){
  const o=ctx.createOscillator(),g=ctx.createGain()
  for(let j=0;j<=45;j++)o.frequency.linearRampToValueAtTime(k*f*(1-.037*Math.exp(-j*.8)+.003*Math.sin(j*.35)),now+j*.01)
  g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(amp,now+.045)
  g.gain.setValueAtTime(amp*.78,now+.25);g.gain.exponentialRampToValueAtTime(.0001,now+.45)
  o.connect(g);g.connect(out);g.connect(room);o.start(now);o.stop(now+.47)
 }
}
 function setMuted(value){muted=!!value;if(out)out.gain.setTargetAtTime(muted?0:.55,ctx.currentTime,.01)}
 const api={unlock:activate,pluck,sing,quiet,setMuted};
 function dispose(){samples.clear();__scope.dispose()}
 return Object.assign(__scope.guard(api),{dispose});
}
