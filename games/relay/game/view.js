import {receiver} from './receiver.js'
import * as T from './vendor/three.js'
import {platform,assembly,flare} from './platform.js'
import {ocean} from './ocean.js'

import {makeCharacter} from './pilot.js'
import {coast} from './coast.js'
import {docks} from './rules.js'
function rain(scene){
 const count=2600
 const g=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(count*6),3)
 g.setAttribute('position',pos)
 const drops=new T.LineSegments(g,new T.LineBasicMaterial({color:0xbfdeff,transparent:true,opacity:.23,depthWrite:false}))
 drops.frustumCulled=false
 scene.add(drops)
 return (t,camera)=>{
   for(let i=0;i<count;i++){
     const fall=t*(10.7+i%6)
     const x=(i*19.327+fall*.32)%30-15
     const y=14-(i*4.6032+fall)%14
     const z=(i*1.5397)%39-16
     const l=.11+.025*(i%8)
     pos.setXYZ(i*2,x,y,z);pos.setXYZ(i*2+1,x+.32*l,y-l,z+.037*l)
   }
   pos.needsUpdate=true
 }
}
export function view(canvas){
 const r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,.045,380)
 scene.fog=new T.FogExp2(0x587381,.012)
 const sky=new T.HemisphereLight(0x99bdda,0x253440,1.21)
 const moon=new T.DirectionalLight(0xd5eeff,2.8)
 moon.position.set(7,8,-5)
 const wash=new T.DirectionalLight(0xffbd7b,.69)
 wash.position.set(-8,3,5)
 scene.add(sky,moon,wash)
 const scope=receiver(r)
 const reflect=ocean(scene),station=platform(scene),update=coast(scene),weather=rain(scene)
 const rim=new T.DirectionalLight(0xffcb87,1.05)
 rim.position.set(-5,4,-4);scene.add(rim)
 const lights=[]
 for(let x of [-3.84,3.84])for(let z of [3,13]){
   const lamp=new T.PointLight(0xff923d,55,10,2)
   lamp.position.set(x,5.16,z);lights.push(lamp);scene.add(lamp)
 }

 const crew=makeCharacter(T)
 scene.add(crew.root)
 function resize(){
  cam.aspect=innerWidth/innerHeight
  r.setPixelRatio(Math.min(devicePixelRatio,1.6,1450/Math.max(innerWidth,innerHeight)))
  r.setSize(innerWidth,innerHeight,false)
 }
 resize();addEventListener('resize',resize)
 return (s,t,ready,dt)=>{
  const phone=cam.aspect<.85,walk=s.mode==='walk',listen=s.mode==='listen'
  station(t,s.status==='won')
  const ship=update(s,t)
  crew.root.visible=walk||s.mode==='home'
  const entry=ready?1:Math.max(0,1-s.time/.9)
  const g=entry*entry*(3-2*entry)
  const player=ready?{x:phone?.48:.32,z:18.4,heading:0}:s.mode==='home'?{x:3.4,z:-1.6,heading:1.57}:s
  if(crew.root.visible)crew.draw({x:player.x,y:0,z:player.z,heading:player.heading},{state:s.moving?'walk':s.mode==='home'?'celebrate':'idle',age:1000},{time:t,dt})
  cam.fov=phone?73:56
  if(walk){
   const bob=s.moving?.036*Math.sin(15*t):.021*Math.sin(t*1.65)
   cam.position.set((phone?.81*s.x-.32:.42*s.x-1.5)*(1-g)+(phone?-.04:-.36)*g,2.88-1.32*g+bob,s.z+(phone?4.1:3.9)-g*(phone?1.05:.86))
   cam.lookAt((phone?.68:.51)*s.x-(phone?.15:.75)*g,1.18+g*(phone?1.37:.97),s.z-2.7)
  }else if(listen){
   const z=docks[s.leg][1],a=s.angle*Math.PI/180
   cam.fov=phone?69:39
   cam.position.set(5.6,2.3,z)
   cam.lookAt(5.6+Math.cos(a),2.3-2.2*Math.cos(a)/[38.4,24.4,10.4][s.leg],z+Math.sin(a))
  }else{
   cam.position.set(ship.x+(phone?9:8.6),phone?1.8:1.3,ship.z+(phone?14:11.8))
   cam.lookAt(ship.x-(phone?0:1.85),phone?-1.18:-1.16,ship.z+(phone?0:1.2))
  }
  cam.updateProjectionMatrix()
  weather(t,cam)
  const flash=.28*Math.pow(Math.max(0,Math.cos(t*.45-2)),80)*(1-.38*Math.sin(t*24))
  reflect(r,cam,t,flash,Math.max(0,s.travel-2),!walk)
  r.render(scene,cam)
  if(listen)scope.draw(s,t,0)
  if(walk){
   const [x,z]=docks[s.leg],p=new T.Vector3(x,2.16,z).project(cam)
   return [(1+p.x)*50,(1-p.y)*50]
  }
 }
}
