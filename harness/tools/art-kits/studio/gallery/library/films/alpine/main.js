import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const M=Math,fract=x=>x-M.floor(x),mix=(a,b,t)=>a+(b-a)*t;
const hash=(x,z)=>fract(M.sin(x*127.1+z*311.7+74.17)*43758.5453123);
function noise(x,z){const i=M.floor(x),j=M.floor(z);let a=x-i,b=z-j;a*=a*(3-2*a);b*=b*(3-2*b);return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)}
function fb(x,z,n=7){let v=0,a=.5;for(let i=0;i<n;i++){v+=a*noise(x,z);let t=x;x=x*1.9+z*.7;z=z*1.9-t*.7;a*=.5}return v}
// Exposed arêtes are moulded by warped, self-similar cuts.
function raw(x,z){
 const {exp,sin,abs,max,pow,min}=M;
 const ox=x,oz=z;
 x+=2.8*(fb(ox*.136+18,oz*.105)-.5);
 z+=2.9*(fb(ox*.093,oz*.119-4)-.5);
 let a=1,u=x*.206,v=z*.162,amp=1,ridge=0;
 for(let j=0;j<9;j++){
  const x0=1-abs(2*noise(u,v)-1);
  ridge+=x0*x0*amp*a;
  amp=min(1,x0*2.12);a*=.596;
  const t=u;u=u*1.79+v*1.118+9.57;v=v*1.79-t*1.118-3.65;
 }
 let field=-10;
 for(const [px,pz,y,dx,dz] of massifs){
  const X=x-px,Z=z-pz;
  const d=pow(pow(abs(X*dx),1.39)+pow(abs(Z*dz),1.39),1/1.39);
  field=max(field,y-d);
 }
 const floor=1.5+fb(x*.12+36,z*.09)*1.56;
 let h=max(field-1.08,floor);
 const gain=min(1,max(0,(h-1.56)*.24));
 const cut=pow(abs(2*fb(x*.74+1.1*ridge,z*.19)-1),.69);
 return h+(.18+.27*gain)*ridge*(1.61-.47*cut)+gain*.23*(fb(x*3,z*2)-.5);
}
const massifs=[
 [-2.8,26.2,11.32,1.04,.82],[-.66,23.75,8.3,.98,.64],[-7.82,29.35,9.91,.48,1.51],
 [6.33,22.5,7.98,.72,.86],[12,19.6,7.13,.42,1.34],[-12,18,7.42,.54,.78],
 [-10.3,16.7,6.3,.66,.49],[1.1,40,9.9,.26,.92],[14.2,42,11.47,.4,1.12],[-19,45,12.13,.65,.69],
 [-17,32,9.14,.58,1.16],[11,9.6,5.99,.45,1.1],[-10,5,5.1,.48,.77]];
const glsl=`float hs(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float ns(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(a),hs(a+vec2(1,0)),f.x),mix(hs(a+vec2(0,1)),hs(a+1.),f.x),f.y);}float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*ns(p);p=mat2(1.8,1.1,-1.1,1.8)*p+3.17;a*=.5;}return v;}`;
export function terrainData(){
 const n=1152,extent=44,depth=48,minx=-22,minz=0,map=new Float32Array(n*n);
 for(let z=0;z<n;z++)for(let x=0;x<n;x++)map[z*n+x]=raw(minx+x*extent/(n-1),minz+z*depth/(n-1))*22;
 let seed=8237;const R=()=>((seed=M.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function sample(x,z){const ix=M.floor(x),iz=M.floor(z),u=x-ix,v=z-iz,k=iz*n+ix;const a=map[k],b=map[k+1],c=map[k+n],d=map[k+n+1];return [mix(mix(a,b,u),mix(c,d,u),v),(b-a)*(1-v)+(d-c)*v,(c-a)*(1-u)+(d-b)*u,k,u,v]}
 function put(k,u,v,amount){map[k]+=amount*(1-u)*(1-v);map[k+1]+=amount*u*(1-v);map[k+n]+=amount*(1-u)*v;map[k+n+1]+=amount*u*v;}
 for(let j=0;j<141000;j++){
  let x=1+R()*(n-3),z=1+R()*(n-3),dx=0,dz=0,speed=1,water=1,sediment=0;
  for(let t=0;t<32;t++){
   const [old,gx,gz,k,u,v]=sample(x,z);dx=dx*.15-gx*.85;dz=dz*.15-gz*.85;const len=M.hypot(dx,dz);if(len<1e-6)break;dx/=len;dz/=len;
   x+=dx;z+=dz;if(x<1||x>=n-2||z<1||z>=n-2)break;
   const [next]=sample(x,z),delta=next-old,capacity=M.max(-delta*speed*water*4,.001);
   if(sediment>capacity||delta>0){const deposit=delta>0?M.min(delta,sediment):(sediment-capacity)*.28;sediment-=deposit;put(k,u,v,deposit)}
   else{const erode=M.min((capacity-sediment)*.095,-delta);sediment+=erode;put(k,u,v,-erode)}
   speed=M.sqrt(M.max(.01,speed*speed-delta*.8));water*=.982;
  }
 }
 for(let pass=0;pass<1;pass++){const copy=map.slice();for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){const k=z*n+x;map[k]=copy[k]*.6+.1*(copy[k-1]+copy[k+1]+copy[k-n]+copy[k+n]);}}
 for(let i=0;i<map.length;i++)map[i]/=22;
 return {map,n,extent,depth,minx,minz};
}
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(19,w/h,.05,220);
 const {map,n,extent,depth,minx,minz}=terrainData();
 const texture=new T.DataTexture(map,n,n,T.RedFormat,T.FloatType);texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 const g=new T.PlaneGeometry(extent,depth,n-1,n-1);g.rotateX(-M.PI/2);g.translate(0,0,minz+depth/2);
 const pos=g.attributes.position;
 // PlaneGeometry traverses z from the negative to the positive edge after this rotation.
 for(let i=0;i<pos.count;i++)pos.setY(i,map[i]);g.computeVertexNormals();
 const sun=new T.Vector3(-.97,.088,-.12).normalize(),clock={value:0};
 // Periodic density, sampled along the line of sight and toward the sun.
 const D=128,volume=new Uint8Array(D**3);
 let state=39828;
 for(let i=0;i<volume.length;i++)volume[i]=(state=Math.imul(state,1664525)+1013904223>>>0)>>>24;
 const vapor=new T.Data3DTexture(volume,D,D,D);
 vapor.format=T.RedFormat;vapor.wrapS=vapor.wrapT=vapor.wrapR=T.RepeatWrapping;
 vapor.minFilter=vapor.magFilter=T.LinearFilter;vapor.needsUpdate=true;
 const mat=new T.ShaderMaterial({uniforms:{vapor:{value:vapor},heightmap:{value:texture},sun:{value:sun},clock,eye:{value:camera.position}},vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`uniform sampler2D heightmap;uniform vec3 sun,eye;uniform float clock;varying vec3 P,N;float H(vec2 p){return texture2D(heightmap,(p-vec2(-22.,0.))/vec2(44.,48.)).r;}
 uniform highp sampler3D vapor;
 float density(vec3 p){
  p.x+=clock*.044;
  vec3 q=p*vec3(.004,.006,.004);
  float d=texture(vapor,q).r*.53+texture(vapor,q*2.21).r*.254+texture(vapor,q*4.56).r*.131+texture(vapor,q*9.27).r*.065+texture(vapor,q*21.8).r*.034;
  return smoothstep(.32,.76,d+(6.35-p.y)*.24);
 }
 void main(){vec3 norm=normalize(N),view=normalize(eye-P);vec2 p=P.xz;
 float n=fb(p*16.),fine=fb(p*320.);float strata=fb(vec2(P.y*48.+p.x*1.3,p.y*.3));
 float big=fb(P.xy*vec2(3.,1.)+p*.25);
 float crest=fb(vec2(p.x*20.+4.*big,P.y*3.+p.y*2.));
 float snow=smoothstep(.42,.693,norm.y+.36*n+.28*crest-.32)*smoothstep(1.9,3.62,P.y);
 snow=max(snow,smoothstep(7.3,10.,P.y)*smoothstep(.455,.65,norm.y+.22*(big-.5)));
 vec3 rock=mix(vec3(.027,.031,.038),vec3(.102,.109,.117),n*.55+fine*.45)*(.8+.25*strata);
 vec3 white=vec3(.82,.875,.92)*(.94+.07*fine);vec3 albedo=mix(rock,white,snow);
 float detail=mix(.017*fb(p*23.)+.013*strata+.026*crest,.003*fb(p*36.)+.005*crest,snow);vec3 dx=dFdx(P),dy=dFdy(P),r1=cross(dy,norm),r2=cross(norm,dx);float det=dot(dx,r1);norm=normalize(abs(det)*norm-sign(det)*(dFdx(detail)*r1+dFdy(detail)*r2));
 float shadow=1.;for(int j=1;j<=26;j++){float t=float(j)*.11+.013*float(j*j);vec3 q=P+sun*t;if(q.y<H(q.xz)-.015){shadow=.025;break;}}
 float diffuse=max(0.,dot(norm,sun));float cloud=.88+.12*fb(p*.12+clock*.006);
 vec3 light=vec3(4.1,1.53,.51)*diffuse*shadow*cloud+vec3(.036,.074,.148)*(.6+.7*norm.y);
 vec3 col=albedo*light;
 float fog=1.-exp(-length(eye-P)*.0031);vec3 mist=vec3(.24,.31,.48);col=mix(col,mist,fog*.63);
 vec3 dir=normalize(P-eye);
 float dist=length(P-eye),first=min(dist,max(0.,(eye.y-8.)/max(.0001,-dir.y))),stepLen=(dist-first)/80.;
 float tr=1.;vec3 scattered=vec3(0.);
 float jitter=.38+.24*hs(gl_FragCoord.xy);
 if(P.y<7.99)for(int k=0;k<80;k++){
  vec3 q=eye+dir*(first+(float(k)+jitter)*stepLen);
  if(q.y>8.)continue;
  float d=density(q);
  if(d<.003)continue;
  float direct=exp(-density(q+sun*.46)*1.8-density(q+sun*1.49)*1.9-density(q+sun*3.6)*1.65);
  float a=1.-exp(-d*stepLen*1.7);
  scattered+=tr*a*(vec3(.081,.114,.17)*(.74+.26*d)+vec3(.64,.32,.18)*direct);
  tr*=1.-a;
  if(tr<.008)break;
 }
 col=col*tr+scattered;
  gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});scene.add(new T.Mesh(g,mat));
 const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock,sun:{value:sun}},vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`varying vec3 ray;uniform float clock;uniform vec3 sun;void main(){vec3 d=normalize(ray);vec3 c=mix(vec3(.89,.53,.37),vec3(.029,.069,.158),smoothstep(-.04,.185,d.y));float alignment=max(0.,dot(d,sun));c+=vec3(.41,.22,.09)*pow(alignment,15.);vec2 q=d.xz/(max(.02,d.y)+.13);float n=fb(q*vec2(1.2,6.)+clock*.003);c=mix(c,vec3(.89,.64,.49),smoothstep(.45,.8,n)*.113);gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});scene.add(new T.Mesh(new T.SphereGeometry(160,40,24),sky));
 return {frame(t,i,u){clock.value=t;camera.position.set(6.91-6.2*u,8.54+.19*u,-2.21+2.91*u);camera.lookAt(-2.26-.84*u,8.15+.12*u,25.5);renderer.render(scene,camera);return renderer.domElement}};
}
