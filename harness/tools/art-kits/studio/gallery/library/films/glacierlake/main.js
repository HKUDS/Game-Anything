import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const M=Math,fract=x=>x-M.floor(x),mix=(a,b,t)=>a+(b-a)*t;
const hash=(x,z)=>fract(M.sin(x*127.1+z*311.7+74.17)*43758.5453123);
function noise(x,z){const i=M.floor(x),j=M.floor(z);let a=x-i,b=z-j;a*=a*(3-2*a);b*=b*(3-2*b);return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)}
function fb(x,z,n=7){let v=0,a=.5;for(let i=0;i<n;i++){v+=a*noise(x,z);let t=x;x=x*1.9+z*.7;z=z*1.9-t*.7;a*=.5}return v}
function raw(x,z){
 x+=7*(fb(x*.035+4,z*.035)-.5);z+=4*(fb(x*.04,z*.04+18)-.5);
 let v=0,a=1,weight=1,qx=x*.1,qz=z*.082;
 for(let i=0;i<7;i++){const r=1-M.abs(2*noise(qx,qz)-1);v+=a*r*r*weight;weight=M.min(1,r*2.1);const t=qx;qx=qx*1.79-qz*.91;qz=qz*1.79+t*.91;a*=.49}
 const massif=2.9*M.exp(-(((z-33)/19)**2)-((x-1)/28)**2);
 return .3+v*(.42+massif*.44)+massif*(.71+v*.4)+.045*fb(x*4,z*4);
}
const glsl=`float hs(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float ns(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(a),hs(a+vec2(1,0)),f.x),mix(hs(a+vec2(0,1)),hs(a+1.),f.x),f.y);}float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*ns(p);p=mat2(1.8,1.1,-1.1,1.8)*p+3.17;a*=.5;}return v;}`;
export function terrainData(){
 const n=896,extent=70,depth=100,minx=-35,minz=-16,map=new Float32Array(n*n);
 for(let z=0;z<n;z++)for(let x=0;x<n;x++)map[z*n+x]=raw(minx+x*extent/(n-1),minz+z*depth/(n-1))*22;
 let seed=8237;const R=()=>((seed=M.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function sample(x,z){const ix=M.floor(x),iz=M.floor(z),u=x-ix,v=z-iz,k=iz*n+ix;const a=map[k],b=map[k+1],c=map[k+n],d=map[k+n+1];return [mix(mix(a,b,u),mix(c,d,u),v),(b-a)*(1-v)+(d-c)*v,(c-a)*(1-u)+(d-b)*u,k,u,v]}
 function put(k,u,v,amount){map[k]+=amount*(1-u)*(1-v);map[k+1]+=amount*u*(1-v);map[k+n]+=amount*(1-u)*v;map[k+n+1]+=amount*u*v;}
 for(let j=0;j<112000;j++){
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
 for(let pass=0;pass<3;pass++){const copy=map.slice();for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){const k=z*n+x;map[k]=copy[k]*.6+.1*(copy[k-1]+copy[k+1]+copy[k-n]+copy[k+n]);}}
 for(let i=0;i<map.length;i++)map[i]/=22;
 return {map,n,extent,depth,minx,minz};
}
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.91;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,w/h,.08,65000),mirror=new T.PerspectiveCamera(43,w/h,.08,65000);
 const sun=new T.Vector3(-.277,.138,.96).normalize(),clock={value:0};
 const {map,n,extent,depth,minx,minz}=terrainData();
 const geometry=new T.PlaneGeometry(extent,depth,n-1,n-1);geometry.rotateX(-M.PI/2);geometry.translate(0,0,minz+depth/2);
 const pos=geometry.attributes.position;
 for(let i=0;i<pos.count;i++){const z=pos.getZ(i),x=pos.getX(i),t=M.min(1,M.max(0,(z+16+3*(fb(x*.09,7.1)-.5))/16)),e=t*t*(3-2*t),side=M.min(1,M.max(0,(35-M.abs(x))/5));pos.setY(i,(map[i]-.66)*e*side-(1-e)*.05);}geometry.scale(210,330,230);geometry.translate(0,0,5100);geometry.computeVertexNormals();
 const mountainMat=new T.ShaderMaterial({uniforms:{sun:{value:sun},eye:{value:camera.position}},vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`uniform vec3 sun,eye;varying vec3 P,N;void main(){vec3 norm=normalize(N);vec2 p=P.xz*.005;float n=fb(p*9.+P.y*.008);float snow=smoothstep(535.,930.,P.y)*smoothstep(.56,.81,norm.y+n*.26-.14);vec3 rock=mix(vec3(.025,.034,.031),vec3(.075,.102,.078),n);vec3 col=mix(rock,vec3(.7,.8,.88),snow)*(vec3(.23,.29,.34)+vec3(2.3,1.8,1.2)*max(0.,dot(sun,norm)));float dist=length(eye-P);float fog=1.-exp(-dist*.000081);fog=min(.91,fog+exp(-max(0.,P.y)*.005)*(1.-exp(-dist*.00005))*.27);col=mix(col,vec3(.214,.289,.337),fog);float vapor=fb(P.xz*.00078);col=mix(col,vec3(.68,.593,.424),smoothstep(.33,.82,vapor)*exp(-P.y*.009)*.68);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});scene.add(new T.Mesh(geometry,mountainMat));
 const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sun},clock},vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`varying vec3 ray;uniform vec3 sun;uniform float clock;void main(){vec3 d=normalize(ray);vec3 col=mix(vec3(.95,.632,.383),vec3(.042,.16,.326),pow(max(0.,d.y),.42));float a=max(0.,dot(d,sun));col+=vec3(9.,6.,3.2)*pow(a,16000.);col+=vec3(1.37,.514,.17)*pow(a,16.);vec2 q=d.xz/(max(.01,d.y)+.14);col=mix(col,vec3(.72,.72,.67),smoothstep(.59,.79,fb(q*vec2(1.,9.)+clock*.005))*.26);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});scene.add(new T.Mesh(new T.SphereGeometry(40000,48,24),sky));
 const reflection=new T.WebGLRenderTarget(M.round(w*.8),M.round(h*.8),{samples:2});
 const refraction=new T.WebGLRenderTarget(w,h,{samples:2,depthTexture:new T.DepthTexture(w,h)});
 const surfacePlane=new T.Plane(new T.Vector3(0,1,0),.001);
 const clip={value:new T.Matrix4()};
 const waterMaterial=new T.ShaderMaterial({uniforms:{clock,clip,refraction:{value:refraction.texture},floorDepth:{value:refraction.depthTexture},resolution:{value:new T.Vector2(w,h)},reflection:{value:reflection.texture},sun:{value:sun},eye:{value:camera.position}},vertexShader:`uniform mat4 clip;varying vec3 P;varying vec4 rc;void main(){P=(modelMatrix*vec4(position,1.)).xyz;rc=clip*vec4(P,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`uniform float clock;uniform sampler2D reflection,refraction,floorDepth;uniform vec2 resolution;uniform vec3 sun,eye;varying vec3 P;varying vec4 rc;
 float linearDepth(float d){return .08*65000./(65000.-d*(65000.-.08));}
 // Dispersive waves with two crossed wind directions and pixel-scale filtering.
 vec2 slope(vec2 p){
  float t=clock;
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  vec2 grad=vec2(0.);
  float warp=fb(.49*p+vec2(.071*t,.031*t));
  for(int k=0;k<29;k++){
   float j=float(k),freq=3.7*exp(.129*j);
   float angle=1.22+.74*sin(j*4.331)+.37*cos(j*.83);
   vec2 dir=vec2(cos(angle),sin(angle));
   float phase=freq*dot(dir,p)-sqrt(freq*9.81)*t+31.3*j+warp*(4.+.45*j);
   float cover=exp(-.125*freq*freq*footprint*footprint);
   grad+=dir*cos(phase)*cover*.011;
  }
  return grad;
 }
 void main(){vec3 view=normalize(eye-P);vec2 p=P.xz;
 float dist=length(eye-P);
 vec2 grad=slope(p);
 vec3 normal=normalize(vec3(grad.x,1.,grad.y));vec2 uv=rc.xy/rc.w*.5+.5+grad*vec2(.138,.31);vec3 reflectColor=texture2D(reflection,clamp(uv,vec2(.001),vec2(.999))).rgb*.3;
 vec2 spread=vec2(.0015,.0065)*(1.-max(0.,dot(view,normal)));
 for(int j=1;j<=3;j++){float k=float(j);float weight=j==1?.21:j==2?.105:.035;vec2 off=spread*k;reflectColor+=weight*(texture2D(reflection,clamp(uv+off,vec2(.001),vec2(.999))).rgb+texture2D(reflection,clamp(uv-off,vec2(.001),vec2(.999))).rgb);}

 float fresnel=.025+.975*pow(1.-max(0.,dot(view,normal)),5.);vec2 screen=gl_FragCoord.xy/resolution;
 float thick=max(0.,linearDepth(texture2D(floorDepth,screen).r)-linearDepth(gl_FragCoord.z));
 vec3 through=texture2D(refraction,clamp(screen+grad*.018,vec2(.001),vec2(.999))).rgb;
 vec3 transmission=exp(-thick*vec3(.31,.11,.069));
 vec3 water=mix(vec3(.009,.046,.065),through,transmission);
 vec3 col=mix(water,reflectColor,clamp(fresnel,.025,.99));vec3 halfV=normalize(sun+view);float nh=max(.001,dot(normal,halfV));float nv=max(.005,dot(normal,view));
 float rough=.118+.054*clamp(dist/70.,0.,1.);float a2=pow(rough,4.);float denom=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159265*denom*denom);
 float geometry=nv/(nv*(1.-rough*.5)+rough*.5);
 float footprint=max(length(dFdx(p)),length(dFdy(p)));float facet=mix(.035,pow(ns(p*43.+vec2(clock*.61,clock*.22)),7.),exp(-footprint*footprint*1400.));
 float spec=min(37.,D*geometry*.015)*(.058+facet*15.);
 col+=vec3(1.,.674,.297)*spec;
 float veil=(1.-exp(-dist*.0013))*.21;col=mix(col,vec3(.39,.405,.398),veil);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const water=new T.Mesh(new T.PlaneGeometry(60000,60000),waterMaterial);water.rotation.x=-M.PI/2;water.position.z=10000;scene.add(water);
 // A small flock crosses the lake. Each wing hinges at shoulder and wrist.
 const plumage=new T.MeshBasicMaterial({color:0x252a2b,side:T.DoubleSide});
 const flock=[[-5,0,0],[1,1.48,5],[6,.7,11],[3,-.58,17],[10,.44,24]].map(([x,y,z],k)=>{
  const bird=new T.Group();scene.add(bird);
  const body=new T.Mesh(new T.SphereGeometry(1,16,8),plumage);
  body.scale.set(.34,.087,.098);bird.add(body);
  const head=body.clone();head.scale.set(.15,.06,.059);head.position.set(-.36,.06,0);bird.add(head);
  const wings=[-1,1].map(sign=>{
   const wing=new T.Group();bird.add(wing);
   function panel(pts){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setIndex([0,1,2,0,2,3]);return new T.Mesh(g,plumage);
   }
   wing.add(panel([-.13,0,0,.21,0,0,.094,.014,.44*sign,-.167,.014,.44*sign]));
   const tip=panel([-.167,0,0,.094,0,0,.112,0,.534*sign,.013,0,.493*sign]);
   tip.position.set(0,.014,.44*sign);wing.add(tip);
   return [wing,tip,sign];
  });
  return t=>{
   const phase=t*(15.1+k*.13)+k*3.82;
   const flap=.18+.82*M.max(0,M.sin(t*1.15+k*.3));
   bird.position.set(55+x-9.4*t,5.66+y+.34*M.sin(t*1.9+k)-.048*M.cos(phase),103+z+.86*t);
   bird.rotation.y=.28+.22*M.sin(t*.44);
   bird.rotation.x=.15*M.sin(t*.81+k);
   for(const [wing,tip,s] of wings){
    wing.rotation.x=-s*(.24+.65*flap*M.sin(phase));
    tip.rotation.x=s*(.29+.48*flap*M.cos(phase-.55));
   }
  };
 });
 return {frame(t,i,u){clock.value=t;for(const move of flock)move(t);camera.position.set(.15+.36*u,1.42+.008*M.sin(u*M.PI),-2.9+.18*u);const target=new T.Vector3(-280+510*u,-540,9000);camera.lookAt(target);camera.updateMatrixWorld();mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;target.y=-target.y;mirror.lookAt(target);mirror.updateMatrixWorld();clip.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);water.visible=false;renderer.clippingPlanes=[surfacePlane];renderer.setRenderTarget(reflection);renderer.render(scene,mirror);renderer.clippingPlanes=[];
 renderer.setRenderTarget(refraction);renderer.render(scene,camera);water.visible=true;renderer.setRenderTarget(null);renderer.render(scene,camera);return renderer.domElement}};
}
