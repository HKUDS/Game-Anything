import {wing as brushReach} from './touch.js'
// Corner block at the Place Lamartine. Assemble the painted faces in one batch.
export function house(T){
 const group=new T.Group(),block=new T.Group()
 const pieces=[]
 let seed=173
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function box(c,x,y,z,w,h,d,angle=0,side=false){
  const obj=new T.Object3D()
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,side?-Math.PI/2:0,angle,'YXZ')
  obj.updateMatrix()
  pieces.push([obj.matrix,c])
 }
 const yellow=0xffda66,trim=0xffedaa,green=0x0b5747,ink=0x103344,tile=0xbb5423
 function window(x,y,z,door=false,shutter=false){
  const h=door?3.65:2.25
  box(trim,x,y,z,1.92,h+.37,.18)
  box(ink,x,y,z+.13,1.65,h,.15)
  if(door){
   for(let i=0;i<13;i++){
    const a=i*Math.PI/12
    box(ink,x+.42*Math.cos(a),y+h*.5+.42*Math.sin(a),z+.11,1,.25,.13,a)
   }
  }
  for(const dy of [-.65,0,.65])box(green,x,y+dy,z+.22,1.63,.09,.13)
  box(green,x,y,z+.23,.10,h,.1)
  if(shutter)for(const sign of [-1,1]){
   box(green,x+.68*sign,y,z+.31,.66,2.32,.1)
   for(let i=0;i<10;i++)box(0x25765e,x+.68*sign,y-.98+i*.21,z+.37,.60,.055,.06)
  }
  box(trim,x,y-h/2-.06,z+.2,2.01,.17,.39)
 }
 function facade(x,z,w,h,c){
  box(c,x,h/2-1,z-4,w,h+2,8)
  box(trim,x,h-.15,z-4,w+.44,.34,8.31)
  box(tile,x,h+.22,z-4,w+.61,.42,8.66)
  for(let i=0;i<180;i++){
   box(random()<.5?0xe8b350:0xffe691,x+(random()-.5)*(w-.6),random()*h,z+.02,.1+random()*.51,.036+random()*.09,.035,(random()-.5)*.35)
  }
  for(let i=0;i<3;i++){
   box(0xf5ca6e,x+w/2+.05,h*.68,z-1.5-i*2.45,1.7,2.49,.18,0,true)
   box(green,x+w/2+.16,h*.68,z-1.5-i*2.45,1.35,2.22,.16,0,true)
  }
 }
 facade(0,0,8,9,yellow)
 facade(-8,-.2,8,8.8,0xefbb6a)
 facade(-2,-8,14,14,0xeab66b)
 for(let i=0;i<4;i++)window(-7+i*3.4,12,-7.97)
 for(const x of [-2,2]){
  window(x,6.67,.03,false,true)
  window(x,x===2?1.9:2.45,.03,true)
  window(x-8,6.63,-.17)
 }
 for(let i=0;i<21;i++)box(yellow,0,9+i*.089,.09,8-.375*i,.115,.23)
 for(const side of [-1,1]){
  box(trim,side*2,10.01,.22,4.77,.32,.33,-side*.445)
  box(0xf3d091,side*5,14.7,-11,.63,2.35,.74)
 }
 for(let i=0;i<15;i++)box(i%2?0xed9484:0xffcead,-11.3+i*.47,4.42,1,.47,.24,2.55)
 box(0xffcead,-8,4.16,2.22,7,.54,.16)
 box(trim,0,4.71,.05,8.21,.2,.36)
 box(0xdba855,-3,.03,-3,20,.52,14)
 // The long ochre row continues beyond the corner, towards the tracks.
 facade(0,-18,8,7,0xe8a854)
 facade(-2,-27,12,10,0xf8d593)
 for(let i=0;i<8;i++){
  box(ink,6,1.6,-1-i*4,.08,3.2,.08)
  box(trim,6,3.23,-1-i*4,.45,.62,.45)
 }
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),pieces.length)
 pieces.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))})
 block.add(mesh);block.rotation.y=-.14;block.position.set(-17,.68,0)
 group.add(block)
 const avenue=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),500)
 const piece=new T.Object3D()
 let count=0
 function stroke(c,x,y,z,w,h,d,a){
  piece.position.set(x,y,z);piece.scale.set(w,h,d);piece.rotation.z=a
  piece.updateMatrix();avenue.setMatrixAt(count,piece.matrix);avenue.setColorAt(count++,new T.Color(c))
 }
 for(let j=0;j<6;j++){
  const x=13+random()*3,z=12-j*9
  stroke(0x715031,x,3,z,.43,8,.5,.05)
  for(let k=0;k<60;k++){
   const a=random()*6.28,r=3*Math.sqrt(random())
   stroke([0x335443,0x697935,0xaaa030,0x94a556][k%4],x+r*Math.cos(a),7+r*Math.sin(a),z+random()*3,.78,1.42,.7,a)
  }
 }
 avenue.count=count;group.add(avenue)
 const walk=strollingFigures(T,group,[
  {x:-9.2,z:-4,y:.45,coat:0x276475,trousers:0x1c3445,hat:0xd5b668},
  {x:9.9,z:-10,y:1.02,coat:0x566a88,trousers:0x263341,hat:0xbe9550},
  {x:11.2,z:7,y:1.15,coat:0x826333,trousers:0x213d56,hat:0xdec17c},
  {x:-10.2,z:13,y:.68,coat:0x314c67,trousers:0x152d40,hat:0xc4a563}
 ])
 // A neighbour leans out of the upper window overlooking the square.
 const neighbour=new T.Group()
 neighbour.position.set(2,5.72,.52);block.add(neighbour)
 function part(parent,c,x,y,z,w,h,d){
  const m=new T.Mesh(new T.SphereGeometry(1,10,7),new T.MeshLambertMaterial({color:c}))
  m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m)
 }
 part(neighbour,0x447ca8,0,.39,0,.42,.57,.26)
 part(neighbour,0xfac189,0,1.06,.07,.28,.35,.26)
 part(neighbour,0x573125,0,1.26,0,.32,.23,.3)
 const arm=new T.Group();neighbour.add(arm);arm.position.set(.32,.65,0)
 part(arm,0x447ca8,0,.35,0,.14,.45,.14)
 part(arm,0xffcc9c,0,.85,0,.12,.2,.1)
 group.userData.animate=t=>{
  walk(t)
  const w=brushReach.value,wave=w.w*(1-T.MathUtils.smoothstep(Math.hypot(w.x+14,w.z-group.position.z),12,45))
  arm.rotation.z=-2.7+wave*(2.15+.64*Math.sin(8*t))
 }
 walk(0)
 return group
}

// Articulated silhouettes sweep over three paths that fork through the wheat.
export function crows(T,height,origin){
 const root=new T.Group(),wing=new T.BufferGeometry()
 root.name="crowField"
 wing.setAttribute('position',new T.Float32BufferAttribute([
  0,0,0,.62,.25,0,1.27,.08,.08,1.12,.04,.24,.56,.16,.35,0,0,.22
 ],3))
 wing.setIndex([0,1,4,0,4,5,1,2,3,1,3,4])
 const mat=new T.MeshBasicMaterial({color:0x101934,side:T.DoubleSide})
 const paths=[],flock=[]
 const body=new T.SphereGeometry(1,6,5)
 for(let i=0;i<47;i++){
  const bird=new T.Group(),torso=new T.Mesh(body,mat)
  torso.scale.set(.116,.112,.49)
  bird.add(torso)
  const wings=[-1,1].map(sign=>{
   const w=new T.Mesh(wing,mat);w.scale.x=sign;bird.add(w);return w
  })
  bird.scale.setScalar(.84+.75*Math.sin(i*2.17)**2)
  root.add(bird);flock.push({bird,wings})
 }
 for(const side of [-1,0,1]){
  const p=[],idx=[]
  for(let i=0;i<=125;i++){
   const z=62-i,x=pathX(z,side)
   for(const offset of [-1.4,0,1.4]){
    const u=x+offset
    p.push(u,height(u,z-origin)+.045,z)
   }
   if(i>0)for(const n of [3*i,3*i+1])idx.push(n-3,n-2,n,n,n-2,n+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx)
  paths.push(g.attributes.position)
  root.add(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color:0xb56a36})))
 }
 let lastZ=-origin
 root.userData.animate=(t,ahead=238)=>{
  if(lastZ!==root.position.z){
   lastZ=root.position.z
   for(const p of paths){
    for(let i=0;i<p.count;i++)p.setY(i,height(p.getX(i),p.getZ(i)+lastZ)+.045)
    p.needsUpdate=true
   }
  }
  flock.forEach(({bird,wings},i)=>{
  const a=i*1.462+t*.31
  bird.position.set((i<8?6:18)*Math.sin(a)+i%5-2,10+3*Math.sin(i*4.2)+1.3*Math.cos(a),-15-i*1.1+4*Math.cos(a))
  bird.position.y+=10*(1-T.MathUtils.smootherstep(ahead-bird.position.z,-4,25))
  const w=brushReach.value,delta=bird.position.x-w.x,dz=root.position.z+bird.position.z-w.z
  const near=w.w*(1-T.MathUtils.smoothstep(6,33,Math.hypot(delta,dz)))
  bird.position.x+=near*(delta<0?-1:1)*(4+Math.sin(i+t))
  bird.position.y+=near*2.4
  bird.position.z+=near*Math.max(-8,Math.min(5,(-10-dz)*.62))
  bird.rotation.y=-.85*Math.cos(a)
  wings.forEach((w,j)=>w.rotation.z=(j?1:-1)*.49*Math.sin(t*6+i*8.14))
  })
 }
 return root
}
export function pathX(z,side){
 return 1.7*Math.sin(z*.11)+side*Math.max(0,16-z)*.49
}

// Ellipsoid segments share a single draw. Hip, knee, ankle, shoulder and elbow
// positions are solved each frame, giving the walk a grounded alternating gait.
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
