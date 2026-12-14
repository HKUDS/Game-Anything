import * as T from './vendor/three.js'
import {assembly,flare} from './platform.js'
import {docks,flash,tuned} from './rules.js'
export function coast(scene){
 const amber=0xffba52,navy=0x172938,ice=0xd4f2ff,aqua=0x39ffdf,red=0xc15232
 function vessel(){
  const obj=new T.Group(),{pipe,box,sag,finish}=assembly(obj)
  const paint=(c)=>new T.MeshPhongMaterial({color:c,shininess:55,specular:0x576b72,side:T.DoubleSide})
  // Continuous hull sections run from the squared stern to the narrow raised bow.
  const sections=[[-4.2,.69],[-3.9,1.19],[-3,1.47],[-1.5,1.57],[0,1.51],[1.5,1.29],[2.7,.91],[3.6,.45],[4.15,.035]]
  const rings=[[-.52,.50],[-.29,.85],[.17,1],[.77,1.01],[1.1,.96]]
  const pos=[],uv=[],ix=[]
  for(let i=0;i<sections.length;i++){
   const [x,w]=sections[i],rise=Math.max(0,x-1.3)*.14
   for(let j=0;j<rings.length*2;j++){
    const n=j<rings.length?j:rings.length*2-1-j,side=j<rings.length?-1:1,[y,k]=rings[n]
    pos.push(x,y+rise,w*k*side);uv.push(i/(sections.length-1),n/(rings.length-1))
   }
  }
  const width=rings.length*2
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<width;j++){
   const a=i*width+j,b=i*width+(j+1)%width,c=a+width,d=b+width
   ix.push(a,c,b,b,c,d)
  }
  for(const end of [0,(sections.length-1)*width])for(let j=1;j<width-1;j++)ix.push(end,end+j,end+j+1)
  const hull=new T.BufferGeometry();hull.setAttribute('position',new T.Float32BufferAttribute(pos,3));hull.setAttribute('uv',new T.Float32BufferAttribute(uv,2));hull.setIndex(ix);hull.computeVertexNormals()
  obj.add(new T.Mesh(hull,paint(navy)))
  // Deck fits the actual outline instead of sitting on a rectangular hull.
  const shape=new T.Shape()
  sections.forEach(([x,w],i)=>i?shape.lineTo(x,-w*.96):shape.moveTo(x,-w*.96))
  ;[...sections].reverse().forEach(([x,w])=>shape.lineTo(x,w*.96));shape.closePath()
  const deck=new T.Mesh(new T.ShapeGeometry(shape),paint(0x806d50));deck.rotation.x=Math.PI/2;deck.position.y=1.11;obj.add(deck)
  for(const side of [-1,1]){
   for(let i=0;i<sections.length-1;i++){
    const [x,w]=sections[i],[nx,nw]=sections[i+1],rise=q=>Math.max(0,q-1.3)*.14
    pipe(ice,.055,[x,1.14+rise(x),side*w*.98],[nx,1.14+rise(nx),side*nw*.98])
    pipe(red,.10,[x,.78+rise(x),side*w*1.015],[nx,.78+rise(nx),side*nw*1.015])
    if(i<7){pipe(ice,.029,[x,1.15,side*w*.94],[x,1.85,side*w*.94]);pipe(ice,.034,[x,1.85,side*w*.94],[nx,1.85,side*nw*.94])}
   }
   // Timber hatch, mooring cleats and rubber fenders give the deck a working scale.
   for(let i=0;i<4;i++){
    const x=-3.6+i*.78
    pipe(0x111b22,.19,[x,.5,side*1.43],[x,.94,side*1.43])
    pipe(ice,.025,[x,1.65,side*1.43],[x,.82,side*1.43])
   }
   for(const x of [-3.8,2.2]){box(navy,x,1.24,side*.89,.34,.12,.14);pipe(ice,.035,[x-.24,1.33,side*.89],[x+.24,1.33,side*.89])}
  }
  // Cabin with dark sloped windshield frames and warm light from within.
  box(0xe4dec9,-.65,1.8,0,2.68,1.39,2.29)
  box(0x18323f,-.5,2.24,0,2.53,.75,2.34)
  box(0x9a4830,-.7,2.66,0,2.98,.16,2.60)
  box(ice,-.7,2.77,0,2.73,.055,2.45)
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const x=-1.4+i*.75
   box(amber,x,2.27,side*1.176,.57,.43,.016,0,true)
   box(ice,x,2.50,side*1.192,.6,.025,.025)
  }
  for(const side of [-1,1])for(let i=0;i<3;i++)box(amber,.78,2.27,(i-1)*.74,.025,.42,.55,0,true)
  box(navy,-2.02,1.7,0,.035,1.04,.61);box(amber,-2.045,1.9,0,.025,.44,.43,0,true)
  box(0x665541,-2.87,1.22,0,1.25,.2,1.64)
  for(let i=0;i<8;i++)box(0x3d3b35,-3.45+i*.15,1.33,0,.025,.022,1.59)
  pipe(ice,.069,[-.5,2.78,0],[-.5,5.23,0]);pipe(ice,.04,[-.5,4.55,-1.2],[-.5,4.55,1.2]);sag([-.5,5.17,0],[3.8,1.7,0],.3,.014)
  pipe(navy,.15,[-1.55,2.78,0],[-1.55,3.52,0]);box(navy,-1.55,3.56,0,.43,.12,.43)
  for(const d of [-1,1]){
   const buoy=new T.Group();obj.add(buoy);buoy.position.set(-1.56,1.58,1.24*d)
   buoy.add(new T.Mesh(new T.TorusGeometry(.274,.082,10,40),paint(0xf15b24)))
   for(let i=0;i<4;i++){
    const band=new T.Mesh(new T.TorusGeometry(.274,.087,9,6,.31),paint(0xfff5cd))
    band.rotation.z=.63+i*Math.PI/2;buoy.add(band)
   }
   for(let i=0;i<3;i++){
    const x=-1.4+i*.75
    box(0x5d4230,x,2.27,1.194*d,.024,.43,.022)
    box(0x5d4230,x,2.37,1.195*d,.58,.021,.022)
    box(0xffebae,x,2.45,1.196*d,.53,.04,.018,0,true)
    flare(obj,[x,2.31,1.25*d],amber,1.36,.89).material.opacity=.34
    pipe(navy,.055,[x,1.57,1.13*d],[x,1.57,1.17*d])
   }
   for(let j=0;j<6;j++)box(0xb5ad97,-.4,1.2+j*.106,1.158*d,1.97,.013,.012)
   for(let j=0;j<4;j++)pipe(0x7b8580,.023,[-1.99+j*.19,2.79,.87*d],[-1.99+j*.19,3.25,.87*d])
   sag([-.5,5.1,0],[-3.96,1.86,d*1.01],.36,.012)
   sag([-.5,4.51,d*1.19],[.74,2.67,d*1.13],.14,.012)
   pipe(0x324555,.021,[-1.97,2.74,d*.92],[-2.53,4.61,d*1.05])
  }
  pipe(ice,.066,[-.5,4.31,0],[-2.25,3.03,0])
  pipe(navy,.064,[-1.08,2.77,0],[-1.08,3.1,0])
  box(ice,-1.08,3.12,0,.24,.12,1.32)
  for(let j=0;j<6;j++){
   pipe(0x966440,.044,[1.72,1.16+j*.062,-.31],[1.72,1.16+j*.062,.31])
   pipe(navy,.05,[1.72,1.16,-.32],[1.72,1.57,-.32])
  }
  pipe(0x506772,.044,[-.5,4.9,0],[-2.55,4.3,0])
  box(amber,-.5,5.29,0,.18,.22,.18,0,true)
  box(0xb8ffcc,1,2.7,-1.18,.19,.11,.15,0,true);box(0xff6b5c,1,2.7,1.18,.19,.11,.15,0,true)
  finish()
  flare(obj,[-.5,5.4,0],amber,3)
  flare(obj,[.8,2.28,0],amber,3)
  flare(obj,[3.5,1.58,0],ice,1.9)
  const lamp=new T.PointLight(0xffbe6a,3.2,5,2);lamp.position.set(-.3,2.2,0);obj.add(lamp)
  scene.add(obj)
  return obj
 }
 const boat=vessel()
 const foam=new T.BufferGeometry(),wake=new Float32Array(3*680)
 foam.setAttribute('position',new T.BufferAttribute(wake,3))
 const trail=new T.Points(foam,new T.PointsMaterial({size:.14,transparent:true,opacity:.29,color:0xc7e9e6,depthWrite:false}))
 boat.add(trail);trail.frustumCulled=false
 const spray=new T.BufferGeometry(),tip=new Float32Array(3*410)
 spray.setAttribute('position',new T.BufferAttribute(tip,3))
 const bow=new T.Points(spray,new T.PointsMaterial({size:.071,transparent:true,opacity:.78,color:0xd0f3f9,depthWrite:false}))
 bow.frustumCulled=false;boat.add(bow)
 const posts=docks.map(([x,z])=>{
  const g=new T.Group();scene.add(g);g.position.set(x,0,z)
  const {pipe,box,finish}=assembly(g)
  pipe(navy,.27,[0,0,0],[0,1.46,0])
  for(let j=0;j<4;j++)pipe(j%2?red:ice,.29,[0,1.05+j*.14,0],[0,1.19+j*.14,0])
  pipe(navy,.43,[0,.02,0],[0,.15,0])
  for(let i=0;i<8;i++){
   const x=.365*Math.cos(i*.7854),z=.365*Math.sin(i*.7854)
   pipe(ice,.033,[x,.13,z],[x,.19,z])
  }
  pipe(navy,.327,[0,1.6,0],[0,1.69,0])
  pipe(amber,.209,[0,1.7,0],[0,1.94,0],true)
  pipe(navy,.26,[0,1.94,0],[0,2.02,0])
  for(let d of [-1,1])pipe(navy,.027,[d*.222,1.64,.136],[d*.222,1.97,.136])
  box(navy,0,1,0,.9,.48,.61)
  box(0x47606b,0,1,.314,.824,.41,.025)
  box(0x08171e,-.09,1,.336,.56,.29,.04)
  for(let j=0;j<13;j++)box(aqua,j*.037-.31,1,.36,.02,.04+.14*Math.abs(Math.sin(5*j)),.014,0,true)
  for(let y of [.92,1.08])pipe(ice,.055,[.288,y,.32],[.288,y,.39])
  finish()
  const ring=new T.Mesh(new T.TorusGeometry(1.18,.048,6,64),new T.MeshBasicMaterial({color:amber}))
  ring.rotation.x=1.57;ring.position.y=.044;g.add(ring)
  const lamp=flare(g,[0,1.8,0],amber,2.6)
  return {ring,lamp}
 })
 const floats=Array.from({length:4},()=>{
  const obj=new T.Group();scene.add(obj)
  const {pipe,box,finish}=assembly(obj)
  pipe(red,.83,[0,-.28,0],[0,.66,0]);pipe(ice,.85,[0,.41,0],[0,.55,0]);pipe(navy,.43,[0,.56,0],[0,1,0])
  for(const x of [-.4,.4])for(const z of [-.4,.4])pipe(ice,.035,[x,.7,z],[x*.45,3,z*.45])
  box(red,0,2.95,0,.91,.12,.91);pipe(ice,.17,[0,3,0],[0,3.5,0],true);finish()
  const lamp=flare(obj,[0,3.4,0],amber,4.7),glints=[]
  for(let j=0;j<8;j++)glints.push(flare(obj,[-j*.45,.19,0],amber,1.8,.11))
  return {obj,lamp,glints}
 })
 const lit=[]
 for(let j=0;j<3;j++)lit.push(flare(scene,[0,0,0],aqua,4.5))
 const beam=new T.Mesh(new T.CylinderGeometry(.13,.78,1,24,1,true),new T.MeshBasicMaterial({color:0xffea99,transparent:true,opacity:.09,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));scene.add(beam)
 const up=new T.Vector3(0,1,0)
 function location(i,a){const x=[44,30,16][i];return new T.Vector3(x,.1,docks[i][1]+Math.tan(a*Math.PI/180)*(x-5.6))}
 let curve,routeKey='',lastT=0,lastYaw=0,initial=true
 const prev=new T.Vector3()
 const channel=Array.from({length:24},()=>flare(scene,[0,0,0],aqua,1.55,.54))
 return function update(s,t){
  const leg=Math.min(2,s.leg),listen=s.mode==='listen',guide=s.mode==='guide',pair=s.route[leg]
  const path=[new T.Vector3(57,0,-3)]
  for(let j=0;j<3;j++){
   const l=s.route[j],p=location(j,l.lights.find(q=>q.code===l.signal).angle)
   lit[j].position.copy(p);lit[j].visible=j<s.leg||j===s.leg&&guide
   path.push(p.clone().add(new T.Vector3(0,0,4)))
  }
  path.push(new T.Vector3(8,0,-1))
  const signature=path.map(p=>p.z).join(',')
  if(signature!==routeKey){curve=new T.CatmullRomCurve3(path,false,'centripetal');routeKey=signature;initial=true}
  const travel=T.MathUtils.clamp(s.travel||0,0,3),u=(travel>2?2+2*(travel-2):travel)/4
  const point=curve.getPoint(u),tangent=curve.getTangent(u)
  channel.forEach((mark,i)=>{
   const k=i>>1,d=k*1.8+1.5
   const q=u+d/90
   mark.visible=guide&&q<=1
   if(!mark.visible)return
   const side=i%2?1:-1,dir=curve.getTangent(q)
   mark.position.copy(curve.getPoint(q))
   mark.position.x-=side*dir.z*3
   mark.position.z+=side*dir.x*3
   mark.position.y=-3.18+.08*Math.sin(t*2+k)
   mark.material.opacity=.44+.48*Math.pow(Math.max(0,Math.cos(t*3-k*.68)),3)
  })
  // A controlled lateral offset stays visible while the underlying path remains smooth.
  if(guide)point.z+=Number.isFinite(s.steer)?s.steer:0
  const dt=Math.min(.1,Math.max(.001,t-lastT));lastT=t
  let yaw=-Math.atan2(tangent.z,tangent.x)
  if(guide)yaw+=.08*s.steer
  if(initial){lastYaw=yaw;initial=false}
  lastYaw+=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw))*(1-Math.exp(-dt*3))
  prev.copy(point);boat.position.copy(point);boat.position.y=-3.46+.073*Math.sin(t*1.54)
  boat.rotation.set(.035*Math.sin(t*1.3),lastYaw,.025*Math.sin(t*1.4),'YXZ')
  bow.visible=guide
  if(guide){
   for(let k=0;k<tip.length;k+=3){
    const u=(k*.67135+t*.54)%1
    tip[k]=4.16-6.4*u
    tip[k+1]=.095+(.08+.29*Math.exp(-u*5))*Math.abs(Math.sin(k*42.77+t*4))
    tip[k+2]=(k%2?1:-1)*(.055+1.94*(1-Math.exp(-u*3.6))+.21*Math.cos(k*18+t))
   }
   spray.attributes.position.needsUpdate=true
  }
  trail.visible=guide
  if(guide){
   for(let i=0;i<wake.length;i+=3){
    const f=(i*.618+t*.37)%1
    wake[i]=-3.13-f*10;wake[i+1]=.19+.064*Math.sin(i+t*4)
    wake[i+2]=(i%2?1:-1)*(1.2+f*(2.4+Math.cos(i*17+t)))
   }
   foam.attributes.position.needsUpdate=true
  }
  posts.forEach(({lamp,ring},i)=>{
   const active=s.mode==='walk'&&i===leg,done=i<s.leg||i===leg&&guide
   ring.visible=active;ring.scale.setScalar(1+.09*Math.sin(4*t))
   lamp.material.color.set(done?aqua:amber);lamp.material.opacity=active?.85+.15*Math.sin(4*t):done?.7:.12
  })
  floats.forEach(({obj,lamp,glints},j)=>{
   const light=pair.lights[j];obj.visible=!!light&&(listen||guide)
   if(!obj.visible)return
   obj.position.copy(location(leg,light.angle));obj.position.y=-3.37+.12*Math.cos(2*t+j);obj.rotation.x=.06*Math.sin(t*1.8+j)
   const hot=guide&&light.code===pair.signal,on=hot||flash(light.code,s.age)
   lamp.material.color.set(hot?aqua:amber);lamp.material.opacity=on?1:.18
   glints.forEach((g,i)=>{g.material.color.copy(lamp.material.color);g.material.opacity=(on?.7:.15)*(1-i*.11);g.position.y=.33+.08*Math.sin(3*t+i)})
  })
  beam.visible=listen||guide
  if(beam.visible){
   const start=new T.Vector3(5.6,1.58,docks[leg][1]),end=location(leg,s.angle)
   if(guide)end.copy(location(leg,pair.lights.find(l=>l.code===pair.signal).angle))
   const dir=start.clone().sub(end)
   beam.position.copy(start).lerp(end,.5);beam.scale.y=dir.length();beam.quaternion.setFromUnitVectors(up,dir.normalize());beam.material.color.set(guide?aqua:tuned(s)?ice:amber)
  }
  return boat.position
 }
}
