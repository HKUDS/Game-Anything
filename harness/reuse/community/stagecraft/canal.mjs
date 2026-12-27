// MIT. Layout, geometry, materials and reflections adapted from the verified
// AGX Lanterns on the Canal 6.0.0 source. Original bytes and provenance are adjacent.
import {sampleCanalCamera} from './camera.mjs';

export function createCanalStage({THREE:T,renderer,width:w=960,height:h=640,
  seed:seedValue=3711,reflectionSize=[640,360],exposure=1.2}={}) {
 if(!T||!renderer)throw Error('Supply the host THREE module and WebGLRenderer.');
 let disposed=false,shadowReady=false;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,w/h,.08,180),V=(...a)=>new T.Vector3(...a),C=(c,s=1)=>new T.Color(c).multiplyScalar(s),PI=Math.PI;
 let seed=seedValue;const R=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
 const clock={value:0};scene.background=new T.Color(0x1a2942);scene.fog=new T.FogExp2(0x272825,.015);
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
 kind==='masonry'?`float pores=ns(wp*214.);
 float lime=fb(wp*vec3(3.,5.,2.4));
 float chips=fb(wp*vec3(66.,85.,44.));
 float soot=ns(wp*vec3(14.,.6,14.));
 float damp=smoothstep(.31,.59,lime-.14*wp.y+.34);
 float patina=.43+.97*chips+.39*(pores-.5)-.23*soot;
 diffuseColor.rgb*=patina*mix(vec3(.54,.5,.47),vec3(1.1,1.08,1.),smoothstep(.18,.59,lime));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.068,.063,.035),.68*damp);
 grit+=.0043*chips+.0022*pores+.005*lime;`:
 kind==='tile'?`float moss=fb(wp*vec3(3.,5.,3.));
 diffuseColor.rgb*=.31+.71*n+.27*fine;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.071,.039),smoothstep(.59,.78,moss)*.61);
 grit+=.0023*fine;`:
 kind==='bark'?`float peel=fb(wp*vec3(14.,5.,13.));
 float furrow=abs(fb(wp*vec3(78.,8.,77.)+1.3*peel)-.53);
 diffuseColor.rgb*=mix(vec3(.14,.13,.11),vec3(1.37,1.42,1.3),smoothstep(.012,.11,furrow))*(.27+1.1*peel);
 diffuseColor.rgb+=vec3(.055,.062,.039)*smoothstep(.62,.71,peel);
 grit=.013*furrow+.009*peel;`:
 kind==='wood'?`float grain=fb(wp*vec3(64.,1.1,94.));float stain=fb(wp*vec3(2.2,1.3,2.2));diffuseColor.rgb*=(.31+1.12*grain)*(.36+1.27*stain);// Eave shadow and darkened seams in the exposed cedar.
 if(wp.x>2.39&&wp.x<9.94&&wp.z>.96&&wp.z<2.01){
   diffuseColor.rgb*=1.-.66*smoothstep(2.91,3.69,wp.y);
   float course=fract((wp.x-2.41)/.164);
   float joint=smoothstep(.0,.086,min(course,1.-course));
   diffuseColor.rgb*=.67+.33*joint;
   diffuseColor.rgb*=1.-.31*exp(-abs(wp.y-1.11)*4.);
 }
 grit=.0026*grain;`:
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
  float pleat=.98+.055*sin(st.x*94.)+.024*sin(st.x*227.);
  float shade=.87+.25*st.y+.08*sin(st.x*4.7+st.y*2.+room*11.);
  float fiber=h(floor(st*vec2(650.,1200.)));
  float drape=1.-smoothstep(.09+room*.1,.17+room*.13,min(st.x,1.-st.x));
  float shelf=1.-.18*(1.-smoothstep(.012,.025,abs(st.y-(.28+room*.2))));
  vec3 col=vec3(.47,.405,.29)*pleat*shade*(.97+.06*fiber)*(.21+room*1.21);
  col*=mix(1.,.71,drape)*shelf;
  float shadowBand=.5+.5*sin(room*44.+st.x*4.8);
  col*=1.-.51*smoothstep(.73,.98,shadowBand)*(1.-smoothstep(.38,.81,st.y));
  col+=vec3(.24,.17,.08)*exp(-16.*length(st-vec2(.21+.57*room,.78)));
  col*=.82+.18*smoothstep(.04,.37,st.y);col*=1.-.09*step(.9,st.y);gl_FragColor=vec4(col,1.);
 }`});
 const sceneLight=new T.HemisphereLight(0x9fb8c4,0x605244,.38);scene.add(sceneLight);
 const sun=new T.DirectionalLight(0xa2b4d1,.31);sun.position.set(-7,13,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:14,bottom:-14,near:1,far:50});sun.shadow.normalBias=.012;sun.shadow.bias=-.00015;scene.add(sun);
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
 const lampMat=new T.MeshStandardMaterial({color:0x88724c,roughness:.9,emissive:0xffb45e,emissiveIntensity:.7});
 const leafG=new T.BufferGeometry();const lp=[],li=[];
 for(let j=0;j<=8;j++)for(let k=0;k<=2;k++){const t=j/8,s=k-1;lp.push(s*.041*Math.sin(PI*t)**.8,t*.27,.012*s*s*Math.sin(PI*t));if(j&&k){const p=j*3+k;li.push(p-4,p-3,p,p-4,p,p-1)}}leafG.setAttribute('position',new T.Float32BufferAttribute(lp,3));leafG.setIndex(li);leafG.computeVertexNormals();geoms.leaf=leafG;
 const leaf=new T.MeshStandardMaterial({color:0xffffff,roughness:.67,side:T.DoubleSide});leaf.onBeforeCompile=s=>{s.uniforms.clock=clock;s.vertexShader='uniform float clock;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 transformed.z+=sin(clock*1.2+instanceMatrix[3].x*4.+instanceMatrix[3].y)*position.y*.036;`)};
 const greens=[0x807539,0x564b29,0x5a6d3e,0x273e1d];
 const bronze=new T.MeshStandardMaterial({color:0x5c412c,metalness:.7,roughness:.39});
 const {sin,cos,abs,sqrt,floor}=Math;
 const basketM=material('Split cane',0x976840,.68,'wood');
 const brick=material('Grey fired brick',0xa19882,.83,'stone');
 const lime=material('Repointed masonry',0xb8a88f,.99,'masonry');
 const oak=material('Sun faded wood',0x785026,.82,'wood');
 const bulbs=[],lamps=[];
 const emitter=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)});
 const glow=emitter(7.8,6.84,3.86),gilt=emitter(.53,.31,.083),night=emitter(.006,.006,.004);
 const screens=[emitter(1.09,.81,.47),emitter(.85,.68,.33),emitter(2.74,2.19,1.96),glass,glass,night];
 function light(x,y,z,c,power,range){
  const lamp=new T.PointLight(c,power,range);lamp.position.set(x,y,z);
  if([1.59,5.41,10.11,-.92,2.58,17.26].includes(x)){
   lamp.castShadow=true;
   lamp.shadow.mapSize.set(512,512);
   lamp.shadow.camera.near=.18;
   lamp.shadow.camera.far=range;
   lamp.shadow.bias=-.0014;
   lamp.shadow.normalBias=.024;
   lamp.shadow.radius=2.1;
   lamp.shadow.camera.updateProjectionMatrix();
  }
  scene.add(lamp);bulbs.push([lamp,power]);
 }
 function lamp(x,y,z,high=false){
  const d=high?.086:.104;
  put('ball',x,y,z,d*.7,d*1.06,d*.69,glow);
  for(let k of [-1,1])put('pole',x,y+k*d*1.28,z,d*.65,.042,d*.65,iron);
  for(let j=0;j<6;j++)put('pole',x+cos(j*PI/3)*d,y,z+sin(j*PI/3)*d,.006,d*2.37,.006,iron);
  lamps.push([x,y,z]);
 }
 // Frontage dimensions measured in metres. The roof, gable return, openings
 // and walkway are built from different cross-sections for every plot.
 const plots=[
 [-6.2,5.3,.72,4.77,3.8,'inn'],[-.83,5.1,-1.52,3.22,4.18,'stall'],
 [6.17,7.52,1.15,3.98,5.4,'tea'],[12.1,4.18,.04,3.54,4.5,'brick'],
 [16.56,4.02,.92,4.15,5.1,'inn'],[20.78,3.87,-.44,3.06,3.92,'stall'],
 [26.6,6.07,-1.26,4.57,4.31,'tea'],[33.6,7.52,.24,5.67,4.44,'brick'],
 [41.41,7.74,-.7,3.67,5.3,'stall']];
 box(13,.42,-4.87,62,1.12,11.68,stone);
 function lattice(x,z,y,w,h,style,pane){
  if(pane)box(x,y,z,w,h,.046,pane);
  for(const s of [-1,1]){
   box(x+s*w*.5,y,z+.047,.071,h+.15,.123,wood);
   box(x,y+s*h*.5,z+.042,w+.16,.091,.121,wood);
   box(x+s*(w*.5-.082),y,z+.063,.021,h,.046,wood);
  }
  box(x,y-h*.5-.089,z+.078,w+.28,.099,.246,oak);
  if(style===0){
   const s=.173;
   for(let j=0;j<=h/s;j++)for(let i=0;i<w/s;i++){
    const u=x-w*.5+i*s,v=y-h*.5+j*s;
    for(let k of [-1,1]){
     const dy=k>0?v:v+s,dy2=k>0?v+s:v;
     if(v+s<=y+h*.5+.046&&u+s<=x+w*.5+.062)line([u,dy,z+.06],[u+s,dy2,z+.06],.011,wood);
    }
   }
  }else{
   for(let i=1;i<w/.119;i++)box(x-w*.5+i*.119,y,z+.081,.017,h,.026,wood);
   for(let k of [-.31,.12,.35])box(x,y+k*h,z+.084,w,.028,.023,wood);
  }
 }
 for(const [cx,W,z,y,D,kind] of plots){
  const begin=new Map(Array.from(batch,([key,b])=>[key,b.a.length]));
  const localLight=bulbs.length;
  let face=kind==='brick'?brick:kind==='tea'?oak:plaster;
  if(kind==='tea'){
   // The door and lit windows open onto a recessed shop.
   box(cx,(y+.97)*.5,z-D*.5-1.1,W,y-.97,D-2.2,plaster);
   for(let k of [-1,1])box(cx+k*(W*.5-.06),(y+.97)*.5,z-1.1,.12,y-.97,2.2,plaster);
   box(cx,1.,z-1.08,W,.13,2.24,wood);
   box(cx,3.06,z-1.07,W,.13,2.17,wood);
   box(cx,2.13,z-2.13,W-.4,1.81,.031,glass);
   for(let k=0;k<3;k++){
    let yc=1.26+.42*k;
    box(cx,yc,z-1.64,W-.6,.053,.38,oak);
    for(let j=-13;j<=13;j++){
     const u=cx+.246*j;
     let r=.059+.022*sin(j*731+k*14);
     if(sin(j*7.1+k*2.3)<-.42)continue;
     put('pole',u,yc+.14,z-1.61,r,.22,r,j%3===0?potMat:bronze);
     put('pole',u,yc+.26,z-1.61,r+.008,.018,r+.008,wood);
    }
   }
   box(cx+.28,1.48,z-.91,3.61,.87,.44,wood);
   box(cx+.28,1.93,z-.91,3.68,.061,.53,oak);
   for(let j of [-1,1]){
     const u=cx+1.56*j;
     line([u,2.69,z-.62],[u,3.,z-.62],.012,iron);
     put('ball',u,2.61,z-.62,.118,.115,.118,glow);
     light(u,2.49,z-.65,j>0?0xffdb90:0xe4f5ff,2.34,3.21);
   }
  }else box(cx,(y+.97)*.5,z-D*.5,W,y-.97,D,face);
  box(cx,.59,z-D*.5,W,1.16,D,stone);
  const ridge=R(.87,1.42),eave=D*.5+R(.56,.89);
  roof(cx,z-D*.5,W+.35,eave,y,ridge);
  for(let j=0;j<22;j++){
   const u=(j+.5)/22;
   box(cx,y-.06+ridge*u**1.6,z-D*.5,W,1.03*ridge/22,D*(1.-u)+.13,face);
  }
  for(const k of [-1,1]){
   let a=cx+k*(W*.5-.082);
   box(a,y*.5+.5,z+.048,.149,y-.88,.21,wood);
   for(let i=0;i<5;i++)box(a,1.12+.139*i,z+.11,.23,.127,.24,stone);
   for(let j=0;j<7;j++){
    let f=j/7;
    line([a,y+.06+ridge*f**1.6,z+.76-eave*f],[a,y+.06+ridge*((j+1)/7)**1.6,z+.76-eave*(j+1)/7],.062,roofMat);
   }
  }
  if(face===brick||kind==='tea'){
   for(let j=0;j<(y-.94)/.109;j++){
    for(let k=0;k<D/.269;k++){
     let b=z-(k+.5)*.269-(j%2)*.117+.021*sin(j*51.4)+.002*cos(k*1.4);
     box(cx-W/2-.014,1.03+j*.109+.005*sin(k*.61+j*.5),b,R(.038,.058),.103+.004*sin(k*71.3+j),.264,lime,C(0xfffced,R(.71,1.32)).getHex());
    }
   }
  }
  if(kind==='tea'){
   for(let k=0;k<W/.164;k++){
    const x=cx-W*.5+.082+k*.164;
    const tint=C(0xffffff,R(.51,1.09)).getHex(),rot=[0,0,R(-.002,.002)];
    const sep=(W-.42)/5,bay=Math.round((x-cx)/sep);
    if(Math.abs(x-cx-bay*sep)<.43&&Math.abs(bay)<=1){
     if(bay!==0)box(x,1.22,z+.043,.159,.46,.081,oak,tint,rot);
     box(x,(y+2.77)/2,z+.043,.159,y-2.77,.081,oak,tint,rot);
    }else box(x,y*.5+.5,z+.043,.159,y-.98,.081,oak,tint,rot);
   }
  }
  if(kind==='tea'){
   // Lime mortar, stepped flashing and a capped downspout at the gable.
   const gx=cx-W*.5-.107;
   for(let k=0;k<4;k++)box(gx-.02,y-.44+.075*k,z-D/2,.132,.072,D+.24,brick,0xb4a997);
   put('pole',gx,2.16,z+.08,.047,2.21,.047,iron);
   line([gx,3.25,z+.08],[gx,3.62,z+.65],.053,iron);
   for(let yy of [1.32,2.71,3.23])put('pole',gx,yy,z+.08,.056,.042,.056,bronze);
  }
  const bays=kind==='tea'?5:kind==='inn'?4:3;
  const step=(W-.42)/bays;
  for(let i=0;i<bays;i++){
   const x=cx+(i-(bays-1)*.5)*step;
   box(x-step*.48,1.93,z+.118,.084,1.92,.128,wood);
   if(kind==='stall'){
    box(x,1.95,z+.116,step-.081,1.88,.072,night);
    box(x,2.16,z+.179,step-.29,1.37,.027,i===1?screens[1]:glass);
    box(x,1.36,z+.42,step,.72,.63,oak);
    for(let j=0;j<3;j++){
     box(x,1.71+.31*j,z+.36,step-.04,.044,.36,wood);
     for(let k=0;k<6;k++){
      if(R()<.55)continue;let a=x+(k-2.5)*step/7,b=1.76+.31*j,r=R(.046,.093);
      put('ball',a,b+r,z+.39,r,1.16*r,r,k%3?potMat:stone);
      put('pole',a,b+r*2.18,z+.39,.049,.039,.049,oak);
     }
    }
    box(x,2.79,z+.41,step-.18,.031,.12,glow);
    for(let k=0;k<6;k++)box(x+(k-2.5)*step/6,2.72,z+.62,step/6-.015,.34+.046*sin(k),.036,k%3===0?oak:wood);
   }else if(i===(kind==='tea'?2:0)){
    if(kind!=="tea")box(x,1.98,z+.15,1.08,1.93,.061,night);
    if(kind!=="tea")box(x,1.92,z+.187,.74,1.8,.033,glass);
    for(let k of [-1,1]){
     box(x+k*.419,1.96,z+.32,.408,1.91,.074,wood,0xffffff,[0,k*1.12,0]);
     put('ball',x+k*.255,1.95,z+.496,.031,.031,.031,bronze);
    }
    if(kind==='tea'){
     line([x,3.4,z+.59],[x,2.87,z+.59],.006,iron);
     for(let j=0;j<6;j++)put('pole',x,2.81+j*.016,z+.59,.058-j*.007,.017,.058-j*.007,oak);
     put('ball',x,2.785,z+.59,.032,.047,.032,glow);
    }else lamp(x,2.86,z+.39);
   }else{
    let width=kind==='tea'?.86:step*.71;
    lattice(x,z+.141,2.11,width,kind==='inn'?.94:1.32,(kind==='tea'&&i===4)?1:i%2,kind==='tea'?(i===0?night:i===4?glass:null):screens[(i+floor(W))%6]);
    if(kind!=="tea"&&i%2===1)box(x-.55*width-.14,2.1,z+.272,width*.45,1.31,.037,wood,0xffffff,[0,.51,0]);
   }
   // Hinged plank shutters, raised panels, weather boards and lintel joinery.
   if(kind==='tea'&&i!==2){
    const w=.86, sill=1.44;
    for(const side of [-1,1]){
     const angle=-side*(.23+.51*(1+sin(x*2.34+side)));
     const hinge=x+side*(w*.5+.047),base=z+.268;
     function panel(d,v,off,sx,sy,sz,mat,tint=0xffffff){
      box(hinge+side*d*cos(angle)+off*sin(angle),v,base-side*d*sin(angle)+off*cos(angle),sx,sy,sz,mat,tint,[0,angle,0]);
     }
     for(let k=0;k<4;k++)panel(.029+k*.058,2.11,.0,.055,1.42,.041,wood,k%2?0xb4a698:0xede3d9);
     for(let a of [1.51,1.67,2.55,2.733]){
      panel(.116,a,.024,.235,.056,.022,oak);
      panel(.049,a,.041,.103,.031,.016,iron);
      panel(.019,a,.052,.018,.066,.023,bronze);
     }
     for(let a of [1.32,1.385,2.89])box(x,a,z+.226,w+.33,.029,.116,wood);
     box(x+side*.39,1.227,z+.23,.054,.36,.079,wood);
    }
    for(let j=0;j<7;j++)box(x,2.93+j*.039,z+.246-.007*j,1.07,.034,.04,wood,0xc4b690,[.28,0,0]);
   }
   if(kind==='inn')lattice(x,z+.11,y-.89,step*.78,1.1,1,i%3===1?glass:night);
   line([x,y-.37,z+.11],[x,y-.14,z+.64],.054);
  }
  // Carved lintels and beams sit in front of the panel seams.
  for(let i=0;i<Math.floor(W/.195);i++){
   const xx=cx-W*.5+.102+i*.195;
   box(xx,y-.178,z+.453,.071,.11,.76,wood,0xbcb8b2,[.129,0,0]);
   if(kind!=='tea')put('pole',xx,y-.139,z+.815,.029,.03,.029,wood,0x8f826d,[PI/2,0,0]);
  }
  if(kind==='tea'){
   // Concealed linear lights bounce off the weatherboards.
   for(let i=0;i<4;i++){
    const x=cx+(i-1.5)*1.76;
    light(x,y-.76,z+.97,0xffb722,[3.96,4.93,5.63,4.18][i],2.86);
   }
   // Sagging power run concealed below the eave.
   for(let k=0;k<3;k++){
    const at=f=>[cx-W*.5+W*f,y-.33-.041*k-.136*abs(sin(f*PI*3)),z+.49+.021*k];
    for(let j=0;j<63;j++)line(at(j/63),at((j+1)/63),.009,iron);
   }
   for(let b=0;b<7;b++)box(cx-3.11+b*.97,y-.272,z+.344,.83,.036,.04,gilt);
   for(let j=0;j<3;j++)box(cx,1.055+j*.123,z+.124,W,.109,.121,wood,0x9c9286);
   for(let i=0;i<7;i++){
    let a=cx-W*.5+.48+i*1.06;
    box(a,y-.39,z+.212,.163,.219,.332,wood);
    box(a,y-.33,z+.326,.391,.071,.299,oak);
    line([a,y-.77,z+.103],[a,y-.23,z+.56],.038,wood);
   }
  }
  if(kind==='tea'){
   // A continuous, slightly sagging copper rain channel and a shaded cap.
   for(let i=0;i<23;i++){
    const join=f=>[cx-W*.51+W*1.02*f,y-.128-.041*sin(PI*f),z+.823];
    line(join(i/23),join((i+1)/23),.069,iron);
    if(i%4===2)line(join(i/23),join((i+.13)/23),.076,bronze);
   }
   // Flush fascia conceals the roof timbers at the old storefront.
   box(cx,3.22,z+.23,W,.49,.123,oak,0xb3a097);
   box(cx,3.39,z+.36,W,.056,.352,wood);
   box(cx,y-.204,z+.783,W+.11,.32,.148,wood,0x756553);
   for(let j=0;j<5;j++){
    const a=cx+step*(j-2);
    box(a,3.19,z+.305,step-.04,.39,.034,oak,0xc4b498);
    for(let k of [-1,1])put('ball',a+step*.43*k,3.31,z+.329,.012,.012,.008,iron);
   }
  }
  box(cx,y-.24,z+.13,W,.187,.164,wood);
  box(cx,y-.061,z+.34,W,.082,.81,wood);
  if(kind==='inn')box(cx,3.08,z+.33,W,.21,.88,wood);
  const yaw=kind==='tea'?-.047:kind==='stall'?.093:kind==='inn'?.062:-.032;
  const local=new T.Matrix4().makeTranslation(cx,1,z)
    .multiply(new T.Matrix4().makeRotationY(yaw))
    .multiply(new T.Matrix4().makeRotationZ(.007*sin(cx*1.42)))
    .multiply(new T.Matrix4().makeTranslation(-cx,-1,-z));
  for(const [name,b] of batch)for(let i=begin.get(name)||0;i<b.a.length;i++)b.a[i][0].premultiply(local);
  for(let j=localLight;j<bulbs.length;j++)bulbs[j][0].position.applyMatrix4(local);
 }
 // Landing steps, piles and the open corridor. Vary bay spans and plank lengths.
 for(let j=0;j<8;j++)box(-.91,1.001-.133*j,1.07+.311*j,3.18,.157,.35,stone,0xf6ead6,[.01,0,.001*j]);
 for(const [lo,hi,edge,slope] of [[-9,-2.51,2.74,-.073],[.76,5.7,3.17,.068],[5.7,14.25,3.51,-.034],[14.25,22,3.18,-.095],[22,43,2.45,.022]]){
  let parts=Math.round((hi-lo)/(lo===5.7?1.78:1.58)),length=(hi-lo)/parts;
  const at=(x,y,v=0)=>[x,y,edge+(x-lo)*slope+v];
  for(let j=0;j<=parts;j++){
   let x=lo+j*length;
   const z=at(x,1)[2];
   for(let v of [-1.01,-.17]){
    put('pole',x,.417,z+v,.094,1.46,.091,wood,0x999288,[R(-.045,.045),0,R(-.019,.012)]);
    line(at(x,.22,v),at(x+.55,.872,v),.054,wood);
   }
   box(x,.874,z-1.21,.14,.13,2.57);
   if(j===parts)continue;
   for(let i=0;i<11;i++){
    let a=x+length*(i+.5)/11;
    box(a,1+R(-.009,.009),at(a,1)[2]-1.44,length/11-.003,.129,2.92,wood,C(0xffffff,R(.58,1.26)).getHex());
   }
   for(let y of [.89,1.14,1.73])line(at(x,y),at(x+length,y),y===.89?.105:.051);
   box(x,1.42,z,.103,.91,.106);
   box(x,1.862,z,.124,.059,.129,wood);
   for(let k of [1.19,1.71])put('ball',x,k,z+.06,.012,.012,.01,bronze);
   line(at(x,.21,-.22),at(x-.43,.84,-.22),.063,wood);
   if(j%2===0)line(at(x,.24,-.11),at(x+length,.15,-.11),.043,wood);
   if(lo>=.76&&lo<14.25){
    const bays=lo<5.7?7:8;
    const handed=j%2?1:-1;
    for(let i=0;i<bays;i++){
     const a=x+.19+i*(length-.38)/(bays-1);
     const peak=1.42+.017*sin(x+5*i);
     const b=a+handed*.152;
     line(at(a,1.15),at(b,peak),.021,wood);
     line(at(b,peak),at(a,1.71),.021,wood);
    }
    line(at(x,1.22),at(x+length,1.22),.017,wood);
    line(at(x,1.65),at(x+length,1.65),.017,wood);
   }else if(lo===14.25){
    line(at(x,1.38),at(x+length,1.38),.041);
   }else for(let i=1;i<6;i++){
    const a=x+length*i/6;
    line(at(a,1.14),at(a+.009*sin(21*a),1.73),.024);
   }
   if(j%2===1)box(x,.831,z+.018,.19,.036,.11,gilt);
  }
 }
 // Arch stones cut radially around the opening, with an unlit distant shore.
 const a=25.21,center=10.63,span=6.11;
 box(a,.96,1.17,3.5,2.12,5.18,brick);
 box(a,1.48,19.88,3.51,3.1,5.91,brick);
 for(let i=0;i<57;i++){
  const f=i/57,g=(i+1)/57;
  function arch(k,r,x=a){return [x,.14+(4.12+r)*sin(PI*k),center-(span+r)*cos(PI*k)]}
  let lo=arch(f,.42),hi=arch(g,.42),u=(i+.5)/57,tilt=-Math.atan2(hi[1]-lo[1],hi[2]-lo[2]);
  box(a,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,3.34,.94,Math.hypot(hi[1]-lo[1],hi[2]-lo[2])+.04,brick,C(0xbdb6a0,R(.59,1.22)).getHex(),[tilt,0,0]);
  line(arch(f,.024,a-1.69),arch(g,.024,a-1.69),.015,gilt);
  const z=arch(u,.71)[2],y=5.46-.061*(z-center)**2;
  if(y>hi[1])box(a,(y+hi[1])/2,z,3.29,y-hi[1],.46,brick);
 }
 for(let i=-21;i<=21;i++){
  const z=center+i*.39,y=5.49-.058*(z-center)**2;
  box(a,y,z,3.76,.23,.41,stone);
  const bottom=.16+4.76*sqrt(Math.max(0,1-((z-center)/(span+.42))**2));
  if(y>bottom)box(a,y-(y-bottom)/2,z,3.46,y-bottom+.25,.415,brick);
  if(i%3===0){
   box(a-1.61,y+.55,z,.19,1.21,.182,stone);
   box(a-1.61,y+1.18,z,.25,.094,.243,stone);
   put('ball',a-1.61,y+1.27,z,.098,.122,.098,stone);
   if(i<21){
    const q=5.49-.058*(z+1.17-center)**2;
    line([a-1.61,y+.36,z],[a-1.61,q+.36,z+1.17],.064,stone);
    for(let k=1;k<5;k++)box(a-1.61,y+.62+(q-y)*k/5,z+k*.234,.078,.69,.091,stone);
   }
   if(i<21)line([a-1.61,y+1,z],[a-1.61,6.49-.058*(z+1.17-center)**2,z+1.17],.084,stone);
  }
 }
 box(53,2,12,15,5,34,wood);
 for(let j=0;j<82;j++){
  const x=R(33,50),z=R(5,24),y=R(2,4.4);
  put('ball',x,y,z,2,1.56,2,wood,0x1b3123);
 }
 for(let i=0;i<7;i++)put('ball',R(36,43),R(1.2,1.71),R(3,9),.034,.063,.041,i%3?night:gilt);
 // Tapered branches with ridged bark. The last two orders carry leaf sprays.
 const bark=material('Old plane bark',0x433325,.96,'bark');
 const tv=[],ti=[];
 let treeSeed=4932;
 function tr(a=0,b=1){treeSeed=(Math.imul(1664525,treeSeed)+1013904223)>>>0;return a+(b-a)*treeSeed/4294967296}
 function tree(x,y,z,h,lean){
  const near=x===1.98, density=near?.37:tr(.54,.99);
  function limb(start,dir,r,depth){
   const axis=dir.clone().normalize(),across=axis.clone().cross(V(.19,.08,1)).normalize(),out=axis.clone().cross(across);
   const m=depth>2?13:6,N=depth>2?10:5;
   let point=start,phase=tr(0,7),joint=[],tangent=axis.clone();
   const k=tr(.16,.51),len=dir.length(),twist=tr(4.,8.);
   for(let i=0;i<=m;i++){
    const f=i/m;
    if(i){
     tangent.lerp(axis,.32).addScaledVector(across,k*(sin(phase+f*twist)+tr(-.7,.7))).addScaledVector(out,k*tr(-.78,.78)).normalize();
     point=point.clone().addScaledVector(tangent,len/m);
    }
    joint.push(point);
    const u=tangent.clone().cross(out).normalize(),v=tangent.clone().cross(u);
    for(let j=0;j<N;j++){
     const a=j*2*PI/N,R=r*(1.07-f*(depth?.51:.986)+.24*Math.exp(-12*f))*(1+.117*cos(5*a+phase+2*f))*tr(.94,1.06);
     let b=point.clone().addScaledVector(u,cos(a)*R).addScaledVector(v,sin(a)*R);
     let n=tv.length/3,q=j===0?n+N-1:n-1;
     tv.push(...b.toArray());
     if(i)ti.push(q-N,n-N,n,n,q,q-N);
    }
   }
   if(depth>0){
    const ct=depth===5?4:depth===4?4:depth===3?3:2;
    for(let j=0;j<ct;j++){
     const ang=j*2.4+phase+tr(-.48,.48),theta=j?tr(.53,1.37):tr(.09,.47);
     const child=axis.clone().multiplyScalar(cos(theta)).addScaledVector(across,sin(theta)*cos(ang)).addScaledVector(out,sin(theta)*sin(ang));
     child.y+=depth>=4?.19:tr(-.34,.17);
     child.normalize().multiplyScalar(len*tr(.49,.81));
     if(near&&depth===5)child.set(...[[.46,1.53,.16],[2.71,.77,.21],[-1.4,.86,.22],[.51,1.27,-.49]][j]);
     limb(j?joint[floor(tr(depth===5?.68:.35,.98)*m)]:point,child,r*(j?tr(.31,.55):.65),depth-1);
    }
   }else if(tr()<density){
    const a=tr(0,6.28),spread=tr(.2,.59);
    for(let i=0;i<42;i++){
     const f=spread*sqrt(tr()),b=a+i*2.4;
     put('leaf',point.x+f*cos(b),point.y+tr(-.13,.13)-.39*f,point.z+f*sin(b),tr(.31,.88),tr(.26,.58),1,leaf,greens[i%4],[b,f*3.,tr(-3,3)]);
    }
   }
  }
  limb(V(x,y,z),V(lean,h*(near?.54:tr(.29,.47)),.18),near?.112:tr(.13,.24),5);
 }
 tree(1.98,.97,2.54,6.78,.29);tree(12.54,.91,1.03,9.4,1.07);
 tree(18.92,.82,1.39,6.73,-.71);tree(-3.33,.89,1.77,5.6,-.43);
 tree(22.31,.87,2.38,7.66,1.72);tree(28.13,1.,8.9,8.4,-1.2);
 tree(29.,1.,14.4,9.1,.53);
 tree(6.3,1.,-1.6,6.9,2.1);
 tree(16.2,.96,-2.6,8.41,-.47);
 tree(26.7,1.,5.75,8.51,1.63);
 tree(33.7,1.,13.42,9.53,-.25);
 const stems=new T.BufferGeometry();
 stems.setAttribute('position',new T.Float32BufferAttribute(tv,3));stems.setIndex(ti);stems.computeVertexNormals();
 bark.side=T.DoubleSide;const trunk=new T.Mesh(stems,bark);trunk.castShadow=trunk.receiveShadow=true;scene.add(trunk);
 for(const [cx,cy,cz] of [[.8,1.03,1.37],[2.7,.61,2.43],[10.31,.83,2.47],[18.46,1.2,1.21]]){
  for(let i=0;i<450;i++){
   const k=i*2.4,r=R(.03,.78);
   put('leaf',cx+r*cos(k),cy+R(0,.91),cz+r*sin(k),R(.18,.63),R(.21,.66),1,leaf,greens[i%4],[R(-1,1),k,R(-1.6,1.6)]);
  }
 }
 for(const [x,z,y] of [[1.59,.31,3.39],[10.11,2.74,3.48],[13.73,2.43,2.89],[17.26,2.1,3.49],[20.48,2.21,3.16],[-3.14,2.26,3.12]]){
  if(x===13.73||x===1.59)continue;
  put('pole',x,(1+y)/2,z,.046,y-1,.046,iron);
  line([x,y,z],[x,y,z+.46],.048,iron);
  lamp(x,y-.17,z+.43,true);
  light(x,y-.21,z+.47,0xffefac,x<2?12.3:x<12?15.7:13.4,7.4);
 }
 for(const [x,y,z,col,pow] of [[1.59,3.49,-.54,0xffebba,6.58],[5.41,3.22,2.92,0xffc455,6.43],[1.18,2.63,.88,0xffe09c,4.47],[-.92,2.43,1.21,0xd1ddff,12.8],[11.87,.72,3.61,0xbfb541,3.1],[23.06,1.28,3.91,0xffdc95,2.05],[2.41,1.7,4.15,0xffcf83,1.32]]){
   light(x,y,z,col,pow,6.4);
 }
 for(const [x,y,z,amount] of [[2.58,4.38,2.67,26.5],[11.66,4.67,3.04,22.7],[18.81,4.39,2.7,17.6]]){
   light(x,y,z,0xfff6c9,amount*.98,6.31);
 }
 // Reflected footlights, mostly hidden under the landing.
 for(let j=0;j<11;j++){
  const x=3.43+j*2.12,z=3.37-(x-7.67)*.057;
  box(x,.734,z-.39,.17,.049,.079,iron);
  if(j%2===0)light(x,.36,z-.29,0xffec6a,[6.3,0,8.8,0,9.7,0,8.2,0,5.3,0,2.1][j],3.76);
 }
 // Stagger the stone steps, set reeds between the piles, keep open space under deck.
 for(let i=0;i<31;i++){
  let x=R(2.84,22.17),y=R(.01,.12),z=x<12?R(1.71,2.05):R(1.26,1.92);
  for(let k=0;k<13;k++)put('leaf',x+R(-.21,.21),y,z+R(-.17,.17),R(.2,.46),R(.73,1.4),1,leaf,greens[k%4],[R(-.42,.64),R(0,PI),R(-.71,.71)]);
 }
 const startBoat=new Map([...batch].map(([k,v])=>[k,v.a.length]));
 const hullPaint=material('Hull lacquer',0x38251e,.32,'wood');
 const tar=material('Canvas cover',0x211d18,.84,'wood');
 const boat=new T.Group();scene.add(boat);
 function gunwale(a,j,s){
  const b=1.-.73*a**4;
  return [a*3.23,.035+j*.089+.29*a**4,s*(.53+.037*j)*b];
 }
 for(let side of [-1,1]){
  for(let i=0;i<8;i++)box(side*(3.18-i*.041),.376+i*.058,0,.134,.072,.39+.046*i,wood);
 }
 for(let j=0;j<6;j++)for(let i=-25;i<25;i++){
  let l=i/25,r=(i+1)/25;
  for(let side of [-1,1]){
   let a=gunwale(l,j,side),b=gunwale(r,j,side);
   line(a,b,j===5?.044:.061,j===5?potMat:hullPaint);
  }
  box(3.23*l,.362+.25*l**4,0,.126,.064,1.19*(1.-.73*l**4),wood);
 }
 for(let side of [-1,1])box(side*3.19,.53,0,.116,.56,.489,hullPaint);

 // Open gunwales, narrow posts and a curved canopy made of woven bamboo.
 for(let k=-2;k<=2;k++){
  for(let side of [-1,1]){
   box(k*.825,.999,side*.608,.043,1.16,.042,wood);
   box(k*.825,.744,side*.608,.078,.231,.081,oak);
  }
 }
 for(let i=-9;i<=9;i++){
  const z=i*.082;
  box(0,1.638-.237*z*z,z,3.89,.044,.091,tar,0xffffff,[-Math.atan(-.474*z),0,0]);
 }
 for(let i=-2;i<=2;i++)box(i*.912,.61,0,.256,.094,1.16,wood);
 for(let side of [-1,1])box(0,1.49,side*.68,3.92,.124,.077,hullPaint);
 put('pole',-.57,.753,-.14,.046,.152,.046,gilt);
 for(let y of [.668,.838])put('pole',-.57,y,-.14,.059,.023,.059,bronze);
 for(let k=0;k<4;k++)put('pole',-.57+.049*sin(k*1.57),.753,-.14+.049*cos(k*1.57),.005,.17,.005,iron);
 for(const side of [-1,1]){
  box(0,.771,side*.614,3.52,.057,.064,wood);
  box(0,.64,side*.61,3.55,.19,.031,wood);
  for(let i=0;i<3;i++){
   const x=side*1.694;
   box(x,1.03,(i-1)*.456,.041,.942,.041,wood);
  }
  box(side*1.696,.69,0,.06,.269,1.25,hullPaint);
  box(side*1.699,1.366,0,.061,.051,1.25,wood);
  box(side*1.704,1.478,0,.059,.083,1.38,wood);
  for(let i=-8;i<=8;i++)box(side*1.701,1.42,i*.073,.026,.116,.012,oak);
  for(let i=0;i<19;i++){
   const x=-1.76+i*.196;
   box(x,1.377,side*.662,.16,.179,.019,i%5===1?wood:hullPaint);
   box(x,.62,side*.647,.014,.21,.022,oak);
  }
 }
 for(let k=0;k<59;k++){
  const a=-2.83+k*.096;
  box(a,.404+.25*(a/3.23)**4,0,.016,.016,1.09*(1.-.71*(a/3.23)**4),basketM);
 }
 for(const [key,{g,m,a}] of batch){
  const parts=a.splice(startBoat.get(key)||0);
  if(!parts.length)continue;
  const obj=new T.InstancedMesh(g,m,parts.length);
  parts.forEach(([mat,c],i)=>{obj.setMatrixAt(i,mat);obj.setColorAt(i,c)});
  boat.add(obj);
 }

 for(let j=-1;j<=1;j++)for(const sign of [-1,1]){
   const m=new T.Mesh(new T.BoxGeometry(.73,.46,.022),hullPaint);
   m.position.set(j*.813,1.13,sign*.61);
   if(sign===-1||j===0)boat.add(m);
 }
 // Cabin screens and half-open doors.
 for(let end of [-1,1]){
  const frame=new T.Group();
  for(let k=-3;k<=3;k++){
   const stick=new T.Mesh(new T.BoxGeometry(.027,.52,.012),wood);
   stick.position.set(0,0,k*.052);frame.add(stick);
  }
  frame.position.set(end*1.71,1.1,-.44);boat.add(frame);
 }
 const oar=new T.Group();oar.position.set(-2.19,.753,.24);boat.add(oar);
 const shaft=new T.Mesh(new T.CylinderGeometry(.022,.031,3.86,10),wood);shaft.rotation.x=PI/2;shaft.position.z=.92;oar.add(shaft);
 const paddle=new T.Mesh(new T.BoxGeometry(.157,.057,.72),oak);paddle.position.z=2.53;oar.add(paddle);
 // Bow line to the walkway, sagging under its own weight.
 const cord=new T.Mesh(new T.CylinderGeometry(.016,.016,1,8),basketM);
 const mooring=new T.InstancedMesh(cord.geometry,cord.material,20);scene.add(mooring);
 const fixed=V(7.39,1.43,3.47),up=V(0,1,0);
 function tie(){
  boat.updateMatrixWorld();
  const q=boat.localToWorld(V(3.14,.724,0));
  let last=q;
  for(let i=1;i<=20;i++){
   const v=q.clone().lerp(fixed,i*.05);v.y-=.44*sin(i*PI/20);
   tmp.position.copy(v).lerp(last,.5);tmp.scale.set(1,v.distanceTo(last)*1.03,1);
   tmp.quaternion.setFromUnitVectors(up,v.clone().sub(last).normalize());tmp.updateMatrix();
   mooring.setMatrixAt(i-1,tmp.matrix);last=v;
  }
  mooring.instanceMatrix.needsUpdate=true;
 }
 const boat2=boat.clone();scene.add(boat2);boat2.position.set(-3.22,0,4.68);boat2.rotation.y=-.089;
 const deckLight=new T.PointLight(0xffb96b,.17,2.34);deckLight.position.set(-.53,.898,-.09);boat.add(deckLight);
 for(const {g,m,a}of batch.values()){const mesh=new T.InstancedMesh(g,m,a.length);a.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)});mesh.receiveShadow=true;mesh.castShadow=!m.isMeshBasicMaterial;scene.add(mesh)}batch.clear();
 // Blue-hour sky with a band of warm haze over the rooftops.
 const skyDome=new T.Mesh(new T.SphereGeometry(115,44,26),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:noise+`varying vec3 d;void main(){
    vec3 dir=normalize(d);float t=exp(-abs(dir.y)*6.);
    float mist=fb(dir*vec3(7.,32.,8.));
    vec3 sky=mix(vec3(.029,.041,.069),vec3(.186,.171,.201),t*(.55+.79*mist));
    gl_FragColor=vec4(sky,1.);
  }`
 }));
 scene.add(skyDome);
 const reflected=new T.WebGLRenderTarget(reflectionSize[0],reflectionSize[1],{type:T.HalfFloatType}),mirror=camera.clone();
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
   slope+=dir*sin(phase+.86*gust)*(.0042-.000147*k);
  }
  slope*=.27+.68*gust;
  vec2 grid=p*.72;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 q=floor(grid)+vec2(i,j);
   float k=hs(vec3(q,1.));
   vec2 delta=(grid-q-vec2(k,hs(vec3(q,3.))))/.72;
   slope+=normalize(delta)*drop(delta,k*5.)*.006;
  }
  vec2 offset=p-vec2(3.92+.14*cos(.54*clock),5.78+.09*sin(.61*clock));
  float distanceHull=length(offset*vec2(.28,1.))-.7;
  slope+=normalize(offset*vec2(.078,1.))*.011*sin(23.*distanceHull-4.3*clock)*exp(-abs(distanceHull)*1.19);
  vec2 along=normalize(view.xz);
  float dy=dot(slope,along),dx=dot(slope,vec2(-along.y,along.x));
  vec2 hit=vec2(1.-uv.x,uv.y)+vec2(dx*.84,dy*2.51);
  vec3 reflected=vec3(0.);
  for(int i=0;i<9;i++){
   float a=float(i)*2.4;
   reflected+=texture2D(image,clamp(hit+vec2(cos(a),sin(a))*vec2(.0011,.0035),.001,.999)).rgb/9.;
  }
  float f=.026+.79*pow(1.-max(.001,view.y-dy),5.);
  vec3 col=mix(vec3(.009,.017,.012)+vec3(.123,.121,.012)*exp(-abs(wp.z-3.18)*1.09)*smoothstep(2.8,9.,wp.x)*(1.-smoothstep(18.,23.,wp.x))*(.23+.95*gust),reflected*vec3(.55,.68,.49),sqrt(f));

  // A grazing ray may miss the lamp reflection in the mirrored frustum.
  vec2 across=vec2(-along.y,along.x);
  for(int j=0;j<6;j++){
   if(j==2||j==0)continue;
   vec3 pt=j==0?vec3(1.59,3.22,.74):j==1?vec3(10.11,3.31,3.17):j==2?vec3(13.73,2.72,2.86):j==3?vec3(17.26,3.32,2.53):j==4?vec3(20.48,2.99,2.64):vec3(-3.14,2.95,2.69);
   vec2 q=pt.xz-p;
   float travel=-dot(q,along);
   if(travel<.14)continue;
   float off=dot(q,across)+dx*travel*1.23;
   float theta=pt.y/travel-view.y+dy*2.;
   col+=vec3(.52,.431,.25)*exp(-abs(off)/(.044+.007*travel)-abs(theta)*14.7);
  }
  float wake=distanceHull-.08;
  float shade=smoothstep(-.11,.31,wake);
  col*=.41+.59*shade;
  col*=.82+.39*gust;
  gl_FragColor=vec4(col,1.);
 }
` }));water.rotation.x=-PI/2;scene.add(water);
 const full=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:0,depthTexture:new T.DepthTexture(w,h)}),post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 full.texture.generateMipmaps=true;
 full.texture.minFilter=T.LinearMipmapLinearFilter;
 const fx=new T.ShaderMaterial({uniforms:{image:{value:full.texture},depth:{value:full.depthTexture},focus:{value:13.8},pixel:{value:new T.Vector2(1/w,1/h)},clock},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 st;uniform sampler2D image,depth;uniform vec2 pixel;uniform float clock,focus;
 void main(){float d=texture2D(depth,st).x,z=.08*180./(180.-d*(180.-.08));float coc=clamp(abs(1./max(.1,z)-1./focus)*41.+1.36,.76,5.2);
 vec3 col=texture2D(image,st).rgb;
 for(int j=0;j<12;j++){float a=float(j)*2.39996,r=sqrt((float(j)+.5)/12.);col+=texture2D(image,st+vec2(cos(a),sin(a))*pixel*r*coc).rgb;}col/=13.;
 // Integrate finite lens scatter from increasingly low-pass filtered HDR levels.
 vec3 halo=vec3(0.);
 for(int k=0;k<12;k++){
   float a=(float(k)+.5)*2.39996;
   vec2 tap=pixel*vec2(cos(a),sin(a))*sqrt(float(k)+.5);
   vec3 core=textureLod(image,st+tap*2.7,2.2).rgb;
   vec3 nearGlow=textureLod(image,st+tap*7.4,3.85).rgb;
   vec3 farGlow=textureLod(image,st+tap*19.,5.35).rgb;
   halo+=max(vec3(0.),min(vec3(6.),core)-.44)*.031;
   halo+=max(vec3(0.),min(vec3(3.),nearGlow)-.19)*.037;
   halo+=max(vec3(0.),min(vec3(1.8),farGlow)-.069)*.029;
 }
 col+=halo*vec3(1.04,.96,.68);
 float contact=0.;
 for(int j=0;j<16;j++){float a=float(j)*2.39996;vec2 p=vec2(cos(a),sin(a))*pixel*(2.+sqrt(float(j))*4.);float nd=texture2D(depth,st+p).x,nz=.08*180./(180.-nd*(180.-.08));float delta=z-nz;contact+=smoothstep(.009,.05,delta)*(1.-smoothstep(.13,.53,delta));}
 col*=1.-.68*contact/16.;
 col*=1.88-1.61*dot(st-.5,st-.5);col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,.97);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 vec3 toned=gl_FragColor.rgb;
 float luma=dot(toned,vec3(.21,.72,.07));
 gl_FragColor.rgb=mix(vec3(luma),toned,.87)*vec3(.998,1.018,.993)+vec3(.018,.011,.028);
 gl_FragColor.rgb+=vec3(.036,.032,.02)*smoothstep(.52,.92,luma);gl_FragColor.rgb+=.032*(fract(52.982*fract(dot(gl_FragCoord.xy+clock*35.,vec2(.06711,.005837))))-.5);
 }`});post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));const aim=V();


 function update(t) {
  clock.value=t;
  boat.position.set(3.92+.14*cos(.54*t),.019*sin(t*2.33),5.78+.09*sin(.61*t));
  boat.rotation.set(.013*sin(2.63*t),-.193+.027*sin(.42*t),.006*cos(1.93*t));
  tie();boat2.position.y=.023*sin(2.41*t+.29);
  oar.rotation.set(.346+.018*sin(2.3*t),.08+.016*cos(t*1.3),.13);
 }
 function render({seconds=0,progress=.5,view=camera,animateCamera=true,postprocess=true}={}) {
  if(disposed)throw Error('This canal stage has been disposed.');
  update(seconds);
  if(animateCamera)sampleCanalCamera({camera:view,progress,seconds});
  view.getWorldDirection(aim);aim.add(view.position);
  const target=renderer.getRenderTarget();
  const saved={toneMapping:renderer.toneMapping,toneMappingExposure:renderer.toneMappingExposure};
  const shadows={enabled:renderer.shadowMap.enabled,autoUpdate:renderer.shadowMap.autoUpdate,
    needsUpdate:renderer.shadowMap.needsUpdate,type:renderer.shadowMap.type};
  try {
   renderer.toneMapping=T.ACESFilmicToneMapping;
   renderer.toneMappingExposure=exposure;
   renderer.shadowMap.enabled=true;
   renderer.shadowMap.autoUpdate=false;
   renderer.shadowMap.needsUpdate=!shadowReady;
   renderer.shadowMap.type=T.PCFSoftShadowMap;
   mirror.position.copy(view.position);mirror.position.y=-view.position.y;
   mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);
   mirror.projectionMatrix.copy(view.projectionMatrix);
   water.visible=false;
   renderer.setRenderTarget(reflected);renderer.render(scene,mirror);
   water.visible=true;
   renderer.setRenderTarget(postprocess?full:target);renderer.render(scene,view);
   if(postprocess){renderer.setRenderTarget(target);renderer.render(post,lens);}
   shadowReady=true;
   return renderer.domElement;
  }finally {
   water.visible=true;renderer.setRenderTarget(target);
   Object.assign(renderer,saved);Object.assign(renderer.shadowMap,shadows);
  }
 }
 function resize(width,height) {
  camera.aspect=width/height;camera.updateProjectionMatrix();
  full.setSize(width,height);fx.uniforms.pixel.value.set(1/width,1/height);
 }
 function setLighting({exposure:next=exposure,ambient=sceneLight.intensity,sunlight=sun.intensity,lanterns=1}={}) {
  exposure=next;sceneLight.intensity=ambient;sun.intensity=sunlight;
  for(const [light,power] of bulbs)light.intensity=power*lanterns;
  shadowReady=false;
 }
 function dispose() {
  if(disposed)return;disposed=true;
  const geometries=new Set(),materials=new Set(),textures=new Set();
  for(const root of [scene,post])root.traverse(node=>{
   if(node.geometry)geometries.add(node.geometry);
   if(node.isInstancedMesh)node.dispose();
   for(const mat of Array.isArray(node.material)?node.material:[node.material])if(mat){
    materials.add(mat);for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
   }
  });
  for(const x of geometries)x.dispose();for(const x of materials)x.dispose();for(const x of textures)x.dispose();
  for(const light of [sun,...bulbs.map(([light])=>light)])light.shadow?.dispose?.();
  reflected.dispose();full.depthTexture?.dispose();full.dispose();scene.clear();post.clear();
 }
 sampleCanalCamera({camera,progress:.5});
 return {scene,camera,water,boats:[boat,boat2],lights:{ambient:sceneLight,sun},
  materials:{plaster,wood,roof:roofMat,stone,moss},update,render,resize,setLighting,dispose};
}
