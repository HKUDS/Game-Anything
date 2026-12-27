export function create({THREE:T,scene:host,camera,renderer}){
 const scene=new T.Group(),saved=camera.clone(),{background,fog}=host;
 const {enabled,type}=renderer.shadowMap;
 host.add(scene);camera.near=.05;camera.far=360;
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const v=(...a)=>new T.Vector3(...a);
const pi=Math.PI;
const tau=pi*2;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
let seed=195;
function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
const mat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.78,...opt});
const lit=(color,opt={})=>new T.MeshBasicMaterial({color,...opt});
const mats=new Map();
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,mat(color))
 const o=new T.Mesh(geo,color?.isMaterial?color:mats.get(color))
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.castShadow=!o.material.transparent;o.receiveShadow=true;return o
}
const cube=new T.BoxGeometry();
const round=new T.SphereGeometry(1,12,9);
const pebble=new T.DodecahedronGeometry(1,0);
const tube=new T.CylinderGeometry(1,1,1,24);
const pole=new T.CylinderGeometry(1,1,1,8);
const geos=new Map();
const box=(p,col,...a)=>mesh(p,cube,col,...a);
const orb=(p,col,...a)=>mesh(p,round,col,...a);
const rock=(p,col,...a)=>mesh(p,pebble,col,...a);
function cyl(p,col,x,y,z,r,h,b=r){
 const key=b/r
 if(key!==1&&!geos.has(key))geos.set(key,new T.CylinderGeometry(1,key,1,32))
 return mesh(p,key===1?tube:geos.get(key),col,x,y,z,r,h,r)
}
function line(p,col,a,b,r){
 const A=v(...a),B=v(...b),d=B.clone().sub(A),m=A.lerp(B,.5)
 const o=mesh(p,pole,col,...m.toArray(),r,d.length(),r);o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o
}
function ring(p,col,x,y,z,r,b){
 const o=mesh(p,new T.TorusGeometry(r,b,8,56),col,x,y,z);o.rotation.x=pi/2;return o
}
function batch(p){
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert(),sets=new Map()
 p.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||o.material.transparent)return
  const key=o.geometry.uuid+o.material.uuid
  if(!sets.has(key))sets.set(key,[])
  sets.get(key).push(o)
 })
 for(const a of sets.values()){
  if(a.length<2)continue
  const m=new T.InstancedMesh(a[0].geometry,a[0].material,a.length)
  m.castShadow=a[0].castShadow;m.receiveShadow=true
  a.forEach((o,i)=>{m.setMatrixAt(i,inv.clone().multiply(o.matrixWorld));o.removeFromParent()})
  p.add(m)
 }
 return p
}
function world(bg,fog,hemi=1.8,sun=2.7,shadow=0){
 scene.background=new T.Color(bg);scene.fog=new T.FogExp2(bg,fog)
 scene.add(new T.HemisphereLight(0xfff7f3,0x91aec9,hemi))
 const l=new T.DirectionalLight(0xffe3b4,sun);l.position.set(-8,13,7);scene.add(l)
 if(shadow){
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;l.castShadow=true
  Object.assign(l.shadow.camera,{left:-shadow,right:shadow,top:shadow,bottom:-shadow,near:.3,far:50})
  l.shadow.mapSize.set(1024,1024);l.shadow.normalBias=.015;l.shadow.bias=-.0003
 }
 return l
}
function glow(p,col,x,y,z,size,alpha=.65){
 const o=mesh(p,new T.PlaneGeometry(1,1),new T.ShaderMaterial({uniforms:{col:{value:new T.Color(col)},power:{value:alpha}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 q;void main(){q=uv;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);center.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*center;}`,
 fragmentShader:`varying vec2 q;uniform vec3 col;uniform float power;void main(){float k=max(0.,1.-length(q-.5)*2.);gl_FragColor=vec4(col,power*k*k*k);}`}),x,y,z,size,size,1)
 return o
}
function look(x,y,z,tx,ty,tz,fov=46){
 camera.fov=fov;camera.updateProjectionMatrix();camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);camera.updateMatrixWorld()
}
const glass=new T.ShaderMaterial({
 transparent:true,side:T.DoubleSide,depthWrite:false,
 vertexShader:`varying vec3 N,V;varying vec2 st;void main(){st=uv;N=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);V=-m.xyz;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec3 N,V;varying vec2 st;void main(){
 vec3 n=normalize(N),v=normalize(V);float a=abs(dot(n,v));vec3 R=reflect(-v,n);
 float f=pow(1.-a,2.7),w=atan(R.x,R.z);
 float stripe=pow(max(0.,cos(w*4.+.1)),45.)*.42+pow(max(0.,cos(w*7.+.2)),130.)*.63;
 float win=smoothstep(0.,.09,R.y)*step(.086,fract(R.y*6.+.5));
 float light=stripe*(.36+.7*win);float edge=pow(abs(st.y-.5)*2.,24.);
 float opacity=.08+.71*f+light*.72+edge*.24;
 vec3 col=mix(vec3(.17,.52,.49),vec3(.92,.99,.91),clamp(f+stripe+edge,0.,1.));
 gl_FragColor=vec4(col+vec3(light),min(1.,opacity));
 #include <colorspace_fragment>
 }`});
function conservatory(){
 const sun=world(0xffebb9,.069,1.22,2.58,7);sun.position.set(-5,8,-4)
 scene.add(new T.HemisphereLight(0xf1fbff,0xeab18a,.58))
 const g=group(),iron=0x26534a,gold=0xb78440,cedar=0x593226
 box(g,0x3c5943,0,-1.25,0,36,.4,30)
 for(let i=-5;i<=5;i++){
  const x=i*1.48
  box(g,iron,x,2.8,-5.9,.081,7.7,.094)
  for(const y of [1.15,4.59])box(g,gold,x,y,-5.9,.145,.197,.16)
  if(i<5){
   for(let j=0;j<12;j++){
    const a=j*pi/12,b=(j+1)*pi/12
    line(g,iron,[x+.74+.74*Math.cos(a),3.65+.94*Math.sin(a),-5.9],[x+.74+.74*Math.cos(b),3.65+.94*Math.sin(b),-5.9],.034)
   }
   box(g,iron,x+.74,2.5,-5.9,.026,4.23,.028)
  }
 }
 for(let y of [-.2,1.15,2.4,4.61,5.6])box(g,iron,0,y,-5.9,17,.08,.14)
 // Curved roof carries the baskets and closes off the projecting posts.
 for(let i=-5;i<=5;i++){
  const x=i*1.48,h=6.6+2.28*(1-(x/7.4)**2)
  line(g,iron,[x,6.57,-5.9],[x,h,-5.9],.046)
  line(g,iron,[x,h,-5.9],[x,h,8],.052)
  if(i%2===0)line(g,iron,[x,6.04,-5.9],[x,6.04,1],.042)
 }
 for(let z of [-5.9,-2.2,1,4.5]){
  for(let k=-18;k<18;k++){
   const pt=j=>[7.4*j/18,6.6+2.28*(1-(j/18)**2),z]
   line(g,iron,pt(k),pt(k+1),.081)
   const a=pt(k),b=pt(k+1)
   line(g,gold,[a[0],a[1]-.17,z],[b[0],b[1]-.17,z],.028)
  }
  box(g,iron,0,6.04,z,14.86,.11,.12)
  for(let x of [-5.92,-2.96,0,2.96,5.92]){
   line(g,iron,[x,6.04,z],[x,6.6+2.28*(1-(x/7.4)**2),z],.04)
   orb(g,gold,x,6.04,z,.116,.132,.116)
  }
 }
 for(let j=0;j<1200;j++){
  const x=rng()*32-16,y=rng()*8-2,z=-7-rng()*12
  const r=.3+rng()*.85
  if(y>2&&Math.abs(x)<3.4)continue
  orb(g,[0x205249,0x58873e,0x315b37,0xa79d36][j%4],x,y,z,r*1.2,r,r)
 }
 for(const d of [-1,1]){
  for(let j=0;j<17;j++){
   const x=d*(1.66+rng()*5.7),z=-2.2-rng()*3,l=rng()*2.9
   const y=6-l
   line(g,iron,[x,6.04,z],[x,6.04,z<-3.9?-5.9:-2.2],.025)
   cyl(g,0x194634,x,6-l*.5,z,.022,l+.1)
   cyl(g,0xb26239,x,y-.37,z,.47,.63,.29)
   for(let a=0;a<6;a++){
    let u=x,v=z
    for(let b=0;b<10;b++){
     const q=x+.48*Math.cos(a*1.05)+.1*Math.sin(b),r=z+Math.sin(a*1.05)*.49
     const m=y-.08-b*.14
     line(g,0x365630,[u,m+.14,v],[q,m,r],.017)
     orb(g,[0x4a7739,0x789a46,0x224e32][b%3],q,m,r,.091,.17,.059).rotation.z=Math.cos(a*7+b)
     u=q;v=r
    }
   }
  }
 }
 for(let j=0;j<1000;j++){
  const x=rng()*16-8,z=-2-rng()*3.9,y=rng()*3-1
  if(Math.abs(x)<3.12&&y>.58)continue
  const d=orb(g,[0x234f39,0x305c35,0x4f7a33,0x86ac36][j%4],x,y,z,.13,.4,.08);d.rotation.z=rng()*2-1
  if(j%4===1)orb(g,[0xec7758,0xf2af41,0xf8ede1][j%3],x,y+.3,z,.12,.22,.12)
 }
 const wood=mat(0xb57141)
 wood.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 plank;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nplank=position;')
  shader.fragmentShader='varying vec3 plank;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float f=plank.z*180.+sin(plank.x*13.+plank.z*21.)*2.+sin(plank.x*11.);
  diffuseColor.rgb*=.86+.1*sin(f)+.05*cos(4.*f)+.05*sin(31.*f)+.12*sin(.13*f);
  diffuseColor.rgb*=1.-.55*smoothstep(.482,.5,abs(plank.z));`)
 }
 for(let i=-5;i<=5;i++)box(g,wood,0,-.16,i*.458,10,.32,.455)
 for(let i=-1;i<=1;i++){
  const x=i*2.28
  cyl(g,cedar,x,.028,0,.96,.058)
  cyl(g,gold,x,.061,0,.9,.02)
  cyl(g,0x334639,x,.075,0,.863,.015)
 }
 for(let i=0;i<107;i++){
  let x=rng()*9-4.5,z=rng()*4.5-2.3
  if(Math.abs(x)<3.5&&Math.abs(z)<1.6)continue
  const o=orb(g,[0xf6d458,0xff9250,0xffdbca][i%3],x,.025,z,.043,.012,.104)
  o.rotation.y=rng()*pi
 }
 batch(g)
 const motes=new Float32Array(3*220)
 for(let i=0;i<motes.length;i+=3){motes[i]=rng()*14-7;motes[i+1]=rng()*7;motes[i+2]=rng()*8-5}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(motes,3))
 const dust=new T.Points(geo,new T.PointsMaterial({color:0xffde81,transparent:true,opacity:.74,size:.021}));scene.add(dust)
 const light=glow(scene,0xffbf50,-2.81,4.68,-4.81,8.6,.79)
 return t=>{dust.rotation.y=t*.05;dust.position.y=.23*Math.sin(t*.58);light.material.uniforms.power.value=.77+.09*Math.sin(t*.88)}
}
 const breeze=conservatory()
const garden=group(),paint=[0xf66948,0xffc429,0xab7ee9],brown=0x975731,leaf=0x508439
function flowers(root,x,y,z,scale,index){
 const g=group(root,x,y,z);g.scale.setScalar(scale)
 const pot=0xb6643c;cyl(g,pot,0,.29,0,.45,.6,.33);cyl(g,0xd8814c,0,.56,0,.49,.14);cyl(g,0x68412b,0,.64,0,.44,.04)
 const blossoms=group(g,0,.65,0)
 for(let j=0;j<8;j++){
  const x=.4*Math.cos(j*2.4),z=.38*Math.sin(j*2.4),y=.36+rng()*.43
  line(blossoms,leaf,[0,0,0],[x,y,z],.024)
  orb(blossoms,leaf,x,y*.45,z,.11,.26,.08).rotation.z=j
  const bloom=group(blossoms,x,y,z);bloom.rotation.x=-.36-rng()*.8
  for(let u=0;u<12;u++){
   let a=u*tau/12
   orb(bloom,paint[index],.13*Math.cos(a),.13*Math.sin(a),0,.121,.044,.035).rotation.z=a
  }
  orb(bloom,0x995424,0,0,.065,.091,.091,.063)
  for(let k=0;k<10;k++)orb(bloom,k%2?0xffcd44:0xffae37,.069*Math.cos(k*2.4),.069*Math.sin(k*2.4),.108,.022,.022,.021)
 }
 batch(blossoms);return blossoms
}
for(let i=0;i<24;i++)flowers(garden,(i%2?1:-1)*(3.96+rng()*2),-.36,rng()*3.1-2,1.25+rng()*.56,i%3)
const foreground=group()
for(const d of [-1,1]){
 box(foreground,brown,d*2.61,-.65,2.13,.27,.86,.27)
 line(foreground,brown,[d*2.61,-.89,2.14],[d*1.93,-.29,2.14],.088)
 flowers(foreground,d*2.44,-1.05,3.34,.97,d===1?2:1)
 flowers(foreground,d*1.79,-1.05,4.28,.71,d===1?1:0)
 flowers(foreground,d*2.36,-1.05,5.22,1.17,d===1?0:2)
}
for(let i=-6;i<=6;i++)for(let j=0;j<8;j++)
 box(foreground,(i+j)%2?0x927962:0x806a56,i*.86,-1.085,2.59+j*.86,.84,.09,.84)
batch(foreground)
batch(garden)
 const rim=mat(0xc8f4ee,{transparent:true,opacity:.69,roughness:.28})
const tide={value:0}
const water=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{t:tide},
 vertexShader:`varying vec3 N,V,P;void main(){P=position;N=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);V=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`varying vec3 N,V,P;uniform float t;
 void main(){
 float a=abs(dot(normalize(N),normalize(V)));
 float k=pow(1.-a,2.2);
 float caustic=sin(11.*P.x+1.33*sin(P.y*7.+t))+sin(10.*P.z+P.y*3.-t);
 float band=pow(max(0.,1.-abs(caustic)*.62),6.)*exp(-P.y*3.);
 vec3 c=mix(vec3(.003,.092,.156),vec3(.009,.54,.57),.47*k+.53*smoothstep(.02,1.67,P.y));
 c+=vec3(.17,.68,.54)*(k*.74+.35*band);
 gl_FragColor=vec4(c,.73+.17*k);
 #include <colorspace_fragment>
 }`})
const red=lit(0xff4625),cream=lit(0xfff3c0)
const jars=[],blooms=[],heights=[],fluids=[],marks=[],highlight=[],hit=[]
for(let i=0;i<3;i++){
 const x=(i-1)*2.28
 const g=group(scene,x,.05,0);jars.push(g)
 const body=group(g);heights.push(body)
 cyl(body,glass,0,.5,0,.72,1).renderOrder=3
 ring(g,rim,0,0,0,.69,.044)
 const mouth=group(g);mouth.name='rim'
 ring(mouth,rim,0,0,0,.723,.049);ring(mouth,0xd69c50,0,-.11,0,.729,.034)
 for(let j=1;j<=10;j++)box(body,lit(0xfff7de),-.32,j/11,.65,j%2?.063:.114,.007,.016).rotation.y=-.46
 const m=ring(g,red,0,0,0,.75,.022);m.renderOrder=5;marks.push(m)
 const geo=new T.CylinderGeometry(.688,.688,1,48,1,false)
 const f=meshFluid(g,geo);fluids.push(f)
 highlight.push(ring(scene,cream,x,.034,0,.91,.039))
 blooms.push(flowers(scene,x+.64,0,-1.08,.85,i))
 hit.push(cyl(g,lit(0xffffff,{visible:false}),0,1,0,.87,2))
}
function meshFluid(g,geo){
 const f=new T.Mesh(geo,water);f.renderOrder=1;f.frustumCulled=false;g.add(f)
 const surf=new T.Mesh(new T.CircleGeometry(.69,48),mat(0x69e1db,{side:T.DoubleSide}))
 surf.rotation.x=-pi/2;surf.renderOrder=2;surf.frustumCulled=false;g.add(surf)
 const pos=geo.attributes.position,top=Array.from({length:pos.count},(_,i)=>pos.getY(i)>0)
 return (frac,H,angle)=>{
  f.visible=surf.visible=frac>.001;if(!f.visible)return
  const slope=-Math.tan(angle),minY=.035
  let lo=-1-Math.abs(slope),hi=H+1+Math.abs(slope)
  for(let k=0;k<12;k++){
   const mid=(lo+hi)/2;let vol=0,area=0
   for(let n=-12;n<=12;n++){const u=n/12,r=Math.sqrt(1-u*u);area+=r;vol+=r*clamp((mid+u*.688*slope)/H)}
   if(vol/area>frac)hi=mid;else lo=mid
  }
  const level=x=>Math.max(minY,Math.min(H,lo+slope*x))
  for(let j=0;j<pos.count;j++)pos.setY(j,top[j]?level(pos.getX(j)):minY)
  pos.needsUpdate=true
  const p=surf.geometry.attributes.position
  for(let j=0;j<p.count;j++)p.setZ(j,level(p.getX(j)))
  p.needsUpdate=true;surf.geometry.computeVertexNormals()
 }
}
const stream=group()
cyl(stream,mat(0x36cbdf,{transparent:true,opacity:.76}),0,0,0,.079,1,.054)
cyl(stream,lit(0xcefff7),-.026,0,.057,.011,1)
const ripple=ring(scene,lit(0xd1fff8,{transparent:true,opacity:.82}),0,0,0,.5,.014)
const pearls=Array.from({length:11},()=>orb(scene,lit(0xcafaf6),0,0,0,.026,.04,.026))
// Solve for the incline at which the remaining volume reaches the low lip.
function pourAngle(ratio,height){
 let a=.02,b=1.549
 for(let step=0;step<10;step++){
  const mid=(a+b)*.5,k=.688*Math.tan(mid)/height
  let sum=0,area=0
  for(let j=-12;j<=12;j++){
   const x=j/12,w=Math.sqrt(1-x*x)
   sum+=w*clamp(1-k*(1-x));area+=w
  }
  if(sum>ratio*area)a=mid;else b=mid
 }
 return (a+b)*.5
}
// Each matching water level draws a butterfly to the corresponding flower.
const butterflies=paint.map((_,i)=>{
 const body=group(),wings=[]
 orb(body,0x482f24,0,0,0,.027,.12,.03)
 for(const d of [-1,1]){
  const wing=group(body)
  for(const [x,y,r] of [[.118,.075,.13],[.093,-.064,.084]]){
   orb(wing,0x422e28,d*x,y,0,r,.91*r,.019)
   orb(wing,[0xffb321,0x69d6ff,0xff978c][i],d*x*.92,y,.015,r*.81,r*.74,.016)
   orb(wing,0xfff1c0,d*x*1.53,y+.027,.031,.022,.022,.009)
  }
  line(body,0x422e28,[0,.1,0],[d*.05,.173,0],.007)
  wings.push(wing)
 }
 return {body,wings,arrival:0}
})
 host.background=scene.background;host.fog=scene.fog;
 let last=0,show=true;
 const anchor=i=>v((i-1)*2.28,.108,0);
 function subject(visible=true){show=visible;jars.forEach(g=>g.visible=visible)}
 function follow(time,{bearing=0,cap=[6,4,2],amount=[6,0,0],target=[2,2,2],selected=-1,move=null}={}){
  const dt=clamp(time-last,0,.08),w=camera.aspect,h=1,portrait=w<h;last=time;
  const H=i=>1.08+cap[i]*.185
   foreground.visible=portrait;breeze(time);const z=Math.max(7.58,8.1*h/w)+.88*Math.sin((move?.f||0)*pi)
 scene.fog.density=.37/z
 look(bearing+Math.sin(time*.34)*.16,1.18+z*.33,z,0,1.21+.41*Math.sin((move?.f||0)*pi),0,45)
 const f=move?.f||0,p=ease(f/.31)*ease((1-f)/.31),q=ease((f-.31)/.38)
 tide.value=time;stream.visible=ripple.visible=false;pearls.forEach(o=>o.visible=false)
 for(let i=0;i<3;i++){
  const g=jars[i],height=H(i),n=move?amount[i]+(move.to[i]-amount[i])*q:amount[i]
  for(let j=1;j<=10;j++){
   const tick=heights[i].children[j];tick.visible=j<cap[i];tick.position.y=j/cap[i]
  }
  heights[i].scale.y=height;g.getObjectByName('rim').position.y=height
  hit[i].position.y=height/2;hit[i].scale.y=height
  g.position.set((i-1)*2.28,.108+(i===selected?.23:0),0);g.rotation.z=0
  if(move?.a===i){
   const sign=Math.sign(move.b-i),tilt=sign*pourAngle(n/cap[i],height),mouth=v(sign*.71,height,0).applyAxisAngle(v(0,0,1),-tilt)
   const top=v((move.b-1)*2.28,H(move.b)+.93,.06)
   g.position.lerp(top.clone().sub(mouth),p);g.position.y+=1.14*Math.sin(p*pi)
   g.position.z+=1.31*Math.sin(p*pi)
   g.rotation.z=-tilt*p
   if(f>.31&&f<.69){
    const j=move.b,level=.12+H(j)*(amount[j]+(move.to[j]-amount[j])*q)/cap[j]
    const w=.38+.75*Math.sin(q*pi)
    stream.visible=ripple.visible=true
    stream.position.set(top.x,(top.y+level)/2,.06);stream.scale.set(w,top.y-level+.08,w)
    ripple.position.set(top.x,level+.02,.06);ripple.scale.setScalar(.22+(time*4)%1)
    pearls.forEach((o,k)=>{
     const t=(time*3.4+k*.618)%1,r=.46*t
     o.visible=true;o.position.set(top.x+r*Math.cos(k*2.4),level+.19*Math.sin(t*pi),.06+r*Math.sin(k*2.4))
    })
   }
  }
  marks[i].position.y=Math.max(.055,target[i]*height/cap[i])
  fluids[i](n/cap[i],height,g.rotation.z)
  highlight[i].visible=i===selected
  if(!show)highlight[i].visible=stream.visible=ripple.visible=false;
    blooms[i].scale.y+=((n===target[i]?2.46:.64)-blooms[i].scale.y)*Math.min(1,dt*5)
  const b=butterflies[i],phase=time*1.95+i*2.5
  b.arrival+=((n===target[i]&&!move?1:0)-b.arrival)*(1-Math.exp(-dt*3))
  const a=b.arrival
  b.body.visible=a>.015
  b.body.position.set((i-1)*2.28+.42+.46*Math.cos(phase)+(i-1)*3*(1-a),2.95+.16*Math.sin(phase*1.8)+1.5*(1-a),-.8+.43*Math.cos(phase*1.5))
  b.body.rotation.set(-.37,.31*Math.sin(phase),.48*Math.sin(phase+.9))
  b.wings.forEach((wing,j)=>wing.rotation.y=(j?1:-1)*(.71+.58*Math.sin(time*17+i)))
  }
  if(!show)pearls.forEach(p=>p.visible=false);
 }
 follow(0);
 return {root:scene,follow,anchor,subject,blooms,jars,dispose(){
  host.background=background;host.fog=fog;camera.copy(saved);
  Object.assign(renderer.shadowMap,{enabled,type});
  scene.traverse(o=>{o.shadow?.dispose();if(o.isInstancedMesh)o.dispose()});release(scene);
 }};
}