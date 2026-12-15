import {codes,tuned,flash} from './rules.js'
import * as T from './vendor/three.js'
import {assembly} from './platform.js'

// A close-focus instrument, projected independently of the bridge so the
// operator can bring the scope to their eyes without intersecting the rails.
export function receiver(renderer){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,3000)
 camera.position.z=1500
 const body=new T.Group();scene.add(body)
 const {box,pipe,finish}=assembly(body)
 const dark=0x0b1014,metal=0x57666b,orange=0xe76f1e
 const lens=document.createElement('canvas')
 lens.width=768;lens.height=312
 const ctx=lens.getContext('2d')
 const map=new T.CanvasTexture(lens)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.generateMipmaps=false;map.minFilter=T.LinearFilter
 const screen=new T.Mesh(new T.PlaneGeometry(6.4,2.6),new T.MeshBasicMaterial({map}))
 screen.position.set(-.57,.28,.64);body.add(screen)
 // Segmented chassis with exposed fasteners and knurled gain control.
 box(dark,0,-.36,0,9.48,5.37,.93)
 box(0x3a4547,0,-.36,.43,9.2,5.08,.14)
 box(dark,-.57,.28,.55,6.84,3.03,.14)
 box(orange,-.57,1.88,.54,6.86,.062,.04)
 for(let i of [-1,1]){
   box(dark,4.57*i,-.37,0,.41,4.72,1.05)
   box(metal,4.57*i,.29,.54,.07,2.7,.06)
   box(dark,4.32*i,2.1,0,.7,.4,1.1)
   for(let y of [1.89,-1.49]){
     pipe(metal,.106,[4.14*i,y,.52],[4.14*i,y,.58])
     box(dark,4.14*i,y,.59,.16,.023,.01)
   }
 }
 for(let i=0;i<9;i++)box(dark,3.54,.07-i*.113,.55,.93,.061,.09)
 for(let [z,r,c] of [[.55,.62,dark],[.65,.54,metal],[.76,.5,dark],[.85,.43,0x364148]]){
   pipe(c,r,[3.53,1.04,z],[3.53,1.04,z+.12])
 }
 box(orange,3.54,1.31,.99,.07,.34,.04)
 for(let i=0;i<6;i++){
   box(dark,-3.53+i*1.09,-1.84,.57,.78,.54,.13)
   box(i===5?orange:metal,-3.53+i*1.09,-1.84,.66,.65,.41,.13)
 }
 for(const [y,r,h,c] of [[2.2,.25,.4,dark],[2.6,.22,.23,metal],[2.83,.15,.18,dark],[3,.078,1.51,dark]]){
   pipe(c,r,[3.88,y,0],[3.88,y+h,0])
 }
 for(let i=0;i<4;i++)pipe(dark,.19,[-3.6+i*.6,2.3,0],[-3.6+i*.6,2.58,0])
 finish()
 scene.add(new T.HemisphereLight(0xc0e8ff,0x171a25,1.36))
 const key=new T.DirectionalLight(0xffcd88,2.4);key.position.set(3,7,2);scene.add(key)
 const edge=new T.DirectionalLight(0x8cdfff,2.5);edge.position.set(-6,2,1);scene.add(edge)
 let last=-1

 function plot(s,t){
  const light=tuned(s)
  ctx.fillStyle='#041f29';ctx.fillRect(0,0,768,312)
  ctx.fillStyle='#97c7d220'
  for(let x=0;x<768;x+=24)ctx.fillRect(x,0,1,312)
  for(let y=0;y<312;y+=24)ctx.fillRect(0,y,768,1)
  ctx.fillStyle=light?'#64ffe5':'#ffb95e';ctx.font='bold 44px monospace'
  ctx.fillText(light?'RX  /  09':'SCAN',26,58)
  ctx.fillText(Math.round(s.angle)+'°',602,58)
  if(light){
   const parts=codes[light.code].split(' ')
   const step=568/parts.length
   parts.forEach((ch,i)=>{
    const x=100+step*(i+.5)
    ctx.beginPath();ctx.roundRect(x-(ch==='•'?36:86),132,ch==='•'?72:172,72,36);ctx.fill()
   })
   if(flash(light.code,s.age))ctx.fillRect(32,265,704,14)
  }else{
   for(let x=0;x<768;x+=4)ctx.fillRect(x,170+Math.sin(x*17+t*15)*28*Math.cos(x+t),4,6)
  }
  map.needsUpdate=true
 }
 let instances=0
 scene.traverse(o=>{if(o.isMesh)instances+=o.count||1})
 function draw(s,t,move){
   const w=innerWidth,h=innerHeight,phone=w/h<.82
   camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix()
   const k=phone?Math.min(w*.085,h*.041):Math.min(w*.036,h*.061)
   body.scale.setScalar(k)
   body.position.set(phone?0:-w*.276,-h*.5+(phone?148:0)+k*(1.62+Math.sin(2*t)*.04+.21*move*Math.cos(t*13)),0)
   body.rotation.set(-.13,phone?.03:.14,phone?.001:-.077)
   if(t-last>.045||last<0){plot(s,t);last=t}
   renderer.autoClear=false
   renderer.clearDepth()
   renderer.render(scene,camera)
   renderer.autoClear=true
   return renderer.info.render.calls
 }
 return {draw,instances,bytes:lens.width*lens.height*4}
}
