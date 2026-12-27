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
// Synthetic hydrophone bed, canopy rain and ceramic piezo tones.
const masterLevel=.45
let context,master,muted=false,serial=0
const phrases={
 start:[174,261,392], success:[523,784], costly:[122,77], wait:[330],
 step:[84,64], sync:[660,990], win:[196,294,392,493,587,784],loss:[185,139,92,55],retry:[294,440]
}
function init(){
 if(context||!window.AudioContext)return
 const a=context=new AudioContext()
 master=a.createGain();master.gain.value=muted?0:masterLevel;master.connect(a.destination)
 const noise=a.createBuffer(2,a.sampleRate*5,a.sampleRate)
 for(let j=0;j<2;j++){
   const data=noise.getChannelData(j)
   for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 }
 const src=a.createBufferSource();src.buffer=noise;src.loop=true
 function layer(f,q,vol,speed){
   const band=a.createBiquadFilter();band.type='bandpass';band.frequency.value=f;band.Q.value=q
   const level=a.createGain();level.gain.value=vol
   const gust=a.createOscillator(),depth=a.createGain()
   gust.frequency.value=speed;depth.gain.value=vol*.32
   gust.connect(depth).connect(level.gain);gust.start()
   src.connect(band).connect(level).connect(master)
 }
 layer(4900,.68,.041,.19);layer(640,1,.107,.113);layer(86,.86,.38,.24)
 src.start()
}
function cue(id,el){
 const occurrence='rx/'+(++serial)
 el.dataset.gaAudioOccurrence=occurrence
 init()
 if(!context||muted)return
 const a=context
 if(a.state==='suspended')a.resume().catch(()=>{})
 const mix=a.createGain()
 mix.connect(master)
 const end=['win','loss'].includes(id),start=a.currentTime+(id==='start'?.074:.023)
 const gap=end?.134:.067, length=end?.92:id==='wait'?.092:.265
 const tones=phrases[id]
 for(let i=0;i<tones.length;i++){
   const t=start+i*gap, gain=a.createGain(), osc=a.createOscillator()
   osc.type=id==='costly'||id==='loss'?'triangle':'sine'
   osc.frequency.setValueAtTime(tones[i],t)
   if(id==='step'||id==='costly')osc.frequency.exponentialRampToValueAtTime(tones[i]*.58,t+.12)
   gain.gain.setValueAtTime(.0001,t)
   gain.gain.exponentialRampToValueAtTime(id==='step'?.26:.135,t+.009)
   gain.gain.exponentialRampToValueAtTime(.0001,t+length)
   osc.connect(gain).connect(mix);osc.start(t);osc.stop(t+length)
 }
 window.__GA_AUDIO_PROBE__?.observeStinger(id,mix,start,start+gap*(tones.length-1)+length,{role:id,occurrence})
}
function silence(on){
 if(master)master.gain.setTargetAtTime(on||muted?0:masterLevel,context.currentTime,.007)
}
function toggle(){
 muted=!muted
 silence(false)
 return muted
}
function ping(long){
 if(!context||muted)return
 const a=context,osc=a.createOscillator(),g=a.createGain(),now=a.currentTime,end=now+(long?.54:.18)
 osc.frequency.value=663
 g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.085,now+.012);g.gain.setValueAtTime(.085,end-.025);g.gain.linearRampToValueAtTime(0,end)
 osc.connect(g).connect(master);osc.start(now);osc.stop(end)
}
function horn(){
 if(!context||muted)return
 for(const f of [110,147,220]){
  const o=context.createOscillator(),g=context.createGain(),t=context.currentTime+.9
  o.type='triangle';o.frequency.value=f;g.gain.value=0
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.08,t+.25);g.gain.linearRampToValueAtTime(0,t+2)
  o.connect(g).connect(master);o.start(t);o.stop(t+2)
 }
}

const __api={cue,silence,toggle,ping,horn};__api.play=(name)=>cue(name,{dataset:{}});
return Object.assign(__scope.guard(__api),{dispose:__scope.dispose});}
