import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// A continuous historic riverside block, modelled in metre scale for a close telephoto shot.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,w/h,.08,180),V=(...a)=>new T.Vector3(...a),C=(c,s=1)=>new T.Color(c).multiplyScalar(s),PI=Math.PI;
 let seed=3711;const R=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
 const clock={value:0};scene.background=new T.Color(0x213249);scene.fog=new T.FogExp2(0x213249,.018);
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
  vec3 col=vec3(.54,.251,.097)*pleat*shade*(.97+.06*fiber)*(.21+room*1.21);
  col*=mix(1.,.71,drape)*shelf;
  float shadowBand=.5+.5*sin(room*44.+st.x*4.8);
  col*=1.-.51*smoothstep(.73,.98,shadowBand)*(1.-smoothstep(.38,.81,st.y));
  col+=vec3(.37,.26,.11)*exp(-16.*length(st-vec2(.21+.57*room,.78)));
  col*=.82+.18*smoothstep(.04,.37,st.y);col*=1.-.09*step(.9,st.y);gl_FragColor=vec4(col,1.);
 }`});
 const sceneLight=new T.HemisphereLight(0x9fb8c4,0x5a697b,1.08);scene.add(sceneLight);
 const sun=new T.DirectionalLight(0xabceff,.64);sun.position.set(-7,13,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:14,bottom:-14,near:1,far:50});sun.shadow.normalBias=.012;sun.shadow.bias=-.00015;scene.add(sun);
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
 for(const [cx,cy,cz,rx,ry,rz,count]of [[4.45,5.4,7.5,1.7,1.55,.8,2200],[-10.56,7.12,2.4,2.9,2.1,2.1,2800]]){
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
 // Silk ribs and stitching are evaluated in lantern coordinates.
 const bulbs=[];
 function silk(x,y,z,r,aspect,hue,watts){
  const sy=r*aspect,body=new T.Group();scene.add(body);body.position.set(x,y,z);
  const mat=new T.ShaderMaterial({uniforms:{clock,light:{value:V(...hue)},phase:{value:R(0,6)}},
  vertexShader:`varying vec2 st;varying vec3 N;void main(){st=uv;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 st;varying vec3 N;uniform vec3 light;uniform float clock,phase;
  void main(){
   float h=abs(N.y);
   float ribs=smoothstep(.15,.44,abs(fract(24.*st.x)-.5));
   float paper=.96+.054*cos(N.y*108.)+.022*sin(st.x*1240.);
   float wire=1.-.59*smoothstep(.39,.5,abs(fract(N.y*11.)-.5));
   float radiance=(.082+1.41*pow(1.-h*h,2.))*(.79+.21*ribs)*wire;
   vec3 col=light*paper*radiance*(1.+.041*sin(4.3*clock+phase));
   col+=vec3(.42,.088,.007)*pow(max(0.,1.-h),4.);
   if(h>.93)col=vec3(.06,.023,.003);
   gl_FragColor=vec4(col,1.);
  }`});
  let shade=new T.Mesh(new T.SphereGeometry(1,48,30),mat);
  shade.scale.set(r,sy,r);body.add(shade);
  for(const s of [-1,1]){
   put('pole',x,y+s*sy*.96,z,r*.39,.045,r*.39,bronze);
   put('pole',x,y+s*sy*.89,z,r*.476,.013,r*.476,bronze);
  }
  for(let i=0;i<14;i++){
   const a=R(-.025,.025);
   line([x+a,y-sy,z],[x+a*.56,y-sy-R(.095,.177),z+R(-.025,.025)],.0045,cord);
  }
  line([x,y+sy,z],[x,y+sy+.33,z],.006,iron);
  if(watts){
   const l=new T.PointLight(new T.Color(hue[0],hue[1],hue[2]).multiplyScalar(1/hue[0]),watts,4.7,2);
   l.position.set(x,y,z+.018);scene.add(l);bulbs.push([l,watts]);
  }
 }
 const cord=material('Braid',0xb02e12,.86,'wood');
 const reds=[3.47,.053,.006],honey=[3.11,.96,.21],cream=[2.91,1.79,.88];
 // Hand-painted wooden shop signs use only text paths and layers of lacquer.
 function plaque(text,x,y,z,width,height,theta=0){
  let cv=document.createElement('canvas'),ctx=cv.getContext('2d'),vertical=height>width;
  cv.width=vertical?238:950;cv.height=vertical?928:240;
  let W=cv.width,H=cv.height;
  ctx.fillStyle='#23140d';ctx.fillRect(0,0,W,H);
  ctx.lineWidth=4;ctx.strokeStyle='#ae8043';ctx.strokeRect(8,8,W-16,H-16);
  ctx.lineWidth=2;ctx.strokeRect(17,17,W-34,H-34);
  ctx.font='bold 157px "Songti SC",serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#edc383';
  [...text].forEach((q,i)=>ctx.fillText(q,vertical?W*.5:W*(i+.5)/text.length,vertical?H*(i+.5)/text.length:H*.52));
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const sign=new T.Mesh(new T.BoxGeometry(width,height,.046),new T.MeshBasicMaterial({map,color:0xffcf88}));
  sign.position.set(x,y,z);sign.rotation.y=theta;scene.add(sign);
 }
 // Continuous tiled shop awnings, open bays with independent merchandise.
 const glaze=material('Ceramic glaze',0xc3ae84,.24,'tile');
 const wick=new T.MeshBasicMaterial({color:new T.Color(2.56,1.42,.39)});
 const bg=new T.MeshBasicMaterial({color:0x180e09});
 for(const [x,W,y,label] of [[-8.15,5.72,3.27,'溪山茶社'],[-13.82,5.37,3.39,'清和酒家'],[-19.16,5.44,3.21,'染坊'],[-24.96,5.81,3.5,'香雪樓'],[-31.24,6.46,3.23,'書舍']]){
  if(x<-22){
   box(x,3.,-2.82,W,4.26,5.6,plaster);roof(x,-2.82,W+.2,3.51,5.13,1.13);
   for(let i=-2;i<=2;i++)window(x+i*1.11,4.16,.75,1.22);
  }
  box(x,y-.14,1.16,W,.21,1.56);
  for(let i=0;i<W/.14;i++){
   let a=x-W*.5+i*.14;
   line([a,y+.01,1.96],[a,y+.56,.36],.08,roofMat);
   line([a,y-.24,1.96],[a,y-.09,1.24],.034,wood);
  }
  for(let i=0;i<4;i++){
   const a=x+W*(i/3-.5);
   put('pole',a,2.15,1.72,.082,2.2,.082,wood);
   put('pole',a,1.27,1.72,.118,.36,.118,stone);
   for(const s of [-1,1])line([a,2.66,1.73],[a+s*.41,3.02,1.73],.038);
  }
  box(x,2.02,.5,W,1.81,.08,bg);
  for(let i=-1;i<=1;i++){
   const a=x+i*W/3;
   box(a,2.04,.583,W/3-.13,1.72,.067,i===0?wood:glass);
   for(let k=0;k<4;k++){
    box(a,1.47+k*.34,.82,W/3-.08,.037,.44);
    for(let j=-3;j<=3;j++){
     const px=a+j*.199+R(-.025,.025),py=1.48+k*.34,d=R(.042,.092),ht=R(.08,.227);
     if(R()<.17)continue;
     put('pole',px,py+ht*.5,.92,d,ht,d,R()<.5?glaze:potMat);
     put('pole',px,py+ht,.92,d*.71,.049,d*.71,glaze);
    }
   }
   box(a,2.77,.92,W/3-.29,.019,.069,wick);
  }
  plaque(label,x,y-.19,1.99,1.38,.36);
  for(let i of [-1,1]){
   let a=x+i*W*.367;
   silk(a,y-.62,1.92,.204,1.26,x<-11?honey:reds,x<-23?0:4.3);
   box(a,y-.09,1.82,.072,.081,.56);
  }
  box(x,1.51,1.29,W-.34,.77,.41,wood);
  for(let j=0;j<16;j++)box(x+(j-7.5)*(W-.37)/16,1.52,1.51,.027,.68,.042);
  for(let i=0;i<17;i++){
   let a=x+R(-W*.43,W*.43),d=R(.062,.146);
   put('ball',a,1.92+d,1.34,d,d*.84,d,i%3?potMat:glaze);
   put('pole',a,1.93+1.7*d,1.34,d*.53,.051,d*.53,wood);
  }
 }
 // Projecting floor, brackets and carved balustrade at the inn.
 box(-1.14,3.14,1.02,7.96,.21,1.16);
 box(-1.14,3.79,1.58,7.91,.066,.095);
 box(-1.14,3.33,1.58,7.91,.048,.067);
 for(let k=0;k<=24;k++){
  let x=-5.02+.325*k;
  box(x,3.52,1.58,.038,.57,.04);
  if(k%3===0){
   line([x,2.68,.67],[x,3.04,1.52],.067);
   box(x,4.,1.55,.078,1.87,.081);
   box(x,4.63,1.52,.47,.061,.08);
  }
  for(let s of [-1,1])line([x,3.34,1.57],[x+s*.164,3.55,1.57],.012);
 }
 box(-1.16,4.86,1.42,8.07,.127,.68);
 for(let i=0;i<52;i++){
  const x=-5.19+i*.157;
  line([x,4.89,1.78],[x,5.18,.68],.082,roofMat);
  line([x,4.72,1.72],[x,4.97,.67],.032);
 }
 for(let x of [-4.71,-3.85,-2.99,-.01,.85,1.71,2.57])silk(x,4.24+.037*Math.sin(x*3.7),1.76,.169,1.22,reds.map(v=>v*(.86+.21*Math.sin(14*x))),[-3.85,.85].includes(x)?3.47:0);
 silk(-4.21,2.48,1.56,.21,1.28,honey,3.7);
 silk(-2.56,2.47,1.58,.196,1.3,reds,3.7);
 plaque('聽雨客棧',-1.41,2.91,1.64,1.43,.32);
 line([-4.83,3.85,.86],[-4.83,3.85,2.32],.041);
 plaque('客棧',-4.83,3.16,2.09,.391,1.17,1.1);
 for(let x of [-6.23,-10.8,-17.4,-22.11,-31.]){
  for(let k=0;k<3;k++)vine(x+R(-.38,.38),3.3,1.98,-1.6,.31,4);
 }
 // Segmental arch, granite voussoirs and a parapet stepped over the canal.
 const stoneStrip=new T.MeshBasicMaterial({color:new T.Color(1.21,.506,.126)});
 const deck=z=>.95+3.43*Math.sqrt(Math.max(0.,1.-((z-8.5)/7.45)**2));
 for(let j=0;j<72;j++){
  const z=1.15+.204*j,y=deck(z),next=deck(z+.204),ang=-Math.atan((next-y)/.204);
  box(-25,y-.36,z,3.5,.81,.344,stone,0x998d86,[ang,0,0]);
  box(-25,y+.11,z,3.85,.186,.252,stone);
  box(-23.21,y-.24,z,.052,.027,.26,stoneStrip,0xffffff,[ang,0,0]);
  if(j%3===0){
   const y2=deck(z+.612);
   box(-23.31,y+.58,z,.19,1.,.18,stone);
   put('ball',-23.31,y+1.09,z,.115,.123,.115,stone);
   if(j<69)for(let level of [.53,.95])line([-23.31,y+level,z],[-23.31,y2+level,z+.612],.054,stone);
  }
 }
 for(let x=-64;x<-26;x+=4.5){
  box(x,3,-1,4.45,6,6,bankMaterial);
  for(let j=-2;j<=2;j++){
    box(x+.76*j,1.84+.13*j,2.06,.54,.87,.06,R()>.78?glass:wood);
    box(x+.76*j,3.7,2.06,.46,.78,.06,R()>.58?glass:wood);
   }
   box(x,1.16,2.14,4.48,.092,.14,wood);
   box(x,2.82,2.14,4.48,.15,.31,wood);
 }
 // Walls beyond the arch and projecting rafters on the last roofline.
 for(let x=-41;x>-63;x-=4.52){
  const height=R(4.,7.);
  box(x,height*.5,1.23,4.51,height,3.31,wood);
  roof(x,1.23,4.7,2.01,height,.86);
  for(let i=0;i<5;i++)box(x-1.6+i*.82,2.21,2.92,.62,1.66,.08,i%3===1?glass:wood);
 }
 for(let x=-7.27;x>=-20;x-=3.19){
   box(x,1.23,1.96,.3,.19,.21,stone);
   put('ball',x,1.42,1.99,.181,.24,.159,potMat);
   vine(x,1.6,2.01,.53,.35,3);
 }
 // Grounded riverside tree and descending twig sprays.
 for(let n=0;n<2;n++){
  const X=n?-15.11:-10.56,Z=2.14;
  put('pole',X,1.26,Z,.42,.41,.42,stone);
  const fork=[X+.33,4.88,Z+.68];line([X,1.2,Z],fork,.175);
  for(let i=0;i<28;i++){
   let a=i*2.4,tip=[X+Math.cos(a)*R(1.3,3.1),R(5.12,8.),Z+Math.sin(a)*1.61];
   const elbow=[X+.58*(tip[0]-X),tip[1]-.94,Z+.34];
   line(fork,elbow,.056);line(elbow,tip,.028);
   for(let k=0;k<13;k++){
    const b=R(0,6.28),x=tip[0]+Math.cos(b)*R(.2,.93),z=tip[2]+Math.sin(b)*.86;
    let last=tip;
    for(let j=0;j<12;j++){
     let cur=[x+.13*Math.sin(.34*j+a),tip[1]-.151*j,z+.042*j];
     line(last,cur,.004);last=cur;
     put('leaf',cur[0],cur[1],cur[2],R(.31,.82),R(.5,1.46),1.,leaf,greens[j%4],[R(-.82,.72),b,PI+R(-1.,1.)]);
    }
   }
  }
 }
 // Warm grazing fixtures recessed into the coping.
 for(let k=0;k<34;k++){
  const x=1.75-k*.79;
  if(k%7<2)continue;
  box(x,.973,2.175,.214,.042,.093,iron);
  box(x,.952,2.213,.156,.025,.027,stoneStrip);
 }
 // Landing moorings and a plank oar laid across the bow.
 for(let j=0;j<2;j++){
  const x=-3.47-j*6.42;
  put('pole',x,.586,2.34,.074,1.19,.074,wood);
  for(let i=0;i<4;i++)put('pole',x,1.03+i*.022,2.34,.083,.016,.083,basketM);
  let a=[x,1.03,2.34];
  for(let i=1;i<=24;i++){
   const f=i/24,q=[x+(j?-.17:-.34)*f,1.03-.34*f-.212*Math.sin(f*PI),2.34+f*(j?1.29:.85)];
   line(a,q,.014,basketM);a=q;
  }
 }
 for(let j=0;j<29;j++){
  let x=R(-19,1.2),z=2.176;
  if(x>-1&&x<0)continue;
  for(let k=0;k<5;k++){
   let t=R(.38,.92);
   put('leaf',x+R(-.08,.08),.89,z,t,t*1.32,1,leaf,greens[k%4],[R(-.9,.35),R(-2,2),R(-2,2)]);
  }
 }
 for(let j=0;j<9;j++){
  let x=-7.2-j*1.54;
  put('pole',x,1.38,2.04,.042,.59,.042,wood);
  if(j<8)line([x,1.62,2.04],[x-1.54,1.62,2.04],.032,wood);
 }
 // Moored timber skiff with individual strakes, deck boards and bamboo hoops.
 // Spill from a tea stall and cool highlights from the far bank.
 for(const [x,y,z,col,power] of [[-10.23,2.14,3.6,0xffdc91,6.2],[-15.7,2.76,2.1,0xa0edf7,6.2],[-2.87,1.93,3.11,0xffa456,3.8],[-23.14,1.24,4.5,0xffc288,9.2]]){
  let l=new T.PointLight(col,power,6.3);l.position.set(x,y,z);scene.add(l);
 }
 for(let x of [-2.92,-12.13,-15.5,-18.1]){
  const y=x===-2.92?1.71:1.84;
  put('pole',x,1.45,2.05,.038,.78,.038,wood);
  put('pole',x,y,2.05,.141,.31,.141,x===-15.5?wick:lampMat);
  for(let s of [-1,1])put('pole',x,y+.161*s,2.05,.152,.025,.152,wood);
  for(let i=0;i<5;i++)put('pole',x+.143*Math.cos(i*1.257),y,2.05+.143*Math.sin(i*1.257),.009,.35,.009,wood);
 }
 const startBoat=new Map([...batch].map(([k,v])=>[k,v.a.length]));
 const hullPaint=material('Hull lacquer',0x4c2c20,.32,'wood');
 const tar=material('Canvas cover',0x332c22,.84,'wood');
 const boat=new T.Group();scene.add(boat);
 function gunwale(a,j,s){
  const b=1.-.73*a**4;
  return [a*3.23,.035+j*.089+.29*a**4,s*(.53+.037*j)*b];
 }
 for(let j=0;j<6;j++)for(let i=-25;i<25;i++){
  let l=i/25,r=(i+1)/25;
  for(let side of [-1,1]){
   let a=gunwale(l,j,side),b=gunwale(r,j,side);
   line(a,b,j===5?.044:.061,j===5?potMat:hullPaint);
  }
  box(3.23*l,.362+.25*l**4,0,.126,.064,1.19*(1.-.73*l**4),wood);
 }
 for(let side of [-1,1])box(side*3.19,.53,0,.056,.49,.39,hullPaint);
 for(let i=-6;i<=6;i++){
  const x=i*.236-.26;
  for(let k=0;k<16;k++){
   let arch=j=>[x,.51+1.03*Math.sin(j*PI/16),.677*Math.cos(j*PI/16)];
   const p=arch(k),q=arch(k+1);
   box(x,(p[1]+q[1])/2,(p[2]+q[2])/2,.243,.253,.038,tar,0xeee4dd,[-(k+.5)*PI/16,0,0]);
   if(i%3===0)line(p,q,.031,basketM);
  }
 }
 for(let i=-4;i<=4;i++)line([-1.81,.54,.138*i],[-1.81,1.37,.138*i],.018,wood);
 line([1.64,.45,-.38],[1.64,1.8,-.38],.023);
 line([1.64,1.78,-.38],[1.64,1.78,.36],.023);
 put('ball',1.64,1.51,.27,.134,.182,.134,wick);
 for(let s of [-1,1])put('pole',1.64,1.51+.179*s,.27,.079,.051,.079,bronze);
 line([1.64,1.69,.27],[1.64,1.78,.27],.008,wood);
 for(const [key,{g,m,a}] of batch){
  const parts=a.splice(startBoat.get(key)||0);
  if(!parts.length)continue;
  const obj=new T.InstancedMesh(g,m,parts.length);
  parts.forEach(([mat,c],i)=>{obj.setMatrixAt(i,mat);obj.setColorAt(i,c)});
  boat.add(obj);
 }
 const oar=new T.Mesh(new T.CylinderGeometry(.022,.034,3.37,12),wood);oar.position.set(1.22,.654,.641);oar.rotation.z=1.51;boat.add(oar);
 const blade=new T.Mesh(new T.BoxGeometry(.67,.108,.034),potMat);blade.position.set(2.8,.58,.64);boat.add(blade);
 // Lacquer rails catch a paper lantern at the stern.
 const hullLamp=new T.MeshBasicMaterial({color:new T.Color(4.9,.163,.016)});
 function detail(g,m,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);boat.add(o);return o}
 for(const [x,y,z,m] of [[-2.23,1.46,.38,hullLamp],[-1.17,1.31,.72,lampMat],[.67,1.31,.72,hullLamp]]){
  detail(new T.SphereGeometry(.149,22,16),m,x,y,z).scale.y=1.27;
  for(let sign of [-1,1])detail(new T.CylinderGeometry(.081,.081,.053,16),wood,x,y+sign*.175,z);
  detail(new T.CylinderGeometry(.017,.017,.39),wood,x,y+.29,z);
  if(x<-2)detail(new T.CylinderGeometry(.022,.022,1.55),wood,x,1.14,z-.19);
  detail(new T.BoxGeometry(.046,.045,.32),wood,x,y+.448,z-.124);
  const l=new T.PointLight(x<0&&x>-2?0xffdc92:0xff6724,1.8,2.59);
  l.position.set(x,y,z+.26);boat.add(l);
 }
 // Cross-grain trim, framing and a hard oar rest.
 for(const x of [-1.77,1.24]){
  for(const z of [-.61,.61])detail(new T.BoxGeometry(.056,.67,.047),basketM,x,.77,z);
  for(let k=0;k<5;k++)detail(new T.BoxGeometry(.088,.015,1.03-.031*k),basketM,x,1.04+.055*k,0);
 }
 for(let i=0;i<17;i++){
  const x=-2.83+.339*i;
  detail(new T.SphereGeometry(.019,6,5),bronze,x,.46+.29*(x/3.23)**4,.738*(1.-.73*(x/3.23)**4));
 }
 const boatLight=new T.PointLight(0xffa367,5.25,3.87);boatLight.position.set(1.67,1.43,.56);boat.add(boatLight);
 for(const {g,m,a}of batch.values()){const mesh=new T.InstancedMesh(g,m,a.length);a.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)});mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)}batch.clear();
 // Blue-hour sky with a band of warm haze over the rooftops.
 const skyDome=new T.Mesh(new T.SphereGeometry(115,44,26),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:noise+`varying vec3 d;void main(){
    vec3 dir=normalize(d);float t=exp(-abs(dir.y)*6.);
    float mist=fb(dir*vec3(7.,32.,8.));
    vec3 sky=mix(vec3(.006,.013,.046),vec3(.085,.109,.161),t*(.55+.79*mist));
    gl_FragColor=vec4(sky,1.);
  }`
 }));
 scene.add(skyDome);
 const reflected=new T.WebGLRenderTarget(1440,810,{type:T.HalfFloatType}),mirror=camera.clone();
 const water=new T.Mesh(new T.PlaneGeometry(186,130),new T.ShaderMaterial({uniforms:{image:{value:reflected.texture},clock},vertexShader:'varying vec3 wp;varying vec4 clip;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(wp,1.);}',fragmentShader:`varying vec3 wp;varying vec4 clip;uniform sampler2D image;uniform float clock;${noise}
 float drop(vec2 p,float id){float t=fract(clock*.34+id),r=length(p);return sin((r-t*.88)*92.)*exp(-pow((r-t*.88)*17.,2.))*(1.-t);}
 void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  vec2 p=wp.xz;
  vec3 view=normalize(cameraPosition-wp);
  vec2 slope=vec2(0.);
  float gust=fb(vec3(p*.47,clock*.27));
  for(int i=0;i<19;i++){
   float k=float(i),theta=1.16+1.07*sin(35.36*k)+.21*sin(k*7.);
   vec2 dir=vec2(cos(theta),sin(theta));
   float f=3.9*exp(.21*k),phase=dot(p,dir)*f-clock*sqrt(9.81*f)+k*13.8;
   slope+=dir*sin(phase+.86*gust)*(.0067-.00022*k);
  }
  slope*=.51+1.54*gust;
  vec2 grid=p*.72;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 q=floor(grid)+vec2(i,j);
   float k=hs(vec3(q,1.));
   vec2 delta=(grid-q-vec2(k,hs(vec3(q,3.))))/.72;
   slope+=normalize(delta)*drop(delta,k*5.)*.009;
  }
  vec2 along=normalize(view.xz);
  float dy=dot(slope,along),dx=dot(slope,vec2(-along.y,along.x));
  vec2 hit=vec2(1.-uv.x,uv.y)+vec2(dx*.89,dy*3.36);
  vec3 reflected=vec3(0.);
  for(int i=0;i<9;i++){
   float a=float(i)*2.4;
   reflected+=texture2D(image,clamp(hit+vec2(cos(a),sin(a))*vec2(.0011,.0035),.001,.999)).rgb/9.;
  }
  float f=.073+.91*pow(1.-max(.001,view.y-dy),5.);
  vec3 col=mix(vec3(.007,.019,.029),reflected*vec3(1.18,1.31,1.48),sqrt(f));
  // Extend radiance beyond the reflection frustum for steep short wave slopes.
  vec2 crossView=vec2(-along.y,along.x);
  float crossSlope=dot(slope,crossView);
  for(int k=0;k<10;k++){
   float j=float(k);
   vec2 source=j<4.?vec2(-9.12+j*1.31,4.05):vec2(2.18-(j-4.)*3.43,2.12);
   float height=j<4.?1.45:1.71;
   vec2 q=source-p;
   float travel=-dot(q,along);
   if(travel<.15)continue;
   float off=dot(q,crossView)+crossSlope*(6.+1.48*travel);
   float theta=height/travel-view.y+dy*2.21;
   float spread=.085+.012*travel;
   float weight=exp(-abs(off)/spread-abs(theta)*19.6);
   vec3 energy=j==0.||j==2.?vec3(3.54,.147,.018):j==9.?vec3(.11,.53,.43):vec3(1.73,.83,.33);
   col+=.69*weight*energy*(.28+.87*gust)*(.73+.61*sin(81.*dy));
  }
  gl_FragColor=vec4(col,1.);
 }
` }));water.rotation.x=-PI/2;scene.add(water);
 const full=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:0,depthTexture:new T.DepthTexture(w,h)}),post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const fx=new T.ShaderMaterial({uniforms:{image:{value:full.texture},depth:{value:full.depthTexture},focus:{value:13.8},pixel:{value:new T.Vector2(1/w,1/h)},clock},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 st;uniform sampler2D image,depth;uniform vec2 pixel;uniform float clock,focus;
 void main(){float d=texture2D(depth,st).x,z=.08*180./(180.-d*(180.-.08));float coc=clamp(abs(1./max(.1,z)-1./focus)*34.-.6,0.,9.);
 vec3 col=texture2D(image,st).rgb;
 for(int j=0;j<12;j++){float a=float(j)*2.39996,r=sqrt((float(j)+.5)/12.);col+=texture2D(image,st+vec2(cos(a),sin(a))*pixel*r*coc).rgb;}col/=13.;
 vec3 halation=vec3(0.);
 for(int k=0;k<19;k++){
   float j=float(k)+.5,a=j*2.39996;
   vec2 dir=vec2(cos(a),sin(a));
   halation+=max(vec3(0.),texture2D(image,st+dir*pixel*j*1.43).rgb-.76)/19.;
 }
 col+=halation*vec3(.26,.15,.13);
 float contact=0.;
 for(int j=0;j<16;j++){float a=float(j)*2.39996;vec2 p=vec2(cos(a),sin(a))*pixel*(2.+sqrt(float(j))*4.);float nd=texture2D(depth,st+p).x,nz=.08*180./(180.-nd*(180.-.08));float delta=z-nz;contact+=smoothstep(.009,.05,delta)*(1.-smoothstep(.13,.53,delta));}
 col*=1.-.52*contact/16.;
 for(int i=0;i<12;i++){float a=float(i)*2.4;vec2 p=vec2(cos(a),sin(a))*pixel*sqrt(float(i)+1.)*4.4;col+=max(vec3(0.),texture2D(image,st+p).rgb-.7)*.009;}col*=1.17-.68*dot(st-.5,st-.5);col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,.97);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=.021*(fract(52.982*fract(dot(gl_FragCoord.xy+clock*35.,vec2(.06711,.005837))))-.5);
 }`});post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));const aim=V();
 return {frame(t,i,u){const p=u*u*(3-2*u);camera.position.set(8.4-4.75*u,1.58+.17*p,11.69-.76*u);aim.set(-4.5-1.41*p,1.87-.19*p,1.47);camera.fov=34-.67*p;camera.lookAt(aim);camera.updateProjectionMatrix();clock.value=t;boat.position.set(-6.89+.11*Math.sin(.66*t),-.012+.022*Math.sin(2.14*t),3.46+.06*Math.sin(.91*t));boat.rotation.set(.009*Math.cos(t*2.18),.064+.018*Math.sin(.64*t),.006*Math.sin(t*1.4));bulbs.forEach(([light,power],k)=>light.intensity=power*(1+.043*Math.sin(t*5.43+k*1.48)));fx.uniforms.focus.value=camera.position.distanceTo(V(2.15,.9,2.0));
 mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);mirror.projectionMatrix.copy(camera.projectionMatrix);water.visible=false;renderer.setRenderTarget(reflected);renderer.render(scene,mirror);water.visible=true;renderer.setRenderTarget(full);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,lens);return renderer.domElement;
 }};
}
