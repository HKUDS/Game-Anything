import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// Metres, seeded architectural massing and individually modelled roof equipment.
export function movie(width,height){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(width,height,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.19;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,width/height,.3,2400),V=(...p)=>new T.Vector3(...p),C=(x,k=1)=>new T.Color(x).multiplyScalar(k),PI=Math.PI;
 let seed=41981;const R=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
 const skyColor=0x263c50;scene.background=new T.Color().setRGB(.061,.109,.17);scene.fog=new T.FogExp2(new T.Color().setRGB(.061,.109,.17),.0028);
 const clock={value:0};
 const noise=`float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(q),hh(q+vec2(1,0)),f.x),mix(hh(q+vec2(0,1)),hh(q+1.),f.x),f.y);}`;
 const skyMaterial=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 ray;void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 ray;${noise}
 void main(){vec3 d=normalize(ray);float h=smoothstep(0.,.62,d.y);vec3 col=mix(vec3(.061,.109,.17),vec3(.011,.029,.061),h);float a=ns(d.xz/(.06+abs(d.y))*vec2(.7,3.4))* .5+ns(d.xz/(.07+abs(d.y))*vec2(2.,8.1))*.24;col+=.006*a;float r=length(d-normalize(vec3(-1.,.32,-.71)));col+=vec3(.29,.11,.042)*(.32*exp(-r*3.));col=mix(col,vec3(.061,.109,.17),exp(-abs(d.y)*18.));gl_FragColor=vec4(col,1.);


 }`});
 const sky=new T.Mesh(new T.SphereGeometry(1800,40,20),skyMaterial);scene.add(sky);
 const envScene=new T.Scene();envScene.add(new T.Mesh(new T.SphereGeometry(100,32,16),skyMaterial));const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(envScene,.04,.1,300).texture;scene.environmentIntensity=.6;pm.dispose();
 scene.add(new T.HemisphereLight(0x8bb5dc,0x182522,.78));
 const sun=new T.DirectionalLight(0x9abddd,.72);sun.position.set(-210,340,180);sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);Object.assign(sun.shadow.camera,{left:-240,right:240,top:210,bottom:-210,near:5,far:900});sun.shadow.bias=-.0001;sun.shadow.normalBias=.2;sun.shadow.radius=3;sun.target.position.set(0,0,-20);scene.add(sun,sun.target);
 const concrete=new T.MeshStandardMaterial({color:0x4c5559,roughness:.86}),road=new T.MeshStandardMaterial({color:0x101b25,roughness:.9}),mark=new T.MeshStandardMaterial({color:0x949986,roughness:.7}),grass=new T.MeshStandardMaterial({color:0x22382e,roughness:1}),tree=new T.MeshStandardMaterial({color:0x20392d,roughness:1}),trunk=new T.MeshStandardMaterial({color:0x494138,roughness:1}),roofMat=new T.MeshStandardMaterial({color:0x4b5659,roughness:.81}),metal=new T.MeshStandardMaterial({color:0x929d9e,metalness:.57,roughness:.42});
 function facade(name,base,warm=false){
  return new T.ShaderMaterial({name,uniforms:{...T.UniformsLib.fog,base:{value:new T.Color(base)},clock},fog:true,
  vertexShader:`varying vec3 worldP,faceNormal;
  #include <fog_pars_vertex>
  void main(){vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  worldP=(modelMatrix*p).xyz;faceNormal=normal;
  vec4 mvPosition=viewMatrix*vec4(worldP,1.);gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
  }`,
  fragmentShader:`varying vec3 worldP,faceNormal;uniform vec3 base;uniform float clock;
  ${noise}
  #include <fog_pars_fragment>
  void main(){
   vec3 normal=normalize(faceNormal);
   vec2 p=abs(normal.x)>.5?worldP.zy:worldP.xy;
   vec2 grid=p/vec2(1.75,3.2),cell=floor(grid),st=fract(grid);
   float frame=max(1.-smoothstep(.025,.062,st.x),1.-smoothstep(.022,.055,st.y));
   float sill=1.-smoothstep(.12,.16,st.y);
   float room=hh(cell+floor(worldP.xz*.013));
   float building=hh(floor(vec2(p.x/13.,worldP.z*.06)));
   float neighborHeight=20.+hh(vec2(floor(p.x/11.),2.))*123.;
   float neighbor=1.-smoothstep(neighborHeight-3.,neighborHeight+2.,p.y);
   vec3 viewDir=normalize(cameraPosition-worldP);
   float fresnel=pow(1.-abs(dot(viewDir,normal)),3.);
   vec3 reflected=mix(vec3(.028,.062,.094),vec3(.14,.23,.32),smoothstep(5.,180.,p.y));
   reflected*=mix(.5,1.2,ns(vec2(p.x*.1,p.y*.009)));
   reflected=mix(reflected,vec3(.009,.024,.038),neighbor*.53);
   reflected+=vec3(.15,.085,.054)*pow(max(0.,normal.z*.6-normal.x*.4),2.)*smoothstep(.25,.7,ns(vec2(p.x*.027,p.y*.014)));
   float activeFloor=hh(vec2(cell.y,floor(p.x/18.)));float on=step(.67,room)*step(.18,activeFloor);
   float warmRoom=step(.31,hh(cell+73.));
   vec3 lamp=mix(vec3(.12,.31,.48),vec3(.72,.39,.14),warmRoom);
   float interior=1.-smoothstep(.23,.28,st.x)*smoothstep(.94,.9,st.x)*.13;
   float venetian=1.-.20*step(.66,room)*step(.58,fract(st.y*9.));
   vec3 col=mix(reflected*(.5+base*.7),lamp*venetian,on*.87);
   col=mix(col,vec3(.03,.045,.052)+base*.043,frame);
   col=mix(col,vec3(.019,.032,.041),sill*.64);
   if(abs(normal.y)>.5)col=vec3(.045,.057,.062);
   gl_FragColor=vec4(col,1.);
   #include <fog_fragment>
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 }
 const facades=[facade('Blue curtainwall',0x304b59),facade('Silver mullion',0x4d646d),facade('Warm stone',0x7b786c),facade('Deep glass',0x455f68),facade('Aluminium',0x36505c)];
 const batches=new Map(),geoms={box:new T.BoxGeometry(),round:new T.CylinderGeometry(1,1,1,32),sphere:new T.IcosahedronGeometry(1,1)},tmp=new T.Object3D();
 function put(g,p,s,m,col=0xffffff,ry=0){const key=g+m.id;if(!batches.has(key))batches.set(key,{g:geoms[g],m,a:[]});tmp.position.set(...p);tmp.scale.set(...s);tmp.rotation.set(0,ry,0);tmp.updateMatrix();batches.get(key).a.push([tmp.matrix.clone(),new T.Color(col)]);}
 const box=(x,y,z,w,h,d,m=concrete,c=0xffffff)=>put('box',[x,y,z],[w,h,d],m,c);
 function wire(a,b,r,mat){const p=V(...a),q=V(...b),mesh=new T.Mesh(new T.CylinderGeometry(r,r,p.distanceTo(q),8),mat);mesh.position.copy(p).add(q).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(V(0,1,0),q.sub(p).normalize());scene.add(mesh);}
 box(0,-.45,0,50000,.8,50000,concrete,0xb4ad97);
 // Distant low hills close the river valley behind the city.
 {
  const p=[],idx=[];
  const nx=130,nz=70;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
   const x=-1250+i*17,z=-330-j*16;
   const fade=Math.min(1,j/9)*Math.min(1,(nz-j)/11);
   const h=(55+42*Math.sin(x*.009+z*.004)+26*Math.sin(x*.021-z*.007)+11*Math.cos(x*.047))*fade;
   p.push(x,Math.max(1,h),z);
   if(i&&j){const k=j*(nx+1)+i;idx.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();const m=new T.MeshStandardMaterial({color:0x304c55,roughness:1});scene.add(new T.Mesh(g,m));
 }
 const riverX=z=>67+13*Math.sin(z*.007)+(z< -260?96*(1-Math.exp((z+260)/260)):0);
 const bank=(s)=>{const pos=[],idx=[];for(let j=0;j<=120;j++){const z=-600+j*10,x=riverX(z)+s*24;pos.push(x,.23,z,x+s*7,.23,z);if(j){const p=j*2;idx.push(p-2,p-1,p+1,p-2,p+1,p)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();const a=new T.Mesh(g,concrete);a.material.side=T.DoubleSide;scene.add(a);};bank(-1);bank(1);
 // Road network with intersections, zebra crossings, medians and lanes.
 for(let x=-330;x<=330;x+=36){if(x>36&&x<108)continue;box(x,.035,0,8,.045,700,road);box(x,.065,0,.24,.03,700,mark);for(let z=-345;z<345;z+=8){box(x-1.75,.08,z,.11,.012,3.1,mark);box(x+1.75,.08,z,.11,.012,3.1,mark)}}
 for(let z=-330;z<=330;z+=36){box(-135,.06,z,350,.045,8,road);box(240,.06,z,250,.045,8,road);for(let x=-325;x<345;x+=8){if(x>37&&x<102)continue;box(x,.09,z-1.75,3.1,.015,.11,mark);box(x,.09,z+1.75,3.1,.015,.11,mark)}}
 for(let x=-324;x<=324;x+=36)for(let z=-324;z<=324;z+=36){if(x>20&&x<109)continue;for(let k=-3;k<=3;k++){box(x+k*.52,.098,z-5.2,.28,.015,1.55,mark);box(x+5.2,.098,z+k*.52,1.55,.015,.28,mark)}}
 const trees=[];
 function plant(x,z,s=1){put('round',[x,1.55*s,z],[.11*s,3.1*s,.11*s],trunk);for(let j=0;j<3;j++)put('sphere',[x+R(-.7,.7)*s,(3.2+j*.37)*s,z+R(-.7,.7)*s],[R(.9,1.6)*s,R(1.1,1.9)*s,R(.9,1.5)*s],tree,C(0xffffff,R(.78,1.2)).getHex());}
 for(let j=0;j<124;j++){const z=-350+j*5.6;for(const s of [-1,1])plant(riverX(z)+s*29,z,.86)}
 const gridMetal=new T.MeshStandardMaterial({color:0x273e50,roughness:.52,metalness:.49});
 function building(x,z,w,d,h,index){
  const m=facades[index%facades.length],skin=C(0xffffff,R(.72,1.1)).getHex();
  // Each tower sits on an articulated podium at street scale.
  box(x,3,z,w+2.2,6,d+2.2,m,skin);box(x,6.1,z,w+2.7,.28,d+2.7,concrete);box(x,h/2+6,z,w,h,d,m,skin);
  box(x,h+6.1,z,w+.14,.26,d+.14,metal);
  const floors=Math.floor(h/3.25);
  for(let k=1;k<floors;k++){
   const yy=6+k*3.25;
   for(const side of [-1,1]){
    box(x,yy,z+side*(d/2+.025),w+.08,.13,.12,gridMetal);
    box(x+side*(w/2+.025),yy,z,.12,.13,d+.08,gridMetal);
   }
  }
  for(let j=1;j<Math.floor(w/2.1);j++)for(const side of [-1,1])box(x-w/2+j*2.1,h*.5+6,z+side*(d/2+.05),.075,h,.11,gridMetal);
  for(let j=1;j<Math.floor(d/2.1);j++)for(const side of [-1,1])box(x+side*(w/2+.05),h*.5+6,z-d/2+j*2.1,.11,h,.075,gridMetal);
  for(const sx of [-1,1])for(const sz of [-1,1])box(x+sx*w/2,h*.5+6,z+sz*d/2,.19,h+.2,.19,metal);
  if(index%5===0&&h>35){const h2=h*.22;box(x,h+6+h2/2,z,w*.72,h2,d*.72,m,skin);box(x,h+6+h2,z,w*.76,.3,d*.76,metal);h+=h2;}
  if(index%9===0&&h>50){for(let j=0;j<3;j++)box(x,6+h+j*1.2,z,w*(.73-.14*j),.5,d*(.73-.14*j),metal);put('round',[x,h+16,z],[.12,20,.12],metal)}
  const top=6+h;
  for(let k=0;k<Math.ceil(w/4);k++)for(let j=0;j<2;j++){
   const X=x-w*.33+k*3,Z=z+(j-.5)*d*.48;
   box(X,top+.52,Z,1.8,1,1.35,roofMat);
   put('round',[X,top+1.08,Z],[.45,.08,.45],metal);
   for(let l=0;l<4;l++)box(X-.7+l*.45,top+1.13,Z,.035,.02,1.1,roofMat);
  }
  if(index%7===0){box(x+1,top+1.2,z-2,2.8,2.3,3.3,concrete);box(x,top+3,z,1,.4,2,metal)}
  if(index%3===0){for(let j=0;j<6;j++)box(x-w*.32+j*w*.12,.3,z+d*.63,.7,.6,1.4,grass)}
 }
 let index=0;
 for(let gx=-9;gx<=9;gx++)for(let gz=-10;gz<=9;gz++){
  const x=gx*36+18,z=gz*36+18;
  if(Math.abs(x-riverX(z))<41)continue;
  const dist=Math.hypot((x+42)*.9,z+38),density=Math.exp(-dist*dist/17000);
  const h=8+R(7,20)+density*R(22,108);
  if(index%12===0){box(x,.1,z,26,.08,27,grass);for(let j=0;j<17;j++)plant(x+R(-11,11),z+R(-11,11),.7+R(0,.5));index++;continue;}
  if(h<30&&index%2){
   for(let j=0;j<2;j++)for(let k=0;k<2;k++)building(x+(j-.5)*14,z+(k-.5)*14,R(8,11),R(8,11),R(9,21),index++);
  }else building(x+R(-1,1),z+R(-1,1),R(15,23),R(16,23),h,index++);
 }
 // A distinct, faceted headquarters tower and its smaller companion.
 function landmark(x,z,h,w){
  const m=facades[1];
  for(let j=0;j<6;j++){const s=1-j*.075;box(x,12+j*h/6+h/12,z,w*s,h/6,w*.78*s,m);box(x,12+(j+1)*h/6,z,w*s+.17,.35,w*.78*s+.17,metal)}
  for(const sx of [-1,1])for(const sz of [-1,1])wire([x+sx*w*.49,6,z+sz*w*.38],[x+sx*w*.26,h+15,z+sz*w*.2],.25,metal);
  put('round',[x,h+27,z],[.24,27,.24],metal);box(x,3,z,w*1.4,6,w*1.1,m);
 }
 landmark(-40,-36,177,25);landmark(-12,-47,115,20);
 // Rounded twin office towers make the skyline legible across the river.
 for(const [xx,zz,hh,rr] of [[-82,-75,141,13],[-101,-60,118,11]]){
  put('round',[xx,hh*.5+6,zz],[rr,hh,rr],facades[3]);
  for(let j=1;j<hh/3.25;j++)put('round',[xx,6+j*3.25,zz],[rr+.06,.12,rr+.06],gridMetal);
  put('round',[xx,hh+6.5,zz],[rr+.2,1,rr+.2],metal);
  put('round',[xx,hh+10,zz],[rr*.63,6.5,rr*.63],metal);
 }
 // Elevated motorway curves through the riverside district.
 const roadCurve=new T.CatmullRomCurve3([V(-330,7.7,142),V(-170,7.7,121),V(-40,8.5,100),V(72,9.1,76),V(190,8.8,71),V(350,7.9,53)]);
 function ribbon(curve,w,mat,y=0){const pos=[],idx=[];for(let j=0;j<=240;j++){const t=j/240,p=curve.getPoint(t),dir=curve.getTangent(t),side=V(-dir.z,0,dir.x).normalize();for(const s of [-1,1]){const q=p.clone().addScaledVector(side,s*w/2);pos.push(q.x,q.y+y,q.z)}if(j){const k=j*2;idx.push(k-2,k-1,k+1,k-2,k+1,k)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();const a=new T.Mesh(g,mat);a.receiveShadow=true;scene.add(a);}
 ribbon(roadCurve,13,concrete,-.35);ribbon(roadCurve,12,road,0);
 for(let k=0;k<=20;k++){const p=roadCurve.getPoint(k/20);box(p.x,p.y/2,p.z,1.6,p.y,2.1,concrete)}
 for(const off of [-6,6]){const pts=[];for(let j=0;j<=120;j++){const p=roadCurve.getPoint(j/120),d=roadCurve.getTangent(j/120),s=V(-d.z,0,d.x).normalize();pts.push(p.addScaledVector(s,off).add(V(0,.64,0)))}scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),240,.15,6),metal))}
 for(let k=0;k<85;k++){
  const t=k/85,p=roadCurve.getPoint(t),d=roadCurve.getTangent(t),s=V(-d.z,0,d.x);
  for(const off of [-3,0,3]){const a=p.clone().addScaledVector(s,off),b=a.clone().addScaledVector(d,3.7);wire(a.toArray(),b.toArray(),.055,mark)}
 }
 const lampBulb=new T.MeshBasicMaterial({color:0xffcb91}),headlight=new T.MeshBasicMaterial({color:0xe6f1ff}),rearLight=new T.MeshBasicMaterial({color:0xe84128});
 for(let j=0;j<=24;j++){
  const p=roadCurve.getPoint(j/24),d=roadCurve.getTangent(j/24),side=V(-d.z,0,d.x);
  for(const off of [-6,6]){
   const a=p.clone().addScaledVector(side,off);
   wire(a.toArray(),[a.x,a.y+5.6,a.z],.075,metal);
   const bulb=new T.Mesh(new T.BoxGeometry(.66,.13,.34),lampBulb);bulb.position.copy(a).add(V(0,5.6,0));scene.add(bulb);
   if(j%6===0){const l=new T.PointLight(0xffba77,17,16,2);l.position.copy(a).add(V(0,4.8,0));scene.add(l)}
  }
 }
 for(let z=-315;z<=315;z+=18)for(const side of [-1,1]){
  const x=riverX(z)+side*27.8;
  put('round',[x,2.1,z],[.055,4.2,.055],metal);
  const glow=new T.Mesh(new T.SphereGeometry(.18,8,6),lampBulb);glow.position.set(x,4.3,z);scene.add(glow);
 }
 const traffic=[];
 const carGeo=new T.BoxGeometry(1.65,.9,3.9),carMats=[0xddd8c9,0x303a40,0x6d7d85,0x817a66,0x413a38].map(color=>new T.MeshStandardMaterial({color,roughness:.37,metalness:.28}));
 for(let j=0;j<66;j++){const g=new T.Group();g.add(new T.Mesh(carGeo,carMats[j%5]));const cabin=new T.Mesh(new T.BoxGeometry(1.46,.59,1.85),facades[3]);cabin.position.y=.69;g.add(cabin);
 for(const side of [-1,1]){
  const lamp=new T.Mesh(new T.BoxGeometry(.36,.21,.06),headlight);lamp.position.set(side*.52,.01,1.98);g.add(lamp);
  const rear=new T.Mesh(new T.BoxGeometry(.32,.16,.06),rearLight);rear.position.set(side*.52,.01,-1.98);g.add(rear);
 }
 scene.add(g);traffic.push({g,offset:R(),lane:(j%4-1.5)*2.5,direction:j%2?1:-1,speed:R(.002,.004)})}
 const reflection=new T.WebGLRenderTarget(Math.round(width*.72),Math.round(height*.72),{type:T.HalfFloatType}),mirror=camera.clone();
 const wp=[],wi=[];for(let j=0;j<=300;j++){const z=-1400+j*10,x=riverX(z);for(const s of [-1,1])wp.push(x+s*24,.08,z);if(j){const p=j*2;wi.push(p-2,p-1,p+1,p-2,p+1,p)}}const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute(wp,3));wg.setIndex(wi);wg.computeVertexNormals();
 const water=new T.Mesh(wg,new T.ShaderMaterial({side:T.DoubleSide,fog:true,uniforms:{...T.UniformsLib.fog,image:{value:reflection.texture},clock},vertexShader:'varying vec3 wp;varying vec4 clip;\n#include <fog_pars_vertex>\nvoid main(){wp=position;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=clip=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',fragmentShader:`${noise}uniform sampler2D image;uniform float clock;varying vec3 wp;varying vec4 clip;
 #include <fog_pars_fragment>
 void main(){vec2 uv=clip.xy/clip.w*.5+.5;float n=ns(wp.xz*vec2(.27,1.8)+clock*.13)+ns(wp.xz*vec2(.77,5.3)-clock*.21)*.3;vec3 col=texture2D(image,uv+vec2(.0012,.0022)*(n-.6)).rgb;float f=normalize(cameraPosition-wp).y;col=mix(col,vec3(.008,.023,.032),.25+.4*f);gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}));scene.add(water);
 for(const {g,m,a}of batches.values()){const mesh=new T.InstancedMesh(g,m,a.length);a.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)});mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)}batches.clear();
 const frameBuffer=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(width,height)});const post=new T.Scene(),postCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const grade=new T.ShaderMaterial({uniforms:{image:{value:frameBuffer.texture},depth:{value:frameBuffer.depthTexture},horizon:{value:.65},clock},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 st;uniform sampler2D image,depth;uniform float clock,horizon;${noise}
 void main(){vec3 col=texture2D(image,st).rgb;
 float dz=texture2D(depth,st).x,z=.3*2400./(2400.-dz*(2400.-.3));
 float haze=(1.-smoothstep(.10,.22,abs(st.y-horizon)))*smoothstep(500.,1100.,z);
 col=mix(col,vec3(.061,.109,.17),haze);
 col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,.96);col*=1.-.26*dot(st-.5,st-.5);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(hh(st*vec2(1991.,1229.)+clock)-.5)*.003;
 }`});post.add(new T.Mesh(new T.PlaneGeometry(2,2),grade));
 const aim=V();
 function frame(t,i,u){const p=u*u*(3-2*u),a=.15+.28*p;camera.position.set(211-32*p,129+3*p,219-49*p);aim.set(-27,83,-32-12*p);camera.lookAt(aim);camera.fov=57-2*p;camera.updateProjectionMatrix();clock.value=t;const direction=camera.getWorldDirection(V());direction.y=0;grade.uniforms.horizon.value=camera.position.clone().addScaledVector(direction,10000).project(camera).y*.5+.5;
  for(const {g,offset,lane,direction,speed}of traffic){const v=((offset+t*speed*direction)%1+1)%1,point=roadCurve.getPoint(v),dir=roadCurve.getTangent(v),side=V(-dir.z,0,dir.x);g.position.copy(point).addScaledVector(side,lane);g.position.y+=.65;g.rotation.y=Math.atan2(dir.x,dir.z)+(direction<0?PI:0)}
  mirror.position.copy(camera.position);mirror.position.y=.16-camera.position.y;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,.16-aim.y,aim.z);mirror.projectionMatrix.copy(camera.projectionMatrix);water.visible=false;renderer.setRenderTarget(reflection);renderer.render(scene,mirror);water.visible=true;renderer.setRenderTarget(frameBuffer);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,postCam);return renderer.domElement;
 }
 return {frame};
}
