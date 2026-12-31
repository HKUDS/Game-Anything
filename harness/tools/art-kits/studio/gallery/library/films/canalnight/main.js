import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// Buildings, tiles, joinery, canal masonry and all materials are made in code.
export function movie(width,height){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(width,height,false);renderer.setPixelRatio(1);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,width/height,.05,180);
 const fogColor=0x627b89;scene.fog=new T.FogExp2(fogColor,.013);
 scene.background=new T.Color(fogColor);
 const sky=new T.Mesh(new T.SphereGeometry(150,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 ray;void main(){vec3 d=normalize(ray);float h=smoothstep(-.1,.8,d.y);vec3 c=mix(vec3(.315,.395,.425),vec3(.061,.119,.191),h);float n=sin(d.z*38.+sin(d.x*17.))*sin(d.x*59.);c+=.005*n;gl_FragColor=vec4(c,1.);#include <colorspace_fragment>\n}'}));
 sky.material.fragmentShader=sky.material.fragmentShader.replace(';#include',';\n#include');scene.add(sky);
 let seed=40217;const R=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296;};
 const C=(c,k=1)=>new T.Color(c).multiplyScalar(k),V=(...p)=>new T.Vector3(...p),PI=Math.PI;
 const noise=`float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise3(vec3 p){vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(q),hash3(q+vec3(1,0,0)),f.x),mix(hash3(q+vec3(0,1,0)),hash3(q+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(q+vec3(0,0,1)),hash3(q+vec3(1,0,1)),f.x),mix(hash3(q+vec3(0,1,1)),hash3(q+1.),f.x),f.y),f.z);}
 float fb(vec3 p){return .5*noise3(p)+.26*noise3(p*2.19)+.14*noise3(p*5.31)+.07*noise3(p*11.13)+.03*noise3(p*27.3);}`;
 function finish(name,color,rough,kind){
  const m=new T.MeshStandardMaterial({name,color,roughness:rough});
  m.customProgramCacheKey=()=>name;
  m.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <project_vertex>',`vec4 local=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    local=instanceMatrix*local;
    #endif
    wp=(modelMatrix*local).xyz;
    #include <project_vertex>`);
   s.fragmentShader='varying vec3 wp;\n'+noise+'\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float fine=noise3(wp*260.);float n=fb(wp*4.);
    ${kind==='wall'?`float wet=exp(-max(0.,wp.y-.25)*1.8);float mold=fb(wp*vec3(5.,1.4,5.));
    diffuseColor.rgb*=.72+.4*n+.1*fine;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.089,.064),wet*(.4+.4*mold));
    float crack=pow(1.-abs(noise3(wp*vec3(19.,1.,19.))-.5)*2.,25.)*.08;
    diffuseColor.rgb*=1.-crack;
    float grain=.0023*(noise3(wp*150.)+n);`:
    kind==='wood'?`float grainPattern=fb(wp*vec3(4.,.32,20.))* .67+ .33*noise3(wp*vec3(96.,1.6,136.));
    diffuseColor.rgb*=.29+1.19*grainPattern;
    float grain=.0032*grainPattern;`:
    `diffuseColor.rgb*=.61+.54*n+.18*fine;float grain=.0028*noise3(wp*93.);`}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
    normal=normalize(abs(det)*normal-sign(det)*(dFdx(grain)*r1+dFdy(grain)*r2));`);
  };return m;
 }
 const plaster=finish('Limewash',0xb8b7aa,.96,'wall');
 const wood=finish('Old elm',0x483628,.78,'wood');
 const tile=finish('Clay roof',0x263034,.91,'roof');
 const stone=finish('Water worn granite',0x555b55,.91,'stone');
 const slate=finish('Wet paving',0x586263,.38,'stone');
 const brick=finish('Grey brick',0x74776e,.88,'stone');
 const metal=new T.MeshStandardMaterial({color:0x302c25,roughness:.59,metalness:.5});
 const paper=new T.MeshStandardMaterial({color:0xa48a5e,roughness:.84,emissive:0xffbb6b,emissiveIntensity:.52,side:T.DoubleSide});
 const glass=new T.MeshStandardMaterial({color:0x3a453e,roughness:.24,metalness:.11});
 const batches=new Map(),o=new T.Object3D();
 const geoms={box:new T.BoxGeometry(),sphere:new T.SphereGeometry(1,20,12),pole:new T.CylinderGeometry(1,1,1,12)};
 function put(type,p,scale,mat,color=0xffffff,rot=[0,0,0]){
  const key=type+mat.id;
  if(!batches.has(key))batches.set(key,{g:geoms[type],mat,items:[]});
  o.position.set(...p);o.scale.set(...scale);o.rotation.order="YXZ";o.rotation.set(...rot);o.updateMatrix();
  batches.get(key).items.push([o.matrix.clone(),C(color)]);
 }
 const box=(x,y,z,w,h,d,m=wood,c=0xffffff,rot)=>put('box',[x,y,z],[w,h,d],m,c,rot);
 function line(a,b,r,mat=wood,color=0xffffff){
  const p=V(...a),q=V(...b);o.position.copy(p).add(q).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),q.clone().sub(p).normalize());o.scale.set(r,p.distanceTo(q),r);o.updateMatrix();
  const k='pole'+mat.id;if(!batches.has(k))batches.set(k,{g:geoms.pole,mat,items:[]});batches.get(k).items.push([o.matrix.clone(),C(color)]);
 }
 // Roof tile has a genuine curved cross section and overlapping lips.
 {
  const pos=[],uv=[],idx=[];
  for(let j=0;j<=3;j++)for(let k=0;k<=10;k++){
   const a=(k/10-.5)*PI*1.09;
   pos.push(.089*Math.sin(a),.061*Math.cos(a)+j*.0025,j*.38/3);uv.push(k/10,j/3);
   if(j&&k){const p=j*11+k;idx.push(p-12,p-11,p,p-12,p,p-1)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();geoms.roof=g;
 }
 scene.add(new T.HemisphereLight(0xb8d3ed,0x434637,1.3));
 const sun=new T.DirectionalLight(0xe4eaff,1.32);sun.position.set(-15,18,-20);sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-22,right:22,top:24,bottom:-24,near:1,far:65});sun.shadow.bias=-.0001;sun.shadow.normalBias=.026;sun.shadow.radius=4;scene.add(sun);
 const distant=new T.DirectionalLight(0xffd3a2,.38);distant.position.set(10,5,-70);scene.add(distant);
 const lamps=[],lightSpots=[];
 function lantern(x,y,z,s=1){
  put('sphere',[x,y,z],[.19*s,.29*s,.19*s],paper);
  for(let j=0;j<16;j++){
   const a=j*2*PI/16;
   line([x+.18*s*Math.sin(a),y-.22*s,z+.18*s*Math.cos(a)],[x+.19*s*Math.sin(a),y+.22*s,z+.19*s*Math.cos(a)],.0045*s,wood);
  }
  for(const sign of [-1,1])put('pole',[x,y+sign*.269*s,z],[.091*s,.045*s,.091*s],wood);
  line([x,y+.29*s,z],[x,y+.76*s,z],.008,wood);
  for(let k=0;k<8;k++)line([x+R(-.02,.02)*s,y-.28*s,z+R(-.02,.02)*s],[x+R(-.03,.03)*s,y-.52*s,z+R(-.03,.03)*s],.003*s,wood,0x9f6547);
  lamps.push([x,y,z,.8*s]);
 }
 function point(x,y,z,power=5){const l=new T.PointLight(0xffbc7e,power,8,2);l.position.set(x,y,z);scene.add(l);}
 // Granite embankments show individually offset courses and stair landings.
 for(const sign of [-1,1]){
  box(sign*7.9,-.2,-23,8,.3,98,stone);
  for(let row=0;row<4;row++)for(let j=0;j<94;j++){
   const z=20-j*.88+(row%2)*.44;
   box(sign*4.12,.09+row*.205,z,.52,.192,.852,stone,C(0xffffff,R(.72,1.2)).getHex(),[0,R(-.009,.009),0]);
  }
  for(let j=0;j<105;j++)box(sign*4.12,.858,20-j*.79,.73,.13,.765,stone,C(0xffffff,R(.8,1.15)).getHex());
  for(let j=0;j<172;j++)for(let k=0;k<3;k++)box(sign*(4.6+k*.39),.805,20-j*.49,.38,.065,.47,slate,C(0xffffff,R(.76,1.16)).getHex());
  for(let row=0;row<4;row++)for(let j=0;j<9;j++){
   const z=9-j*.21;box(sign*(3.96-.19*row),.75-row*.17,z,.45,.16,.205,stone);
  }
 }
 function roof(cx,cz,span,len,y,h){
  const rows=Math.ceil(span/.31),cols=Math.ceil(len/.18);
  for(const side of [-1,1])for(let j=0;j<rows;j++){
   const v=j/rows,u=1-v;
   const x=cx+side*span*u,yy=y+h*v*v;
   const theta=-side*Math.atan(2*h*v/span);
   for(let k=0;k<cols;k++){
    const z=cz+(k-cols/2)*.18;
    put('roof',[x,yy,z],[1,1,1],tile,C(0xffffff,R(.68,1.22)).getHex(),[-Math.atan(2*h*v/span),-side*PI/2,0]);
   }
  }
  // Weathered ridge caps, ridge ends and exposed eave rafters.
  for(let k=0;k<Math.ceil(len/.28);k++){
   const z=cz-len/2+k*.28;
   put('pole',[cx,y+h+.065,z],[.075,.3,.075],tile,0xffffff,[PI/2,0,0]);
  }
  for(const side of [-1,1]){
   box(cx+side*span,y-.14,cz,.13,.18,len+.15,wood);
   for(let k=0;k<cols;k++)line([cx+side*(span-.02),y-.18,cz+(k-cols/2)*.18],[cx+side*(span-.51),y+.01,cz+(k-cols/2)*.18],.031,wood);
  }
 }
 function window(x,y,z,sign,w=1.15,h=1.45,lit=true){
  const panel=lit?paper:glass;
  box(x,y,z,.035,h,w,panel,lit?C(0xffffff,R(.8,1.14)).getHex():0xffffff);
  for(const s of [-1,1]){
   box(x-sign*.025,y+s*h/2,z,.085,.06,w+.13,wood);box(x-sign*.025,y,z+s*w/2,.085,h,.057,wood);
  }
  const divisions=Math.round(w/.16);
  for(let j=1;j<divisions;j++)box(x-sign*.044,y,z-w/2+j*w/divisions,.025,h,.014,wood);
  for(let j=1;j<4;j++)box(x-sign*.046,y-h/2+j*h/4,z,.026,.013,w,wood);
  // Thin diagonal lattice at the upper third, carved sill and lintel.
  for(let j=0;j<Math.floor(w/.23);j++)for(const s of [-1,1])line([x-sign*.055,y+.21,z-w/2+j*.23],[x-sign*.055,y+.44,z-w/2+j*.23+s*.12],.007,wood);
  box(x-sign*.04,y-h/2-.07,z,.21,.09,w+.23,wood);box(x-sign*.04,y+h/2+.085,z,.16,.09,w+.21,wood);
 }
 let houseIndex=0;
 for(const sign of [-1,1]){
  let z=16;
  while(z> -64){
   const len=R(4.7,7.4),cz=z-len/2,gap=R(.06,.23),h=R(3.7,4.5)+(houseIndex%5===0?.5:0),depth=R(4.1,5.3),cx=sign*(5.8+depth/2);
   const front=sign*5.65;
   box(cx,.54+h/2,cz,depth,h,len-.08,plaster,C(0xffffff,R(.84,1.13)).getHex());
   for(let k=0;k<6;k++)for(let j=0;j<Math.ceil(len/.4);j++)box(front-sign*.02,.95+k*.15,cz-len/2+(j+.5)*.4+(k%2)*.16,.07,.143,.38,brick,C(0xffffff,R(.7,1.11)).getHex());
   box(front-sign*.06,2.95,cz,.13,.17,len,wood);
   box(front-sign*.07,1.73,cz,.16,.08,len,wood);
   const windows=Math.floor(len/1.51);
   for(let j=0;j<windows;j++){
    const zz=cz-len/2+(j+.53)*len/windows;
    const lit=R()<.7;
    window(front-sign*.07,2.25,zz,sign,.98,1.22,lit);
    if(h>4.4)window(front-sign*.07,4.05,zz,sign,.72,.67,R()<.7);
    if(j===1){lantern(front-sign*.34,2.76,zz+.61,.79);if(houseIndex%3===0)point(front-sign*.5,2.65,zz,5.4);}
   }
   // Timber columns and drainage rain chain.
   for(const end of [-1,1]){
    put('pole',[front-sign*.18,2.36,cz+end*(len/2-.11)],[.09,3.07,.09],wood);
    for(let k=0;k<32;k++)put('pole',[front-sign*.58,3.95-k*.089,cz+end*(len/2-.15)],[.008,.091,.008],metal);
   }
   roof(cx,cz,depth/2+.62,len+.62,h+.53,R(.82,1.16));
   if(houseIndex%3===1){
    box(cx+sign*.6,h+1.5,cz+len*.26,.54,1.8,.61,brick);
    box(cx+sign*.6,h+2.4,cz+len*.26,.63,.13,.71,stone);
   }
   // Hinged shutters, rain streaks and projecting awnings vary per facade.
   if(houseIndex%3===0){
    const zz=cz-len*.22;
    for(const ss of [-1,1]){
     box(front-sign*.28,2.25,zz+ss*.64,.055,1.27,.25,wood,0xffffff,[0,ss*.65,0]);
     for(let k=0;k<11;k++)box(front-sign*.32,1.69+k*.105,zz+ss*.64,.04,.058,.25,wood);
    }
   }
   if(houseIndex%4===1){
    for(let k=0;k<7;k++)box(front-sign*(.15+k*.075),2.98-k*.029,cz+.9,.083,.051,1.5,wood);
    for(const end of [-1,1])line([front,2.4,cz+.9+end*.61],[front-sign*.63,2.82,cz+.9+end*.61],.022,wood);
   }
   for(const end of [-1,1]){
    // Timber triangle closes the roof gable.
    const shape=new T.Shape();shape.moveTo(-depth/2,0);shape.lineTo(depth/2,0);shape.lineTo(0,1.04);shape.closePath();
    const g=new T.ShapeGeometry(shape),m=new T.Mesh(g,plaster);m.position.set(cx,h+.53,cz+end*len/2);if(end<0)m.rotation.y=PI;scene.add(m);
   }
   if(houseIndex%4===0){
    for(let j=0;j<9;j++)box(front-sign*.17,1.08+j*.184,cz+.5,.1,.174,1.02,wood);
    box(front-sign*.21,2.05,cz+.5,.2,.08,1.13,wood);
   }
   z-=len+gap;houseIndex++;
  }
 }
 // A modest stone arch bridge frames the vanishing point.
 const bridgeZ=-25.5;
 for(const side of [-1,1]){
  const pts=[],idx=[];
  const thick=.46,rad=4.15,baseY=.25;
  for(let j=0;j<=60;j++){
   const a=PI*j/60;
   const x=rad*cos(a),y=baseY+1.9*sin(a),upper=y+thick;
   for(const yy of [y,upper])pts.push(x,yy,bridgeZ+side*.78);
   if(j){const p=j*2;idx.push(p-2,p-1,p+1,p-2,p+1,p);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,stone);m.material.side=T.DoubleSide;scene.add(m);
 }
 for(let j=0;j<52;j++){
  const x=-4.4+j*.173,y=.6+1.86*sqrt(1-(Math.min(1,Math.abs(x)/4.5))**2);
  box(x,y,bridgeZ,.173,.2,1.78,stone);
  for(const s of [-1,1]){
   if(j%4===0){box(x,y+.39,bridgeZ+s*.9,.12,.8,.12,stone);put('sphere',[x,y+.82,bridgeZ+s*.9],[.105,.105,.105],stone);}
   if(j<51){const xx=x+.173,yy=.6+1.86*sqrt(1-(Math.min(1,Math.abs(xx)/4.5))**2);line([x,y+.65,bridgeZ+s*.9],[xx,yy+.65,bridgeZ+s*.9],.047,stone);}
  }
 }
 function sqrt(x){return Math.sqrt(Math.max(0,x));}
 // A small moored skiff, built as bent hull strips.
 const boat=new T.Group();scene.add(boat);boat.position.set(-2.94,.13,2.5);boat.rotation.y=.055;
 const hullPos=[],hullIdx=[];
 for(let j=0;j<=32;j++)for(let k=0;k<=16;k++){
  const z=(j/32-.5)*4.1,a=(k/16-.5)*PI;
  const bow=.34+ .66*sin(PI*j/32)**.38;
  hullPos.push(.65*bow*sin(a),.2-.44*cos(a)+.19*pow(Math.abs(z)/2.05,4),z);
  if(j&&k){const p=j*17+k;hullIdx.push(p-18,p-17,p,p-18,p,p-1);}
 }
 function sin(a){return Math.sin(a)}function cos(a){return Math.cos(a)}function pow(a,b){return Math.pow(a,b)}
 const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(hullPos,3));hg.setIndex(hullIdx);hg.computeVertexNormals();const hm=new T.Mesh(hg,wood);hm.material.side=T.DoubleSide;boat.add(hm);
 for(let j=-8;j<=8;j++){
  const b=new T.Mesh(new T.BoxGeometry(1.13,.024,.17),wood);b.position.set(0,-.09,j*.205);boat.add(b);
 }
 for(const s of [-1,1]){
  const curve=new T.CatmullRomCurve3(Array.from({length:33},(_,j)=>V(s*.65*(.34+.66*sin(PI*j/32)**.38),.2+.19*pow(Math.abs((j/32-.5)*4.1)/2.05,4),(j/32-.5)*4.1)));
  boat.add(new T.Mesh(new T.TubeGeometry(curve,64,.029,8,false),wood));
 }
 const rope=new T.CatmullRomCurve3([V(-3.3,.43,4.1),V(-3.66,.51,4.48),V(-4.22,1.03,4.86)]);scene.add(new T.Mesh(new T.TubeGeometry(rope,32,.009,6),wood));
 for(const {g,mat,items} of batches.values()){
  const mesh=new T.InstancedMesh(g,mat,items.length);items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
 }
 batches.clear();
 // Subtle lantern halos come from a generated radial texture.
 const sprite=document.createElement('canvas');sprite.width=sprite.height=128;const ctx=sprite.getContext('2d'),gr=ctx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,240,204,.85)');gr.addColorStop(.11,'rgba(255,198,107,.14)');gr.addColorStop(.5,'rgba(255,174,80,.018)');gr.addColorStop(1,'rgba(255,170,70,0)');ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);const map=new T.CanvasTexture(sprite);
 for(const [x,y,z,r] of lamps){const s=new T.Sprite(new T.SpriteMaterial({map,color:0xffdfac,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.4}));s.position.set(x,y,z);s.scale.setScalar(r*2.1);scene.add(s);}
 const reflect=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:true});
 const mirror=camera.clone();
 const clock={value:0};
 const water=new T.Mesh(new T.PlaneGeometry(8.0,125),new T.ShaderMaterial({uniforms:{image:{value:reflect.texture},clock,eye:{value:V(0,0,0)}},vertexShader:'varying vec4 clip;varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(wp,1.);}',fragmentShader:`${noise}
 uniform sampler2D image;uniform float clock;varying vec4 clip;varying vec3 wp;
 void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  float a=fb(vec3(wp.x*.6,wp.z*4.2,clock*.19));
  float b=fb(vec3(wp.x*2.,wp.z*11.,clock*.32));
  float c=sin(wp.z*35.+a*17.+clock*1.1);
  vec2 shift=vec2(.0021*(a-.5),.0044*(b-.5)+c*.0008);
  vec3 col=texture2D(image,uv+shift).rgb;
  float facing=normalize(cameraPosition-wp).y;
  col=mix(col,vec3(.017,.038,.037),.16+.55*smoothstep(.12,.9,facing));
  col*=.9+.1*c;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }` }));water.rotation.x=-PI/2;water.position.z=-23;scene.add(water);
 const full=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4});
 const post=new T.Scene(),quadCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const pp=new T.ShaderMaterial({uniforms:{image:{value:full.texture},pixel:{value:new T.Vector2(1/width,1/height)},clock},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 st;uniform sampler2D image;uniform vec2 pixel;uniform float clock;
 float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec3 col=texture2D(image,st).rgb,blur=vec3(0.);
 for(int i=0;i<12;i++){float a=float(i)*2.39996;vec2 p=vec2(cos(a),sin(a))*pixel*sqrt(float(i)+1.)*5.;blur+=max(vec3(0.),texture2D(image,st+p).rgb-.68);}
 col+=blur*.025;float vign=1.-.35*dot(st-.5,st-.5);col*=vign;
 gl_FragColor=vec4(col,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>
 gl_FragColor.rgb+=(hh(st*vec2(1973.,1177.)+clock)-.5)*.006;
 }`});
 // Shader preprocessor directives require a fresh line.
 pp.fragmentShader=pp.fragmentShader.replace(';#include',';\n#include');
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),pp));
 const aim=V();
 function frame(t,i,u){
  const p=u*u*(3-2*u);camera.position.set(1.24-.78*p,1.42+.05*sin(u*PI),16.6-10.4*p);aim.set(-1.05+.6*p,2.2,-19-8*p);camera.lookAt(aim);camera.fov=47-3*p;camera.updateProjectionMatrix();clock.value=t;
  boat.position.y=.13+.012*sin(t*.7);boat.rotation.z=.006*sin(t*.91);boat.rotation.x=.003*cos(t*.67);
  mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);mirror.projectionMatrix.copy(camera.projectionMatrix);
  water.visible=false;renderer.setRenderTarget(reflect);renderer.render(scene,mirror);water.visible=true;
  renderer.setRenderTarget(full);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,quadCam);return renderer.domElement;
 }
 return {frame,dispose(){renderer.dispose();}};
}
