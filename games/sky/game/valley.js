import {T,v,scene,group,mesh,box,cyl,orb,line,mat,lit,rng,world,batch,pi,tau,clamp,camera,glow} from './core.js'
const glsl=`
float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=noise(p)*w;p=mat2(1.64,1.25,-1.25,1.64)*p+7.2;w*=.51;}return a;}
`
const vert=`varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`
const end=`
#include <colorspace_fragment>
}`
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
export function valley(){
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
export function envelope(root){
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
