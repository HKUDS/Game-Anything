export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function bouquet(T){
 const group=new T.Group()
 group.name='Ochre jug and sunflowers'
 const {PI,sin,cos,sqrt}=Math,tau=2*PI
 let seed=1888
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const V=(x,y,z)=>new T.Vector3(x,y,z)
 const pos=[],rgb=[],indices=[],paints=new Map()
 function vertex(p,hex,gain=1){
  if(!paints.has(hex))paints.set(hex,new T.Color(hex))
  const c=paints.get(hex)
  pos.push(p.x,p.y,p.z)
  rgb.push(c.r*gain,c.g*gain,c.b*gain)
  return pos.length/3-1
 }
 function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
 const pick=colors=>colors[Math.floor(random()*colors.length)]
 const yellow=[0xffdc37,0xf9af0e,0xef9215,0xffc323,0xffe764]
 const green=[0x547632,0x7c9127,0x44693b,0x326158,0x89a62c]
 const bronze=[0xbd6813,0xa04d1b,0xe38b0d,0xc47717,0xeaae17]

 // Each ring carries the colour of the band below it, including the
 // thin cobalt line separating the ivory foot from the glazed shoulder.
 const jug=[[0,0],[.02,1.04,0x70432a],[.1,1.11,0x8a6333],[.19,1.17,0xe2ba61],
  [.8,1.49,0xf5d987],[1.5,1.79,0xf6db8e],[1.93,1.92,0xfbe29c],
  [2.01,1.94,0x315965],[2.11,1.96,0xe39815],[2.8,2.04,0xf4b412],
  [3.25,1.99,0xf7bd1b],[3.8,1.82,0xf8bd19],[4.25,1.57,0xeb9916],
  [4.38,1.49,0xc57515],[4.48,1.54,0xffce40],[4.57,1.53,0xffe483],
  [4.59,1.38,0xffdb5b],[4.46,1.37,0x844016],[3.85,0,0x562e17]]
 function ceramic(j,a){
  const [y,r]=jug[j]
  return V(r*sin(a),y+.031*sin(4*a)*Math.min(1,y),r*cos(a))
 }
 for(let j=1;j<jug.length;j++){
  for(let k=0;k<72;k++){
   const a=k*tau/72,b=(k+1)*tau/72
   const shade=.62+.28*cos(a+.32)+.13*random()
   const color=jug[j][2]
   const glint=j>8&&j<13&&k===2?.41:0
   quad(vertex(ceramic(j-1,a),color,shade),vertex(ceramic(j-1,b),color,shade+glint),
        vertex(ceramic(j,b),color,shade+.08+glint),vertex(ceramic(j,a),color,shade))
  }
 }
 // Raised flecks of ochre glaze and a few pale reflections.
 for(let i=0;i<210;i++){
  const j=8+Math.floor(random()*4),a=random()*tau
  const p=ceramic(j,a).lerp(ceramic(j+1,a),random())
  p.x+=.012*sin(a);p.z+=.012*cos(a)
  const c=pick([0xfce075,0xe99012,0xffce13,0xe49e0e])
  const dx=V(.067*cos(a),.04,-.067*sin(a)),dy=V(0,.041+random()*.14,0)
  quad(vertex(p,c),vertex(p.clone().add(dx),c),vertex(p.clone().add(dx).add(dy),c),vertex(p.clone().add(dy),c))
 }
 function stem(path,r){
  const curve=new T.CatmullRomCurve3(path)
  const frames=curve.computeFrenetFrames(10,false)
  const start=pos.length/3
  for(let i=0;i<=10;i++){
   const p=curve.getPointAt(i/10)
   for(let j=0;j<6;j++){
    const a=tau*j/6
    const k=vertex(p.clone().addScaledVector(frames.normals[i],r*cos(a))
     .addScaledVector(frames.binormals[i],r*sin(a)),green[j%5],.84+.22*random())
    if(i){const next=start+i*6+(j+1)%6;quad(k-6,next-6,next,k)}
   }
  }
 }
 // Positions follow the original from the high pair to the drooping lower heads.
 // Radius includes the outer petals. A high disk fraction gives double blooms.
 const heads=[
  [-1.8,12.2,-.73,1.36,.85,-.22,.24],[.74,13.35,-.55,1.42,.86,.16,.14],
  [2.56,10.69,-1.04,1.31,.41,.68,-.86],[4.18,10.12,-.49,1.13,.74,.61,.18],
  [-3.72,10.42,-.44,1.49,.42,-.38,-.12],[-.91,10.71,.61,1.33,.8,.08,.12],
  [.91,9.49,1.12,1.49,.39,.04,-.06],[-2.56,7.76,.08,1.5,.46,-.5,-.75],
  [-1.7,8.13,1.11,1.22,.47,-.18,.04],[3.29,7.64,.62,1.34,.34,.68,-.23],
  [1.54,6.8,1.27,1.51,.84,.4,.03],[-.36,5.16,1.86,1.29,.76,-.16,-.32],
  [-.19,6.13,2.46,1.49,.81,.16,.05],[2.85,4.03,1.33,1.32,.46,.6,-1.7],
  [-3.29,3.89,.12,.95,.4,-.55,-2.8]
 ]
 heads.forEach(([x,y,z,r,f,ax,ay],n)=>{
  const center=V(x,y,z),normal=V(ax,ay,1).normalize()
  const right=V(normal.z,0,-normal.x).normalize(),up=normal.clone().cross(right)
  const base=center.clone().addScaledVector(normal,-.28*r)
  const neck=V(x*.18,4.13,z*.34)
  const bend=base.clone().lerp(neck,.42)
  bend.y+=y<5?1.72:.51
  stem([neck,bend,base],.095)
  const point=(a,d,h)=>center.clone().addScaledVector(right,r*d*cos(a))
   .addScaledVector(up,r*d*sin(a)).addScaledVector(normal,r*h)
  const double=f>.7,droop=ay<-.6
  const rings=double?9:6,steps=30
  const hub=double?0x76701b:n===6?0xc67119:0x4b281e
  for(let j=0;j<rings;j++){
   const layer=j/rings
   for(let i=0;i<steps;i++){
    const a=i*tau/steps,b=(i+1)*tau/steps
    const tint=j===0?hub:j<rings*.4?pick(double?[0x677a27,0x957324,0xa48424]:[0x593524,0x61311c,0x733b29]):pick(double?bronze:[0x9d481c,0xc86c15,0x874117])
    const gain=.73+random()*.49
    function section(angle,d){
     return vertex(point(angle,d*f,.23-.2*d*d),tint,gain*(.91+.16*sin(angle)))
    }
    quad(section(a,layer),section(b,layer),section(b,layer+1/rings),section(a,layer+1/rings))
   }
  }
  // Phyllotaxis, with green centres in the densely packed flowers.
  for(let i=0;i<148;i++){
   const d=sqrt(i/149),a=i*2.399963
   const h=.245-.2*d*d,c=double&&d<.36?pick(green):pick(double?yellow:bronze)
   indices.push(vertex(point(a-.058,d*f,h),c,.7),vertex(point(a+.057,d*f,h),c),
    vertex(point(a+.022,(d+.08)*f,h+.034),c,1.23))
  }
  for(let i=0;i<53;i++){
   const a=i*2.399963,leaf=i<10
   const c=leaf?pick(green):pick(double&&i%4===0?bronze:yellow)
   const l=(.74+random()*.37)*(leaf?1.09:1)
   const twist=(random()-.5)*.49,wide=(double?.068:.127)*(.65+random()*.68)
   const lift=(random()-.43)*.62
   let left,spine,rightEdge
   for(let j=0;j<=4;j++){
    const u=j/4,theta=a+twist*u*u+.079*sin(u*PI)
    const spread=wide*(.04+sin(u*PI)**.76)
    const length=f*.77+(l-f*.77)*u
    const h=(leaf?-.18:.046)+lift*u+.127*sin(u*PI)
    const edge=(angle,depth,gain)=>{
     const p=point(angle,length,depth)
     p.y-=u*u*r*(droop?.48:leaf?.18:.08)
     return vertex(p,c,gain)
    }
    const a1=edge(theta-spread,h,.67),a2=edge(theta,h+.06*sin(u*PI),1.24),a3=edge(theta+spread,h,.91)
    if(j){quad(left,spine,a2,a1);quad(spine,rightEdge,a3,a2)}
    left=a1;spine=a2;rightEdge=a3
   }
  }
 })
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setIndex(indices)
 const object=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 group.add(object)
 return group
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=bouquet(T);scene.add(object);
 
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