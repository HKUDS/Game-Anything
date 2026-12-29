import * as T from './vendor/three.js'
export {T}
export const $=q=>document.querySelector(q),canvas=$('canvas'),scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.05,360),v=(...a)=>new T.Vector3(...a),pi=Math.PI,tau=pi*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const langParam=new URLSearchParams(location.search).get('lang'),navLang=(navigator.language||'').toLowerCase()
export let w,h,time=0,portrait=false,lang=langParam?langParam==='vi'?'vi':langParam==='en'?'en':'zh-CN':navLang.startsWith('vi')?'vi':navLang.startsWith('zh')?'zh-CN':'en'
function resize(){
 w=innerWidth;h=innerHeight;portrait=w<h
 renderer.setPixelRatio(Math.min(1.8,devicePixelRatio,1520/Math.max(w,h)))
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
}
resize();addEventListener('resize',resize)
export const tr=(a,b,c)=>lang==='vi'?c??b:lang==='en'?b:a
let seed=195
export function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
export function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
export const mat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.78,...opt}),lit=(color,opt={})=>new T.MeshBasicMaterial({color,...opt})
const mats=new Map()
export function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,mat(color))
 const o=new T.Mesh(geo,color?.isMaterial?color:mats.get(color))
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.castShadow=!o.material.transparent;o.receiveShadow=true;return o
}
const cube=new T.BoxGeometry(),round=new T.SphereGeometry(1,12,9),pebble=new T.DodecahedronGeometry(1,0),tube=new T.CylinderGeometry(1,1,1,24),pole=new T.CylinderGeometry(1,1,1,8),geos=new Map()
export const box=(p,col,...a)=>mesh(p,cube,col,...a),orb=(p,col,...a)=>mesh(p,round,col,...a),rock=(p,col,...a)=>mesh(p,pebble,col,...a)
export function cyl(p,col,x,y,z,r,h,b=r){
 const key=b/r
 if(key!==1&&!geos.has(key))geos.set(key,new T.CylinderGeometry(1,key,1,32))
 return mesh(p,key===1?tube:geos.get(key),col,x,y,z,r,h,r)
}
export function line(p,col,a,b,r){
 const A=v(...a),B=v(...b),d=B.clone().sub(A),m=A.lerp(B,.5)
 const o=mesh(p,pole,col,...m.toArray(),r,d.length(),r);o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o
}
export function ring(p,col,x,y,z,r,b){
 const o=mesh(p,new T.TorusGeometry(r,b,8,56),col,x,y,z);o.rotation.x=pi/2;return o
}
export function batch(p){
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert(),sets=new Map()
 p.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||o.material.transparent)return
  const key=o.geometry.uuid+o.material.uuid
  if(!sets.has(key))sets.set(key,[])
  sets.get(key).push(o)
 })
 for(const a of sets.values()){
  if(a.length<2)continue
  const m=new T.InstancedMesh(a[0].geometry,a[0].material,a.length)
  m.castShadow=a[0].castShadow;m.receiveShadow=true
  a.forEach((o,i)=>{m.setMatrixAt(i,inv.clone().multiply(o.matrixWorld));o.removeFromParent()})
  p.add(m)
 }
 return p
}
export function world(bg,fog,hemi=1.8,sun=2.7,shadow=0){
 scene.background=new T.Color(bg);scene.fog=new T.FogExp2(bg,fog)
 scene.add(new T.HemisphereLight(0xfff7f3,0x91aec9,hemi))
 const l=new T.DirectionalLight(0xffe3b4,sun);l.position.set(-8,13,7);scene.add(l)
 if(shadow){
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;l.castShadow=true
  Object.assign(l.shadow.camera,{left:-shadow,right:shadow,top:shadow,bottom:-shadow,near:.3,far:50})
  l.shadow.mapSize.set(1024,1024);l.shadow.normalBias=.015;l.shadow.bias=-.0003
 }
 return l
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
const ray=new T.Raycaster()
export function pick(e,objs){
 ray.setFromCamera({x:e.clientX/w*2-1,y:1-e.clientY/h*2},camera)
 for(const hit of ray.intersectObjects(objs,true)){
  let o=hit.object
  while(o&&!objs.includes(o))o=o.parent
  if(o)return objs.indexOf(o)
 }
 return -1
}
export function point(e,y){
 ray.setFromCamera({x:e.clientX/w*2-1,y:1-e.clientY/h*2},camera)
 return ray.ray.intersectPlane(new T.Plane(v(0,1,0),-y),v())
}
let audio,mute=false
function audioStart(){if(!audio&&window.AudioContext)audio=new AudioContext();if(audio?.state==='suspended')audio.resume()}
window.addEventListener('pointerdown',audioStart,true);window.addEventListener('keydown',audioStart,true)
export function tone(f,d=.7,vol=.06,delay=0,type='sine'){
 if(!audio||mute)return
 const o=audio.createOscillator(),g=audio.createGain(),s=audio.currentTime+delay
 o.frequency.value=f;o.type=type;g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(vol,s+.018);g.gain.exponentialRampToValueAtTime(.0001,s+d)
 o.connect(g).connect(audio.destination);o.start(s);o.stop(s+d)
}
export const chime=()=>[392,523,659,784,1046].forEach((f,i)=>tone(f,1.4,.057,i*.13))
export function ui(name,sub,message,buttons=[]){
 document.title=$('h1').textContent=name;$('small').textContent=sub;$('p').textContent=message
 $('#actions').replaceChildren()
 for(const [txt,fn,primary,id] of buttons){
  const b=document.createElement('button');b.textContent=txt;if(primary)b.className='primary';if(id)b.id=id;b.onclick=fn;$('#actions').append(b)
 }
}
export function label(i,pos,text,cl=''){
 let e=$('#lab'+i)
 if(!e){e=document.createElement('span');e.id='lab'+i;$('#labels').append(e)}
 const [x,y,z]=project(pos);e.hidden=!text||z>1||z< -1
 if(!e.hidden){if(e.textContent!==text)e.textContent=text;e.className=cl;e.style.left=clamp(x,39,w-39)+'px';e.style.top=y+'px'}
}
export function run(game){
 const applyLang=()=>{document.documentElement.lang=lang;$('#lang').textContent=lang==='zh-CN'?'EN':lang==='en'?'VI':'中文';$('#lang').ariaLabel=tr('切换语言','Switch language','Đổi ngôn ngữ');$('#sound').textContent=mute?tr('开声音','Unmute','Bật tiếng'):tr('静音','Mute','Tắt tiếng');$('#restart').ariaLabel=tr('重玩','Restart','Chơi lại')}
 $('#lang').onclick=()=>{lang=lang==='zh-CN'?'en':lang==='en'?'vi':'zh-CN';applyLang();game.ui()}
 $('#sound').onclick=()=>{mute=!mute;applyLang();tone(490)}
 $('#restart').onclick=()=>game.reset()
 let last=performance.now()
 function frame(now){
  if(document.hidden||document.body.dataset.sleep){last=now;requestAnimationFrame(frame);return}
  const dt=clamp((now-last)*.001,0,.08);last=now;time+=dt
  game.frame(dt);renderer.render(scene,camera);requestAnimationFrame(frame)
 }
 applyLang();game.reset();window.__GA__={...game,version:1};requestAnimationFrame(frame)
}
