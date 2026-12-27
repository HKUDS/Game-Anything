export function create({THREE:T,scene:host,camera,renderer}){
 const scene=new T.Group(),saved=camera.clone(),background=host.background,fog=host.fog;
 host.add(scene);
 camera.near=.05;camera.far=360;
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const v=(...a)=>new T.Vector3(...a);
const pi=Math.PI;
const tau=pi*2;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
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
 const glsl=`
float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=noise(p)*w;p=mat2(1.64,1.25,-1.25,1.64)*p+7.2;w*=.51;}return a;}
`;
const vert=`varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
const end=`
#include <colorspace_fragment>
}`;
function n(x,z){
 const a=Math.floor(x),b=Math.floor(z),u=x-a,f=z-b,r=u*u*(3-2*u),s=f*f*(3-2*f)
 const hash=(a,b)=>{let n=Math.imul(a,73856093)^Math.imul(b,19349663);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}
 return (1-s)*((1-r)*hash(a,b)+r*hash(a+1,b))+s*((1-r)*hash(a,b+1)+r*hash(a+1,b+1))
}
function elevation(x,z){
 const width=Math.abs(x+Math.sin(z*.081)*2.2)
 let f=0
 for(let a=1;a<7;a++){const k=2**a;f+=(.58-Math.abs(.5-n(x*k/46,z*k/46)))*2/k}
 const d=Math.max(width-8,-z-73)
 const relief=Math.max(0,d)*(.27+f*.53)+Math.max(0,d-13)*Math.max(0,.23+Math.sin(x*.121+z*.08)*.36)+.54*(n(x,z)-.5)
 return -2.1+Math.min(relief,11+19*n(x*.038,z*.065)+4*n(x*.18,z*.21))*(.58+.42*clamp(Math.abs(x)/48))
}
function valley(){
 const sun=world(0xffdcaa,.0105,1.3,2.48)
 sun.position.set(-6,7,-9)
 const U={t:{value:0},dusk:{value:0},dir:{value:v(-.43,.27,-1).normalize()}}
 const shared=glsl+'uniform float t,dusk;uniform vec3 dir;varying vec3 P;\n'
 const sky=mesh(scene,new T.SphereGeometry(196,48,32),new T.ShaderMaterial({side:T.BackSide,uniforms:U,vertexShader:vert,fragmentShader:shared+`
 void main(){
  vec3 d=normalize(P-cameraPosition);float h=max(.0,d.y);
  float L=max(0.,dot(d,dir));
  vec3 horizon=mix(vec3(1.,.71,.4),vec3(.93,.27,.16),dusk);
  vec3 c=mix(horizon,mix(vec3(.036,.36,.68),vec3(.115,.102,.33),dusk),1.-exp(-h*5.));
  vec2 p=d.xz/(h+.11)*1.58+vec2(.016*t,0.);
  float a=fbm(p);float b=fbm(p*.73+a*.76+vec2(.021*t,.6));float f=smoothstep(.43,.73,b*.77+a*.38)*smoothstep(.01,.27,h);
  vec3 cloud=mix(mix(vec3(.53,.59,.67),vec3(.34,.19,.32),dusk),vec3(1.,.78,.49),smoothstep(.41,.61,a));
  c=mix(c,cloud,f*.94);c+=vec3(1.,.59,.21)*(pow(L,7.)*.26+pow(L,80.)*.64+pow(L,790.)*1.85);
  c+=vec3(1.,.92,.63)*smoothstep(.99939,.9996,L);
  gl_FragColor=vec4(c,1.);`+end}))
 const geo=new T.PlaneGeometry(202,140,370,310);geo.rotateX(-pi/2);geo.translate(0,0,-54)
 const pos=geo.attributes.position
 for(let i=0;i<pos.count;i++)pos.setY(i,elevation(pos.getX(i),pos.getZ(i)))
 geo.computeVertexNormals()
 const land=mesh(scene,geo,new T.ShaderMaterial({uniforms:U,vertexShader:vert.replace('varying vec3 P;','varying vec3 P,N;').replace('P=','N=normal;P='),fragmentShader:shared+`
 varying vec3 N;
 void main(){
  vec3 normal=normalize(N);float slope=normal.y;
  float f=fbm(P.xz*.67+P.y*.31);float v=fbm(P.xz*.1);
  float snow=smoothstep(17.,25.,P.y+8.*slope+f*9.-6.);
  vec3 rock=mix(vec3(.034,.054,.099),vec3(.35,.26,.23),f);
  vec3 hill=mix(vec3(.035,.156,.046),vec3(.67,.61,.105),v*v*1.42);
  vec3 c=mix(rock,hill,smoothstep(.42,.86,slope+f*.24)*(1.-smoothstep(8.,16.,P.y)));
  c=mix(c,vec3(.94,.88,.86),snow);
  float sun=max(0.,dot(normal,normalize(vec3(dir.x,.6,dir.z))))*1.24;
  c*=vec3(.35,.44,.59)*(1.-dusk*.6)+sun*mix(vec3(1.5,1.08,.61),vec3(1.45,.48,.22),dusk);
  float depth=distance(cameraPosition,P);
  float haze=1.-exp(-.004*depth*(1.+1.31*exp(-abs(P.y-6.)*.18)));
  vec3 fog=mix(vec3(.27,.49,.64),vec3(.32,.17,.31),dusk);
  fog+=vec3(.28,.14,.056)*pow(max(0.,dot(normalize(P-cameraPosition),dir)),8.);
  gl_FragColor=vec4(mix(c,fog,haze),1.);`+end}))
 const lake=mesh(scene,new T.PlaneGeometry(220,245),new T.ShaderMaterial({uniforms:U,vertexShader:vert,fragmentShader:shared+`
 void main(){vec2 p=P.xz;vec3 eye=normalize(P-cameraPosition);
 float a=noise(p*vec2(1.,6.)+t*.72),b=noise(p*vec2(2.,11.)-t*.46);
 float f=a*.54+b*.46;float L=max(0.,dot(normalize(eye.xz),normalize(dir.xz)));
 vec3 col=mix(vec3(.009,.26,.31),vec3(.026,.053,.13),dusk)*(.58+f*.75);
 col=mix(col,vec3(.27,.58,.71),pow(1.+eye.y,5.)*.62);
 col+=vec3(1.,.59,.22)*pow(L,63.)*(.17+3.*smoothstep(.54,.92,f));
 col+=smoothstep(.76,.91,f)*.38;
 gl_FragColor=vec4(col,1.);`+end}));lake.rotation.x=-pi/2
 const pines=group(),green=[0x123735,0x1b5047,0x425832,0x243e38]
 // Staggered, ragged boughs with lighter tips.
 const pineGeo=new T.BufferGeometry(),xyz=[],tints=[]
 for(let tier=0;tier<6;tier++){
  const y=.09+tier*.138,r=.24-tier*.029
  for(let i=0;i<14;i++){
   const tip=j=>{const a=j*tau/14+tier,rr=r*(j%2?.63:1)
    return [rr*Math.cos(a),y+(j%2?.062:.02*Math.sin(4*j+tier)),rr*Math.sin(a)]}
   xyz.push(...tip(i+1),...tip(i),0,y+.34-tier*.029,0)
   const k=.7+.105*tier
   tints.push(k,k,k,k,k,k,k+.34,k+.31,k+.16)
  }
 }
 pineGeo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 pineGeo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
 pineGeo.computeVertexNormals()
 const fir=green.map(c=>mat(c,{vertexColors:true,side:T.DoubleSide}))
 for(let j=0;j<8600;j++){
  const x=(j%2?1:-1)*(10+rng()*33),z=8-rng()*85,y=elevation(x,z)
  if(y<.13||y>12||n(x*.22,z*.22)<.26)continue
  const h=(.69+1.97*rng())*(1-y/20)
  mesh(pines,pineGeo,fir[j%4],x,y-.08*h,z,h,h,h).rotation.y=j*1.83
 }
 batch(pines)
 const trees=group(),crown=new T.IcosahedronGeometry(1,0)
 for(let i=0;i<1350;i++){
  const x=(i%2?1:-1)*(14+rng()*26),z=6-rng()*82,y=elevation(x,z)
  if(y<.12||y>8)continue
  const k=.5+.72*rng()
  const tint=[0xcf5f26,0xe29b31,0x7c9238,0xc3af48][i%4]
  for(let b=0;b<6;b++){
   const a=b*2.4+i
   const size=(b===5?.59:.48+.11*Math.cos(a))*k
   const d=b===5?0:.47*k
   mesh(trees,crown,tint,x+Math.cos(a)*d,y+k*(b===5?1.13:.58+.22*Math.sin(4*a)),z+Math.sin(a)*d,size,size*1.19,size).rotation.y=a
  }
 }
 batch(trees)
 const migrants=[]
 for(let i=0;i<13;i++){
  const o=group(),wings=[]
  for(let d of [-1,1]){
   const g=group(o);line(g,0x263643,[0,0,0],[d*.33,.12,0],.036);line(g,0x263643,[d*.33,.12,0],[d*.67,.05,.17],.023)
   wings.push(g)
  }
  migrants.push({o,wings})
 }
 return (t,leg)=>{
  sky.position.copy(camera.position);U.t.value=t
  const k=leg/4;U.dusk.value+=(k-U.dusk.value)*.03;const u=U.dusk.value
  U.dir.value.set(-.28+.64*u,.255-.08*u,-1).normalize()
  scene.fog.color.setRGB(.67,.71-u*.37,.69-u*.32)
  sun.color.setRGB(1,.84-u*.41,.64-u*.44)
  migrants.forEach(({o,wings},i)=>{
   o.position.set(((t*.99+i*.81)%42)-21,12+Math.sin(i*7)*.84,-31-i*.91)
   o.rotation.y=-1.36;wings.forEach((w,j)=>w.rotation.z=(j?1:-1)*Math.sin(5*t+i)*.42)
  })
 }
}
function envelope(root){
 const count=128,profile=[[-.1,.88],[.25,.9],[.65,1.11],[1.42,1.65],[2.46,2.45],[3.38,2.96],[4.42,3.16],[5.45,3.06],[6.25,2.74],[7,2.1],[7.56,1.16],[7.73,.08]]
 const path=new T.CatmullRomCurve3(profile.map(([y,r])=>v(r,y,0)))
 const p=[],uv=[],idx=[]
 for(let j=0;j<=48;j++){
  const f=j/48,b=path.getPoint(f)
  for(let i=0;i<=count;i++){
   const a=i*tau/count,r=b.x*(1+.037*Math.pow(Math.abs(Math.sin(a*8)),.65))
   p.push(r*Math.sin(a),b.y+2.22,r*Math.cos(a));uv.push(i/count,f)
   const k=j*(count+1)+i;if(i<count&&j<48)idx.push(k,k+1,k+count+1,k+1,k+count+2,k+count+1)
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals()
 const u={t:{value:0},color:{value:new T.Color()}}
 mesh(root,geo,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:`varying vec2 st;varying vec3 N;void main(){st=uv;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 varying vec2 st;varying vec3 N;uniform vec3 color;uniform float t;
 void main(){
  float x=st.x*16.,y=st.y;
  float alt=step(1.,mod(x,2.));float seam=abs(fract(x)-.5);
  float band=abs(y-.44);if(band<.032||y<.112||y>.87)alt=1.-alt;
  vec3 c=mix(color,vec3(1.,.78,.46),alt);
  if(abs(band-.048)<.006||abs(y-.12)<.009||abs(y-.85)<.009)c=vec3(.98,.53,.11);
  c*=.64+.32*max(0.,dot(normalize(N),normalize(vec3(-.86,.3,.52))))+.17*noise(st*vec2(670.,240.));
  c*=1.-.33*smoothstep(.42,.5,seam);c+=vec3(1.,.245,.03)*exp(-y*3.)*(.8+.24*sin(t*5.));
  gl_FragColor=vec4(c,1.);`+end}))
 for(const d of [-1,1])for(const z of [-1,1]){
  line(root,0x473320,[.67*d,2.28,.55*z],[1.45*d,.31,1.08*z],.035)
 }
 const flame=glow(root,0xff9922,0,2.04,0,4,.8)
 return (t,leg)=>{u.t.value=t;u.color.value.set([0xc42a12,0x116e6d,0x244a92,0x9b214d,0xcd4d13][leg]);flame.material.uniforms.power.value=.62+.26*Math.sin(t*5)}
}
 const weather=valley(),balloon=group(),hot=envelope(balloon),scarlet=0xd64e31,cream=0xfff6d0
const others=[[-14,11,-47],[13,14,-62],[12,8,-38]].map(([x,y,z],i)=>{
 const g=group(scene,x,y,z);g.scale.setScalar(.49+i*.08)
 box(g,0x905233,0,.1,0,2,1.5,1.5);return envelope(g)
})
const launchPad=group(scene,0,6.9,0)
for(let i=0;i<20;i++){
 const x=i*.52-5
 box(launchPad,[0x5d3526,0x7c4e35,0x925d41][i%3],x,0,3,.505,.2,8.5)
 for(const z of [-.84,1.8])cyl(launchPad,0x38312e,x,.105,z,.033,.02)
}
for(let side of [-1,1]){
 const post=side*3.4
 cyl(launchPad,0x814b34,post,.1,-1,.145,3.2)
 for(let i=0;i<6;i++)ring(launchPad,0xc8955d,post,1.18+i*.053,-1,.154,.032)
 for(let i=0;i<94;i++){
  const x=side*(2.46+rng()*2.6),z=-1.7+rng()*1.72,h=.12+rng()*1.3
  line(launchPad,0xa79b47,[x,-.2,z],[x+.1,h,z],.019)
  for(let j=0;j<5;j++)orb(launchPad,i%8?0xf6ce77:0xe7482b,x+.1+.063*Math.sin(j*3),h+j*.036,z,.032,.083,.033).rotation.z=.47*Math.sin(j*3)
  orb(launchPad,0x759a33,x+.16,h*.44,z,.05,h*.36,.06).rotation.z=.48
 }
}
batch(launchPad)
const basket=group(balloon)
const leather=0x6d3424,brass=0xe5a143
for(let d of [-1,1]){
 cyl(basket,0x563421,d*.38,2.05,0,.17,.28)
 for(let j=0;j<4;j++)ring(basket,brass,d*.38,1.95+j*.067,0,.178,.021)
}
cyl(basket,leather,0,2.21,0,.972,.18)
for(const side of [-1,1]){
 box(basket,0x754222,0,-.54,side*1.14,3.12,1.38,.098)
 box(basket,0x76411e,side*1.53,-.54,0,.11,1.38,2.29)
 line(basket,leather,[-1.56,.209,side*1.196],[1.56,.209,side*1.196],.125)
 line(basket,leather,[side*1.56,.209,-1.196],[side*1.56,.209,1.196],.125)
 for(let j=0;j<16;j++){
  const y=-1.19+j*.087,c=[0xc07b3b,0xd89753,0xac6634,0xcc8844][j%4]
  for(let n=-11;n<=11;n++){
   const z=side*(1.197+((n+j)&1)*.021)
   line(basket,c,[n*.134-.067,y,z],[n*.134+.067,y,z],.044)
  }
  line(basket,c,[side*1.608,y,-1.14],[side*1.608,y,1.14],.041)
 }
 for(let n=-8;n<=8;n++)line(basket,0x995525,[side*1.63,-1.22,n*.131],[side*1.63,.15,n*.131],.022)
 for(const d of [-1,1]){
  orb(basket,leather,side*1.56,.2,d*1.196,.131,.131,.131)
  box(basket,leather,side*1.39,-.52,d*1.26,.156,1.46,.075)
  for(let y of [-1.14,.013])orb(basket,brass,side*1.39,y,d*1.304,.038,.039,.019)
  for(let k=0;k<5;k++)ring(basket,brass,side*(1.437-k*.018),.344+.044*k,d*(1.07-k*.012),.048,.018)
 }
}
box(basket,leather,0,-1.23,0,3.31,.13,2.54)
batch(basket)
box(balloon,0xfffcde,0,-.52,1.27,1.22,.78,.06)
for(let j of [-1,1])line(balloon,0xc44925,[0,-.64,1.32],[j*.59,-.19,1.32],.038)
const pilot=group(balloon,0,.42,.08)
orb(pilot,0x106484,0,.03,.68,.43,.44,.32)
orb(pilot,0xec4b28,0,.33,.68,.38,.116,.36)
line(pilot,0xec4b28,[-.17,.33,.96],[-.28,.02,1.09],.084)
orb(pilot,0xffc289,0,.74,.68,.42,.44,.42)
orb(pilot,0x174660,0,1.02,.68,.49,.33,.51)
for(const d of [-1,1]){
 orb(pilot,0x361d1e,d*.14,.75,1.067,.042,.057,.054)
 orb(pilot,0xfff9da,d*.14-.01,.77,1.118,.014,.014,.009)
 line(pilot,0x9a4234,[d*.085,.602,1.076],[0,.57,1.075],.014)
 orb(pilot,0x432c20,d*.216,1.04,1.081,.186,.178,.11)
 orb(pilot,0x91c5c8,d*.216,1.04,1.146,.147,.139,.072)
 orb(pilot,0xffffff,d*.216-.052,1.1,1.206,.038,.024,.018)
 orb(pilot,0xef9075,d*.234,.65,1.01,.063,.027,.036)
 orb(pilot,0x173248,d*.415,.81,.67,.098,.194,.19)
 box(balloon,0x764731,d*1.46,-.47,1.26,.1,1.58,.09)
}
line(pilot,0x13334b,[-.08,1.05,1.13],[.08,1.05,1.13],.043)
const cap=group(pilot)
for(let i=-4;i<=4;i++)orb(cap,0x523023,i*.084,.927+.07*Math.cos(i),.974-Math.abs(i)*.021,.091,.078,.105)
for(let d of [-1,1]){
 orb(cap,0xa3612b,d*.469,.82,.67,.064,.151,.16)
 orb(cap,0xe5ac68,d*.519,.82,.67,.021,.082,.088)
 line(cap,0x9d552e,[d*.37,1,.84],[d*.47,.86,.59],.043)
}
batch(cap)
const collar=group(pilot)
for(let i=0;i<8;i++)orb(collar,0xffbc55,-.275+i*.078,.32,1.009-Math.abs(3.5-i)*.019,.016,.021,.017)
batch(collar)
orb(balloon,0xac3023,0,-.634,1.352,.118,.108,.044)
orb(balloon,brass,0,-.634,1.391,.049,.049,.01)
for(let d of [-1,1])line(balloon,0xd6a46b,[d*.59,-.868,1.314],[d*.22,-.51,1.314],.009)
line(pilot,0x127090,[-.32,.14,.65],[-.49,.072,1.15],.129)
orb(pilot,0xffc38b,-.49,.065,1.19,.151,.125,.149)
const arm=group(pilot,.34,.15,.68)
cyl(arm,0x127090,0,.29,.05,.12,.58);orb(arm,0xffc38b,0,.64,.05,.14,.15,.15)
const paper=group(scene)
function fold(a,b,d,col){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...d],3));geo.computeVertexNormals()
 mesh(paper,geo,mat(col,{side:T.DoubleSide}))
}
for(const f of [-1,1]){
 const nose=[0,.04,-1.22],tip=[f*.93,.17,.77],tail=[f*.09,0,.44]
 fold(nose,tip,tail,f===1?0xfffbea:0xffefca)
 fold(nose,tail,[0,-.38,.69],0xca8c63)
 fold([.34*f,.093,-.45],[.68*f,.15,.35],[.46*f,.133,.07],0xe74730)
}
 // An articulated windsock bends towards the downwind side of the launch point.
const sock=group(scene)
cyl(sock,0x85503a,0,1.04,0,.042,2.1)
orb(sock,0xf6b64c,0,2.12,0,.083,.083,.083)
let joint=group(sock,0,2.063,0)
const fabric=[]
for(let k=0;k<7;k++){
 const segment=group(joint)
 const tube=cyl(segment,k%2?0xfff7df:0xe44925,.097,0,0,.19-k*.014,.206,.204-k*.014)
 tube.rotation.z=-pi/2
 fabric.push(segment)
 joint=group(segment,.194,0,0)
}
const wind=Array.from({length:10},(_,i)=>{
 const g=group(),c=lit(0xfff5c4,{transparent:true,opacity:.59})
 for(let j=0;j<8;j++){
  const y=j=>.05*Math.sin(j*.72+i)
  line(g,c,[j*.12,y(j),0],[(j+1)*.12,y(j+1),0],.014)
 }
 return batch(g)
})
 const feather=group(),gold=lit(0xffca38),ivory=lit(0xfff6ad)
line(feather,ivory,[0,-.64,0],[0,.59,0],.024)
for(let i=0;i<11;i++)for(const d of [-1,1]){
 const a=.18*Math.sin((i+1)*pi/12)
 line(feather,i%4?gold:ivory,[0,-.4+i*.084,0],[d*a,-.23+i*.084,0],.042)
}
feather.scale.setScalar(1.28)
glow(feather,0xff9e21,0,0,-.05,2.25,.46)
for(let i=0;i<4;i++){
 const star=group(feather,i%2?.35:-.33,.48-i*.29,.07)
 line(star,ivory,[-.069,0,0],[.069,0,0],.012)
 line(star,ivory,[0,-.11,0],[0,.11,0],.012)
}
 const origin=v(0,8.2,0)
 host.background=scene.background;host.fog=scene.fog;
 balloon.position.set(0,8,-23);
 feather.position.set(0,9.411303319999998,-13.34);
 function follow(time,px=origin.x,py=origin.y,pz=origin.z,options={}){
  const {dusk=0,wind:F=0,glide=0,pull=0,progress=clamp(-pz/23),pitch=2.1,drift=0,bank=drift}=options;
  const leg=Math.round(clamp(dusk,0,4)),portrait=camera.aspect<1;
  weather(time,leg);hot(time,leg);others.forEach((fn,i)=>fn(time,i+1))
  const p=v(px,py,pz),x=balloon.position.x,back=portrait?7.5:5.4;
   p.y=Math.max(.38,p.y)
 paper.position.copy(p)
 if(glide)paper.position.lerp(balloon.position.clone().add(v(0,.3,1)),glide)
 paper.scale.setScalar(1-glide*.87);paper.visible=glide<.95
  paper.visible=paper.visible&&options.paper!==false;
  paper.rotation.set(Math.atan2(pitch,10),-Math.atan2(drift,10),-.1*bank+.044*Math.sin(time*3),'YXZ')
  const u=progress,off=(1-u)*(1.54+.16*Math.sin(time*.43))+(portrait?.9:2.68)*Math.sin(u*pi)+glide*(portrait?.48:1.51)
 look(p.x*.84+off,p.y+1.25+1.1*u+pull-.42*glide,p.z+back+pull*10+glide*1.7, p.x*.8+(portrait?x*.15*(1-u):0),p.y+.7+u*.42+pull*3.7-.22*glide,p.z-6,portrait?58:51)
   pilot.rotation.z=.047*Math.sin(time*2.1)
 pilot.rotation.y=.14*Math.sin(time*1.63)
 arm.rotation.z=-.83+.48*Math.sin(time*(glide>0?12:3))
 balloon.rotation.z=.043*Math.sin(time*1.75)
   feather.rotation.z=-.53+.18*Math.sin(time*3)
   sock.visible=options.sock!==false
 sock.position.set((F<0?1:-1)*(portrait?1.23:2.82),7,-1.18+launchPad.position.z)
 sock.rotation.y=F<0?pi:0
 fabric.forEach((piece,i)=>{
   piece.rotation.z=i===0?(F?-.41/Math.abs(F):-1.41):.107*Math.sin(time*5.3-i*.77)
   piece.rotation.y=.066*Math.sin(time*3-i*.84)
 })
 wind.forEach((g,i)=>{
  g.visible=!!F&&options.sock!==false;g.position.set(((time*F*.21+i*.56)%1+1)%1*21-10,6+i%7*1.4,-4-i*.72+launchPad.position.z);g.rotation.y=F<0?pi:0
 })
 }
 let disposed=false;
 function dispose(){
  if(disposed)return;
  disposed=true;
  scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
  release(scene);host.background=background;host.fog=fog;camera.copy(saved);
 }
 follow(0);
 return {root:scene,follow,dispose,paper,balloon,launchPad,feather,origin,sock};
}