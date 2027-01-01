import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// A continuous historic riverside block, modelled in metre scale for a close telephoto shot.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,w/h,.08,180),V=(...a)=>new T.Vector3(...a),C=(c,s=1)=>new T.Color(c).multiplyScalar(s),PI=Math.PI;
 let seed=3711;const R=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
 const clock={value:0};scene.background=new T.Color(0x667779);scene.fog=new T.FogExp2(0x667779,.018);
 const noise=`float hs(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}float ns(vec3 p){vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(q),hs(q+vec3(1,0,0)),f.x),mix(hs(q+vec3(0,1,0)),hs(q+vec3(1,1,0)),f.x),f.y),mix(mix(hs(q+vec3(0,0,1)),hs(q+vec3(1,0,1)),f.x),mix(hs(q+vec3(0,1,1)),hs(q+1.),f.x),f.y),f.z);}float fb(vec3 p){return .5*ns(p)+.27*ns(p*2.2)+.14*ns(p*5.2)+.06*ns(p*11.2)+.03*ns(p*28.);}`;
 function material(name,color,rough,kind){const m=new T.MeshStandardMaterial({name,color,roughness:rough});m.customProgramCacheKey=()=>name;m.onBeforeCompile=s=>{
 s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <project_vertex>',`vec4 p=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 #endif
 wp=(modelMatrix*p).xyz;
 #include <project_vertex>`);
 s.fragmentShader='varying vec3 wp;\n'+noise+'\n'+s.fragmentShader;
 s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float n=fb(wp*vec3(3.,1.,3.)),fine=ns(wp*320.);float grit=.0014*ns(wp*vec3(170.,170.,170.));
 ${kind==='wall'?`float mold=fb(wp*vec3(4.,1.7,4.));float foot=exp(-max(0.,wp.y-.6)*2.);float flake=smoothstep(.20,.26,fb(wp*22.));diffuseColor.rgb*=.57+.5*n+.17*fine;diffuseColor.rgb*=1.-.17*pow(ns(wp*vec3(18.,.28,18.)),4.);diffuseColor.rgb=mix(vec3(.15,.148,.12),diffuseColor.rgb,flake);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.053,.036),foot*(.4+.5*mold));grit+=.0008*flake;`:
 kind==='wood'?`float grain=fb(wp*vec3(64.,1.1,94.));diffuseColor.rgb*=.4+.95*grain;grit=.0026*grain;`:
 `diffuseColor.rgb*=.48+.75*n+.22*fine;diffuseColor.rgb*=.86+.14*ns(wp*vec3(29.,.6,71.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.058,.034),exp(-max(0.,wp.y)*3.)*.64);
 float stain=fb(wp*vec3(21.,6.,21.));
 diffuseColor.rgb*=.33+stain*1.29;
 float algae=smoothstep(.43,.68,fb(wp*vec3(7.,2.,7.))+.21*exp(-wp.y*4.));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044,.075,.012)*(.28+1.27*fine),algae*.84);
 grit+=.006*stain+.003*fb(wp*28.);`}
 `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),a=cross(sy,normal),b=cross(normal,sx);float det=dot(sx,a);normal=normalize(abs(det)*normal-sign(det)*(dFdx(grit)*a+dFdy(grit)*b));`);
 };return m}
 const plaster=material('Old limewash',0xc8c5b5,.98,'wall'),wood=material('Aged cedar',0x4a3021,.86,'wood'),roofMat=material('Curved clay tiles',0x323b3a,.9,'tile'),stone=material('Granite',0x898782,.52,'stone'),moss=material('Damp paving',0x556344,.4,'stone');
 const iron=new T.MeshStandardMaterial({color:0x33372f,roughness:.72,metalness:.24}),potMat=material('Earthenware',0x6c4b35,.91,'stone'),glass=new T.ShaderMaterial({uniforms:{clock},vertexShader:`varying vec2 st;varying float room;
 void main(){st=uv;vec4 p=vec4(position,1.);room=.4;
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;room=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.989,78.233,41.72)))*43758.54);
 #endif
 gl_Position=projectionMatrix*modelViewMatrix*p;}`,fragmentShader:`varying vec2 st;varying float room;uniform float clock;
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){
  float pleat=.87+.055*sin(st.x*94.)+.024*sin(st.x*227.);
  float shade=.68+.25*st.y+.08*sin(st.x*4.7+st.y*2.+room*11.);
  float fiber=h(floor(st*vec2(650.,1200.)));
  float drape=1.-smoothstep(.09+room*.1,.17+room*.13,min(st.x,1.-st.x));
  float shelf=1.-.18*(1.-smoothstep(.012,.025,abs(st.y-(.28+room*.2))));
  vec3 col=vec3(.27,.135,.043)*pleat*shade*(.97+.06*fiber)*(.63+room*.66);
  col*=mix(1.,.71,drape)*shelf;
  col*=1.-.09*step(.9,st.y);gl_FragColor=vec4(col,1.);
 }`});
 const sceneLight=new T.HemisphereLight(0x9fb8c4,0x576066,1.31);scene.add(sceneLight);
 const sun=new T.DirectionalLight(0xd4d9cd,.65);sun.position.set(-7,13,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:14,bottom:-14,near:1,far:50});sun.shadow.normalBias=.012;sun.shadow.bias=-.00015;scene.add(sun);
 const batch=new Map(),tmp=new T.Object3D(),geoms={box:new T.BoxGeometry(1,1,1,3,3,3),ball:new T.SphereGeometry(1,16,10),pole:new T.CylinderGeometry(1,1,1,12)};
 {
  const positions=geoms.box.attributes.position;
  for(let i=0;i<positions.count;i++){
   const p=V().fromBufferAttribute(positions,i),q=p.clone().clamp(V(-.487,-.487,-.487),V(.487,.487,.487));p.sub(q).normalize().multiplyScalar(.013).add(q);positions.setXYZ(i,p.x,p.y,p.z);
  }
  geoms.box.computeVertexNormals();
 }
 function put(kind,x,y,z,sx,sy,sz,m,col=0xffffff,rot=[0,0,0]){const key=kind+m.id;if(!batch.has(key))batch.set(key,{g:geoms[kind],m,a:[]});tmp.position.set(x,y,z);tmp.scale.set(sx,sy,sz);tmp.rotation.set(...rot);tmp.updateMatrix();batch.get(key).a.push([tmp.matrix.clone(),C(col)])}
 const box=(x,y,z,bx,by,bz,m=wood,col=0xffffff,rot)=>put('box',x,y,z,bx,by,bz,m,col,rot);
 function line(a,b,r,m=wood){const p=V(...a),q=V(...b);const k='pole'+m.id;if(!batch.has(k))batch.set(k,{g:geoms.pole,m,a:[]});tmp.position.copy(p).add(q).multiplyScalar(.5);tmp.scale.set(r,p.distanceTo(q),r);tmp.quaternion.setFromUnitVectors(V(0,1,0),q.sub(p).normalize());tmp.updateMatrix();batch.get(k).a.push([tmp.matrix.clone(),C(0xffffff)])}
 function roof(cx,cz,width,depth,y,height){
  const vertices=[],indices=[];
  // Hollow barrel tile geometry with a small lip at the exposed edge.
  for(let j=0;j<=4;j++)for(let k=0;k<=10;k++){const a=(k/10-.5)*PI;vertices.push(.083*Math.sin(a),.052*Math.cos(a)+(j===0?.007:0),j*.34/4);if(j&&k){const p=j*11+k;indices.push(p-12,p-11,p,p-12,p,p-1)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();geoms.tile=g;
  for(const side of [-1,1])for(let j=0;j<Math.ceil(depth/.27);j++){
   const u=j/(depth/.27),d=Math.max(0,depth-j*.27),yy=y+height*u**1.6,slope=1.6*height*Math.max(.01,u)**.6/depth;
   for(let k=0;k<Math.ceil(width/.17);k++){const x=cx-width/2+k*.17;put('tile',x,yy,cz+side*d,1,1,1,roofMat,C(0xffffff,R(.65,1.27)).getHex(),[side*Math.atan(slope),side>0?PI:0,0]);}
  }
  for(let k=0;k<Math.ceil(width/.25);k++)put('pole',cx-width/2+k*.25,y+height+.06,cz,.067,.26,.067,roofMat,0xffffff,[0,0,PI/2]);
  for(const side of [-1,1]){box(cx,y-.085,cz+side*depth,width+.12,.15,.13,wood);for(let k=0;k<width/.19;k++)line([cx-width/2+k*.19,y-.16,cz+side*depth],[cx-width/2+k*.19,y+.03,cz+side*(depth-.57)],.033,wood)}
 }
 // A continuous, solid quay with a walk wide enough for daily life.
 box(0,.46,-38.1,160,1.0,80,stone);
 for(let row=0;row<5;row++)for(let k=-180;k<=180;k++)box(k*.46+(row%2)*.19,.03+row*.19,1.89,.445,.178,.5,stone,C(0xffffff,R(.73,1.21)).getHex());
 for(let k=-190;k<=190;k++)box(k*.43,1.02,1.88,.415,.15,.64,stone,C(0xffffff,R(.8,1.2)).getHex());
 for(let row=0;row<4;row++)for(let k=-190;k<=190;k++)box(k*.44,1.09,1.55-row*.4,.425,.065,.385,moss,C(0xffffff,R(.7,1.3)).getHex());
 // A small bend in the canal places the hero house at an angle to the camera.
 box(0,-.4,-39,160,.7,80,stone);box(0,.52,-39,160,1.0,77,stone);
 for(let row=0;row<5;row++)for(let k=-180;k<=180;k++)box(k*.46+(row%2)*.19,.03+row*.19,.69,.445,.178,.5,stone,C(0xffffff,R(.73,1.21)).getHex());
 for(let k=-190;k<=190;k++)box(k*.43,1.02,.68,.415,.15,.64,stone,C(0xffffff,R(.8,1.2)).getHex());
 for(let row=0;row<3;row++)for(let k=-190;k<=190;k++)box(k*.44,1.09,-.03-row*.4,.425,.065,.385,moss,C(0xffffff,R(.7,1.3)).getHex());
 for(let j=0;j<5;j++)for(let k=0;k<24;k++)box(-6.3+k*.46+(j%2)*.19,.03+j*.19,.69+R(-.013,.013),.445,.178,.5,stone,C(0xffffff,R(.73,1.21)).getHex(),[0,0,R(-.01,.01)]);
 for(let j=0;j<27;j++)box(-6.3+j*.43,1.02,.68,.415,.15,.64,stone,C(0xffffff,R(.8,1.2)).getHex());
 for(let j=0;j<26;j++)for(let k=0;k<3;k++)box(-6.3+j*.44,1.09,-.03-k*.4,.425,.065,.385,moss,C(0xffffff,R(.7,1.3)).getHex());
 // Uneven worn stone treads descend toward the water.
 for(let j=0;j<6;j++)for(let k=0;k<4;k++)box(3.35+(k-1.5)*.39,(1.03-j*.17)/2,1.85+j*.27,.375,1.03-j*.17+.05,.29,stone,C(0xffffff,R(.75,1.13)).getHex());
 for(let j=0;j<5;j++)for(let k=0;k<4;k++)box(3.35+(k-1.5)*.39,1.03-j*.18,.82+j*.28,.375,.18,.29,stone,C(0xffffff,R(.75,1.13)).getHex());
 box(-1.13,3.0,-2.34,7.8,4.0,5.8,plaster);
 // Brick waterline and stone corner blocks have varied lengths and mortar gaps.
 for(let row=0;row<5;row++)for(let k=0;k<34;k++)box(-5.03+k*.235+(row%2)*.11,1.15+row*.12,.587,.224,.109,.075,stone,C(0xffffff,R(.7,1.15)).getHex());
 for(const x of [-4.96,2.72])for(let j=0;j<13;j++)box(x,1.21+j*.29,.62,.24,.274,.14,stone,C(0xffffff,R(.8,1.05)).getHex());
 box(-1.1,3.05,.64,7.77,.16,.13,wood);box(-1.1,4.91,.65,7.84,.14,.15,wood);
 function window(x,y,width,height,lit=true){
  box(x,y,.664,width,height,.026,lit?glass:wood);
  for(const sign of [-1,1]){box(x+sign*width/2,y,.71,.065,height+.1,.11,wood);box(x,y+sign*height/2,.71,width+.12,.065,.11,wood)}
  const n=Math.floor(width/.13);for(let j=1;j<n;j++)box(x-width/2+j*width/n,y,.72,.012,height,.018,wood);
  for(let j=1;j<4;j++)box(x,y-height/2+j*height/4,.722,width,.013,.022,wood);
  box(x,y-height/2-.09,.77,width+.22,.09,.21,wood);
 }
 for(const x of [-3.97,-2.58,-1.2,.18,1.57])window(x,3.99,.93,1.24,x!==-3.97);
 window(-3.62,2.12,1.48,1.15);window(.95,2.14,1.12,1.1);
 // Recessed double door with real panels, iron nails and ring hardware.
 box(-1.42,1.98,.66,1.55,1.82,.04,wood);
 for(const side of [-1,1]){
  const x=-1.42+side*.37;
  box(x,2.0,.73,.71,1.84,.07,wood);
  for(let k=0;k<5;k++)box(x-.28+k*.14,2.0,.775,.012,1.8,.011,iron);
  for(let y of [1.25,2.76])box(x,y,.79,.7,.055,.04,wood);
  for(let j=0;j<2;j++){
   const g=new T.Mesh(new T.TorusGeometry(.054,.008,8,36),iron);g.position.set(x-side*.22,2.08-j*.018,.8);scene.add(g);
  }
 }
 // Open wooden shutters reveal thickness and metal hinges.
 for(const side of [-1,1]){box(-3.62+side*.86,2.12,.86,.35,1.21,.046,wood,0xffffff,[0,side*.58,0]);for(let j=0;j<12;j++)box(-3.62+side*.86,1.59+j*.09,.9,.34,.055,.03,wood)}
 roof(-1.13,-2.32,8.9,3.4,5.06,1.25);
 // Small rear wing is lower and has a different roof and brick wall.
 box(-5.8,2.0,-4.7,3.8,2.0,3.6,plaster);roof(-5.8,-4.7,4.35,2.14,3.06,.76);
 const chimney=box(-2.74,6.1,-3.62,.55,1.5,.62,stone);box(-2.74,6.87,-3.62,.65,.12,.72,stone);
 // Individual weatherboards under the porch, joist ends and a sagging rain chain.
 for(let k=0;k<39;k++)box(-4.76+k*.19,3.05,.86,.05,.105,.49,wood);
 for(let j=0;j<39;j++)put('pole',2.82,4.97-j*.101,.83,.006,.104,.006,iron);
 function point(x,y,z,power){const light=new T.PointLight(0xffaa61,power,5.3,2);light.position.set(x,y,z);scene.add(light)}

 const lampMat=new T.MeshStandardMaterial({color:0x88724c,roughness:.9,emissive:0xffb45e,emissiveIntensity:.7});
 function lantern(x,y,z){put('ball',x,y,z,.15,.24,.15,lampMat);for(let j=0;j<14;j++){const a=j*PI/7;line([x+.15*Math.sin(a),y-.18,z+.15*Math.cos(a)],[x+.15*Math.sin(a),y+.18,z+.15*Math.cos(a)],.004,wood)}for(const side of [-1,1])put('pole',x,y+side*.22,z,.071,.05,.071,wood);line([x,y+.24,z],[x,y+.68,z],.007,wood)}
 lantern(-.48,2.57,.99);point(-.48,2.57,1.2,3.9);
 // A real stone lantern lights the top of the landing and the granite treads.
 box(2.18,1.24,1.72,.32,.26,.32,stone);
 box(2.18,1.43,1.72,.34,.09,.34,stone);
 box(2.18,1.65,1.72,.237,.35,.237,lampMat);
 for(const dx of [-.13,.13])for(const dz of [-.13,.13])box(2.18+dx,1.65,1.72+dz,.034,.37,.034,stone);
 box(2.18,1.865,1.72,.43,.09,.43,stone);box(2.18,1.93,1.72,.32,.06,.32,stone);
 point(2.18,1.64,2.44,3.1);
 // Plant leaves have curved silhouettes rather than faceted proxy geometry.
 const leafG=new T.BufferGeometry();const lp=[],li=[];
 for(let j=0;j<=8;j++)for(let k=0;k<=2;k++){const t=j/8,s=k-1;lp.push(s*.041*Math.sin(PI*t)**.8,t*.27,.012*s*s*Math.sin(PI*t));if(j&&k){const p=j*3+k;li.push(p-4,p-3,p,p-4,p,p-1)}}leafG.setAttribute('position',new T.Float32BufferAttribute(lp,3));leafG.setIndex(li);leafG.computeVertexNormals();geoms.leaf=leafG;
 const leaf=new T.MeshStandardMaterial({color:0xffffff,roughness:.67,side:T.DoubleSide});leaf.onBeforeCompile=s=>{s.uniforms.clock=clock;s.vertexShader='uniform float clock;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 transformed.z+=sin(clock*1.2+instanceMatrix[3].x*4.+instanceMatrix[3].y)*position.y*.036;`)};
 const greens=[0x7c9a53,0x5e8445,0x618359,0x3d6b40];
 for(const [cx,cy,cz,r]of [[-5.5,1.15,.62,1.7],[-3.4,1.16,.36,.53],[2.56,1.19,.32,.52],[-5.2,2.2,-.1,1.0]]){
  for(let j=0;j<75;j++){
   const a=R(0,PI*2),rr=r*Math.sqrt(R()),x=cx+Math.cos(a)*rr,z=cz+Math.sin(a)*rr*.49,stem=R(.18,.72);
   line([x,cy,z],[x+R(-.12,.12),cy+stem,z],.004,wood);
   for(let k=0;k<9;k++)put('leaf',x+R(-.12,.12),cy+R(.05,stem),z+R(-.12,.12),R(.5,1.2),R(.5,1.4),1,leaf,greens[Math.floor(R(0,4))],[R(-.8,.7),R(-PI,PI),R(-1.9,1.9)]);
  }
 }
 // Neighbouring homes touch and overlap in the compressed telephoto view.
 const bankMaterial=material('Far plaster',0xaaa996,.96,'wall');
 const coolPlaster=material('Cool worn plaster',0xb6bab0,.96,'wall');
 for(const [cx,cz,ww,dd,hh,mat]of [
  [-8.15,-2.7,5.9,5.8,4.7,coolPlaster],[-13.8,-3.0,5.7,6.0,3.6,bankMaterial],[-19.2,-3.8,5.6,6.3,4.5,coolPlaster],
  [5.75,-3.1,5.8,5.9,4.6,bankMaterial],[11.4,-3.3,5.5,6.2,5.5,coolPlaster],[16.8,-3.6,5.6,6.5,4.1,bankMaterial],
  [-7,-10,7.1,6.3,5.7,plaster],[.1,-10.5,7.1,6.6,6.0,coolPlaster],[7.1,-10.7,7.2,6.4,5.2,bankMaterial],[-14,-11.4,6.2,5.5,5.8,plaster]
 ]){
  const front=cz+dd/2;
  box(cx,1.1+hh/2,cz,ww,hh,dd,mat);
  roof(cx,cz,ww+.7,dd/2+.51,1.15+hh,1.0+ww*.035);
  for(const y of [1.64,3.18,hh+.96])box(cx,y,front+.045,ww,.11,.1,wood);
  for(const xx of [-ww/2+.1,ww/2-.1])box(cx+xx,1.1+hh/2,front+.06,.12,hh,.12,wood);
  const count=Math.floor(ww/1.35);
  for(let j=0;j<count;j++){
   const xx=cx+(j-(count-1)/2)*1.24,y=hh>4.8?4.72:3.85;
   box(xx,y,front+.052,.82,1.09,.031,j%3===1?wood:glass);
   for(const side of [-1,1]){
    box(xx+side*.43,y,front+.088,.043,1.15,.075,wood);
    box(xx,y+side*.56,front+.088,.91,.043,.075,wood);
   }
   for(let k=-2;k<=2;k++)box(xx+k*.145,y,front+.097,.014,1.1,.02,wood);
   for(let k=-1;k<=1;k++)box(xx,y+k*.273,front+.102,.85,.013,.02,wood);
   if(j===1){
    box(xx,2.0,front+.07,1.0,1.8,.06,wood);
    for(let k=-3;k<=3;k++)box(xx+k*.13,2.0,front+.11,.011,1.74,.012,iron);
   }
  }
  for(let row=0;row<3;row++)for(let k=0;k<ww/.31;k++)box(cx-ww/2+k*.31+(row%2)*.13,1.17+row*.14,front+.045,.29,.13,.06,stone,C(0xffffff,R(.7,1.15)).getHex());
 }
 // Windows in the close house's return wall show actual depth.
 for(const [z,y]of [[-1.05,3.99],[-2.5,3.99],[-4.0,3.99],[-2.25,2.12]]){
  box(2.795,y,z,.035,1.2,.85,glass);
  for(const side of [-1,1]){
   box(2.83,y,z+side*.45,.08,1.27,.05,wood);
   box(2.83,y+side*.62,z,.08,.05,.97,wood);
  }
  for(let k=-2;k<=2;k++)box(2.847,y,z+k*.15,.02,1.2,.014,wood);
  for(let k=-1;k<=1;k++)box(2.85,y+k*.3,z,.02,.014,.89,wood);
 }
 // Mature trees surround the house and break up the open horizon.
 for(const [x,z,scale]of [[-6.2,-7,1.1],[-2.7,-8.2,.87],[3.9,-7.1,1.12],[8.7,-12,1.2]]){
  const root=[x,.3,z],top=[x+.4,7.2*scale,z+.2];
  line(root,top,.16*scale,wood);
  for(let j=0;j<24;j++){
   const a=j*2.39996,yy=3.3+R(0,3.2)*scale,rr=R(.6,2.8)*scale;
   const tip=[x+Math.sin(a)*rr,yy+R(.9,1.7),z+Math.cos(a)*rr];
   line([x+.22,yy-.75,z],tip,.022*scale,wood);
   for(let k=0;k<185;k++){
    const b=k*2.39996,r=R()**.5,tt=R(-1,1),xx=tip[0]+Math.cos(b)*r*1.03*scale,zz=tip[2]+Math.sin(b)*r*.96*scale,y=tip[1]+tt*.7*scale;
    put('leaf',xx,y,zz,R(.9,1.9),R(.7,1.3),1,leaf,greens[Math.floor(R(0,4))],[R(-PI,PI),R(-PI,PI),R(-PI,PI)]);
   }
  }
 }
 // Ivy has a broad curved blade and hangs from pots and old timber.
 {
  const edge=[[0,0],[-.045,.024],[-.076,.06],[-.085,.115],[-.05,.153],[-.016,.15],[0,.13],[.016,.15],[.05,.153],[.085,.115],[.076,.06],[.045,.024]];
  const pts=[0,.075,.017],tri=[];
  for(const [x,y]of edge)pts.push(x,y,.002*Math.sin(y*21));
  for(let k=0;k<edge.length;k++)tri.push(0,1+k,1+(k+1)%edge.length);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(tri);g.computeVertexNormals();geoms.ivy=g;
 }
 const ivy=material('Wax ivy',0xffffff,.62,'stone');ivy.side=T.DoubleSide;
 function vine(cx,cy,cz,height,spread,count){
  for(let j=0;j<count;j++){
   const root=[cx+R(-.08,.08),cy,cz],side=R(-1,1),phase=R(0,6.28),growth=height*R(.4,1.1);let last=root;
   for(let k=1;k<=32;k++){
    const t=k/32,p=[cx+side*spread*(.27+.73*Math.sin(t*2.1))+.09*Math.sin(t*9+phase),cy+growth*t,cz+.018*Math.sin(t*14+phase)];
    line(last,p,.0028,wood);last=p;
    for(let n=0;n<2;n++)put('ivy',p[0]+R(-.11,.11),p[1]+R(-.07,.07),p[2]+R(.008,.07),R(.58,1.15),R(.58,1.15),1,ivy,greens[Math.floor(R(0,4))],[R(-.4,.4),R(-1,1),R(-PI,PI)]);
   }
  }
 }
 vine(2.52,1.3,.81,3.45,.61,10);
 vine(-4.85,1.21,.82,2.4,.55,9);
 vine(-3.78,1.42,.9,-.89,.62,7);
 vine(-2.49,4.76,.91,-1.28,.65,8);
 function pot(x,y,z,r,height){
  const p=[[0,0],[r*.7,0],[r*.78,.045],[r*.88,height*.84],[r,height*.91],[r,height],[r*.91,height],[r*.82,height*.86],[r*.64,.056]];
  const g=new T.LatheGeometry(p.map(a=>new T.Vector2(...a)),48),mesh=new T.Mesh(g,potMat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  put('pole',x,y+height*.8,z,r*.82,.015,r*.82,wood);
 }
 for(const [x,z,r,hh]of [[2.56,1.04,.29,.57],[-4.68,1.02,.23,.44],[-3.34,1.06,.18,.29],[-2.82,.96,.15,.28]]){
  pot(x,1.12,z,r,hh);
  for(let j=0;j<22;j++){
   const a=j*2.39996,tip=[x+Math.cos(a)*r*1.26,1.12+hh+R(.15,.52),z+Math.sin(a)*r];
   line([x,1.12+hh*.8,z],tip,.003,wood);
   for(let k=0;k<7;k++)put('leaf',tip[0]+R(-.11,.11),tip[1]+R(-.11,.11),tip[2]+R(-.1,.1),R(.7,1.3),R(.7,1.1),1,leaf,greens[Math.floor(R(0,4))],[R(-1,1),R(-PI,PI),R(-2,2)]);
  }
 }
 // A small stool, woven basket, washing basin and tea tray suggest daily use.
 for(const x of [-2.56,-2.07])for(const z of [.88,1.23])box(x,1.3,z,.041,.35,.041,wood,0xffffff,[R(-.04,.04),0,R(-.03,.03)]);
 for(let k=0;k<6;k++)box(-2.31,1.51,.885+k*.068,.68,.035,.061,wood);
 const basin=new T.Mesh(new T.LatheGeometry([[0,0],[.17,0],[.23,.17],[.245,.19],[.233,.2],[.21,.17],[.16,.023]].map(p=>new T.Vector2(...p)),48),iron);basin.position.set(-3.7,1.13,1.1);scene.add(basin);
 const basketM=material('Woven reed',0x9c8154,.86,'wood');
 for(let j=0;j<18;j++){
  const a=j*2*PI/18,x=-1.98+.145*Math.sin(a),z=1.0+.145*Math.cos(a);
  line([x,1.12,z],[x,1.44,z],.004,basketM);
 }
 for(let j=0;j<22;j++){
  const torus=new T.Mesh(new T.TorusGeometry(.145,.004,5,48),basketM);torus.rotation.x=PI/2;torus.position.set(-1.98,1.13+j*.014,1.0);scene.add(torus);
 }
 // Close leaves form an irregular, softly defocused foreground arch.
 for(const [cx,cy,cz,rx,ry,rz,count]of [[4.45,5.4,7.5,1.7,1.55,.8,2200],[-6.5,4.4,5.5,1.8,2.1,.7,1800]]){
  for(let j=0;j<count;j++){
   const a=j*2.39996,yy=R(-1,1),r=Math.cbrt(R())*Math.sqrt(1-yy*yy);
   put('ivy',cx+Math.cos(a)*r*rx,cy+yy*ry,cz+Math.sin(a)*r*rz,R(.7,1.4),R(.7,1.6),1,ivy,greens[Math.floor(R(0,4))],[R(-1.9,1.9),R(-PI,PI),R(-PI,PI)]);
  }
 }

 for(let j=0;j<190;j++){
  const a=j*2.39996,rr=Math.sqrt(R()),x=6.12+Math.cos(a)*rr*.55,z=5.4+Math.sin(a)*rr*.5,y=.06+R(0,.35);
  put('leaf',x,y,z,R(.5,1.2),R(.6,1.1),1,leaf,greens[Math.floor(R(0,4))],[R(-1,1),R(-PI,PI),R(-2,2)]);
 }
 // Pots, pipe ends and river stones provide human scale.
 for(const [x,z,r]of [[-4.32,.1,.19],[2.45,.07,.21]]){put('pole',x,1.34,z,r,.39,r,potMat);put('pole',x,1.55,z,r*1.06,.035,r*1.06,potMat);put('pole',x,1.565,z,r*.9,.008,r*.9,wood)}
 for(let j=0;j<130;j++){const x=R(-8,7),z=R(.99,1.6),y=R(-.1,.14);put('ball',x,y,z,R(.04,.14),R(.03,.11),R(.04,.13),stone,C(0xffffff,R(.6,1.15)).getHex())}
 // Bronze lattice surrounding the translucent core.
 const bronze=new T.MeshStandardMaterial({color:0x5c412c,metalness:.7,roughness:.39});
 for(let i=0;i<13;i++){
  const d=.435-.299*Math.pow(i/12,.65);
  box(2.18,1.913+.009*i,1.72,d,.013,d,stone);
 }
 put('ball',2.18,2.069,1.72,.051,.061,.051,bronze);
 for(const s of [-1,1]){
  for(const y of [1.505,1.549,1.756,1.797]){
   box(2.18,y,1.72+s*.123,.265,.008,.009,bronze);
   box(2.18+s*.123,y,1.72,.009,.008,.265,bronze);
  }
  for(let j=-3;j<=3;j++){
   for(const y of [1.527,1.776]){
    box(2.18+j*.032,y,1.72+s*.124,.005,.046,.006,bronze);
    box(2.18+s*.124,y,1.72+j*.032,.006,.046,.005,bronze);
   }
  }
  for(const j of [-1,1]){
   box(2.18+j*.075,1.65,1.72+s*.124,.006,.21,.006,bronze);
   box(2.18+s*.124,1.65,1.72+j*.075,.006,.21,.006,bronze);
  }
 }
 for(let j=0;j<54;j++){
  const x=R(-2.8,2.51),y=.122+.19*Math.floor(R(0,5)),d=R(.08,.29);
  for(let k=0;k<13;k++){
   const l=R(.08,.25);
   put('leaf',x+R(-.08,.08),y,2.143+R(-.006,.024),l*1.5,l,l,leaf,greens[k%4],[R(.1,2.62),R(-2,2),R(-1.5,1.5)]);
  }
 }
 for(const {g,m,a}of batch.values()){const mesh=new T.InstancedMesh(g,m,a.length);a.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)});mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)}batch.clear();
 const reflected=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType}),mirror=camera.clone();
 const water=new T.Mesh(new T.PlaneGeometry(70,70),new T.ShaderMaterial({uniforms:{image:{value:reflected.texture},clock},vertexShader:'varying vec3 wp;varying vec4 clip;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(wp,1.);}',fragmentShader:`varying vec3 wp;varying vec4 clip;uniform sampler2D image;uniform float clock;${noise}
 float drop(vec2 p,float id){float t=fract(clock*.34+id),r=length(p);return sin((r-t*.88)*92.)*exp(-pow((r-t*.88)*17.,2.))*(1.-t);}
 void main(){vec2 uv=clip.xy/clip.w*.5+.5;float n=fb(vec3(wp.x*.9,wp.z*8.,clock*.19))-.5,f=ns(vec3(wp.x*4.,wp.z*28.,clock*.3))-.5;float rings=0.;
 for(int i=0;i<9;i++){float k=float(i);vec2 p=vec2(2.1+2.7*sin(k*17.4),4.2+2.1*cos(k*6.7));rings+=drop(wp.xz-p,k*.237);}
 vec3 col=texture2D(image,vec2(1.-uv.x,uv.y)+vec2(n*.012+rings*.007,(n+.3*f)*.071+rings*.018)).rgb;float facing=normalize(cameraPosition-wp).y;col=mix(col,vec3(.009,.022,.031),.2+.6*facing);gl_FragColor=vec4(col,1.);}` }));water.rotation.x=-PI/2;scene.add(water);
 const full=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(w,h)}),post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const fx=new T.ShaderMaterial({uniforms:{image:{value:full.texture},depth:{value:full.depthTexture},focus:{value:13.8},pixel:{value:new T.Vector2(1/w,1/h)},clock},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 st;uniform sampler2D image,depth;uniform vec2 pixel;uniform float clock,focus;
 void main(){float d=texture2D(depth,st).x,z=.08*180./(180.-d*(180.-.08));float coc=clamp(abs(1./max(.1,z)-1./focus)*54.-.6,0.,9.);
 vec3 col=texture2D(image,st).rgb;
 for(int j=0;j<24;j++){float a=float(j)*2.39996,r=sqrt((float(j)+.5)/24.);col+=texture2D(image,st+vec2(cos(a),sin(a))*pixel*r*coc).rgb;}col/=25.;
 float contact=0.;
 for(int j=0;j<16;j++){float a=float(j)*2.39996;vec2 p=vec2(cos(a),sin(a))*pixel*(2.+sqrt(float(j))*4.);float nd=texture2D(depth,st+p).x,nz=.08*180./(180.-nd*(180.-.08));float delta=z-nz;contact+=smoothstep(.009,.05,delta)*(1.-smoothstep(.13,.53,delta));}
 col*=1.-.43*contact/16.;
 for(int i=0;i<12;i++){float a=float(i)*2.4;vec2 p=vec2(cos(a),sin(a))*pixel*sqrt(float(i)+1.)*4.;col+=max(vec3(0.),texture2D(image,st+p).rgb-.7)*.008;}col*=1.-.42*dot(st-.5,st-.5);col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,.82);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));const aim=V();
 return {frame(t,i,u){const p=u*u*(3-2*u);camera.position.set(5.15-1.03*p,.76-.074*p,6.65-.62*p);aim.set(1.45-.27*p,.76,1.63);camera.fov=37-2.*p;camera.lookAt(aim);camera.updateProjectionMatrix();clock.value=t;fx.uniforms.focus.value=camera.position.distanceTo(V(2.15,.9,2.0));
 mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);mirror.projectionMatrix.copy(camera.projectionMatrix);water.visible=false;renderer.setRenderTarget(reflected);renderer.render(scene,mirror);water.visible=true;renderer.setRenderTarget(full);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,lens);return renderer.domElement;
 }};
}
