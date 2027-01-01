import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
// Each world unit is approximately 250 metres. No images or external geometry.
const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t;
const hash=(x,y)=>fract(Math.sin(x*127.1+y*311.7+43.9)*43758.5453123);
function noise(x,y){const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
function fb(x,y,n=6){let sum=0,a=.5;for(let i=0;i<n;i++){sum+=a*noise(x,y);const t=x;x=x*1.63-y*1.24;y=t*1.24+y*1.63;a*=.49}return sum;}
function ridge(x,y,n=6){let sum=0,a=.5,weight=1;for(let i=0;i<n;i++){let r=1-Math.abs(2*noise(x,y)-1);r=r*r;sum+=a*r*weight;weight=Math.min(1,2.4*r);const t=x;x=x*1.82-y*.87;y=t*.87+y*1.82;a*=.51}return sum;}
const peaks=[[-26,-28,3.6,17,7.5],[-17,-53,5.6,15,9],[6,-72,6.6,22,10],[29,-49,4.9,17,10],[36,-8,3.8,11,19],[-37,14,2.4,12,17]];
const smooth=(a,b,x)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};
function height(x,z){
 const wx=x+2.9*(fb(x*.21,z*.18)-.5),wz=z+2.1*(fb(x*.2+17,z*.17)-.5);
 let m=0;
 for(const [px,pz,h,sx,sz] of peaks){const d=Math.hypot((wx-px)/sx,(wz-pz)/sz);m=Math.max(m,h*Math.exp(-Math.pow(d,1.83)*1.1));}
 const r=ridge(wx*.21,wz*.19,6);m=m*(.79+r*.47)+r*.32;
 const rad=Math.hypot((wx+1.5)/23.5,(wz+10)/49.5);
 const c=smooth(.53,1.25,rad);
 let y=-.8+(1.99+m)*c;
 for(const [px,pz,sx,sz,h] of [[-8.4,-13.8,4.1,1.7,1.27],[7.9,-8.5,1.1,3.8,1.13],[-11.8,7,1.3,2.9,1.03]]){
  const d=Math.hypot((x-px)/sx,(z-pz)/sz);
  y=Math.max(y,-.8+(h+.8)*Math.exp(-d*d*1.23));
 }
 return y;
}
const glsl=`
float h2(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float ns(vec2 p){vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(q),h2(q+vec2(1,0)),f.x),mix(h2(q+vec2(0,1)),h2(q+1.),f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*ns(p);p=mat2(1.8,1.1,-1.1,1.8)*p+.71;a*=.49;}return v;}
`;
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene();scene.fog=new T.FogExp2(0x98aaa9,.008);const camera=new T.PerspectiveCamera(43,w/h,.045,175);
 const sun=new T.Vector3(-.65,.21,-.72).normalize();
 const clock={value:0};
 const extent=80,depth=126,minx=-40,minz=-100;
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
 float h(vec2 x){return texture2D(heightmap,(x-vec2(-40.,-100.))/vec2(80.,126.)).r;}
 void main(){
 vec3 view=normalize(eye-P);vec3 norm=normalize(N);
 vec2 q=P.xz;float coarse=fb(q*3.17),grain=fb(q*194.);
 float strata=ns(vec2(P.y*21.+1.6*fb(q*8.)+q.x*1.9,q.y*.3));
 vec2 rockGrad=vec2(ns(q*92.+vec2(.001,0))-ns(q*92.-vec2(.001,0)),ns(q*92.+vec2(0,.001))-ns(q*92.-vec2(0,.001)));
 norm=normalize(norm+vec3(rockGrad.x,0.,rockGrad.y)*.34);
 float fine1=fb(q*60.),fine2=fb(q*270.);
 float snowLine=norm.y+(.12*coarse-.05)+.033*grain;
 float snow=smoothstep(.62,.79,snowLine)*smoothstep(4.2,5.5,P.y);
 snow=max(snow,smoothstep(6.1,7.8,P.y)*smoothstep(.12,.67,norm.y));
 vec3 rock=mix(vec3(.035,.045,.053),vec3(.19,.18,.17),coarse*.71+grain*.29);
 rock*=.57+.7*grain+.17*strata;
 float ripples=sin(dot(q,vec2(1.2,1.7))*130.+coarse*39.);
 vec3 snowCol=mix(vec3(.67,.76,.83),vec3(1.,1.,1.),.59+.24*grain+.035*ripples);
 vec3 green=mix(vec3(.032,.051,.022),vec3(.114,.139,.065),coarse*.6+grain*.4);
 green*=.7+.5*fb(q*90.);
 float vegetation=(1.-smoothstep(2.4,4.5,P.y))*smoothstep(.28,.63,fb(q*.11+13.));
 rock=mix(rock,green,vegetation);
 vec3 albedo=mix(rock,snowCol,snow);
 albedo=mix(vec3(.079,.092,.07),albedo,smoothstep(.82,.86,P.y));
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
 vec3 bounce=vec3(.26,.28,.24)*(.8+.65*max(0.,norm.y));
 vec3 light=vec3(2.04,1.47,.91)*diffuse*shadow*cloud+bounce;
 float fresnel=pow(1.-max(0.,dot(norm,view)),5.);
 vec3 H=normalize(view+sun);
 float glint=pow(max(0.,dot(norm,H)),120.)*.24*shadow;
 vec3 col=albedo*light+vec3(.91,.76,.58)*glint*snow;
 col+=vec3(.05,.07,.095)*fresnel*snow;
 float dist=length(eye-P);float aerial=1.-exp(-dist*.0069);
 float valley=(1.-exp(-dist*.009))*exp(-max(0.,P.y-1.1)*1.4);
 vec3 mist=vec3(.37,.46,.51);
 col=mix(col,mist,clamp(aerial+valley*.13,0.,.81));
 col=col/(1.+col*.31);
 gl_FragColor=vec4(pow(col,vec3(.4545)),1.);
 }
 `});
 const mountain=new T.Mesh(geometry,terrain);mountain.frustumCulled=false;scene.add(mountain);
 const skyMat=new T.ShaderMaterial({depthWrite:false,side:T.BackSide,uniforms:{sun:{value:sun},clock},vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 uniform vec3 sun;uniform float clock;varying vec3 ray;
 void main(){vec3 d=normalize(ray);float y=max(0.,d.y);vec3 col=mix(vec3(.84,.79,.7),vec3(.27,.43,.58),pow(y,.57));float s=max(0.,dot(d,sun));col+=vec3(.38,.24,.12)*pow(s,14.);col+=vec3(1.,.87,.64)*pow(s,1800.);
 vec2 st=d.xz/(max(.04,d.y)+.19);float cloud=fb(st*vec2(2.,4.)+vec2(clock*.003,0.));float wisps=fb(st*vec2(1.,11.)+8.);float v=smoothstep(.58,.77,cloud)*smoothstep(.04,.2,d.y)*.72+smoothstep(.6,.82,wisps)*.17;
 col=mix(col,vec3(.96,.88,.75),v);gl_FragColor=vec4(col,1.);}`});
 scene.add(new T.Mesh(new T.SphereGeometry(130,48,24),skyMat));
 // Sunlit drifting valley clouds use layered procedural density, in world space.
 const cloudMaterials=[];
 for(let i=0;i<2;i++){
  const material=new T.ShaderMaterial({uniforms:{clock,k:{value:i}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`varying vec2 uvv;varying vec3 P;void main(){uvv=uv;P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`uniform float clock,k;varying vec2 uvv;varying vec3 P;void main(){vec2 uv=uvv;float rim=pow(1.-abs(uv.x*2.-1.),2.3)*pow(1.-abs(uv.y*2.-1.),1.9);float n=fb(vec2(P.x*.38+clock*.013,P.z*.46+P.y*.28)+k*3.17);float density=smoothstep(.28,.73,n)*rim*.11;gl_FragColor=vec4(vec3(.73,.8,.88),density);}`});
  const plane=new T.Mesh(new T.PlaneGeometry(78,16),material);plane.position.set(0,1.2+i*.23,-11.5-i*9.7);plane.rotation.x=-Math.PI/2+.12;plane.rotation.z=.06;scene.add(plane);cloudMaterials.push(material);
 }
 // A reflected physical lake, with a world-space wave field and shallow shoreline.
 const reflected=new T.WebGLRenderTarget(Math.round(w*.65),Math.round(h*.65),{samples:2});
 const mirror=new T.PerspectiveCamera(49,w/h,.045,175),mirrorClip={value:new T.Matrix4()};
 const lakeMaterial=new T.ShaderMaterial({uniforms:{clock,mirrorClip,reflection:{value:reflected.texture},heightmap:{value:tex},sun:{value:sun},eye:{value:camera.position}},
 vertexShader:`uniform mat4 mirrorClip;varying vec3 P;varying vec4 mirrorP;void main(){P=(modelMatrix*vec4(position,1.)).xyz;mirrorP=mirrorClip*vec4(P,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`uniform float clock;uniform sampler2D reflection,heightmap;uniform vec3 eye,sun;varying vec3 P;varying vec4 mirrorP;
 float wave(vec2 p){return ns(p*vec2(1.,3.)+clock*vec2(.08,.13))*.63+ns(p*vec2(3.,11.)-clock*.17)*.26+ns(p*vec2(19.,31.)+clock*.13)*.11;}
 void main(){
 vec2 p=P.xz;vec3 view=normalize(eye-P);
 float waveX=(wave(p+vec2(.015,0))-wave(p-vec2(.015,0)))*1.1;
 float waveZ=(wave(p+vec2(0,.015))-wave(p-vec2(0,.015)))*1.1;
 vec3 norm=normalize(vec3(waveX,1.,waveZ));
 vec2 uv=mirrorP.xy/mirrorP.w*.5+.5;
 uv+=vec2(waveX,waveZ)*.009;
 vec3 reflectedColor=texture2D(reflection,clamp(uv,vec2(.001),vec2(.999))).rgb;
 float depth=.82-texture2D(heightmap,(p-vec2(-40.,-100.))/vec2(80.,126.)).r;
 float shallow=exp(-max(0.,depth)*1.4);
 vec3 waterColor=mix(vec3(.013,.204,.245),vec3(.085,.55,.43),shallow*.7);
 float f=.025+.975*pow(1.-max(0.,dot(view,norm)),5.);
 vec3 color=mix(waterColor,reflectedColor,clamp(f*1.08,.08,.94));
 float glint=pow(max(0.,dot(normalize(sun+view),norm)),430.);
 color+=glint*vec3(.9,.75,.54)*.31;
 color+=pow(max(0.,wave(p*2.5)-.68),2.)*.29*shallow;
 gl_FragColor=vec4(color,1.);
 }`});
 const water=new T.Mesh(new T.PlaneGeometry(80,126),lakeMaterial);water.rotation.x=-Math.PI/2;water.position.set(0,.82,-37);scene.add(water);
 // Individual conifers give the shore a readable scale and textured silhouette.
 const treeG=new T.IcosahedronGeometry(1,1),treeM=new T.MeshBasicMaterial({color:0x657261});
 const trunkG=new T.CylinderGeometry(.018,.027,1,5),trunkM=new T.MeshLambertMaterial({color:0x43382a});
 function sample(x,z){const xx=Math.min(hm-2,Math.max(0,(x-minx)/extent*(hm-1))),zz=Math.min(hm-2,Math.max(0,(z-minz)/depth*(hm-1)));const i=Math.floor(xx),j=Math.floor(zz),u=xx-i,v=zz-j;return mix(mix(bytes[j*hm+i],bytes[j*hm+i+1],u),mix(bytes[(j+1)*hm+i],bytes[(j+1)*hm+i+1],u),v)}
 const trees=[],trunks=[];let seed=841;
 const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let k=0;k<230000;k++){
  const x=-36+72*R(),z=-60+80*R(),y=sample(x,z);
  if(y<.99||y>3.65||Math.abs(sample(x+.07,z)-y)+Math.abs(sample(x,z+.07)-y)>.21||R()<.19)continue;
  const h=.037+.07*R(),a=R()*6.28;
  trunks.push([x,y+h*.38,z,.016,h,.016,a]);
  for(let j=0;j<3;j++)trees.push([x,y+h*(.38+j*.19),z,h*(.24-j*.052),h*(.6-j*.13),h*(.24-j*.052),a]);
 }
 const obj=new T.Object3D();
 for(const [g,m,items] of [[treeG,treeM,trees],[trunkG,trunkM,trunks]]){
  const instances=new T.InstancedMesh(g,m,items.length);
  for(let j=0;j<items.length;j++){
   const [x,y,z,sx,sy,sz,a]=items[j];obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(0,a,0);obj.updateMatrix();instances.setMatrixAt(j,obj.matrix);instances.setColorAt(j,new T.Color(1,1,1).multiplyScalar(.69+.52*R()));
  }
  scene.add(instances);
 }
 const ambient=new T.HemisphereLight(0xc9e4ff,0x343621,2.5),direct=new T.DirectionalLight(0xffeed3,2.9);direct.position.copy(sun).multiplyScalar(40);scene.add(ambient,direct);
 return {frame(t,i,u){
  clock.value=t;
  const s=u*u*(3-2*u),p=u*.62+s*.38;
  camera.position.set(8.3-3.6*p,4.1+.8*p,21.8-5.6*p);
  camera.lookAt(-1.67+.45*p,1.98+.24*p,-31.8);
  camera.fov=52-1.5*s;camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const target=new T.Vector3(-1.67+.45*p,1.98+.24*p,-31.8);
  mirror.position.copy(camera.position);mirror.position.y=1.64-camera.position.y;
  target.y=1.64-target.y;mirror.lookAt(target);mirror.fov=camera.fov;mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
  mirrorClip.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  water.visible=false;renderer.setRenderTarget(reflected);renderer.render(scene,mirror);water.visible=true;
  renderer.setRenderTarget(null);renderer.render(scene,camera);return renderer.domElement;
 },dispose(){geometry.dispose();terrain.dispose();tex.dispose();renderer.dispose()}};
}
