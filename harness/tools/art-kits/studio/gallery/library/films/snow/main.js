import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
// Each world unit is approximately 250 metres. No images or external geometry.
const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t;
const hash=(x,y)=>fract(Math.sin(x*127.1+y*311.7+43.9)*43758.5453123);
function noise(x,y){const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
function fb(x,y,n=6){let sum=0,a=.5;for(let i=0;i<n;i++){sum+=a*noise(x,y);const t=x;x=x*1.63-y*1.24;y=t*1.24+y*1.63;a*=.49}return sum;}
function ridge(x,y,n=6){let sum=0,a=.5,weight=1;for(let i=0;i<n;i++){let r=1-Math.abs(2*noise(x,y)-1);r=r*r;sum+=a*r*weight;weight=Math.min(1,2.4*r);const t=x;x=x*1.82-y*.87;y=t*.87+y*1.82;a*=.51}return sum;}
const peaks=[[-11,-17,5.8,8.6,5.1],[8.2,-20.6,7.1,10.3,5.5],[-14,5.5,3.1,6.3,7.5],[11,4.1,2.54,5.3,6.5]];
function height(x,z){
 const wx=x+2.7*(fb(x*.17,z*.16)-.5),wz=z+2.1*(fb(x*.22+17,z*.195)-.5);
 let m=-.6;
 for(const [px,pz,h,sx,sz] of peaks){const d=Math.hypot((wx-px)/sx,(wz-pz)/sz);m=Math.max(m,h*Math.exp(-Math.pow(d,1.48)*1.17));}
 const crest=-7.9+1.35*Math.sin(wx*.33)+.58*Math.sin(wx*.91);
 const ridgeHeight=(6.32+.82*Math.sin(wx*.61)+.35*Math.cos(wx*1.49))*Math.exp(-Math.pow(Math.abs(wx)/14.1,4.));
 m=Math.max(m,ridgeHeight*Math.exp(-Math.pow(Math.abs((wz-crest)/4.8),1.48)*1.1));
 const r=ridge(wx*.64,wz*.59,7);
 const relief=.71*r+1.9*r*r;
 const valleys=.08*Math.abs(Math.sin(wx*.83+wz*.62+fb(wx*.8,wz*.8)*3));
 return .31+m*(.91+relief*.095)+relief*.12-valleys;
}
const glsl=`
float h2(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float ns(vec2 p){vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(q),h2(q+vec2(1,0)),f.x),mix(h2(q+vec2(0,1)),h2(q+1.),f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*ns(p);p=mat2(1.8,1.1,-1.1,1.8)*p+.71;a*=.49;}return v;}
`;
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,w/h,.045,175);
 const sun=new T.Vector3(-.67,.39,.61).normalize();
 const clock={value:0};
 const extent=42,depth=54,minx=-21,minz=-34;
 const n=640,nz=760;const data=new Float32Array((n+1)*(nz+1));
 const geometry=new T.PlaneGeometry(extent,depth,n,nz);geometry.rotateX(-Math.PI/2);geometry.translate(0,0,minz+depth/2);
 const positions=geometry.attributes.position;
 for(let i=0;i<positions.count;i++){const x=positions.getX(i),z=positions.getZ(i);const y=height(x,z);positions.setY(i,y);}
 geometry.computeVertexNormals();
 const hm=768,bytes=new Float32Array(hm*hm);
 for(let y=0;y<hm;y++)for(let x=0;x<hm;x++)bytes[y*hm+x]=height(minx+x/(hm-1)*extent,minz+y/(hm-1)*depth);
 const tex=new T.DataTexture(bytes,hm,hm,T.RedFormat,T.FloatType);tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 const uniforms={clock,heightmap:{value:tex},sun:{value:sun},eye:{value:camera.position},lowFog:{value:.045}};
 const terrain=new T.ShaderMaterial({uniforms,vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`
 uniform sampler2D heightmap;uniform vec3 sun,eye;uniform float clock,lowFog;varying vec3 P,N;
 float h(vec2 x){return texture2D(heightmap,(x-vec2(-21.,-34.))/vec2(42.,54.)).r;}
 void main(){
 vec3 view=normalize(eye-P);vec3 norm=normalize(N);
 vec2 q=P.xz;float coarse=fb(q*3.17),grain=fb(q*194.);
 float strata=ns(vec2(P.y*21.+1.6*fb(q*8.)+q.x*1.9,q.y*.3));
 vec2 rockGrad=vec2(ns(q*92.+vec2(.001,0))-ns(q*92.-vec2(.001,0)),ns(q*92.+vec2(0,.001))-ns(q*92.-vec2(0,.001)));
 norm=normalize(norm+vec3(rockGrad.x,0.,rockGrad.y)*.34);
 float fine1=fb(q*60.),fine2=fb(q*270.);
 float snowLine=norm.y+(.12*coarse-.05)+.033*grain;
 float snow=smoothstep(.62,.79,snowLine)*smoothstep(.6,2.8,P.y);
 snow=max(snow,smoothstep(6.1,7.8,P.y)*smoothstep(.12,.67,norm.y));
 vec3 rock=mix(vec3(.035,.045,.053),vec3(.19,.18,.17),coarse*.71+grain*.29);
 rock*=.57+.7*grain+.17*strata;
 float ripples=sin(dot(q,vec2(1.2,1.7))*130.+coarse*39.);
 vec3 snowCol=mix(vec3(.67,.76,.83),vec3(1.,1.,1.),.59+.24*grain+.035*ripples);
 vec3 albedo=mix(rock,snowCol,snow);
 float cuts=ns(vec2(P.y*43.+q.x*3.8+2.3*fb(q*9.),q.y*.4));
 albedo*=1.-.18*(1.-snow)*smoothstep(.59,.76,cuts);
 float surfaceDetail=mix(.012*fb(q*72.)+.032*fb(q*15.),.0018*fb(q*113.),snow);
 vec3 dx=dFdx(P),dy=dFdy(P),r1=cross(dy,norm),r2=cross(norm,dx);
 float det=dot(dx,r1);
 norm=normalize(abs(det)*norm-sign(det)*(dFdx(surfaceDetail)*r1+dFdy(surfaceDetail)*r2));
 float diffuse=max(0.,dot(norm,sun));float shadow=1.;
 for(int i=1;i<=20;i++){
 float s=float(i);float dt=.06*s+.018*s*s;
 vec3 p=P+sun*dt;
 if(p.y<h(p.xz)+.008){shadow=.12;break;}
 }
 float cloud=.73+.27*smoothstep(.3,.64,fb(q*.14+vec2(clock*.008,0.)));
 vec3 bounce=vec3(.076,.12,.19)*(.8+.65*max(0.,norm.y));
 vec3 light=vec3(1.85,1.49,1.095)*diffuse*shadow*cloud+bounce;
 float fresnel=pow(1.-max(0.,dot(norm,view)),5.);
 vec3 H=normalize(view+sun);
 float glint=pow(max(0.,dot(norm,H)),120.)*.24*shadow;
 vec3 col=albedo*light+vec3(.91,.76,.58)*glint*snow;
 col+=vec3(.05,.07,.095)*fresnel*snow;
 float dist=length(eye-P);float aerial=1.-exp(-dist*.0095);
 float valley=(1.-exp(-max(0.,3.2-P.y)*dist*.012));
 vec3 mist=vec3(.41,.55,.72);
 col=mix(col,mist,clamp(aerial+valley*.28,0.,.81));
 col=col/(1.+col*.31);
 gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
 }
 `});
 const mountain=new T.Mesh(geometry,terrain);mountain.frustumCulled=false;scene.add(mountain);
 const skyMat=new T.ShaderMaterial({depthWrite:false,side:T.BackSide,uniforms:{sun:{value:sun},clock},vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 uniform vec3 sun;uniform float clock;varying vec3 ray;
 void main(){vec3 d=normalize(ray);float y=max(0.,d.y);vec3 col=mix(vec3(.61,.73,.84),vec3(.17,.36,.59),pow(y,.57));float s=max(0.,dot(d,sun));col+=vec3(.38,.24,.12)*pow(s,14.);col+=vec3(1.,.87,.64)*pow(s,1800.);
 vec2 st=d.xz/(max(.04,d.y)+.19);float cloud=fb(st*vec2(2.,4.)+vec2(clock*.003,0.));float wisps=fb(st*vec2(1.,11.)+8.);float v=smoothstep(.58,.77,cloud)*smoothstep(.04,.2,d.y)*.72+smoothstep(.6,.82,wisps)*.17;
 col=mix(col,vec3(.92,.95,.99),v);gl_FragColor=vec4(col,1.);}`});
 scene.add(new T.Mesh(new T.SphereGeometry(130,48,24),skyMat));
 // Sunlit drifting valley clouds use layered procedural density, in world space.
 const cloudMaterials=[];
 for(let i=0;i<5;i++){
  const material=new T.ShaderMaterial({uniforms:{clock,k:{value:i}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`varying vec2 uvv;varying vec3 P;void main(){uvv=uv;P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`uniform float clock,k;varying vec2 uvv;varying vec3 P;void main(){vec2 uv=uvv;float rim=pow(1.-abs(uv.x*2.-1.),2.3)*pow(1.-abs(uv.y*2.-1.),1.9);float n=fb(vec2(P.x*.38+clock*.013,P.z*.46+P.y*.28)+k*3.17);float density=smoothstep(.28,.73,n)*rim*.13;gl_FragColor=vec4(vec3(.73,.8,.88),density);}`});
  const plane=new T.Mesh(new T.PlaneGeometry(37,8),material);plane.position.set(0,1.45+i*.19,-1.5-i*2.7);plane.rotation.x=-Math.PI/2+.12;plane.rotation.z=.06;scene.add(plane);cloudMaterials.push(material);
 }
 return {frame(t,i,u){
  clock.value=t;
  const s=u*u*(3-2*u),p=u*.62+s*.38;
  camera.position.set(5.5-2.9*p,3.95+.6*p,14.3-4.2*p);
  camera.lookAt(-.67+.3*p,3.98+.2*p,-8.2);
  camera.fov=43-1.1*s;camera.updateProjectionMatrix();
  renderer.render(scene,camera);return renderer.domElement;
 },dispose(){geometry.dispose();terrain.dispose();tex.dispose();renderer.dispose()}};
}
