export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function almond(T){
 const group=new T.Group()
 group.name='Almond blossom · crown'
 const V=(...a)=>new T.Vector3(...a),up=V(0,1,0),front=V(0,0,1)
 const {sin,cos,PI}=Math,tau=2*PI
 let seed=1890
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const pick=a=>a[Math.floor(rand()*a.length)]
 const points=[],rgb=[],idx=[],colors=new Map()
 function vertex(p,hex,v=1){
  if(!colors.has(hex))colors.set(hex,new T.Color(hex))
  const c=colors.get(hex),i=points.length/3
  points.push(p.x,p.y,p.z)
  rgb.push(c.r*v,c.g*v,c.b*v)
  return i
 }
 function quad(a,b,c,d){idx.push(a,b,c,a,c,d)}
 const radial=(x,y,a)=>x.clone().multiplyScalar(cos(a)).addScaledVector(y,sin(a))
 const bark=[0x102f32,0x305553,0x456459,0x648069,0x889566,0xbfb779]
 const ivory=[0xfffae0,0xfff7d0,0xf8e9d2,0xfff6ed,0xeeeaca]
 const leaves=[0x719455,0xb2bf66,0x4e7450,0x94a768]
 function leaf(p,d,side,size,petal=false){
  const tint=pick(leaves),w=petal?.33:.21
  const base=vertex(p,0x355439),tip=vertex(p.clone().addScaledVector(d,size),petal?0xf4ecd2:tint,1.16)
  const mid=p.clone().addScaledVector(d,size*.59)
  for(const sign of [1,-1]){
   const edge=vertex(mid.clone().addScaledVector(side,size*w*sign),petal?0xffdfbd:tint,sign===1?.73:1)
   const spine=vertex(mid.clone().addScaledVector(front,size*.095),petal?0xfff4dd:0xc7bf70)
   idx.push(base,edge,spine,spine,edge,tip)
  }
 }
 function flower(p,r){
  const n=V(rand()*1.55-.61,rand()*1.53-.94,.55+rand()*.67).normalize()
  const x=up.clone().cross(n).normalize(),y=n.clone().cross(x)
  const turn=rand()*tau
  const root=vertex(p,0xd78462)
  for(let i=0;i<5;i++){
   const a=turn+i*tau/5+rand()*.16
   const axis=radial(x,y,a),side=radial(x,y,a+PI/2)
   const len=r*(.82+rand()*.33),curl=.18+rand()*.42
   const hue=pick(ivory)
   // A split tip and a raised ridge catch the light on each cupped petal.
   const dot=(u,v,h,c,f=1)=>vertex(p.clone().addScaledVector(axis,len*u)
    .addScaledVector(side,len*v).addScaledVector(n,len*(curl*u*u+h)),c,f)
   const l=dot(.54,-.425,.056,0xe8d6bc),m=dot(.57,0,.094,hue,1.15),b=dot(.55,.42,.086,hue,.9)
   const u=dot(.92,-.30,.02,hue),v=dot(1,0,-.055,hue,1.1),w=dot(.94,.30,.01,hue,1.16)
   idx.push(root,l,m,root,m,b)
   quad(l,u,v,m);quad(m,v,w,b)
   const tip=dot(.19,0,.24,0xf5bf4f)
   idx.push(dot(.02,-.1,.02,0xca6944),tip,dot(.02,.1,.02,0xf0a861))
   idx.push(tip,dot(.24,.065,.26,0xffd56b),dot(.28,-.056,.23,0xd47541))
  }
 }
 function cluster(p,dir,size){
  const side=dir.clone().cross(front).normalize()
  for(const sign of [-1,1]){
   const d=dir.clone().addScaledVector(side,sign*(.45+rand())).normalize()
   leaf(p,d,side,size*(1.36+rand()))
   if(rand()<.66)leaf(p,d.clone().addScaledVector(front,.38),side,size*.96,true)
  }
  const count=2+Math.floor(rand()*3)
  for(let j=0;j<count;j++){
   const a=j*2.4+rand()*.3
   const q=p.clone().addScaledVector(side,cos(a)*size*.88)
    .addScaledVector(dir,(.54+sin(a)*.79)*size).addScaledVector(front,(.46+rand()*.57)*size)
   flower(q,size*(.58+rand()*.43))
  }
 }
 function limb(nodes,radius,tip,clusters){
  const path=new T.CatmullRomCurve3(nodes.map(a=>V(...a)))
  const steps=(nodes.length-1)*(radius>.3?8:4),sides=radius>.3?12:7
  let side=front.clone(),last
  for(let j=0;j<=steps;j++){
   const u=j/steps,p=path.getPoint(u),d=path.getTangent(u)
   const perp=d.clone().cross(side).normalize()
   side=perp.clone().cross(d).normalize()
   const r=(tip+(radius-tip)*Math.pow(1-u,.86))*(1+.046*sin(j*1.6)+.08*cos(j*.71))
   const start=points.length/3
   for(let k=0;k<sides;k++){
    const a=k*tau/sides+.20*sin(7*u)+.1*sin(13*u+k)
    const normal=radial(side,perp,a)
    const light=normal.y*.35+normal.z*.54-normal.x*.21
    const paint=bark[Math.max(0,Math.min(5,Math.floor(2.3+light*3+rand()*.78)))]
    vertex(p.clone().addScaledVector(normal,r*(1+rand()*.08)),paint,.78+rand()*.34)
    if(j){
     const h=(k+1)%sides
     quad(last+k,last+h,start+h,start+k)
    }
   }
   last=start
   // Curved knife marks wrap around the bark like little rings.
   if(r>.145&&j%2===0){
    const a=-1.4+rand()*.62,shade=pick([0x153939,0x466556,0xe1cf89,0x8c9e75])
    for(let k=0;k<=7;k++){
     const v=k/7
     const q=p.clone().addScaledVector(radial(side,perp,a+v*2.48),r*1.084)
      .addScaledVector(d,r*.16*sin(v*5))
     const i=vertex(q,shade)
     vertex(q.addScaledVector(d,r*.074*sin(v*PI)),shade)
     if(k)quad(i-2,i-1,i+1,i)
    }
   }
  }
  for(let i=0;i<clusters;i++){
   const u=.22+.78*(i+rand()*.45)/clusters
   cluster(path.getPoint(u),path.getTangent(u),.45+rand()*.29)
  }
 }
 limb([[-14,-2,1],[-14.9,3,1],[-13.1,6,0],[-14,9,-1],[-13.3,11,-3],[-14.1,14,-5],[-12.8,17,-7],[-12.5,19.9,-8],[-9,20.5,-10],[-5.4,19.9,-11],[-1.5,20.7,-12],[3,19.65,-12],[7,20.1,-11],[10,22,-11],[14,21,-10],[18,23,-9]],1.22,.18,10)
 limb([[-14,9,-1],[-16,10,-1],[-18,13,1],[-20,13.4,1],[-23,16,2]],.44,.04,5)
 limb([[-16,10,-1],[-17,9.2,1],[-20,9.8,2],[-22,9,2]],.23,.025,4)
 limb([[-13.3,11,-3],[-12,11.4,-2],[-12.3,13.6,1],[-11.9,15,2]],.28,.035,4)
 limb([[-14.1,14,-5],[-17.5,15,-5],[-18.2,17,-6],[-21,18,-6]],.34,.04,4)
 limb([[-13.1,6,0],[-15,6.7,1],[-17.5,6.5,3],[-18,7.5,4]],.27,.04,3)
 for(let j=0;j<9;j++){
  const x=[-12.5,-9,-5.4,-1.5,3,7,10,14,18][j]
  const y=[19.9,20.5,19.9,20.7,19.65,20.1,22,21,23][j]
  const z=[-8,-10,-11,-12,-12,-11,-11,-10,-9][j]
  const high=j%2?1:-1
  const end=high>0?y+4:18.96+rand()*.33
  limb([[x,y,z],[x+.75,y+.5*high,z-.64],[x+1.4,end,z-1.5],[x+3,end+.32,z-2.8],[x+4.5,end+.2,z-4]],.23,.038,6)
  limb([[x+.75,y+.5*high,z-.64],[x-.23,y+.74,z-1.55],[x-.60,y+2.21,z-2.3]],.115,.025,2)
 }
 limb([[-14,9,-1],[-12.9,11,1],[-13.7,13,2],[-15.6,14,3],[-17,13.4,4],[-18,15,5]],.5,.05,8)
 limb([[-9,20.5,-10],[-10,21.6,-8],[-9,23.5,-6],[-6.7,24.2,-7],[-6.4,26,-7]],.39,.06,8)
 limb([[3,19.65,-12],[5,21,-10],[6,23,-9],[8,24,-10],[9.5,26,-9]],.36,.05,7)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setIndex(idx)
 geo.computeBoundingBox()
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 mesh.name='Almond blossom · knotted wood and five-petalled flowers'
 group.add(mesh)
 return group
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=almond(T);scene.add(object);
 
 const box3=new T.Box3().setFromObject(object);
 
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}