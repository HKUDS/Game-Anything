import * as T from './vendor/three.js'
export {T}
export const $=q=>document.querySelector(q),canvas=$('canvas'),scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.05,360),v=(...a)=>new T.Vector3(...a),pi=Math.PI,tau=pi*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const langParam=new URLSearchParams(location.search).get('lang'),navLang=(navigator.language||'').toLowerCase()
export let w,h,time=0,lang=langParam?langParam==='vi'?'vi':langParam==='en'?'en':'zh-CN':navLang.startsWith('vi')?'vi':navLang.startsWith('zh')?'zh-CN':'en'
function resize(){
 w=innerWidth;h=innerHeight
 renderer.setPixelRatio(Math.min(2,devicePixelRatio,1920/Math.max(w,h)))
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
}
resize();addEventListener('resize',resize)
export const tr=(a,b,c)=>lang==='vi'?c??b:lang==='en'?b:a
let seed=195
export function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
export function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
export const lit=(color,opt={})=>new T.MeshBasicMaterial({color,...opt})
export function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const o=new T.Mesh(geo,color)
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
}
export function glow(p,col,x,y,z,size,alpha=.65){
 const o=mesh(p,new T.PlaneGeometry(1,1),new T.ShaderMaterial({uniforms:{col:{value:new T.Color(col)},power:{value:alpha}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 q;void main(){q=uv;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);center.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*center;}`,
 fragmentShader:`varying vec2 q;uniform vec3 col;uniform float power;void main(){float k=max(0.,1.-length(q-.5)*2.);gl_FragColor=vec4(col,power*k*k*k);}`}),x,y,z,size,size,1)
 return o
}
export function look(x,y,z,tx,ty,tz,fov=46){
 camera.fov=fov;camera.updateProjectionMatrix();camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);camera.updateMatrixWorld()
}
export function project(pos){
 const u=pos.clone().project(camera);return [(u.x+1)*w/2,(1-u.y)*h/2,u.z]
}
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
for(const e of ['pointerdown','keydown'])addEventListener(e,activate,true)
// A plucked string has an initial triangular displacement. The upper modes decay fastest.
export function pluck(f,vol=1,delay=0){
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
export function run(game){
 const applyLang=()=>{document.documentElement.lang=lang;$('#lang').textContent=lang==='zh-CN'?'EN':lang==='en'?'VI':'中文';$('#lang').ariaLabel=tr('切换语言','Switch language','Đổi ngôn ngữ');$('#sound').textContent=muted?tr('开声音','Unmute','Bật tiếng'):tr('静音','Mute','Tắt tiếng');$('#restart').ariaLabel=tr('重玩','Restart','Chơi lại')}
 $('#lang').onclick=()=>{lang=lang==='zh-CN'?'en':lang==='en'?'vi':'zh-CN';applyLang();game.ui()}
 $('#sound').onclick=()=>{muted=!muted;if(out)out.gain.setTargetAtTime(muted?0:.55,ctx.currentTime,.01);applyLang();game.ui()}
 $('#restart').onclick=()=>game.reset()
 let last=performance.now()
 function frame(now){
  const dt=document.hidden?0:clamp((now-last)*.001,0,.1);last=now
  time+=dt;game.frame(dt);renderer.render(scene,camera);requestAnimationFrame(frame)
 }
 applyLang();game.reset();window.__GA__={...game,version:1};requestAnimationFrame(frame)
}
export const quiet=()=>muted
export function sing(f){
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
