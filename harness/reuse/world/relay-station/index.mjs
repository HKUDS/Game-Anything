export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 const iron=0x243340;
const charcoal=0x0b1620;
const zinc=0x627782;
const rust=0x9f4221;
const amber=0xffac56;
const warm=0xffedc0;
const red=0xff230b;
const cyan=0x94eeff;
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
function signage(root,x,y,z,w,h,text){
 const c=document.createElement('canvas'); c.width=512;c.height=256
 const g=c.getContext('2d')
 g.fillStyle='#182932';g.fillRect(0,0,512,256)
 g.fillStyle='#c9d7d5';g.font='bold 218px Helvetica Neue, sans-serif'
 g.fillText(text,28,204)
 g.fillStyle='#ee892f'
 for(let i=0;i<3;i++)g.fillRect(374+i*30,53,14,150)
 for(let i=0;i<6000;i++)g.clearRect((i*87.3)%512,(i*i*17.891)%256,1.6,2)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
 m.position.set(x,y,z);root.add(m)
}
function platform(scene){
 const {box,pipe,sag,add,finish}=assembly(scene)
 const beacons=[]
 const beams=[]
 // Light scattered in the spray. The cone fades at the source housing and its far end.
 for(const side of [-1,1]){
   const g=new T.PlaneGeometry(1,1)
   const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;
      void main(){v=uv; vec3 p=position;
        p.x*=.55+5.*uv.y; p.y=0.; p.z=uv.y*23.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){float w=1.-smoothstep(.07,.5,abs(v.x-.5));
        gl_FragColor=vec4(.48,.86,1.,.38*w*pow(1.-v.y,2.35));}`
   })
   const m=new T.Mesh(g,mat);m.frustumCulled=false
   m.position.set(side*6.53,5.91,-7.3)
   scene.add(m);beams.push({side,m})
 }
 // Cold uplights sweep the parabolic shell while the access bridge stays warm.
 const uplight=new T.SpotLight(0x80deff,1600,35,.69,.79,2)
 uplight.position.set(3.3,6,-5.5)
 uplight.target.position.set(-1,11,-10)
 scene.add(uplight,uplight.target)
 for(const side of [-1,1]){
   const x=side*6.53
   box(iron,x,5.89,-7.67,.98,.56,.48)
   box(cyan,x,5.9,-7.39,.82,.35,.03,0,true)
   flare(scene,[x,5.91,-7.29],cyan,5.7)
   flare(scene,[x,5.91,-7.25],cyan,8,.14)
   for(let j=0;j<3;j++){
     const z=1+j*6
     box(iron,side*4.68,.23,z,.34,.46,1.8)
     box(zinc,side*4.68,.48,z,.42,.08,1.84)
     for(let k=0;k<8;k++)box(charcoal,side*4.5,.26,z-.74+k*.21,.045,.24,.11)
   }
 }
 function beacon(p){
   box(red,...p,.18,.23,.18,0,true)
   beacons.push(flare(scene,[p[0],p[1]+.08,p[2]+.13],red,2.7))
 }
 function tower(x,z,height,w){
   for(let a of [-1,1])for(let b of [-1,1]){
     pipe(iron,.085,[x+a*w,-5,z+b*w],[x+a*w,height,z+b*w])
     for(let y=-4;y+2<height;y+=2){
       pipe(zinc,.043,[x+a*w,y,z+b*w],[x-a*w,y+2,z+b*w])
       pipe(iron,.05,[x+a*w,y,z+b*w],[x+a*w,y+2,z-b*w])
     }
   }
   for(let y=3;y<height;y+=5)box(iron,x,y,z,w*3,.22,w*3)
   pipe(charcoal,.042,[x,height-2,z],[x,height+3,z]);beacon([x,height+3,z])
 }
 function outpost(x,z,s){
   tower(x,z,s+6,1)
   box(iron,x,s-3,z,17,.72,8)
   for(const side of [-1,1]){
    const front=z+side*3.55
    for(let a=-8;a<=8;a+=4){
     pipe(iron,.27,[x+a,-5,front],[x+a,s-3,front])
     pipe(rust,.32,[x+a,-3.5,front],[x+a,-2.32,front])
     if(a<8)for(let d of [0,4])pipe(zinc,.084,[x+a+d,-2.8,front],[x+a+4-d,s-3.24,front])
    }
    for(let a=-8;a<=8;a++)pipe(zinc,.031,[x+a,s-2.8,front],[x+a,s-1.76,front])
    pipe(rust,.052,[x-8,s-1.76,front],[x+8,s-1.76,front])
    for(let a of [-7,7])flare(scene,[x+a,s-2.39,front],warm,2.8)
   }
   for(let a=-7;a<=7;a+=2){
     pipe(charcoal,.22,[x+a,-5,z],[x+a,s-3,z])
     box(iron,x+a,s-2.25,z,1.92,1.4+Math.cos(a),6)
     box(amber,x+a,s-2.1,z+3.1,1.6,.13,.1,0,true)
   }
 }
 for(let i of [-1,1]){
   outpost(i*36,-42,7);outpost(i*61,-14,5)
   tower(i*7.9,-11,15+(i+1)*2,.48)
   sag([i*7.9,14,-11],[i*4.95,6.3,3],2.65)
   sag([i*7.9,12.8,-11],[i*4.95,6.3,3],2.3)
   for(let z=-8;z<24;z+=2){
     const x=i*4.9
     box(iron,x,.07,z,.19,.14,2.04)
     box(iron,x,.57,z,.075,1.13,.09)
     for(const y of [.31,.68,1.14])
       pipe(y>1?rust:zinc,.036,[x,y,z],[x,y,z+2])
     for(const y of [.12,.21])
       pipe(iron,.04,[i*4.74,y,z],[i*4.74,y,z+2])
     box(charcoal,x,.1,z,.26,.2,.22)
     for(let j=0;j<7;j++)box(iron,i*4.46,.012,z+j*.28,.28,.022,.19)
   }
   for(let z=-6;z<23;z+=5){
     const x=i*4.42
     box(charcoal,x,.24,z,.38,.48,.43)
     box(zinc,x,.49,z,.44,.044,.48)
     box(warm,x,.32,z+.22,.28,.095,.025,0,true)
     flare(scene,[x,.32,z+.25],amber,2.1)
     box(amber,i*3.24,.009,z,.066,.012,1.7,0,true)
   }
   for(const z of [3,14.7,23]){
     const x=i*4.96
     pipe(iron,.092,[x,0,z],[x,6.4,z])
     pipe(zinc,.049,[x,4.6,z],[x-i*.8,5.55,z])
     pipe(iron,.063,[x,5.55,z],[x-i*1.12,5.55,z])
     box(charcoal,x-i*1.1,5.5,z,.66,.29,.46)
     box(warm,x-i*1.1,5.36,z+.21,.54,.084,.09,0,true)
     flare(scene,[x-i*1.1,5.31,z+.27],amber,3.7)
     flare(scene,[x-i*1.1,5.31,z+.28],amber,6,.23)
     if(z<23){
       sag([x,6.28,z],[x,6.28,z===3?14.7:23],1.1)
       sag([x,6.24,z],[x,6.24,z===3?14.7:23],1.55,.014)
     }
   }
 }
 // The station and walkway share piled foundations.
 for(let d of [-1,1])box(iron,d*4.83,-.19,7,.32,.36,34)
 for(let side of [-1,1]){
  for(let j=0;j<9;j++){
   const z=-16+j*4.9,x=side*(j<2?8.6:4.64)
   pipe(iron,.29,[x,-5,z],[x,0,z])
   pipe(rust,.32,[x,-3.66,z],[x,-2.59,z])
   if(j>1&&j<8)for(let d of [0,1])pipe(zinc,.078,[x,-.27,z+4.9*d],[x,-3.33,z+4.9*(1-d)])
  }
  const x=side*7.56
  for(let i=0;i<12;i++){
   const z=-15.64+i*.655
   box(iron,x,2,z,.15,4,.068)
   if(i%4!==0)box(i%3?amber:warm,x,3.82,z+.28,.09,.41,.41,0,true)
  }
  for(let z of [-14,-10])for(let k=0;k<3;k++)pipe(k===2?rust:zinc,.11,[side*7.72,0,z+k*.32],[side*7.72,3.42,z+k*.32])
 }
 // Service house under the rotating azimuth bearing.
 box(iron,0,-.65,-12,19,1.28,10)
 box(charcoal,0,2.42,-12,15,4.84,8)
 for(let i=-7;i<=7;i++){
   box(iron,i,2.38,-7.94,.95,4.7,.15)
   box(zinc,i-.47,2.47,-7.82,.05,4.78,.08)
   box((i%3)?amber:warm,i,3.94,-7.82,.8,.34,.04,0,true)
   if(i%3===0)flare(scene,[i,3.95,-7.7],amber,2.3)
   for(let j=0;j<3;j++)box(charcoal,i+j*.25-.25,3.94,-7.79,.045,.44,.05)
 }
 for(let y of [3.48,4.42,4.93])box(iron,0,y,-8,16,.18,1.23)
 for(let j=0;j<26;j++){
   box(charcoal,j*.6-7.5,5.34,-7.54,.045,.85,.045)
 }
 for(let y of [5.34,5.78])box(zinc,0,y,-7.54,15.6,.04,.04)
 for(let side of [-1,1]){
   for(let j=0;j<5;j++){
     const x=side*(4.38+j*.39)
     pipe(j===2?rust:zinc,.135,[x,.22,-7.48],[x,3.21,-7.48])
     for(let y of [.5,1.61,3])pipe(charcoal,.158,[x,y,-7.48],[x,y+.08,-7.48])
   }
   box(iron,side*1.77,1.7,-7.51,.52,3.36,.78)
   box(warm,side*1.77,1.65,-7.1,.066,2.21,.04,0,true)
   flare(scene,[side*1.77,1.9,-7.07],amber,1,4)
 }
 box(charcoal,0,1.64,-7.55,3.4,3.28,.58)
 signage(scene,0,2.58,-7.23,2.75,1.29,'09')
 box(iron,0,1,-6.8,1.26,2,.45)
 box(cyan,0,1.31,-6.56,1,.1,.018,0,true)
 flare(scene,[0,1.31,-6.54],cyan,1.4)
 for(const [r,y,h,c] of [[3.2,5,.65,charcoal],[2.7,5.66,.67,zinc],[2.86,6.13,.37,rust],[2.45,6.56,.47,iron],[2,7.18,1,zinc]]){
   add(rod,c,.7,y,-12,r,h,r)
 }
 for(let i of [-1,1]){
   pipe(iron,.47,[.7+i*1.42,7.5,-12],[.7+i*1.42,12.65,-12])
   pipe(zinc,.16,[.7-i*1.42,8.5,-12],[.7+i*1.42,12.4,-12])
   pipe(charcoal,.3,[.7+i*1.42,9.1,-12],[.7+i*1.42,12.65,-13.2])
   box(iron,.7+i*1.46,8.32,-12,1.08,3.15,2.14)
   pipe(zinc,.18,[.7+i*1.4,8.5,-12],[.7+i*3,12,-12])
 }
 // Parabolic reflector: double skin, individual seams, feed legs and trussed lip.
 const swivel=new T.Group(),dish=new T.Group()
 swivel.position.set(.7,12.85,-12);scene.add(swivel);swivel.add(dish)
 const B=assembly(dish)
 const radius=7.36
 // Thin reflector ribs are one indexed line set instead of hundreds of cylinders.
 const ribs=[]
 const rib=(a,b)=>ribs.push(...a,...b)
 const pt=(a,r,off=0)=>[r*Math.cos(a),r*Math.sin(a),r*r*.041+off]
 for(let i=0;i<48;i++){
   const a=i*Math.PI/24,b=(i+1)*Math.PI/24
   for(let k=0;k<8;k++)rib(pt(a,radius*k/8,.025),pt(a,radius*(k+1)/8,.025))
   for(let k=0;k<8;k++){
     const r=radius*(k+1)/8
     rib(pt(a,r),pt(b,r))
   }
   for(const j of [0,-.52])B.pipe(zinc,.065,pt(a,radius,j),pt(b,radius,j))
   B.pipe(iron,.035,pt(a,radius),pt(b,radius,-.52))
   if(i%12===0)B.pipe(charcoal,.074,pt(a,radius*.89),[0,0,6.29])
 }
 for(let j=0;j<12;j++){
   const a=j*Math.PI/6
   B.pipe(iron,.11,pt(a,1,-1.75),pt(a,radius,-.44))
   B.pipe(zinc,.056,pt(a,1,-1.75),pt(a,4,-.04))
 }
 B.pipe(iron,1.38,[0,0,-1.85],[0,0,.08])
 const meshGrid=new T.BufferGeometry()
 meshGrid.setAttribute('position',new T.BufferAttribute(new Float32Array(ribs),3))
 dish.add(new T.LineSegments(meshGrid,new T.LineBasicMaterial({color:0x344b56})))
 const skin=new T.PlaneGeometry(1,1,96,24),attr=skin.attributes.position
 for(let j=0;j<attr.count;j++){
   const a=(j%97)/96*Math.PI*2,r=Math.floor(j/97)*radius/24
   attr.setXYZ(j,...pt(a,r,-.052))
 }
 skin.computeVertexNormals()
 dish.add(new T.Mesh(skin,new T.MeshPhongMaterial({color:0xa5c5ce,side:T.DoubleSide,flatShading:true,specular:0x465964})))
 B.pipe(iron,.47,[0,0,5.5],[0,0,6.73])
 B.pipe(rust,.53,[0,0,6.14],[0,0,6.43])
 B.pipe(zinc,.12,[0,0,6.1],[0,0,7.95])
 B.finish()
 const tip=flare(dish,[0,0,7.98],red,2.1)
 const rim=flare(dish,[0,radius,2.18],red,2.3)
 finish()
 return (t,live)=>{
   for(const {side,m} of beams)m.rotation.set(.29,-side*(.64+.38*Math.sin(.42*t+side)),.71,'YXZ')
   uplight.target.position.x=3.4*Math.sin(t*.39);
   swivel.rotation.y=-.51+.12*Math.sin(t*.24)+(live?.64:0)
   dish.rotation.x=-.55+.018*Math.sin(.65*t)
   beacons.forEach((s,i)=>s.material.opacity=.25+.75*Math.pow(Math.max(Math.sin(t*3+i*1.3),0),5))
   rim.material.opacity=tip.material.opacity=.42+.58*Math.pow(Math.sin(t*1.42),6)
   if(live)tip.material.color.set(cyan)
   else tip.material.color.set(red)
 }
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=new T.Group();scene.add(object);
 const move=platform(object);
 const box3=new T.Box3().setFromObject(object);
 
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 update(t,phase=1){move(t,phase>.5)},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}