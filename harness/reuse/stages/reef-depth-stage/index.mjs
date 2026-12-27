export function create({THREE:T,scene:world,camera,renderer}){
 const scene=new T.Group(),saved=camera.clone();
 world.add(scene);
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
const lit=(color,opt={})=>new T.MeshBasicMaterial({color,...opt});
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const o=new T.Mesh(geo,color)
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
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
 const noise=`
float h(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.54+n(p*2.11)*.26+n(p*4.52)*.13+n(p*9.6)*.07;}
`;
function sea(clock){
 const water=new T.ShaderMaterial({uniforms:{t:clock},side:T.BackSide,
 vertexShader:`varying vec3 D;void main(){D=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:noise+`varying vec3 D;uniform float t;
 void main(){
  vec3 d=normalize(D);
  float depth=smoothstep(-.47,.38,d.y);
  vec3 c=mix(vec3(.003,.012,.06),vec3(.006,.33,.41),depth*depth);
  vec2 sun=vec2(.126,.341);
  float r=length((d.xy-sun)*vec2(.8,1.18));
  float u=(d.x-.155)/max(.21,.59-d.y);
  float k=fb(vec2(u*10.+.24*sin(t*.31),t*.11))+.13*n(vec2(71.*u,t*.38));
  float rays=pow(k,4.)*exp(-r*3.2);
  c+=vec3(.53,1.5,1.)*rays;
  c+=vec3(1.,1.18,.8)*exp(-r*8.)+vec3(.025,.33,.33)*exp(-r*3.3);
  if(d.y>.135){
   vec2 p=d.xz*3.6/max(.05,d.y);
   float a=fb(p*.72+fb(p+t*.17)*2.9-t*.13);
   float b=fb(p*1.48+a*2.6+t*.19);
   c+=vec3(.74,.91,.72)*(a+b-.86+2.*pow(b,6.))*smoothstep(.142,.47,d.y);
  }
  c*=1.-.49*smoothstep(.21,.72,length(d.xy));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`})
 mesh(scene,new T.SphereGeometry(94,36,20),water)
 const ridge=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{t:clock},
 vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
 fragmentShader:noise+`varying vec3 P,N;uniform float t;void main(){
  float dist=length(P-cameraPosition);
  float top=max(0.,dot(normalize(N),normalize(vec3(.2,1.,-.38))));
  float moss=fb((P.xz+P.y)*2.4)+.19*n(P.xy*43.);
  vec3 c=mix(vec3(.003,.011,.047),vec3(.003,.146,.14),top*moss);
  float a=smoothstep(-.47,.38,normalize(P-cameraPosition).y);vec3 haze=mix(vec3(.003,.012,.06),vec3(.006,.33,.41),a*a);c=mix(c,haze,smoothstep(9.,36.,dist));
  gl_FragColor=vec4(c,1.-smoothstep(14.,34.,dist-max(0.,cameraPosition.z-10.)));
  #include <colorspace_fragment>
 }`})
 const g=new T.PlaneGeometry(1,1,300,190),pos=g.attributes.position
 function bed(x,z){
  const d=Math.min(1,Math.max(0,(Math.abs(x+1.2*Math.sin(.6*z))-2+z*.16)/8))
  return -5.4+.19*Math.cos(x*.8+z)+d*d*(3.2+.34*Math.max(0,-z)+1.65*Math.sin(z*.79+x*.24)+.53*Math.sin(x*2.8-z*.84)+.18*Math.cos(x*6+z*5))
 }
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i)*74,z=-pos.getY(i)*46-17
  pos.setXYZ(i,x,bed(x,z),z)
 }
 g.computeVertexNormals();mesh(scene,g,ridge).renderOrder=-1
 const forest=new T.BufferGeometry(),verts=[],st=[],ix=[]
 for(let j=0;j<880;j++){
  const z=5-rng()*24,x=(rng()-.5)*40,y=bed(x,z)
  if(Math.abs(x)<4.9-z*.28)continue
  const l=.6+rng()**2*3.25,w=.026+rng()*.12
  for(let k=0;k<=18;k++){
   const f=k/18,a=verts.length/3
   for(const d of [-1,1]){
    verts.push(x+d*w*(1.-f*f)+.24*Math.sin(j+f*6)*f,y-.2+l*f,z+.23*Math.cos(6*f+j))
    st.push((d+1)*.5,f)
   }
   if(k)ix.push(a-2,a-1,a,a,a-1,a+1)
  }
 }
 forest.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 forest.setAttribute('uv',new T.Float32BufferAttribute(st,2));forest.setIndex(ix)
 mesh(scene,forest,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:clock},side:T.DoubleSide,
 vertexShader:`uniform float t;varying vec2 p;varying float z,opacity;void main(){
 vec3 b=position;b.x+=uv.y*uv.y*.44*sin(t*1.1+.36*b.x+b.z+uv.y*5.);
 p=uv;z=b.z;opacity=1.-smoothstep(13.,31.,length(b-cameraPosition)-max(0.,cameraPosition.z-10.));gl_Position=projectionMatrix*viewMatrix*vec4(b,1.);}`,
 fragmentShader:`varying vec2 p;varying float z,opacity;void main(){
 vec3 c=mix(vec3(.002,.006,.023),vec3(.009,.129,.122),p.y*(.66+.3*sin(z*14.)));
 c=mix(c,vec3(.006,.086,.144),smoothstep(1.,17.,-z));
 gl_FragColor=vec4(c,opacity*smoothstep(0.,.33,p.y));
 #include <colorspace_fragment>
 }`}))
 const motes=new T.BufferGeometry(),points=[]
 for(let i=0;i<2600;i++)points.push((rng()-.5)*40,(rng()-.5)*23,7-rng()*25)
 motes.setAttribute('position',new T.Float32BufferAttribute(points,3))
 scene.add(new T.Points(motes,new T.ShaderMaterial({uniforms:{t:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`uniform float t;varying float p;void main(){
 vec3 b=position;b.x+=sin(t*.35+b.y)*.4;b.y+=sin(t*.45+b.z)*.54;
 vec4 m=modelViewMatrix*vec4(b,1.);gl_Position=projectionMatrix*m;
 p=.12+.62*pow(.5+.5*cos(t*1.62+b.x*3.),4.);
 gl_PointSize=clamp((28.+89.*pow(.5+.5*sin(b.z*21.),12.))/-m.z,1.,25.);}`,
 fragmentShader:`varying float p;void main(){
 float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.68,.91,.72,p*(1.-smoothstep(.0,.48,r)));}`})))
 const loose=[]
 for(let j=0;j<3;j++){
  const flock=group(),skin=new T.MeshBasicMaterial({color:0x045672,transparent:true,opacity:.41,side:T.DoubleSide})
  const shape=new T.Shape()
  shape.moveTo(-.31,.12);shape.lineTo(-.19,.03);shape.quadraticCurveTo(.06,.154,.234,.0);shape.quadraticCurveTo(.06,-.12,-.19,-.02);shape.lineTo(-.31,-.1);shape.lineTo(-.28,0)
  const geo=new T.ExtrudeGeometry(shape,{depth:.021,bevelEnabled:false})
  for(let i=0;i<38;i++){
   const x=rng()*8,a=rng()*.7+.42
   mesh(flock,geo,skin,x,Math.sin(x*.58)+rng()*.97,rng()*2,a,a,a).rotation.z=.22*Math.cos(x*.58)
  }
  loose.push(flock)
 }
 return t=>loose.forEach((o,i)=>o.position.set((t*.74+10+i*17)%50-29,2.2+i*.58+.31*Math.cos(.54*t+i),-12-i*2))
}
 let time=0,particle=0,voice=0,w,h;
 const clock={value:0},underwater=sea(clock)
const lyre=group(),dials=[],wire=[],keys=[],flares=[],particles=[]
const palette=[0xff8f67,0xffd164,0x65f9c9,0x64d9ff,0xc99bff]
 function jewel(type,dye){
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{t:clock,mode:{value:type},dye:{value:new T.Color(dye)},amp:{value:0}},
 vertexShader:`varying vec3 N,V,W;varying vec2 st;
 void main(){W=(modelMatrix*vec4(position,1.)).xyz;vec4 m=modelViewMatrix*vec4(position,1.);V=-m.xyz;N=normalMatrix*normal;st=uv;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec3 N,V,W;varying vec2 st;uniform int mode;uniform vec3 dye;uniform float t,amp;
 void main(){
 vec3 n=normalize(N),v=normalize(V);if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float f=pow(1.-abs(dot(n,v)),2.5);
 float a=atan(r.x,r.z);
 float l=max(0.,dot(n,normalize(vec3(.26,.89,.38))));
 float pin=pow(max(0.,dot(n,normalize(vec3(-.39,.51,.77)))),78.);
 float soft=pow(max(0.,dot(n,normalize(vec3(-.34,.57,.78)))),9.);
 float etch=sin(71.*W.y+29.*W.x)*.014;
 float k=sin(a*3.1+r.y*6.);
 float shine=.32*pow(.5+.5*k,15.)+1.35*exp(-23.*abs(r.y-.52+.22*sin(a*4.)))+.48*exp(-22.*abs(r.y+.38));
 vec3 sky=vec3(.24,.78,1.)*pow(max(r.y,0.),2.);
 float wave=sin(W.x*4.+t*.67+sin(W.y*3.))+cos(4.*W.y-t*.43)+sin(W.x*2.-W.y*3.+t*.8);
 float ripple=exp(-5.*abs(wave))*.49;
 vec3 c;
 if(mode==0){
  c=mix(vec3(.119,.035,.007),vec3(.96,.52,.128),.2+.74*l+.13*k+etch);
  c+=vec3(1.,.79,.43)*(shine+soft*.59+f*.86+ripple)+pin+sky*.42;
 }else if(mode==1){
  float stripe=pow(.5+.5*cos(192.*st.y),3.);
  c=dye*(.14+.59*l+.39*stripe+.2*sin(W.y*9.+W.x*5.)+ripple);
  c+=sky*.35+vec3(.39,.91,.96)*(.27*shine+.68*f+.39*soft)+pin;
 }else{
  vec3 iris=.55+.45*cos(6.*n.y+2.8*n.x+vec3(0.,2.,4.)+sin(W.x+W.y+t*.36));
  c=dye*(.52+.38*l+.32*n.y+amp)+iris*.22+vec3(.7,.89,1.)*(.52*soft+f*.93+.18*shine)+pin*1.75;
  if(mode==3)c=dye*(.49+.85*abs(n.y)+amp*2.)+.35*iris*dye+.67*soft+pin+f*.7+vec3(.8,.97,1.)*exp(-26.*abs(n.y+.52-n.x*.2));
 }
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
}
const gold=jewel(0,0),teal=jewel(1,0x087583),aqua=jewel(1,0x35bfbb),ivory=jewel(2,0xffe4bf),blue=jewel(1,0x164777)
const sphereGeo=new T.SphereGeometry(1,28,20)
function bead(p,m,x,y,z,r,ry=r,rz=r){return mesh(p,sphereGeo,m,x,y,z,r,ry,rz)}
function grid(nx,ny,position){
 const g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)p.setXYZ(j*(nx+1)+i,...position(i/nx,j/ny))
 p.needsUpdate=true;g.computeVertexNormals();return g
}
const path=pts=>new T.CatmullRomCurve3(pts.map(a=>v(...a)))
function stem(p,m,pts,r,n=32){
 const c=path(pts)
 return mesh(p,new T.TubeGeometry(c,n,r,9,false),m)
}
function surround(p,m,x,y,z,r,width){
 return mesh(p,new T.TorusGeometry(r,width,10,64),m,x,y,z)
}
function blade(p,m,x,y,z,length,width,rot,bend){
 const o=group(p,x,y,z);o.rotation.z=rot
 const point=(u,b)=>[u*u*bend+Math.pow(Math.sin(u*pi),.71)*width*b,u*length,.13*Math.sin(u*pi)*(1.-Math.abs(b))+.069*Math.sin(u*pi)]
 mesh(o,grid(28,10,(u,w)=>point(u,w*2-1)),m)
 for(const d of [-1,1,0])stem(o,gold,Array.from({length:10},(_,i)=>point(i/9,d)),d?.016:.009,18)
}
const frame=group(lyre)
for(let d of [-1,1]){
 const pts=[[0,-2.23,.0],[1.15,-2.1,0],[2.1,-1.65,0],[2.65,-.92,0],[2.84,.04,0],[2.73,.96,0],[2.42,1.71,0],[2.43,2.17,0],[2.82,2.4,0],[3.07,2.16,0],[2.98,1.92,.02],[2.8,1.96,.035]].map(([x,y,z])=>[d*x,y,z])
 const arc=path(pts)
 function profile(t,k){
  const pos=arc.getPoint(t),dir=arc.getTangent(t)
  const r=.19+.14*Math.sin(t*pi*1.5+.56)+.106*Math.exp(-Math.pow((t-.66)/.1,2))
  const a=r*Math.cos(k)
  return [pos.x-d*dir.y*a,pos.y+d*dir.x*a,pos.z+.79*r*Math.sin(k)]
 }
 mesh(frame,grid(186,36,(u,b)=>profile(u,b*tau)),teal)
 for(const k of [.22,.63,2.48,2.94])stem(frame,gold,Array.from({length:82},(_,i)=>profile(i/81,k)),k<.3||k>2.9?.051:.019,160)
 for(let i=0;i<35;i++){
  const u=.082+.56*i/34
  const a=profile(u,pi/2)
  bead(frame,i%6===0?ivory:gold,...a,i%6===0?.067:.023)
 }
 bead(frame,ivory,2.82*d,2.085,.09,.131)
 surround(frame,gold,2.82*d,2.085,.06,.145,.024)
 for(let i=0;i<6;i++){
  const g=group(frame,d*(2.18+.34*Math.sin(i*.63)),-1.84+i*.276,-.17)
  g.scale.x=d
  blade(g,i%3===0?blue:i%3===1?aqua:teal,0,0,0,.82+i*.115,.186,-1.12+.131*i,.113)
 }
 for(let j=0;j<3;j++){
  const g=group(frame,d*(2.45+.024*j),1.35+.045*j,-.11)
  g.scale.x=d
  blade(g,j===0?blue:aqua,0,0,0,1.18-.16*j,.147,-1.13+j*.235,.018)
 }
 const curl=[]
 for(let k=0;k<=55;k++){
  const a=k/55*7,r=.42*(1-k/66)
  curl.push([d*(1.77+r*Math.sin(a)), -1.7-r*Math.cos(a),.28])
 }
 stem(frame,gold,curl,.031,68)
}
const archY=x=>1.59+.53*(x/2.46)**2+.065*Math.cos(2.35*x)
for(const [m,r,z,y] of [[gold,.133,0,0],[teal,.104,.058,0],[gold,.023,.137,.066],[gold,.023,.137,-.066]]){
 stem(frame,m,Array.from({length:37},(_,i)=>{const x=i/36*4.94-2.47;return [x,archY(x)+y,z]}),r,86)
}
const footY=x=>-1.74+.29*(x/2)**2
stem(frame,gold,[[-2.24,-1.46,.12],[-1.28,-1.65,.14],[0,-1.74,.14],[1.28,-1.65,.14],[2.24,-1.46,.12]],.073)
for(const d of [-1,1])for(let i=1;i<4;i++){
 const g=group(frame);g.scale.x=d
 blade(g,i===1?teal:aqua,.04,1.73,.034,.99-i*.127,.116,-i*.39,-.08)
}
bead(frame,ivory,0,1.946,.254,.176,.255,.14)
for(let i=-5;i<=5;i++){
 const a=i*.183,l=1.05-.023*Math.abs(i)
 const b=group(frame,0,-2.57,.25)
 b.rotation.z=-a
 mesh(b,grid(26,12,(u,z)=>{
  const x=(z-.5)*.208*u
  return [x,u*l+.052*Math.cos((z-.5)*pi)*u,.13*Math.sin(u*pi)+.04*Math.sin(z*pi)]
 }),i%2?ivory:aqua)
 stem(b,gold,[[0,0,0],[.047,l*.5,.128],[.104,l,0]],.014)
}
bead(frame,gold,0,-2.41,.43,.28,.217,.124)
bead(frame,ivory,0,-2.39,.537,.153)
for(let i=0;i<5;i++){
 const x=(i-2)*.887,top=archY(x),base=footY(x)
 for(const y of [top,base]){
  bead(frame,gold,x,y,.177,.119,.122,.125)
  bead(frame,blue,x,y,.268,.068,.072,.053)
  for(let j=0;j<4;j++)surround(frame,gold,x,y+Math.sign(-y)*(.12+j*.041),.19,.049,.017).rotation.x=pi/2
 }
 const strand=new T.CylinderGeometry(.015,.015,1,8,46)
 const obj=mesh(lyre,strand,lit(0xffedbb),x,(base+top)*.5,.19,1,top-base,1)
 const beadY=[.26,-.18,-.43,-.18,.26][i]
 const key=group(lyre,x,beadY,.212),gem=jewel(3,palette[i])
 const socket=surround(key,gold,0,0,0,.235,.035)
 bead(key,gem,0,0,.015,.217,.217,.184)
 for(let d of [-1,1])bead(key,gold,0,.282*d,0,.044,.086,.044)
 const aura=glow(key,palette[i],0,0,.25,1.47,.48)
 const ripple=surround(key,lit(0xffefc2,{transparent:true}),0,0,.08,.258,.009)
 keys.push({x,top,base,key,gem,aura,ripple,obj,amp:0,phase:0,origin:strand.attributes.position.array.slice()})
}
function render(dt){
 clock.value=time;underwater(time)
 const ratio=w/h,dist=Math.max(11.12,9.62/ratio)
 look(.37*Math.sin(time*.34),.24,dist,0,-.14,0,45)
 lyre.scale.y=1+clamp((1-ratio)*.81,0,.44);lyre.position.y=-.24+.042*Math.sin(time*1.44)
 lyre.rotation.set(-.05,.115*Math.sin(time*.58+.45),.017*Math.cos(time*.7))
 lyre.updateMatrixWorld(true)
}
 for(let k=0;k<48;k++)particles.push({o:bead(lyre,lit(0xffde90,{transparent:true}),0,0,0,.016),age:10})
 function pulse(i){
  if(!keys[i])return;
  voice=1;
   const s=keys[i]
 s.amp=1;s.phase=0
   for(let k=0;k<9;k++){
  const q=particles[particle++%particles.length]
  q.o.material.color.set(palette[i]).lerp(new T.Color(0xfffcd6),.54)
  q.x=s.x;q.y=s.key.position.y;q.v=(rng()-.5)*1.18;q.speed=.6+rng()*1.47;q.age=0
 }
}
 const pip=group(lyre,0,2.28,.48),eyes=[],arms=[]
const skin=new T.ShaderMaterial({
 vertexShader:'varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 n;void main(){
 vec3 N=normalize(n);float l=dot(N,normalize(vec3(-.35,.87,.36)));
 vec3 c=mix(vec3(.66,.034,.089),vec3(1.,.35,.11),smoothstep(-.69,.67,l));
 c+=vec3(1.,.62,.31)*pow(1.-max(N.z,0.),2.)+.31*pow(max(0.,l),10.);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
const ink=lit(0x311834),white=lit(0xfffeed),rose=lit(0xff877e)
bead(pip,skin,0,0,0,.583,.51,.445)
for(let d of [-1,1]){
 const fin=bead(pip,skin,d*.49,.235,-.08,.25,.125,.155)
 fin.rotation.z=d*.53
 const eye=group(pip,d*.232,-.032,.413)
 eyes.push(eye)
 bead(eye,ink,0,0,0,.066,.089,.041)
 bead(eye,white,-.018,.033,.038,.021)
 bead(eye,white,.022,-.026,.04,.009)
 bead(pip,rose,d*.348,-.133,.344,.074,.036,.029)
 for(let k=0;k<3;k++)bead(pip,lit(0xffcc8b),d*(.26+.061*k),.21-.04*k,.325-.025*k,.022)
}
const mouth=bead(pip,ink,0,-.131,.436,.06,.036,.019)
for(let i=0;i<8;i++){
 const a=i*pi/4+.39
 const arm=bead(pip,skin,.425*Math.sin(a),-.36,.32*Math.cos(a),.164,.122,.18)
 arms.push(arm)
}
const notes=[]
for(let d of [-1,1]){
 const o=group(pip,.91*d,.09,.04)
 bead(o,white,0,0,0,.093,.062,.03).rotation.z=.35
 stem(o,white,[[.072,0,0],[.072,.31,0],[.19,.23,0]],.022)
 notes.push(o)
}
 function follow(t,focus=2,cheer=false){
  const dt=Math.max(0,Math.min(.1,t-time));
  time=t;w=camera.aspect;h=1;
   render(dt)
 voice=Math.max(0,voice-dt*2.36)
   pip.scale.y=1/lyre.scale.y
 pip.position.y=2.22+(.085*Math.sin(time*2.45)+voice*.1+(cheer?.15*Math.abs(Math.sin(time*6)):0))/lyre.scale.y
 pip.rotation.z=.075*Math.sin(time*2)+(cheer?.11*Math.sin(time*9):0)
 eyes.forEach(o=>o.scale.y=.08+.92*clamp(15*Math.abs(Math.sin(time*.86))))
 mouth.scale.y=.021+.073*Math.sin(voice*pi)
 arms.forEach((o,i)=>o.position.y=-.368+.036*Math.sin(time*5+i))
 notes.forEach((o,i)=>{o.visible=voice>0||cheer;o.position.y=.1+.16*Math.sin(time*6+i);o.rotation.z=.21*Math.sin(time*3+i)})
   keys.forEach((s,i)=>{
  s.phase+=dt;s.amp=Math.max(0,s.amp-dt*1.46)
  const pulse=s.amp,dim=false,cue=focus===i;
    const shimmer=.5+.5*Math.sin(time*4)
  s.gem.uniforms.amp.value=dim?-.25:pulse
  s.aura.material.uniforms.power.value=.22+1.1*pulse+(cue?.34+.35*shimmer:0)
  const size=(dim?.74:1+.17*pulse+(cue?.09:0))*(1+.27*(lyre.scale.y-1))
  s.key.scale.set(size,size/lyre.scale.y,size)
  s.ripple.visible=pulse>0||cue;s.ripple.scale.setScalar(pulse?1+(1-pulse)*1.32:1.29+.16*shimmer)
  const bright=cue?.53+.45*shimmer:0,litUp=cue
  s.ripple.material.opacity=pulse||bright
  const pos=s.obj.geometry.attributes.position
  const dx=Math.sin(s.phase*49)*.085*pulse*pulse
  for(let k=0;k<pos.count;k++)pos.setX(k,s.origin[k*3]+dx*Math.cos(pos.getY(k)*pi))
  pos.needsUpdate=true
  s.key.position.x=s.x+dx
  s.obj.material.color.set(litUp?0xffffff:0xffedbb).lerp(new T.Color(palette[i]),pulse)
   })
 particles.forEach(p=>{
  p.age+=dt;p.o.visible=p.age<1
  if(p.o.visible){
   p.o.position.set(p.x+p.v*Math.sin(pi*p.age),p.y+p.age*p.speed,.4+.25*p.age)
   p.o.material.opacity=1-p.age;p.o.scale.setScalar(.026*(1-p.age))
  }
 })
}
 function locate(x,y){
 const ray=new T.Raycaster()
 ray.setFromCamera({x,y},camera)
 const r=ray.ray.applyMatrix4(lyre.matrixWorld.clone().invert())
 const p=r.at((.19-r.origin.z)/r.direction.z,v())
 const i=Math.round(p.x/.887)+2,s=keys[i]
 return s&&p.y<s.top+.12&&p.y>s.base-.12?i:-1
}
 function anchor(i){return (i===5?pip:keys[i]?.key??lyre).getWorldPosition(v())}
 function subject(harp=true,octopus=true){lyre.visible=harp;pip.visible=octopus}
 follow(0);
 return {root:scene,follow,anchor,locate,pulse,subject,dispose(){release(scene);camera.copy(saved)}};
}