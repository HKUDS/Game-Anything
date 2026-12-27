export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 const wing={value:{x:0,y:0,z:0,w:0}};
function harvest(T){
 const scene=new T.Group()
 scene.name='Wheatfield · the binding of the sheaves'
 const {cos,sin,PI}=Math,turn=PI*2
 const V=(x,y,z)=>new T.Vector3(x,y,z)
 const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1)
 let seed=1888
 const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const choose=a=>a[Math.floor(r()*a.length)]
 const pigments=new Map()
 const material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
 let pos=[],rgb=[],idx=[]
 function point(p,c,light=1){
  if(!pigments.has(c))pigments.set(c,new T.Color(c))
  const ink=pigments.get(c)
  rgb.push(ink.r*light,ink.g*light,ink.b*light)
  pos.push(p.x,p.y,p.z)
  return pos.length/3-1
 }
 function face(a,b,c,d){idx.push(a,b,c,a,c,d)}
 function finish(parent,name){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(idx)
  const o=new T.Mesh(g,material)
  o.name=name
  parent.add(o)
  pos=[];rgb=[];idx=[]
  return o
 }
 // The ring sequence permits a lean, a crease and an uneven silhouette.
 function rings(center,axis,profile,n=12,rough=.04){
  const u=axis.clone().cross(Math.abs(axis.z)>.91?X:Z).normalize()
  const v=axis.clone().cross(u)
  let last
  for(const [h,w,d,c,lean=0] of profile){
   const start=pos.length/3
   for(let i=0;i<n;i++){
    const a=turn*i/n
    const normal=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
    const jitter=1+(r()-.5)*rough
    const p=center.clone().addScaledVector(axis,h).addScaledVector(u,w*cos(a)*jitter+lean)
     .addScaledVector(v,d*sin(a)*jitter)
    point(p,c,(.78+.19*normal.x+.27*normal.y+.08*normal.z)*(.91+r()*.21))
    if(last!==undefined){
     const j=(i+1)%n
     face(last+i,last+j,start+j,start+i)
    }
   }
   last=start
  }
 }
 function oval(p,axis,w,h,d,c){
  const profile=[]
  for(let i=0;i<=7;i++){
   const a=i*PI/7
   profile.push([-h*cos(a),sin(a)*w,sin(a)*d,c])
  }
  rings(p,axis,profile)
 }
 function sleeve(a,b,w1,w2,c,c2=c){
  const delta=b.clone().sub(a),h=delta.length()
  rings(a,delta.normalize(),[[0,w1,w1,c],[h*.7,w2*1.13,w2*1.13,c2],[h,w2,w2,c2]],9)
 }
 function dab(a,b,w,c,s=1){
  const delta=b.clone().sub(a)
  const edge=delta.clone().cross(Z).normalize()
  const p=point(a,c,s)
  point(a.clone().addScaledVector(delta,.61).addScaledVector(edge,w),c,s*.87)
  point(b,c,s)
  point(a.clone().addScaledVector(delta,.36).addScaledVector(edge,-w),c,s*1.12)
  face(p,p+1,p+2,p+3)
 }
 const knot=0x78472a,ochre=0xca8336,lemon=0xffdc71,cream=0xffedac
 const straw=[0xfdc953,0xf8ca77,0xc38033,0x9e642b,0xffe397,0xe6a644,0xffe9ae,0xc9b065]
 function sheaf(x,y,z,h,w,lean,detail=90){
  const base=V(x,y,z)
  const at=(a,t,radial)=>base.clone().add(V((cos(a)*radial+lean*t)*w,h*t,sin(a)*radial*w))
  rings(base,Y,[
   [-.31*h,.94*w,.91*w,0x473445],[.07*h,w,w,0x635052],
   [.19*h,w*.96,w*.91,0xb0793a,w*lean*.19],[.57*h,w*.41,w*.41,0xd4a859,w*lean*.57],
   [.73*h,w*.19,w*.19,ochre,w*lean*.73],[.88*h,w*.26,w*.26,lemon,w*lean*.88],
   [.96*h,w*.33,w*.33,0xdbad52,w*lean],[h,0,0,cream,w*lean]
  ],19,.11)
  for(let i=0;i<detail;i++){
   const a=turn*i/detail,tilt=(r()-.5)*.22
   const foot=at(a,.055+.14*r(),1+r()*.15),mid=at(a+tilt,.46,.57+r()*.08)
   const neck=at(a,.72,.19+.058*r()),head=at(a,.89+.16*r(),.22+r()*.21)
   const tone=choose(straw),value=.78+cos(a)*.28+r()*.21
   dab(foot,mid,w*.043,tone,value*.73)
   dab(foot,neck,w*.047,tone,value)
   dab(mid,neck,w*.03,choose(straw),value)
   dab(neck,head,.04*w,tone,value)
   dab(head.clone().lerp(neck,.43),head,.054*w,choose([cream,lemon,ochre]),value)
  }
  const center=at(0,.727,0)
  rings(center,Y,[[-.04*h,.29*w,.29*w,knot],[-.014*h,.27*w,.27*w,lemon],
   [0,.28*w,.28*w,knot],[.012*h,.28*w,.28*w,ochre],[.028*h,.28*w,.28*w,knot]],14)
  dab(at(1.44,.737,.32),at(.94,.51,.58),.067*w,lemon)
 }
 // Offset the rows so the eye follows two converging arcs into the valley.
 sheaf(-10.75,.25,2.32,4.54,1.63,.22,152)
 for(const side of [-1,1]){
  for(let i=0;i<7;i++){
   const x=side*(12.9+2.25*sin(i*1.27+side)+r()*1.6)
   const z=side===1?5-i*9.4:-10-i*9.1
   const y=(Math.abs(x)-9)*.16
   const h=4.55+r()*2.13,w=Math.min(2.65+r()*.76,Math.abs(x)-8.98)
   sheaf(x,y,z,h,w,.28*(r()-.5))
   if(i%3===0)sheaf(x+side*4.1,y+.8,z-1.5,h*.74,w*.79,.13,64)
  }
 }
 finish(scene,'Rows of bound wheat')
 const blue=0x4176af,sky=0x97c6d8,indigo=0x273e76,ink=0x17263e
 const lilac=0x7587ab,linen=0xe8e0c1,skin=0xb46439,blush=0xe7a262
 const farmer=new T.Group()
 scene.add(farmer)
 farmer.position.set(-13.48,.61,0)
 const legs=[]
 function rigLeg(mesh,H,K,F,name){
  farmer.remove(mesh)
  const geo=mesh.geometry,indices=[],weights=[],position=geo.attributes.position
  for(let i=0;i<position.count;i++){
   const y=position.getY(i),k=T.MathUtils.smoothstep(K.y-y,-.30,.34)
   const a=1-T.MathUtils.smoothstep(y,.73,1.04)
   indices.push(0,1,2,0);weights.push((1-k)*(1-a),k*(1-a),a,0)
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const hip=new T.Bone(),knee=new T.Bone(),ankle=new T.Bone()
  hip.name=name+' hip';knee.name=name+' knee';ankle.name=name+' ankle'
  hip.position.copy(H);knee.position.copy(K).sub(H);ankle.position.copy(F).sub(K)
  hip.add(knee);knee.add(ankle)
  const skin=new T.SkinnedMesh(geo,mesh.material)
  skin.name=name;skin.add(hip);farmer.add(skin)
  scene.updateMatrixWorld(true)
  skin.bind(new T.Skeleton([hip,knee,ankle]));skin.frustumCulled=false
  legs.push({hip,knee,ankle,H,K,F,L1:Math.hypot(K.x-H.x,K.y-H.y),L2:Math.hypot(F.x-K.x,F.y-K.y),
   upper:Math.atan2(K.y-H.y,K.x-H.x),lower:Math.atan2(F.y-K.y,F.x-K.x)})
 }
 for(const sign of [-1,1]){
  const hip=V(0,4.08,sign*.55),knee=V(.61+sign*.83,2.33,sign*.86),foot=V(-.43+sign*.96,.37,sign*.91)
  sleeve(hip,knee,.68,.48,ink,indigo)
  oval(knee,Y,.51,.55,.48,indigo)
  sleeve(knee,foot,.49,.33,indigo,ink)
  oval(foot.clone().addScaledVector(X,.22),Y,.73,.37,.43,0x3e3432)
  for(let i=0;i<8;i++){
   const p=knee.clone().add(V((r()-.5)*.71,0,.42))
   dab(p,p.clone().lerp(foot,.51+r()*.31).addScaledVector(Z,.31),.061,choose([lilac,blue,ink]))
  }
  const leg=finish(farmer,'Reaper trouser leg')
  rigLeg(leg,hip,knee,foot,'Reaper '+(sign<0?'left':'right')+' leg')
 }
 oval(V(-.18,4.2,0),Y,1.04,.92,1.09,ink)
 finish(farmer,'Indigo breeches')
 const body=new T.Group()
 body.position.y=4.32
 farmer.add(body)
 rings(V(0,0,0),Y,[[-.31,.99,1.09,indigo],[.2,1.05,1.09,blue],[.45,.91,.89,indigo],
  [1.3,.88,1.09,blue],[2.28,.89,1.37,sky],[2.73,.69,1.3,sky],[2.98,.52,.53,linen]],17)
 for(let i=0;i<34;i++){
  const x=(r()-.5)*1.48
  const z=1.18*Math.sqrt(1-x*x)
  dab(V(x,.44+r()*.49,z-.12),V(x-.22+r()*.44,1.55+r()*.97,z+.14),.045,choose([sky,blue,indigo,linen]))
 }
 oval(V(0,2.91,0),Y,.56,.47,.61,linen)
 oval(V(.12,3.61,0),Y,.69,.85,.68,skin)
 oval(V(-.21,3.75,0),Y,.57,.79,.72,0x4e3528)
 oval(V(.64,3.53,.19),Y,.24,.29,.31,blush)
 oval(V(.07,3.53,.65),Y,.18,.25,.088,blush)
 oval(V(.44,3.69,.52),Y,.066,.077,.057,ink)
 // Dark underside of the brim, gold rim, and narrow blue hat band.
 const hat=V(.12,4.04,0),axis=V(.12,.985,.113).normalize()
 rings(hat,axis,[[-.19,.15,.17,knot],[-.11,1.42,1.35,ochre],[.024,1.49,1.39,lemon],
  [.117,1.46,1.36,cream],[.082,.82,.82,lemon],[.115,.84,.8,indigo],
  [.31,.82,.79,ink],[.34,.82,.77,ochre],[.86,.63,.69,lemon],[.94,0,0,cream]],24,.037)
 finish(body,'Linen shirt and straw hat')
 const arms=[]
 for(const side of [-1,1]){
  const shoulder=V(0,2.4,1.04*side),elbow=V(1.38,2.15,1.12*side+.51),hand=V(2.55,.95,.65*side+1.28)
  oval(shoulder,Y,.56,.62,.52,blue)
  sleeve(shoulder,elbow,.56,.39,sky,blue)
  oval(elbow,Y,.42,.44,.4,blue)
  const cuff=elbow.clone().lerp(hand,.38)
  sleeve(elbow,cuff,.46,.41,blue,linen)
  sleeve(cuff,hand,.29,.22,skin,blush)
  oval(hand,Y,.264,.39,.25,blush)
  const arm=finish(body,'Rolled sleeve')
  arm.geometry.translate(-shoulder.x,-shoulder.y,-shoulder.z)
  arm.position.copy(shoulder)
  arms.push(arm)
 }
 scene.userData.animate=t=>{
  const pull=sin(t*1.42+.4),gait=t*1.43
  // The worker takes short alternating steps between gathering strokes.
  const bob=.035*cos(gait*2)
  farmer.position.set(-13.48+.36*sin(t*.26),.61+bob,.64*sin(t*.26))
  farmer.rotation.y=.045*sin(t*.26)
  legs.forEach(({hip,knee,ankle,H,F,L1,L2,upper,lower},i)=>{
   const phase=gait+i*PI,lift=Math.max(0,cos(phase))
   const footX=F.x+.43*sin(phase),footY=F.y+.25*lift*lift-bob
   const dx=footX-H.x,dy=footY-H.y
   const d=Math.min(L1+L2-.04,Math.hypot(dx,dy))
   const a=Math.atan2(dy,dx)+Math.acos(T.MathUtils.clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1))
   const kx=H.x+L1*cos(a),ky=H.y+L1*sin(a)
   const b=Math.atan2(footY-ky,footX-kx)
   hip.rotation.z=a-upper;knee.rotation.z=b-lower-hip.rotation.z
   ankle.rotation.z=-hip.rotation.z-knee.rotation.z+.09*lift
  })
  const w=wing.value,look=w.w*(1-T.MathUtils.smoothstep(Math.hypot(w.x+11,w.z-scene.position.z),7,32))
  body.rotation.z=-.76-.175*pull+.68*look
  body.rotation.y=-.085+.091*cos(t*1.42)
  arms[0].rotation.z=.14*sin(t*1.42+.62)
  arms[1].rotation.z=.22*sin(t*1.42-.28)
 }
 scene.userData.animate(0)
 return scene
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=harvest(T);scene.add(object);
 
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