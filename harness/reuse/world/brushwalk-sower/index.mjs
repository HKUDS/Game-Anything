export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function sower(T){
 const root=new T.Group()
 root.name='The sower at dusk'
 const figure=new T.Group()
 figure.name='Walking sower'
 root.add(figure)
 const {sin,cos,PI}=Math,turn=2*PI
 const V=(x,y,z)=>new T.Vector3(x,y,z)
 const coat=[0x152d52,0x17365c,0x27446d,0x365988,0x516b86,0x729091]
 const pants=[0x131f39,0x232847,0x36385e,0x49497b,0x556685,0x8a8e8e]
 const hide=[0x361e22,0x442928,0x72402b,0x844f34,0xad6540,0xc78c54]
 const ochre=[0x613c20,0x755121,0x986527,0xb98a3b,0xf8bb43,0xffdd7c]
 const cloth=[0x4f4631,0x6e613c,0x9b813c,0xb69b4f,0xd6b761,0xf5d281]
 const shoe=[0x18192a,0x322331,0x3b3031,0x573b2e,0x6a4b33,0x927249]
 const hair=[0x1a1522,0x2a1b24,0x381e20,0x482627,0x53352a,0x785333]
 let seed=8855
 const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 let p=[],c=[],ix=[]
 const palette=new Map()
 function pt(pos,h,g=1){
  if(!palette.has(h))palette.set(h,new T.Color(h))
  const v=palette.get(h)
  p.push(pos.x,pos.y,pos.z);c.push(v.r*g,v.g*g,v.b*g)
  return p.length/3-1
 }
 function quad(a,b,c,d){ix.push(a,b,c,a,c,d)}
 function finish(name){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  geo.setIndex(ix)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
  mesh.name=name
  figure.add(mesh)
  p=[];c=[];ix=[]
  return mesh
 }
 // Cross sections are perpendicular to each curved limb, with hand-set radii
 // for folds, cuffs and joints. Short ridged dabs break up long colour bands.
 function sweep(rows,paint,n=16,marks=0){
  const points=rows.map(r=>V(...r)),up=V(0,0,1)
  let right=V(1,0,0)
  const rings=points.map((o,i)=>{
   const dir=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize()
   if(i===0)right=dir.clone().cross(Math.abs(dir.z)<.86?up:V(0,1,0)).normalize()
   else right.addScaledVector(dir,-right.dot(dir)).normalize()
   const axis=right.clone().cross(dir).normalize(),r=rows[i][3],d=rows[i][4]??r
   return Array.from({length:n},(_,k)=>{
    const a=turn*k/n
    const normal=right.clone().multiplyScalar(cos(a)).addScaledVector(axis,sin(a))
    const point=o.clone().addScaledVector(right,r*cos(a)).addScaledVector(axis,d*sin(a))
    return {normal,point}
   })
  })
  for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
   const k=(j+1)%n
   const {point:a,normal}=rings[i-1][j],b=rings[i-1][k].point,d=rings[i][j].point,e=rings[i][k].point
   const h=Math.max(0,Math.min(5,Math.floor(2.35-1.73*normal.x+.72*normal.y+.62*normal.z+1.45*(roll()-.5))))
   const tint=paint[h]
   quad(pt(a,tint,.79),pt(b,tint,.97),pt(e,tint,1.15),pt(d,tint,.97))
   if(i===1)ix.push(pt(points[0],paint[1]),pt(a,paint[1]),pt(b,paint[1]))
   if(i===rings.length-1)ix.push(pt(points[i],paint[4]),pt(d,paint[4]),pt(e,paint[4]))
   for(let l=0;l<marks;l++){
    const u=roll(),v=.12+.76*roll()
    const pos=(f,g)=>a.clone().lerp(b,f).lerp(d.clone().lerp(e,f),g).addScaledVector(normal,.009)
    const col=paint[Math.min(5,Math.max(0,h+(roll()>.35?1:-1)))]
    quad(pt(pos(u-.1,v-.23),col),pt(pos(u+.16,v),col),pt(pos(u+.1,v+.23),col),pt(pos(u-.14,v+.1),col))
   }
  }
 }
 const rod=(a,b,r,paint)=>sweep([[...a,r],[...b,r*.84]],paint,8)
 // The original paintwork is retained on three articulated bones per leg.
 const legs=[]
 function rigLeg(name,H,K,F){
  const baked=finish(name),geo=baked.geometry
  figure.remove(baked)
  const indices=[],weights=[],position=geo.attributes.position
  for(let i=0;i<position.count;i++){
   const y=position.getY(i)
   const knee=T.MathUtils.smoothstep(K.y-y,-.28,.35)
   const ankle=1-T.MathUtils.smoothstep(y,.72,1.12)
   indices.push(0,1,2,0)
   weights.push((1-knee)*(1-ankle),knee*(1-ankle),ankle,0)
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const hip=new T.Bone(),knee=new T.Bone(),ankle=new T.Bone()
  hip.name=name+' hip';knee.name=name+' knee';ankle.name=name+' ankle'
  hip.position.copy(H);knee.position.copy(K).sub(H);ankle.position.copy(F).sub(K)
  hip.add(knee);knee.add(ankle)
  const mesh=new T.SkinnedMesh(geo,baked.material)
  mesh.name=name;mesh.add(hip);figure.add(mesh)
  mesh.bind(new T.Skeleton([hip,knee,ankle]));mesh.frustumCulled=false
  legs.push({hip,knee,ankle,H,K,F,L1:Math.hypot(K.x-H.x,K.y-H.y),L2:Math.hypot(F.x-K.x,F.y-K.y),
   upper:Math.atan2(K.y-H.y,K.x-H.x),lower:Math.atan2(F.y-K.y,F.x-K.x)})
 }
 sweep([[-1.82,.35,-.25,.21],[-1.87,.84,-.28,.34],[-1.48,1.63,-.21,.43],
   [-1.13,2.24,-.13,.36],[-.91,2.53,-.13,.43],[-.68,3.07,-.13,.51],
   [-.26,3.8,-.14,.62],[-.14,4.55,-.15,.57]],pants,17,4)
 sweep([[-2.04,.65,-.25,.27],[-1.79,.53,-.25,.33],[-1.4,.23,-.23,.23],
  [-.96,.13,-.24,.13]],shoe,15,1)
 rigLeg('Sower left leg',V(-.14,4.55,-.15),V(-.91,2.53,-.13),V(-1.82,.35,-.25))
 sweep([[1.84,.4,.3,.24],[1.57,.87,.35,.31],[1.17,1.6,.45,.39],
  [.99,2.15,.51,.38],[.98,2.42,.5,.49],[1.04,2.78,.47,.56],
  [.76,3.46,.38,.63],[.35,4.04,.22,.69],[.18,4.54,.05,.7]],pants,18,4)
 sweep([[1.65,.32,.34,.22],[1.94,.3,.35,.36],[2.26,.24,.34,.26],[2.64,.23,.37,.24],[2.87,.18,.43,.16]],shoe,14,2)
 rigLeg('Sower right leg',V(.18,4.54,.05),V(.98,2.42,.5),V(1.84,.4,.3))
 sweep([[-.06,4.06,-.03,.77,.53],[-.09,4.35,0,.92,.66],[-.11,4.62,0,.97,.67],
  [-.22,4.98,0,.86,.6],[-.21,5.2,0,.91,.62],[-.26,5.56,0,.78,.57],
  [-.29,6.11,0,.98,.68],[-.27,6.72,0,1.09,.72],[-.21,7.13,0,1.14,.67],
  [-.14,7.43,0,1.02,.55],[-.12,7.65,0,.62,.42]],coat,24,6)
 // Collar and profile below the broad straw brim.
 sweep([[-.14,7.38,.02,.4],[.01,7.78,.06,.34],[.1,8.19,.05,.32]],hide)
 sweep([[-.15,7.38,.01,.49],[-.1,7.67,.02,.55],[-.08,7.88,.03,.41]],coat,18,1)
 sweep([[.39,7.82,.12,.22],[.32,7.98,.13,.37],[.18,8.26,.1,.56,.49],
  [.12,8.64,.08,.59,.53],[.11,8.98,.08,.51,.43],[.08,9.16,.08,.32]],hide,22,1)
 sweep([[-.31,7.93,-.04,.24],[-.35,8.25,0,.36,.48],[-.33,8.72,0,.4,.54],[-.29,9,.03,.27]],hair,18,2)
 sweep([[.67,8.18,.25,.094],[.83,8.25,.27,.088],[.61,8.52,.28,.083]],hide,9)
 sweep([[.21,7.84,.14,.18],[.41,7.92,.15,.27],[.53,8.13,.11,.26,.37]],hair,14,1)
 rod([.36,8.52,.47],[.64,8.48,.38],.045,hair)
 rod([.45,8.43,.46],[.56,8.41,.39],.032,hair)
 rod([-.11,8.18,.54],[-.08,8.41,.55],.113,hide)
 sweep([[.14,8.68,.03,.43],[.15,8.77,.03,1.26,1.01],[.16,8.84,.03,1.37,1.05],
  [.17,8.93,.03,1.09,.91],[.17,9.04,.03,.84,.73],[.18,9.53,.03,.68,.61],
  [.19,9.74,.03,.54,.47],[.2,9.78,.03,.32,.31]],ochre,32,3)
 sweep([[.17,9.02,.03,.852,.75],[.175,9.17,.03,.811,.711]],shoe,28,1)
 // A strap runs from the casting shoulder down to the seed pouch.
 sweep([[-.95,7.32,.31,.18],[-.68,7.05,.62,.18],[-.44,6.81,.73,.17],
  [.23,6.19,.77,.17],[.86,5.65,.63,.15]],cloth,12,3)
 sweep([[.33,4.68,.49,.46,.21],[.43,4.86,.6,1,.41],[.53,5.32,.73,1.14,.58],
  [.54,5.71,.8,1.18,.56],[.5,5.91,.85,1.01,.48],[.5,6,.85,.95,.45]],cloth,27,5)
 sweep([[.49,5.93,.85,1.04,.51],[.49,6.06,.85,1.06,.51]],ochre,22,1)
 sweep([[.49,6.05,.85,.94,.41],[.49,6.08,.85,.93,.41]],hair)
 sweep([[.55,7.04,-.09,.43],[.97,6.75,-.02,.39],[1.38,6.21,.04,.39],
  [1.68,5.84,.2,.35],[1.74,5.57,.41,.37],[1.52,5.58,.87,.32],[1.07,5.89,1.07,.28]],coat,17,4)
 sweep([[1.05,5.92,1.06,.24],[.76,6.07,1.17,.23],[.39,6.07,1.2,.18]],hide,13)
 for(let i=0;i<4;i++)rod([.5,6.08,1.13+i*.068],[.25+i*.033,5.98,1.1+i*.085],.05,hide)
 const torso=finish('Sower and open seed bag')

 const shoulder=V(-.99,7.08,.02)
 sweep([[0,0,0,.47],[-.32,-.31,.03,.46],[-.86,-.75,.18,.37],
  [-1.36,-1.25,.34,.33],[-1.72,-1.49,.56,.35],[-2.16,-1.76,.74,.28],
  [-2.35,-1.92,.88,.28]],coat,16,4)
 sweep([[-2.35,-1.92,.88,.19],[-2.54,-2.05,.97,.19],[-2.77,-2.17,1,.17]],hide,12)
 for(let i=0;i<4;i++)rod([-2.69,-2.12,.85+.09*i],[-2.93-.07*sin(i),-2.39+.06*i,.83+.11*i],.052,hide)
 rod([-2.57,-2.08,1.07],[-2.82,-2.07,1.3],.08,hide)
 const arm=finish('Casting arm')
 arm.position.copy(shoulder)
 const kernels=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),100)
 kernels.frustumCulled=false
 const dummy=new T.Object3D()
 const grains=Array.from({length:kernels.count},(_,i)=>{
  kernels.setColorAt(i,new T.Color([0xffda4b,0xffac18,0xffef99][i%3]))
  return {phase:.28*roll(),speed:2.9+3.7*roll(),depth:roll()*4,jump:1.2+2.9*roll()}
 })
 figure.add(kernels)
 const period=2.6
 const swing=t=>new T.Euler(.08,.19+.32*cos(turn*t/period),.034-.29*sin(turn*t/period))
 root.userData.animate=t=>{
  const gait=t*2.48,bob=.065*cos(gait*2)
  figure.position.set(1.28*sin(t*.29),bob,.29*cos(t*.29))
  figure.rotation.y=.12*sin(t*.29)
  torso.rotation.y=.031*sin(gait)
  legs.forEach(({hip,knee,ankle,H,F,L1,L2,upper,lower},i)=>{
   const phase=gait+i*PI,advance=sin(phase),lift=Math.max(0,cos(phase))
   const footX=H.x+1.45*advance,footY=F.y+.58*lift*lift-bob
   const dx=footX-H.x,dy=footY-H.y
   const d=Math.min(L1+L2-.025,Math.hypot(dx,dy))
   const a=Math.atan2(dy,dx)+Math.acos(T.MathUtils.clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1))
   const kx=H.x+L1*cos(a),ky=H.y+L1*sin(a)
   const b=Math.atan2(footY-ky,footX-kx)
   hip.rotation.z=a-upper;knee.rotation.z=b-lower-hip.rotation.z
   ankle.rotation.z=-hip.rotation.z-knee.rotation.z+.12*lift
  })
  arm.position.y=shoulder.y+.045*sin(gait)
  arm.rotation.copy(swing(t))
  grains.forEach(({phase,speed,depth,jump},i)=>{
   const age=((t-phase)%period+period)%period
   const at=V(-2.92,-2.31,.97).applyEuler(swing(t-age)).add(shoulder)
   dummy.position.copy(at).add(V(-speed*age,jump*age-5.7*age*age,depth*age))
   const size=.048*Math.max(.002,Math.min(1,age*14,(1.48-age)*8))
   dummy.scale.set(size*1.7,size,size*.8)
   dummy.rotation.set(i,age*4,i+age*7)
   dummy.updateMatrix()
   kernels.setMatrixAt(i,dummy.matrix)
  })
  kernels.instanceMatrix.needsUpdate=true
 }
 root.userData.animate(0)
 return root
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=sower(T);scene.add(object);
 
 // Kernel trajectories extend well below the feet and are not body bounds.
 object.updateWorldMatrix(true,true);
 const box3=new T.Box3();
 object.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh){o.geometry.computeBoundingBox();box3.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}});
 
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