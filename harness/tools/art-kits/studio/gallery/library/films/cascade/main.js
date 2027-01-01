import {ferns} from './ferns.js';
import {T,V,R,noise,shaderNoise,rockMaterial,rock,forest,setup,reflectiveWater} from './nature.js';
export function movie(w,h){
 const {scene,camera,renderer,sun,sky}=setup(w,h,240),stone=rockMaterial();
 scene.fog=new T.FogExp2(0x95afa2,.015);sun.intensity=2.6;sun.position.set(-19,28,-7);renderer.toneMappingExposure=1.02;
 const groundAt=(x,z)=>{
  const d=Math.max(0,Math.abs(x)-3.3-1.1*Math.sin(z*.18));
  return -.36+Math.min(9,d*.53)+Math.max(0,Math.min(11,(-z-16)*.62))+noise(x*.15,z*.17)*.23*Math.min(1,d);
 };
 const groundGeo=new T.PlaneGeometry(200,200,280,280);groundGeo.rotateX(-Math.PI/2);const pp=groundGeo.attributes.position;
 for(let i=0;i<pp.count;i++)pp.setY(i,groundAt(pp.getX(i),pp.getZ(i)));groundGeo.computeVertexNormals();
 const soil=new T.MeshStandardMaterial({color:0x3c3c27,roughness:1});
 soil.onBeforeCompile=s=>{s.vertexShader='varying vec3 pp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npp=position;');s.fragmentShader='varying vec3 pp;\n'+shaderNoise+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float n=f3(pp*3.);diffuseColor.rgb=mix(vec3(.025,.035,.014),vec3(.091,.076,.041),n)*(.62+.7*ns3(pp*61.));`)};
 const ground=new T.Mesh(groundGeo,soil);ground.receiveShadow=ground.castShadow=true;scene.add(ground);
 const animateFerns=ferns(scene,groundAt);
 const bed=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x252e22,roughness:1}));bed.rotation.x=-Math.PI/2;bed.position.y=-.68;bed.receiveShadow=true;scene.add(bed);
 const fractures=Array.from({length:70},()=>[R(0,10.3),R(0,15),R(-.64,.63),R(-.2,.2),R(-.16,.16)]);
 const wallZ=(u,y,side)=>{
  const x=u*10.3;let best=1e9,next=1e9,near,second;
  for(const cell of fractures){const d=(x-cell[0])**2+(y-cell[1])**2*.75;if(d<best){next=best;second=near;best=d;near=cell}else if(d<next){next=d;second=cell}}
  const face=c=>c[2]+(x-c[0])*c[3]+(y-c[1])*c[4];
  const blend=Math.max(0,.5-(next-best)*1.2);
  const deep=face(near)*(1-blend)+face(second||near)*blend;
  return -13.85+deep+noise(u*21,y*2.1,side*2.1)*.06+noise(u*63,y*9.4,side)*.02;
 };
 // The gorge is built from overlapping stratified granite faces, not flat walls.
 for(const side of [-1,1]){
  const vertices=[],indices=[],nX=100,nY=160;
  for(let j=0;j<=nY;j++)for(let k=0;k<=nX;k++){
   const u=k/nX,v=j/nY,y=v*14.8,x=side*(1.18+u*10.3+.13*Math.sin(v*31)+.07*Math.sin(v*81));
   const ridge=noise(u*5+side,y*.37,side*3.1),fine=noise(u*19,y*1.6,side);
   const z=wallZ(u,y,side);
   vertices.push(x,y,z);
   if(j&&k){const i=j*(nX+1)+k;if(side<0)indices.push(i,i-1,i-nX-2,i,i-nX-2,i-nX-1);else indices.push(i,i-nX-2,i-1,i,i-nX-1,i-nX-2);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices.flatMap((a,i)=>i%3===0?[a,indices[i+2],indices[i+1]]:[]));geo.computeVertexNormals();
  const mat=stone.clone();mat.side=T.DoubleSide;mat.onBeforeCompile=stone.onBeforeCompile;
  const wall=new T.Mesh(geo,mat);wall.castShadow=wall.receiveShadow=true;scene.add(wall);
 }
 for(let j=0;j<66;j++){
  const z=R(-12,22),x=R(-8,9),r=R(.19,1.25);
  if(Math.abs(x)<2&&z<10)continue;
  rock(scene,x,R(-.34,.16),z,r,R(.2,.86)*r,r*R(.8,1.3),stone);
 }
 function slab(x,y,z,w,h,d){
  const verts=[];const jitter=Array.from({length:8},()=>R(-.15,.15));
  for(let k=0;k<8;k++)verts.push((k&1?.5:-.5)*w+(k&2?.12:-.07)*w,(k&2?.5:-.5)*h+jitter[k]*h,(k&4?.5:-.5)*d+jitter[k]*d*.5);
  const faces=[0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3];
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(faces);geo.computeVertexNormals();
  const m=new T.Mesh(geo,stone);m.material.side=T.DoubleSide;m.position.set(x,y,z);m.rotation.set(R(-.2,.2),R(-.5,.5),R(-.1,.1));m.castShadow=m.receiveShadow=true;scene.add(m);
 }
 for(let j=0;j<195;j++){
  const sign=j%2?1:-1,z=R(-13.2,15),x=sign*R(1.7,6.5),y=groundAt(x,z),w=R(.25,1.63);
  slab(x,y+R(-.03,.15),z,w,R(.14,.42)*w,R(.5,1.1)*w);
 }
 // Smaller sediment and mossy stones establish physical scale near the lens.
 for(let j=0;j<66;j++){
  const side=j%2?1:-1,z=R(3,20),x=side*R(2.1,5.9),r=R(.04,.24);
  rock(scene,x,R(-.08,.12),z,r,r*.64,r*.83,stone);
 }
 const trees=[];
 for(let j=0;j<57;j++){
  const a=R(0,6.28),r=R(12,35),x=Math.sin(a)*r,z=-30+Math.cos(a)*r*.28;
  if(Math.abs(x)<3.5)continue;
  trees.push([x,groundAt(x,z)-.25,z,R(11,19)]);
 }
 forest(scene,trees);
 const water=reflectiveWater(scene,renderer,w,h,150);
 water.water.material.fragmentShader=water.water.material.fragmentShader.replace('*.005;vec3 ref','*vec2(.063,.232);vec3 ref').replace('p*3.7-time*.13','p*vec2(1.8,9.2)-time*.76').replace('col+=rip*.007;',`col+=rip*.007;
  vec2 delta=p-vec2(.2,-8.3);float r=length(delta);
  float foam=exp(-r*r*.29)*(.26+.52*ns3(vec3(p*17.,time*.8)));
  foam+=.31*f3(vec3(delta*vec2(3.,11.)-normalize(delta)*time*2.,time))*exp(-r*.39);foam+=smoothstep(.92,.99,sin(r*21.-time*6.))*exp(-r*1.8)*.12;
  col=mix(col,vec3(.64,.69,.65),foam);
 `);
 // Ivy follows the physical cliff surface in hanging and climbing clusters.
 const leafShape=new T.Shape();leafShape.moveTo(0,-.5);leafShape.quadraticCurveTo(-.55,-.12,-.34,.29);leafShape.quadraticCurveTo(-.2,.72,0,.46);leafShape.quadraticCurveTo(.25,.62,.42,.22);leafShape.quadraticCurveTo(.52,-.16,0,-.5);
 const leaves=[],dummy=new T.Object3D();
 for(let j=0;j<150;j++){
  const side=j%2?1:-1,rootX=side*R(1.7,10.5),rootY=R(1,14),len=R(.4,2.6);
  for(let k=0;k<65;k++){
   const x=rootX+R(-.46,.46),y=rootY-R(0,len),u=(Math.abs(x)-1.18-.13*Math.sin(y/14.8*31)-.07*Math.sin(y/14.8*81))/10.3;
   if(y<.2||u<0||u>1)continue;
   const z=wallZ(u,y,side);
   leaves.push([x,y,z+.05,R(.05,.14),R(-.6,.6)]);
  }
 }
 const ivy=new T.InstancedMesh(new T.ShapeGeometry(leafShape,4),new T.MeshStandardMaterial({color:0xffffff,side:T.DoubleSide,roughness:.81}),leaves.length);
 leaves.forEach(([x,y,z,r,a],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(R(-.24,.24),R(-.3,.3),a);dummy.scale.set(r,r*R(.8,1.3),r);dummy.updateMatrix();ivy.setMatrixAt(i,dummy.matrix);const v=R(.6,1.4);ivy.setColorAt(i,new T.Color().setRGB(.024*v,.071*v,.012*v));});ivy.castShadow=ivy.receiveShadow=true;scene.add(ivy);
 const seconds={value:0};
 const darkBack=new T.Mesh(new T.PlaneGeometry(4,18),stone);darkBack.position.set(0,8,-18);darkBack.receiveShadow=true;scene.add(darkBack);
 for(let j=0;j<2;j++){
  const g=new T.PlaneGeometry(4.9+j*.27,12,90,160);g.translate(0,6,-13.3+j*.047);
  const a=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{seconds,phase:{value:j*.77}},vertexShader:`varying vec2 st;uniform float seconds,phase;void main(){
   st=uv;vec3 p=position;float v=1.-uv.y;
   float flight=sqrt(v+.02)-.14;
   p.x*=.51+.71*v;p.x+=.29*sin(phase*3.1)*flight+.17*sin(phase*6.9);
   p.z+=(5.15+.28*sin(phase*8.)+.63*sin(uv.x*29.))*flight;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
   fragmentShader:shaderNoise+`varying vec2 st;uniform float seconds,phase;
   void main(){
    float v=1.-st.y;
    float t=1.565*sqrt(v+.02)-seconds;
    float x=st.x;
    float eddy=f3(vec3(x*12.,t*6.,phase));
    x+=(eddy-.5)*(.08+.22*v);
    float flow=f3(vec3(x*17.,t*5.,phase));
    float vein=ns3(vec3(x*53.,phase,2.));
    float fine=ns3(vec3(x*177.,t*22.,phase));
    float density=smoothstep(.23,.68,flow*.67+vein*.33);
    float edge=1.-smoothstep(.13,.49,abs(x-.49)+.13*(.5-eddy));
    float alpha=edge*(.04+.51*density)*(.39+fine*.78)*(.62+eddy*.53);
    vec3 c=mix(vec3(.052,.074,.073),vec3(.92,.97,1.),.52*flow+.32*density+.08*fine);
    gl_FragColor=vec4(c,alpha);
   }`
  });scene.add(new T.Mesh(g,a));
 }
 // Fine stream bundles follow ballistic trajectories with a 12 m head.
 const flowPositions=[],flowUV=[],flowAttrs=[],flowIndices=[];
 for(let ribbon=0;ribbon<174;ribbon++){
  const x0=R(-1.22,1.22),vx=R(-.38,.38),z0=R(-13.46,-13.14),speed=R(2.95,3.45),thickness=R(.007,.035),phase=R(0,20);
  for(let j=0;j<=74;j++)for(let edge=0;edge<2;edge++){
   flowPositions.push(x0,12-j/74*12,z0);flowUV.push(edge,j/74);flowAttrs.push(vx,speed,thickness,phase);
   if(j&&edge){const i=ribbon*150+j*2+edge;flowIndices.push(i-3,i-2,i,i-3,i,i-1);}
  }
 }
 const streamsGeo=new T.BufferGeometry();streamsGeo.setAttribute('position',new T.Float32BufferAttribute(flowPositions,3));streamsGeo.setAttribute('uv',new T.Float32BufferAttribute(flowUV,2));streamsGeo.setAttribute('motion',new T.Float32BufferAttribute(flowAttrs,4));streamsGeo.setIndex(flowIndices);
 const streams=new T.Mesh(streamsGeo,new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{seconds},vertexShader:`attribute vec4 motion;varying vec2 st;varying float phase;varying float facing;uniform float seconds;void main(){
 st=uv;phase=motion.w;float age=sqrt((12.-position.y)/4.905);vec3 p=position;
 p.x+=motion.x*age+(uv.x-.5)*motion.z*(1.+age*.5)+sin(age*14.-seconds*3.1+phase)*(.003+.026*age);
 p.z+=motion.y*age+.035*sin(age*21.+phase-seconds*7.);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;facing=.4+.6*abs(sin(phase+age*8.-seconds*3.));
 }`,fragmentShader:shaderNoise+`varying vec2 st;varying float phase,facing;uniform float seconds;void main(){
 float age=1.565*sqrt(st.y);float path=f3(vec3(phase*3.,age*26.-seconds*26.,phase));
 float droplets=smoothstep(.19,.53,path);float edge=sin(st.x*3.14159);float a=.28*smoothstep(.4,.59,path)*edge*(.75-.3*st.y);
 vec3 col=mix(vec3(.11,.19,.17),vec3(.94,.98,.94),.44+.4*facing+.16*droplets);gl_FragColor=vec4(col,a);
 }`}));scene.add(streams);
 const dropPos=[],dropUv=[],dropK=[],dropIx=[];
 for(let j=0;j<12500;j++){
  const x=R(-1.22,1.22),z=R(-13.45,-13.1),vx=R(-.4,.4),vz=R(2.95,3.5),phase=R(0,1),size=R(.002,.012);
  for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){dropPos.push(x,z,phase);dropUv.push(u,v);dropK.push(vx,vz,size,R(.6,1.2));}
  const i=j*4;dropIx.push(i,i+1,i+3,i,i+3,i+2);
 }
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.Float32BufferAttribute(dropPos,3));dg.setAttribute('uv',new T.Float32BufferAttribute(dropUv,2));dg.setAttribute('motion',new T.Float32BufferAttribute(dropK,4));dg.setIndex(dropIx);
 const drops=new T.Mesh(dg,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{seconds},vertexShader:`attribute vec4 motion;varying vec2 st;varying float alpha;uniform float seconds;void main(){st=uv;float age=fract(position.z+seconds/1.565)*1.565;float vAge=max(0.,age-(uv.y-.5)*.019);vec3 p=vec3(position.x+motion.x*vAge+(uv.x-.5)*motion.z,12.-4.905*vAge*vAge,position.y+motion.y*vAge);p.x+=.018*sin(age*19.+seconds*3.+position.z*91.);alpha=(.21+.3*motion.w)*(1.-smoothstep(1.50,1.565,age));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:'varying vec2 st;varying float alpha;void main(){float a=sin(st.x*3.14159)*sin(st.y*3.14159)*alpha;gl_FragColor=vec4(.69,.84,.79,a);}'}));scene.add(drops);
 // A submerged ledge breaks the main impact into several distinct jets.
 slab(-.97,.045,-8.25,.54,.12,.48);slab(1.13,.02,-8.12,.48,.12,.4);
 const mistPlanes=[];
 for(let j=0;j<11;j++){
  const fog=new T.Mesh(new T.PlaneGeometry(3.6,1.8),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{seconds,phase:{value:j*1.7}},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:shaderNoise+`varying vec2 st;uniform float seconds,phase;void main(){vec2 p=(st-.5)*vec2(1.,1.5);float cloud=f3(vec3(st*4.-vec2(seconds*.11,seconds*.17),phase));float a=(1.-smoothstep(.14,.64,length(p)))*(.026+.052*cloud)*(.5+.5*sin(phase+seconds*.4));gl_FragColor=vec4(.75,.87,.8,a);}`}));
  fog.position.set(R(-1.5,1.5),R(.4,1.35),R(-8.1,-6.1));fog.userData.phase=j*1.7;scene.add(fog);mistPlanes.push(fog);
 }
 // Ballistic droplets spread from the impact and descend under gravity.
 const sprayGeo=new T.BufferGeometry(),count=26000,positions=new Float32Array(count*3),phases=new Float32Array(count);
 for(let j=0;j<count;j++){positions[j*3]=R(-1,1);positions[j*3+1]=R(.2,1.8);positions[j*3+2]=R(0,6.28);phases[j]=R(0,1);}
 sprayGeo.setAttribute('position',new T.BufferAttribute(positions,3));sprayGeo.setAttribute('phase',new T.BufferAttribute(phases,1));
 const spray=new T.Points(sprayGeo,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{seconds},vertexShader:'attribute float phase;uniform float seconds;varying float opacity;void main(){float t=fract(phase+seconds*1.12);vec3 p=vec3(position.x*1.26+cos(position.z)*t*position.y*2.1,max(.01,position.y*t*2.8-5.4*t*t),-8.3+sin(position.z)*t*position.y*1.3);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(43./(-mv.z),.6,5.);opacity=(1.-t)*.29;}',fragmentShader:'varying float opacity;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.88,.94,.9,opacity*(1.-smoothstep(.12,.5,r)));}'}));scene.add(spray);
 // Background water feeds over the irregular crest.
 for(let j=0;j<19;j++){
  const m=new T.Mesh(new T.CylinderGeometry(.007,.011,2,5),new T.MeshStandardMaterial({color:0x386025,roughness:.9}));
  m.position.set(R(-6,-3),R(.2,1.1),R(8,16));m.rotation.z=R(-.3,.3);scene.add(m);
 }
 const target=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h),samples:2});
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1),timer={value:0};
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{image:{value:target.texture},depth:{value:target.depthTexture},seconds:timer,resolution:{value:new T.Vector2(w,h)}},vertexShader:'varying vec2 uvp;void main(){uvp=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 uvp;uniform sampler2D image,depth;uniform vec2 resolution;uniform float seconds;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){vec2 uv=uvp;float dep=texture2D(depth,uv).r;float z=.1*240./(240.-dep*(240.-.1));float blur=clamp(108.*abs(1./max(z,.1)-1./14.)-.12,0.,7.);vec3 col=texture2D(image,uv).rgb;for(int j=0;j<22;j++){float a=float(j)*2.39996,r=sqrt((float(j)+.5)/22.)*blur;col+=texture2D(image,uv+vec2(cos(a),sin(a))*r/resolution).rgb;}col/=23.;col*=1.-.31*dot(uv-.5,uv-.5);col=pow(max(col,vec3(.0)),vec3(1.18,1.16,1.185))*1.12;col+=(hash(uv*resolution+fract(seconds)*31.)-.5)*.006;gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>}`})));
 renderer.shadowMap.needsUpdate=true;
 return {frame(t,i=0,u=t/12){
  camera.position.set(1.36-1.8*u,1.13+.13*u,5.75-1.95*u);camera.lookAt(-.62,1.51,-9.1);camera.fov=28-1.2*u;camera.updateProjectionMatrix();
  seconds.value=t;animateFerns(t);for(const m of mistPlanes){m.position.x+=0;m.rotation.y=(camera.position.x-m.position.x)*.025;m.position.y=.8+.26*Math.sin(t*.42+m.userData.phase);m.position.x=.9*Math.sin(t*.17+m.userData.phase);}water.draw(camera,sky,t,target);timer.value=t;renderer.setRenderTarget(null);renderer.render(post,lens);return renderer.domElement;
 }};
}
