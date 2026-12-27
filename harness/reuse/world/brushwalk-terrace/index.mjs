export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 const wing={value:{x:0,y:0,z:0,w:0}};
function cafe(T){
 const group=new T.Group()
 group.name='Arles • Place du Forum'
 const {sin,cos,PI,abs,exp}=Math
 let seed=74475
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const pick=a=>a[Math.floor(random()*a.length)]
 const seated=[],cubes=[],round=[],drums=[],brush=new T.Object3D()
 const indigo=0x142039,ink=0x101525,teal=0x285568,oak=0x9a4e28
 const apricot=0xffac22,butter=0xffdc40,cream=0xfff4ae
 function add(list,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  brush.position.set(x,y,z);brush.scale.set(w,h,d)
  brush.rotation.set(rx,ry,rz,'YXZ')
  brush.updateMatrix()
  list.push([new T.Color(c),brush.matrix.clone()])
 }
 const box=(...a)=>add(cubes,...a)
 const oval=(...a)=>add(round,...a)
 const disc=(c,x,y,z,d,h)=>add(drums,c,x,y,z,d,h,d)
 // Curved rows of blue-grey, lilac and ochre stones pick up the light of
 // the awning on one side of the lane and the lanterns opposite.
 const dark=[0x39465c,0x485470,0x405871,0x62657a,0x6f6975]
 const warm=[0xc28a52,0xc69964,0xe0b263,0xdc9748,0xe8b556]
 box(indigo,0,.46,-4,21.6,.98,89)
 for(let j=-61;j<=51;j++){
  const z=j*.76
  for(let i=-9;i<=9;i++){
   const x=i*1.14+(j%2)*.38
   const depth=z-.014*x*x
   const heat=exp(-.005*(x+9)**2-.0013*(z+2)**2)
   const c=new T.Color(pick(dark)).lerp(new T.Color(pick(warm)),Math.min(1,heat*(.75+.39*random())+.10*random()))
   box(c,x,.986,depth,1.05+.06*random(),.10,.671+.047*random(),0,.028*x+.04*random())
   if(random()<.32)box(heat>.42?0xffd87f:0x8595b1,x,1.042,depth-.24,.22+.64*random(),.01,.053,0,.028*x+.11*random())
  }
 }
 for(const side of [-1,1]){
  box(side<0?0xcb8a43:0x384659,side*14,.11,-3,7.8,2.12,82)
  for(let i=-26;i<24;i++)box(side<0?0xffce68:0x6e8191,side*10.26,1.14,i*1.65,.47,.24,1.6)
 }
 // Wall facing the lane, with deep shop windows and louvred shutters.
 function panes(x,y,z,side,lit,shutters){
  box(indigo,x,y,z,.31,2.92,1.66)
  box(lit?pick([0xffb82e,0xffe866,0xffdb41]):teal,x-side*.18,y,z,.09,2.56,1.39)
  box(indigo,x-side*.24,y,z,.065,2.64,.078)
  box(indigo,x-side*.25,y+.37,z,.073,.097,1.4)
  box(lit?0xffe392:0x748898,x-side*.13,y-1.5,z,.53,.14,2.05)
  if(shutters)for(const k of [-1,1]){
   box(teal,x,y,z+k*1.24,.31,2.88,.68)
   for(let n=-5;n<=5;n++)box(n%2?0x173152:0x386779,x-side*.18,y+n*.242,z+k*1.24,.09,.14,.61)
  }
 }
 for(const s of [-1,1]){
  for(let j=-4;j<=2;j++){
   if(s<0&&j>=-2)continue
   const z=j*11.7,h=9+random()*9,x=s*(13.9+random()*1.9)
   box(pick([0x172a43,0x1d2941,0x1b1c31,0x2a385a]),x+4*s,h/2,z,8,h,11.78)
   box(ink,x+4*s,h,z,8.8,.64,12.2)
   box(0x425075,x,h-.52,z,.63,.19,11.8)
   for(let k=-1;k<=1;k++)for(let l=0;l*4<h-4.2;l++){
    panes(x,3.25+l*4,z+k*3.64,s,l===0||random()<.23,false)
   }
   // Bands of gold reflected on the stucco of the facing houses.
   for(let i=0;i<46;i++){
    const y=1.3+random()*h
    box(y<4.4?0x966440:0x354361,x-s*.045,y,z+random()*11-5.5,.08,.043,.45+random()*.72)
   }
  }
 }
 box(0xe6971c,-21,8,2,7.8,16.1,43)
 box(0xffcc27,-17.1,4.54,2,.21,6.97,43)
 box(0x714128,-17.09,15.74,2,.97,.45,43.6)
 box(0xffde60,-17.14,12.73,2,.46,.22,43.25)
 for(let i=0;i<680;i++){
  const y=1+random()*14.6
  box(pick([0xffd634,0xeeae14,0xd48223,0xffdf76]),-16.97,y,random()*42-19,.059,.04+random()*.17,.3+random()*1.07,.12*random())
 }
 for(let i=-4;i<=5;i++){
  const z=4.24*i
  panes(-16.9,10.9,z,-1,false,true)
  box(0x603621,-16.82,3.89,z,.38,5.27,2.65)
  box(pick([0x9f5620,0x315957,0xf59e1b]),-16.58,3.99,z,.12,4.79,2.29)
  for(let k=-1;k<=1;k++)box(0xf5bc29,-16.47,4.94,z+k*.7,.085,2.56,.092)
  box(oak,-16.47,4.6,z,.12,.16,2.24)
 }
 // Sloping canopy, stitched bands and scalloped golden fringe.
 for(let i=0;i<53;i++){
  const z=-18+i*.78
  box(pick([0xffd326,0xffcf26,0xffdf35,0xffe245]),-13.55,7.32,z,7.38,.18,.807,0,0,-.263)
  box(i%2?0xffc123:0xffd536,-10.013,6.06,z,.22,.63,.792)
  oval(apricot,-10.02,5.78,z,.217,.355,.759)
  if(i%4===0)box(0xe2921b,-13.55,7.23,z,7.4,.158,.104,0,0,-.263)
  if(i%13===0)box(oak,-10.06,3.67,z,.102,5.1,.102)
 }
 box(cream,-10.03,6.40,2.28,.126,.14,41.55)
 for(let i=-2;i<=3;i++){
  const z=i*7.2
  disc(ink,-14.8,6.44,z,.066,1.5)
  disc(oak,-14.8,5.89,z,.86,.154)
  oval(cream,-14.8,5.56,z,.68,.71,.68)
  disc(0xffcb38,-14.8,5.18,z,.49,.11)
 }
 // Carved chairs, porcelain, and diners facing each other across small tables.
 function chair(x,z,s,occupied){
  const rear=z+s*.47
  for(const a of [-1,1]){
   box(oak,x+.42*a,2.18,rear,.095,2.05,.086)
   box(oak,x+.42*a,1.65,z-s*.42,.093,1.02,.094)
  }
  box(0xe89d3a,x,2.11,z,1,.127,.98)
  for(let n=0;n<3;n++)box(n===2?butter:oak,x,2.62+n*.23,rear,.98,.13,.093)
  if(!occupied)return
  const first=round.length,drumStart=drums.length
  const coat=pick([0x21455f,0x352e50,0xa84727,0x12283b,0x547275])
  oval(coat,x,2.79,z,1.07,1.45,.82,-s*.14)
  for(const k of [-1,1]){
   oval(indigo,x+k*.235,2.16,z-.43*s,.43,.42,1.09)
   oval(indigo,x+k*.235,1.78,z-.83*s,.35,1.02,.36)
   oval(ink,x+k*.235,1.32,z-.95*s,.39,.31,.62)
   oval(coat,x+k*.48,2.94,z-.33*s,.32,.46,.98,s*.23)
   oval(0xe1a165,x+k*.4,2.91,z-.8*s,.25,.19,.37)
  }
  oval(0xeca061,x,3.72,z-.16*s,.664,.85,.68)
  oval(0x422132,x,3.91,z-.04*s,.691,.661,.69)
  if(random()<.69){
   disc(ink,x,4.02,z-.14*s,1.05,.098)
   disc(0x18374b,x,4.17,z-.14*s,.69,.253)
  }
  seated.push({first,drumStart,drumEnd:drums.length,phase:random()*6.28,s})
 }
 for(let i=-3;i<=4;i++){
  const z=i*5.31,x=-11.62-random()*1.18
  disc(indigo,x,1.28,z,1.08,.15)
  disc(ink,x,2,z,.177,1.45)
  disc(oak,x,2.72,z,1.95,.17)
  disc(cream,x,2.82,z,1.98,.091)
  disc(teal,x,3,z,.229,.33)
  for(const side of [-1,1]){
   disc(0xfffaf0,x,2.89,z+.52*side,.49,.054)
   chair(x,z+side*1.37,side,random()>.31)
  }
 }
 // Lamps along the pavement opposite the terrace.
 for(let i=-5;i<=3;i++){
  const z=i*8.5,x=11.31
  disc(ink,x,3.31,z,.18,4.4)
  disc(0x243645,x,1.7,z,.53,1.27)
  disc(oak,x,5.43,z,.71,.23)
  disc(butter,x,5.98,z,.67,1.02)
  disc(cream,x,5.99,z,.707,.66)
  disc(ink,x,6.56,z,.97,.17)
  oval(teal,x,6.68,z,.74,.44,.74)
 }
 const seatedBatches=new Map()
 for(const [batch,shape] of [[cubes,new T.BoxGeometry()],[round,new T.SphereGeometry(.5,9,7)],[drums,new T.CylinderGeometry(.5,.5,1,12)]]){
  const material=new T.MeshBasicMaterial({vertexColors:true})
  const normals=shape.getAttribute('normal'),colors=[]
  for(let i=0;i<normals.count;i++){
   const light=.78+.17*normals.getY(i)+.08*normals.getX(i)+.08*normals.getZ(i)
   colors.push(light,light,light)
  }
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh=new T.InstancedMesh(shape,material,batch.length)
  batch.forEach(([c,m],i)=>{mesh.setColorAt(i,c);mesh.setMatrixAt(i,m)})
  mesh.computeBoundingSphere()
  group.add(mesh)
  if(batch===round||batch===drums)seatedBatches.set(batch,mesh)
 }
 const walk=strollingFigures(T,group,[
  {x:10.0,z:-7,y:1.14,coat:0x45617a,trousers:0x222b41,hat:0xb19b6c},
  {x:9.3,z:11,y:1.14,coat:0xb6814c,trousers:0x2f4657,hat:0xd8ae58},
  {x:-9.15,z:-2,y:1.14,coat:0x31536a,trousers:0x1a2d42,hat:0xd5bc72}
 ])
 const lamps=[]
 const c=document.createElement('canvas');c.width=c.height=96
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48)
 g.addColorStop(0,'#fff9cf');g.addColorStop(.22,'#ffcf50ac');g.addColorStop(1,'#ff9e1300')
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96)
 const glow=new T.CanvasTexture(c)
 for(let i=-2;i<=3;i++){
  const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  lamp.position.set(-14.25,5.56,i*7.2);lamp.scale.set(6,6,1);group.add(lamp);lamps.push(lamp)
 }
 const current=new T.Matrix4(),motion=new T.Object3D()
 group.userData.animate=t=>{
  walk(t)
  for(const lamp of lamps){
   const w=wing.value,dist=w.z-group.position.z-lamp.position.z
   lamp.material.opacity=w.w*(1-T.MathUtils.smoothstep(11,25,dist))*(1-T.MathUtils.smoothstep(0,16,-dist))
  }
  const people=seatedBatches.get(round),hats=seatedBatches.get(drums)
  for(const seat of seated){
   const turn=.018*Math.sin(t*.73+seat.phase),breath=.024*Math.sin(t*1.13+seat.phase)
   for(let k=0;k<13;k++){
    current.copy(round[seat.first+k][1])
    current.decompose(motion.position,motion.quaternion,motion.scale)
    motion.position.y+=breath
    if(k>=11)motion.rotateY(turn)
    if(k===4||k===5||k===9||k===10){
     const sign=k<6?1:-1
     motion.position.y+=.055*Math.sin(t*.81+seat.phase+sign)
     motion.position.z+=seat.s*.055*Math.sin(t*.81+seat.phase+sign)
     motion.updateMatrix()
    }
    motion.updateMatrix();people.setMatrixAt(seat.first+k,motion.matrix)
   }
   for(let k=seat.drumStart;k<seat.drumEnd;k++){
    current.copy(drums[k][1]);current.elements[13]+=breath;hats.setMatrixAt(k,current)
   }
  }
  people.instanceMatrix.needsUpdate=true;hats.instanceMatrix.needsUpdate=true
 }
 group.userData.animate(0)
 return group
}
function strollingFigures(T,group,settings){
 const geo=new T.SphereGeometry(1,12,8),material=new T.MeshLambertMaterial({vertexColors:true})
 const normals=geo.attributes.normal,colors=[]
 for(let i=0;i<normals.count;i++){
  const l=.88+.09*normals.getX(i)+.1*normals.getY(i)+.025*Math.sin(i*7.7)
  colors.push(l,l,l)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const mesh=new T.InstancedMesh(geo,material,settings.length*23)
 mesh.name='Strolling neighbours · articulated figures'
 mesh.frustumCulled=false;group.add(mesh)
 const dummy=new T.Object3D(),up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3(),dir=new T.Vector3()
 const hues=new Map(),config=settings.map((s,i)=>({...s,i,phase:i*2.63}))
 let index=0
 function ellipsoid(c,x,y,z,w,h,d){
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.quaternion.identity();dummy.updateMatrix()
  mesh.setMatrixAt(index,dummy.matrix)
  if(!hues.has(c))hues.set(c,new T.Color(c))
  mesh.setColorAt(index++,hues.get(c))
 }
 function part(c,p,q,w,d=w){
  a.fromArray(p);b.fromArray(q);dir.subVectors(b,a)
  dummy.position.copy(a).add(b).multiplyScalar(.5)
  dummy.scale.set(w,dir.length()*.59,d)
  dummy.quaternion.setFromUnitVectors(up,dir.normalize());dummy.updateMatrix()
  mesh.setMatrixAt(index,dummy.matrix)
  if(!hues.has(c))hues.set(c,new T.Color(c))
  mesh.setColorAt(index++,hues.get(c))
 }
 return t=>{
  index=0
  for(const s of config){
   const phase=t*.023+s.phase,x=s.x+.65*Math.sin(phase),z=s.z+13*Math.cos(phase)
   const heading=Math.atan2(.65*Math.cos(phase),-13*Math.sin(phase)),ca=Math.cos(heading),sa=Math.sin(heading)
   const gait=t*3.55+s.phase,dy=.038*Math.cos(gait*2),floor=s.y
   const point=(u,v,w)=>[x+u*ca+w*sa,floor+v,z-u*sa+w*ca]
   const skin=s.i%2?0xd6a16d:0xe6bc83,ink=0x16273e,hair=s.i%2?0x433536:0x58402a
   const h=1.73+dy,body=point(0,h+.56,0)
   ellipsoid(s.coat,...body,.48,.70,.28)
   ellipsoid(0xdbcda6,...point(0,h+1.21,.045),.12,.23,.14)
   ellipsoid(skin,...point(0,h+1.58,.018),.265,.365,.28)
   ellipsoid(hair,...point(0,h+1.78,-.065),.277,.213,.255)
   ellipsoid(skin,...point(0,h+1.58,.285),.073,.095,.09)
   if(s.i%2===0){
    ellipsoid(s.hat,...point(0,h+1.87,0),.49,.055,.42)
    ellipsoid(s.hat,...point(0,h+2.02,0),.30,.15,.29)
   }
   for(const side of [-1,1]){
    const g=gait+(side===1?Math.PI:0),swing=.29*Math.sin(g),lift=.13*Math.max(0,Math.cos(g))
    const hip=point(side*.20,h,0),foot=point(side*.20,.18+lift,swing)
    const knee=point(side*.21,.91+dy*.5,.10+swing*.54)
    part(s.trousers,hip,knee,.21,.19);part(s.trousers,knee,foot,.17,.16)
    ellipsoid(ink,...point(side*.2,.135+lift,swing+.12),.19,.125,.34)
    const shoulder=point(side*.42,h+.91,0)
    const elbow=point(side*.49,h+.39,-swing*.68)
    const hand=point(side*.48,h-.13,-swing*.92+.10)
    part(s.coat,shoulder,elbow,.17,.17);part(s.coat,elbow,hand,.14,.14)
    ellipsoid(skin,...hand,.13,.18,.13)
   }
   if(s.i%2===1){
    const bag=point(.58,h-.15,-.12)
    ellipsoid(0x927454,...bag,.24,.32,.13)
   }
  }
  mesh.count=index;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true
 }
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=cafe(T);scene.add(object);
 
 const box3=new T.Box3().setFromObject(object);
 
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 update(t,phase=1){object.userData.animate(t)},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}