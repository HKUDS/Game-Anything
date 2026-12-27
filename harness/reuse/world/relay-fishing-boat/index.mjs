export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 const charcoal=0x0b1620;
const axis=new T.Vector3(0,1,0);
const cube=new T.BoxGeometry();
const rod=new T.CylinderGeometry(1,1,1,10);
const paint=new T.MeshPhongMaterial({specular:0x50687b,shininess:24,side:T.DoubleSide});
const light=new T.MeshBasicMaterial({fog:false});
function assembly(root) {
 const batches=new Map(),o=new T.Object3D()
 function add(geo,c,x,y,z,w,h,d,dir,lit=false){
   let sets=batches.get(geo)
   if(!sets)batches.set(geo,sets=[[],[]])
   o.position.set(x,y,z);o.scale.set(w,h,d)
   if(dir?.isVector3)o.quaternion.setFromUnitVectors(axis,dir)
   else o.rotation.set(0,dir||0,0)
   o.updateMatrix()
   sets[+lit].push([o.matrix.clone(),new T.Color(c)])
 }
 const box=(...args)=>add(cube,...args)
 const pipe=(c,r,a,b,lit=false)=>{
   const u=new T.Vector3(...a),v=new T.Vector3(...b),mid=u.clone().lerp(v,.5)
   add(rod,c,...mid.toArray(),r,u.distanceTo(v),r,v.sub(u).normalize(),lit)
 }
 function sag(a,b,drop,r=.026){
   let prev=a
   for(let i=1;i<=18;i++){
     const f=i/18, p=a.map((v,j)=>v+(b[j]-v)*f)
     p[1]-=4*drop*f*(1-f)
     pipe(charcoal,r,prev,p);prev=p
   }
 }
 function finish(){
   for(const [geo,sets] of batches)sets.forEach((rows,i)=>{
     if(!rows.length)return
     const mesh=new T.InstancedMesh(geo,i?light:paint,rows.length)
     rows.forEach(([m,c],j)=>{mesh.setMatrixAt(j,m);mesh.setColorAt(j,c)})
     root.add(mesh)
   })
 }
 return {add,box,pipe,sag,finish}
}
function flareMap(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64)
 for(const [p,a] of [[0,1],[.035,1],[.1,.5],[.22,.2],[.5,.05],[1,0]])grad.addColorStop(p,'rgba(255,255,255,'+a+')')
 g.fillStyle=grad;g.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
const glow=flareMap();
function flare(root,p,c,w,h=w){
 const s=new T.Sprite(new T.SpriteMaterial({map:glow,color:c,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}))
 s.position.set(...p); s.scale.set(w,h,1); root.add(s);return s
}

const {vessel}=(()=>{
const amber=0xffba52;
const navy=0x172938;
const ice=0xd4f2ff;
const red=0xc15232;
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
 };
return {vessel};
})();
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=vessel();scene.add(object);
 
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