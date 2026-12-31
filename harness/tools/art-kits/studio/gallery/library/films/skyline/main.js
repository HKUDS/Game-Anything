import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// Metres, seconds, linear light. Z follows the avenue towards the camera.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 renderer.setSize(w,h,false);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,w/h,.8,5300);
 const {sin,cos,atan,abs,PI,exp}=Math;
 let seed=83071;
 const R=(a=0,b=1)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const choose=a=>a[Math.floor(R(0,a.length))];
 const V=(...v)=>new T.Vector3(...v),C=(x,y,z)=>new T.Color().setRGB(x,y,z);
 const sky=C(.35,.315,.308),amber=C(4.8,1.77,.43),led=C(4,4.35,4.9),signal=C(6,.04,.004);
 scene.background=sky;
 const glsl=`
 float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 vec3 air(vec3 color,vec3 wp){
  float d=distance(cameraPosition,wp);
  float a=exp(-d*(.00132+.00057*exp(-wp.y*.021)));
  vec3 veil=mix(vec3(.021,.039,.061),vec3(.13,.094,.084),smoothstep(210.,2070.,d));
  return color*a+veil*(1.-a);
 }
 `;
 const solid=new T.ShaderMaterial({vertexShader:`
 varying vec3 tint,wp,n;
 void main(){wp=(instanceMatrix*vec4(position,1.)).xyz;n=normalize(mat3(instanceMatrix)*normal);tint=instanceColor;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,fragmentShader:glsl+`
 varying vec3 tint,wp,n;
 void main(){
 vec3 c=tint;
 if(max(max(c.r,c.g),c.b)<.8)c*=.36+.25*n.y+.23*n.x+.11*n.z;
 gl_FragColor=vec4(air(c,wp),1.);
 }`});
 const obj=new T.Object3D(),cube=new T.BoxGeometry(),staticParts=[];
 function transform(x,y,z,a,b,c,yaw=0){
  obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(a,b,c);obj.updateMatrix();return obj.matrix;
 }
 function box(x,y,z,a,b,c,color,yaw=0){staticParts.push([transform(x,y,z,a,b,c,yaw).clone(),color])}
 const towerParts=[];
 const walls=new T.ShaderMaterial({vertexShader:`
 varying vec3 wp,n,local,dim;
 varying float id;
 void main(){dim=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
 local=position*dim;wp=(instanceMatrix*vec4(position,1.)).xyz;n=normal;id=instanceColor.r;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,fragmentShader:glsl+`
 varying vec3 wp,n,local,dim;varying float id;
 float band(float f,float w,float aa){return smoothstep(w-aa,w+aa,min(fract(f),1.-fract(f)));}
 void main(){
  float key=floor(id+.5);
  vec3 view=normalize(cameraPosition-wp);
  float side=abs(n.x);
  vec2 p=vec2(mix(local.x,local.z,side),local.y)+.5*vec2(mix(dim.x,dim.z,side),dim.y);
  float style=hash(vec2(key,1.)),pitch=style<.32?3.03:3.88;
  vec2 grid=p/vec2(1.24+.66*hash(vec2(key,3.)),pitch),cell=floor(grid);
  float aaX=min(.49,.5*fwidth(grid.x)),aaY=min(.49,.5*fwidth(grid.y));
  vec2 uv=fract(grid);
  float deck=hash(vec2(key,cell.y)),office=hash(vec2(floor(cell.x/4.)+key*7.,cell.y));
  float room=hash(cell+key),lit=smoothstep(.467,.548,.53*office+.24*deck+.23*room);
  lit*=step(.13+.28*style,deck)*step(.21,office);lit*=.31+.92*room;
  vec3 ray=reflect(-view,n);
  float sx=side>.5?ray.z:ray.x;
  vec2 reflected=vec2(sx,ray.y)*vec2(17.,5.);
  float skyline=.10+.29*noise(vec2(floor(sx*32.),side))+.085*noise(reflected*2.);
  float openSky=smoothstep(skyline-.045,skyline+.04,ray.y+.22*wp.y/160.);
  vec3 glass=mix(vec3(.007,.014,.023),mix(vec3(.028,.076,.118),vec3(.154,.091,.065),smoothstep(-.4,.69,sx)),openSky);
  glass*=.47+.38*style+.18*room;
  glass+=vec3(.01,.024,.031)*noise(reflected*vec2(5.,.46));
  vec3 bulb=mix(vec3(1.29,.644,.256),vec3(.61,.87,1.),smoothstep(.24,.86,hash(vec2(key,2.))*.55+office*.45));
  float parallax=clamp((side>.5?view.z:view.x)*.36,-.44,.44);
  float roomDepth=.28+.72*smoothstep(.08,.8,uv.y);
  float curtain=step(uv.x,.52+.66*room)*step(.18,uv.y);
  float fittings=smoothstep(.72,.83,uv.y)*step(.12,fract(uv.x+parallax));
  float inner=mix(1.,.19,step(.78,hash(vec2(floor(grid.x+parallax),cell.y+key)))*step(uv.y,.58));
  vec3 light=bulb*(.056+.63*office*office)*(.12+1.24*deck)*lit*(roomDepth*curtain*.72+fittings*.98)*inner;
  float frame=band(grid.x,.043,aaX)*band(grid.y,.094,aaY);
  if(style<.32)frame*=band(grid.x*.5,.092,aaX*.5)*band(grid.y,.18,aaY);
  float rib=1.-band(grid.x*.2,.018,.2*aaX);
  float signLight=hash(vec2(key,59.));
  float innerFrame=band(grid.x*1.6,.038,aaX*1.6);
  light*=.68+.32*innerFrame;
  light*=.61+1.07*hash(cell+vec2(5.25,15.46));
  float reflectedSky=noise(vec2(sx*27.,ray.y*4.2));
  glass+=vec3(.021,.038,.052)*reflectedSky*openSky;
  glass+=vec3(.212,.095,.046)*pow(noise(vec2(sx*174.,ray.y*104.)),6.);
  light=mix(light,bulb*.061,smoothstep(1.,2.6,fwidth(grid.x)));
  vec3 shell=mix(vec3(.014,.025,.038),vec3(.102,.107,.108),step(style,.32))*(.65+.35*side);
  vec3 col=mix(shell,glass+light,frame);
  if(signLight>.67&&wp.y>14.){
   float blind=step(.76,hash(vec2(cell.x,key)));
   col=mix(col,shell*.64,blind*.76);
  }
  if(style>.72)col=mix(col,vec3(.081,.10,.113),rib*.86);
  if(style>.88)col+=vec3(.92,.48,.17)*rib*step(.76,hash(vec2(floor(grid.x*.2),key)));
  if(style>.42&&style<.6)col+=vec3(.06,.191,.234)*(1.-band(grid.y*.125,.007,aaY*.125));
  col*=.46+.54*smoothstep(0.,57.,wp.y);
  if(wp.y<5.)col+=bulb*.47*step(.49,office)*frame;
  if(wp.y<4.45)col+=bulb*.63*step(.4,office)*frame;
  if(abs(n.y)>.5)col=vec3(.018,.024,.034)*(.54+.46*noise(wp.xz*.7)+.28*noise(wp.xz*.12));
  gl_FragColor=vec4(air(col,wp),1.);
 }`});
 const grey=C(.054,.061,.079),dark=C(.019,.024,.033),metal=C(.128,.147,.162);
 let id=0;
 function building(x,z,width,depth,height,near){
  let y=0;
  function section(a,b,c){
   towerParts.push([transform(x,y+b*.5,z,a,b,c).clone(),C(++id,0,0)]);y+=b;
  }
  const form=R();
  if(height>51){
   section(width+4,10,depth+4);height-=10;
   box(x,y,z,width+4.3,.56,depth+4.3,grey);
  }
  if(form<.28&&height>65){
   section(width,height*.73,depth);width*=.81;depth*=.88;height*=.27;
  }
  section(width,height,depth);
  if(!near)return;
  const trim=choose([grey,metal,grey,C(.59,.31,.113),C(.13,.42,.56),dark]);
  for(const sign of [-1,1]){
   box(x,y+.46,z+sign*depth*.492,width,1.1,.37,grey);
   box(x+sign*width*.492,y+.46,z,.4,1.1,depth,grey);
   box(x,y-.69,z+sign*(depth*.5+.06),width,.36,.25,trim);
   box(x+sign*(width*.5+.06),y-.69,z,.29,.36,depth,trim);
  }
  if(form>.48&&height>46){
   const gap=choose([3.9,5.7,7.1]);
   for(let i=-width/2+.3;i<width/2;i+=gap)box(x+i,y*.5,z+depth/2+.25,.41,y,.48,metal);
   for(let i=12;i<y;i+=19.4)box(x,i,z,width+.63,.63,depth+.63,grey);
  }
  // Setbacks, balcony recesses and external sun shades.
  if(form>.64&&height>28){
   for(let floor=5;floor<y-1;floor+=3.88){
    for(const edge of [-1,1]){
     const x0=x+edge*width*.34;
     const face=z+depth*.5+.67;
     box(x0,floor,face,width*.275,.194,1.53,metal);
     box(x0,floor+.76,face+.71,width*.275,.83,.08,C(.034,.059,.082));
     box(x0,floor+1.22,face+.72,width*.275,.066,.128,metal);
     box(x+edge*(width*.5+.43),floor,z,1.01,.17,depth*.93,metal);
    }
   }
  }
  if(height>68&&form<.64){
   for(const edge of [-1,1]){
    box(x+edge*.462*width,y*.5,z+depth*.5+.22,.24,y,.31,C(.39,.32,.235));
    box(x+edge*.465*width,y*.5,z+depth*.5+.23,.056,y,.34,C(1.18,.66,.253));
   }
  }
  const plant=R(),coreX=x+R(-.24,.24)*width,coreZ=z+R(-.16,.18)*depth;
  const blockW=width*R(.22,.41),blockD=depth*R(.17,.38),coreH=R(2.2,5.2);
  const paint=choose([grey,grey,dark,C(.082,.088,.077)]);
  box(coreX,y+coreH/2,coreZ,blockW,coreH,blockD,paint);
  box(coreX,y+coreH+.1,coreZ,blockW+.4,.27,blockD+.4,grey);
  box(coreX,y+coreH+.32,coreZ,blockW-.31,.16,blockD-.31,dark);
  for(let j=0;j<6;j++)box(coreX,y+.4+j*.27,coreZ+blockD*.5,blockW*.79,.11,.18,dark);
  const ox=x+(coreX<x?1:-1)*width*.324;
  const count=R(2,depth/3.7);
  for(let j=0;j<count;j++){
   const oz=z-depth*.385+j*3.28;
   if(plant>.61){
    box(ox,y+.85,oz,4.48,1.42,2.92,grey);
    for(let q of [-1,1]){
     box(ox+q*1.07,y+1.61,oz,1.87,.21,1.92,metal);
     box(ox+q*1.07,y+1.75,oz,1.42,.11,1.53,dark);
    }
   }else if(plant>.23){
    for(let q=-2;q<=2;q++)box(ox+q*1.68,y+.38,oz,1.58,.18,2.96,C(.014,.027,.047));
   }else box(ox,y+.48,oz,2.17,.93,1.23,paint);
  }
  for(let j=0;j<3;j++){
   box(ox+2.7+j*.39,y+.47,z,.21,.31,depth*.86,metal);
   box(x,y+.48,z+depth*.42-j*.38,width*.78,.29,.21,grey);
  }
  for(let j=0;j<11;j++){
   const ai=R(-.42,.42),aj=R(-.42,.42);
   box(x+ai*width,y+.27,z+aj*depth,.72,.62,1.24,choose([grey,metal,dark]));
  }
  for(const sign of [-1,1])for(let j=0;j<width-3;j+=4.7){
   box(x-width/2+2+j,3.71,z+sign*(depth/2+.52),4.46,.32,1.34,paint);
   if(R()<.64)box(x-width/2+2+j,3.51,z+sign*(depth/2+.9),3.86,.28,.24,choose([amber,led,signal]));
  }
  if(height>72&&form>.34){
   const r=width*.39;
   for(const sign of [-1,1]){
    box(x,y+3.3,z+sign*depth*.36,r*2,6.6,.37,grey);
    for(let f=0;f<19;f++)box(x-r+f*r/9,y+3.4,z+sign*(depth*.36+.29),.19,6.4,.26,trim);
    box(x+sign*r,y+3.3,z,.28,6.6,depth*.72,grey);
    box(x+sign*r,y+6.6,z,.24,.28,depth*.72,trim);
   }
  }
  if(height>64){
   const mast=R(4,16);
   box(x,y+mast*.5,z,.28,mast,.28,metal);box(x,y+mast,z,.44,.41,.44,signal);
   for(const s of [-1,1])box(x+width*.46*s,y+1,z+.45*depth,.34,.32,.34,signal);
  }
 }
 const center=z=>42*sin(z/134+.37)+13*sin(z/259-.53);
 const heading=z=>atan(42/134*cos(z/134+.37)+13/259*cos(z/259-.53));
 for(let row=0;row<39;row++){
  const z=155-row*65;
  for(let side of [-1,1]){
   let edge=center(z)+side*R(31,41);
   for(let k=0;k<Math.min(38,6+row*2);k++){
    const width=R(23,46),depth=R(27,48),x=edge+side*(width*.5);
    let height=R(14,51)+R(0,101)*R()**1.7;
    if(row<5)height*=k===0?.41:.67;
    if(row>6&&R()<.082)height+=R(32,112);
    if(row===3&&side<0&&k===0)height=87;
    if(row===4&&side>0&&k===0)height=72;
    if(row===5&&side<0&&k===1)height=117;
    if(row===7&&side>0&&k===0)height=147;
    const seq=seed;
    building(x,z+R(-3,3),width,depth,height,row<14&&k<14);
    // Keep the two landmark lots independent of later parcel placement.
    if((row===3&&side<0||row===4&&side>0)&&k===0){
     seed=seq;
     for(let q=0;q<47;q++)R();
    }
    edge+=side*(width+R(8,19));
   }
  }
 }
 box(0,-1.1,-700,4300,2,3500,dark);
 // The highway deck is one continuous strip with metre-based road markings.
 const deck=16,vertices=[],uv=[],index=[];
 function path(z,x,y){
  const a=heading(z);return V(center(z)+x*cos(a),y,z-x*sin(a));
 }
 function roadBox(z,x,y,b,l,d,m){
  const p=path(z,x,y);box(p.x,y,p.z,b,l,d,m,heading(z));
 }
 for(let j=0;j<=840;j++){
  const z=310-j*2;
  for(const x of [-13,13]){vertices.push(...path(z,x,deck).toArray());uv.push(x,z)}
  if(j){const k=j*2;index.push(k-2,k-1,k,k,k-1,k+1)}
  if(j%2===0){
   roadBox(z,0,14.94,26,1.99,4.18,grey);
   for(const x of [-12.68,0,12.68]){
    roadBox(z,x,16.41,.51,.88,4.22,metal);
    roadBox(z,x,17,.14,.16,4.24,grey);
   }
  }
  if(j%16===0){
   if(abs((z+1210.)%65-32.5)>8)roadBox(z,0,6.9,3.6,14,3.9,grey);roadBox(z,0,13,18,2.22,4,grey);
   for(const sign of [-1,1]){
    roadBox(z,sign*12.52,20.52,.138,8.91,.138,grey);
    roadBox(z,sign*11.43,24.93,2.3,.108,.147,metal);
    roadBox(z,sign*10.3,24.86,1.15,.27,.57,C(12,6.3,2.36));
   }
  }
 }
 const surface=new T.BufferGeometry();
 surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2));surface.setIndex(index);
 scene.add(new T.Mesh(surface,new T.ShaderMaterial({side:T.DoubleSide,vertexShader:`
 varying vec3 wp;varying vec2 lane;void main(){wp=position;lane=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`
 varying vec3 wp;varying vec2 lane;
 void main(){
  float x=abs(lane.x),z=lane.y;
  float l=mod(x-.95,3.64),tire=cos(l*3.452);
  float paint=(1.-smoothstep(.054,.11+fwidth(x)*.4,min(l,3.64-l)))*max(step(x,1.3),max(step(11.55,x),step(mod(z,10.),3.6)));
  float lamp=length(vec2(x-10.3,mod(z-6.+16.,32.)-16.));
  float grain=hash(floor(lane*13.));
  vec3 c=vec3(.033,.043,.059)*(.81+.27*grain+.083*tire)+vec3(.166,.171,.161)*paint;
  c+=vec3(.285,.125,.031)*exp(-lamp*lamp*.016)*(.82+.32*grain);
  c*=.51+.49*smoothstep(.25,1.06,min(x,13.-x));
  gl_FragColor=vec4(air(c,wp),1.);
 }`})));
 // Typeset overhead directional signs from vector text and lane arrows.
 function gantry(z,names){
  for(const sign of [-1,1]){
   roadBox(z,sign*12.57,20.72,.24,9.3,.38,metal);
   roadBox(z,0,24.9+sign*.45,25.6,.15,.24,metal);
  }
  for(let k=-12;k<13;k++)roadBox(z,k,24.9,.09,.93,.1,grey);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=240;
  const pen=canvas.getContext('2d');
  pen.fillStyle='#006357';pen.fillRect(0,0,1024,240);
  pen.lineWidth=6;pen.strokeStyle='#c5fff5';pen.strokeRect(7,7,1010,226);
  pen.fillStyle='#f1ffff';pen.textAlign='center';pen.font='bold 63px sans-serif';
  names.forEach((name,k)=>{
   const x=(k+.5)*1024/3;pen.fillText(name,x,91);
   pen.beginPath();pen.moveTo(x,197);pen.lineTo(x,123);pen.lineTo(x-25,151);pen.moveTo(x,123);pen.lineTo(x+25,151);pen.lineWidth=10;pen.stroke();
  });
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(10.6,2.48),new T.MeshBasicMaterial({map,color:0xd7fff8}));
  sign.position.copy(path(z,6.22,24.68));sign.rotation.y=heading(z);sign.translateZ(.32);scene.add(sign);
  roadBox(z,-6.22,24.68,10.6,2.48,.24,grey);
  for(const s of [-1,1])roadBox(z,-6.22,24.68+s*.72,10.7,.09,.46,metal);
 }
 gantry(13,['云湾','北环路','东站']);gantry(-278,['北环路','江北','高新园']);
 // Local cross streets run underneath the expressway.
 for(let i=0;i<17;i++){
  const z=122.5-i*65;
  box(0,.04,z,1970,.16,12,grey);
  for(let x=-830;x<830;x+=21){
   box(x,3.4,z-5,.17,6.8,.17,grey);box(x,6.81,z-5,.48,.21,1.5,amber);

  }
 }
 // Street canopies are clustered around individual trunks and catch nearby sodium light.
 const leaves=[];
 function tree(x,z,lamp){
  const r=R(1.4,3.1),h=R(3.1,5.9);
  box(x,h*.45,z,.24,h*.9,.24,dark);
  for(let i=0;i<9;i++){
   const a=i*2.4,d=i===0?0:r*.65,s=r*R(.43,.81);
   const k=R(.38,1.18)*(i===0?1.3:1);
   leaves.push([transform(x+sin(a)*d,h+R(-.69,.48)+(i===0?r*.5:0),z+cos(a)*d,s,s*1.07,s,a).clone(),C(.019*k+lamp*.117,.051*k+lamp*.069,.023*k)]);
  }
 }
 for(let i=0;i<13;i++){
  const z=122.5-i*65;
  for(let x=-484;x<484;x+=R(4.8,7.6)){
   if(abs(x-center(z))<19)continue;
   for(const s of [-1,1])tree(x,z+s*8.45,R()<.24?.62:0);
  }
 }
 for(let z=205;z>-570;z-=5.6){
  const x=center(z);
  for(const side of [-1,1]){
   if(abs((z+1210.)%65-32.5)<9)continue;
   tree(x+side*R(22,26),z,R()<.29?.93:.04);
   tree(x+side*R(27,30),z,.01);
  }
 }
 const canopy=new T.IcosahedronGeometry(1,1);
 const greens=new T.ShaderMaterial({vertexShader:solid.vertexShader,fragmentShader:glsl+`
 varying vec3 wp,n,tint;
 void main(){
  vec2 uv=wp.xy+vec2(.52,.87)*wp.z;
  float tuft=noise(uv*2.51),leaf=noise(uv*8.4),grit=hash(floor(uv*18.));
  float facing=abs(dot(normalize(n),normalize(cameraPosition-wp)));
  if(facing+(tuft-.5)*.72+.21*(leaf-.5)+.16*(grit-.5)<.29)discard;
  float light=clamp(.46+.39*n.y+.21*n.x+.83*(tuft-.5)+.52*(leaf-.5)+.32*(grit-.5),.035,1.65);
  vec3 c=mix(vec3(.004,.011,.008),tint,light)*smoothstep(.1,6.,wp.y);
  gl_FragColor=vec4(air(c,wp),1.);
 }`});
 const foliage=new T.InstancedMesh(canopy,greens,leaves.length);
 leaves.forEach(([m,c],i)=>{foliage.setMatrixAt(i,m);foliage.setColorAt(i,c)});
 scene.add(foliage);
 // Pools of light, service lanes and shopfront spill on the ground plane.
 scene.add(new T.Mesh(new T.PlaneGeometry(2900,3200).rotateX(-PI/2).translate(0,0,-920),new T.ShaderMaterial({
 vertexShader:`varying vec3 wp;void main(){wp=position;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
 fragmentShader:glsl+`varying vec3 wp;
 void main(){
 float x=wp.x,z=wp.z;
 float road=abs(x-42.*sin(z/134.+.37)-13.*sin(z/259.-.53));
 float crossRoad=abs(mod(z-122.5+32.5,65.)-32.5);
 float strip=abs(road-17.4);
 float lane=1.-smoothstep(.04,.19,abs(strip-3.2));
 float dist=length(vec2(road-21.,mod(z,23.)-11.5));
 float side=length(vec2(mod(x,21.)-10.,crossRoad-6.));
 vec3 col=mix(vec3(.019,.022,.024),vec3(.044,.053,.058)+lane*.25,1.-smoothstep(4.3,4.52,strip));
 col+=vec3(.58,.212,.067)*(exp(-.022*dist*dist)+.61*exp(-.022*side*side));
 col+=vec3(.12,.084,.051)*noise(wp.xz*.46)*smoothstep(26.,42.,road);
 float shade=smoothstep(1.,4.9,abs(road-25.));
  float paving=step(.96,fract(x*1.3))+step(.96,fract(z*1.3));
  float shadow=1.-.68*(1.-shade)*smoothstep(7.,12.,crossRoad);
  col*=shadow*(.67+.28*noise(wp.xz*.45)-.16*paving);
  if(strip<3.84)col+=vec3(.11)*step(abs(strip-1.13),.083)*step(mod(z,6.),3.);
 gl_FragColor=vec4(air(col,wp),1.);
 }` })));
 for(let z=207;z>-705;z-=23)for(const s of [-1,1]){
  const x=center(z)+s*21;
  box(x,3.38,z,.122,6.8,.122,grey);box(x,6.87,z,.97,.24,.42,amber);
 }
 function batch(data,mat){
  const mesh=new T.InstancedMesh(cube,mat,data.length);
  data.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
  mesh.frustumCulled=false;scene.add(mesh);return mesh;
 }
 const beforeParking=seed;
 // Parked vehicles on the service lanes, outside pedestrian crossings.
 for(let z=-680;z<175;z+=7.1)for(const side of [-1,1]){
  const x=center(z)+side*19.72;
  const crossing=abs((z+1210)%65-32.5);
  if(crossing<11||R()<.59)continue;
  const color=choose([grey,metal,C(.43,.444,.46),dark]);
  box(x,.48,z,1.86,.85,4.54,color,heading(z));
  box(x,1.04,z,1.69,.57,2.83,dark,heading(z));
  box(x,1.36,z,1.58,.104,2.04,color,heading(z));
 }
 seed=beforeParking;
 batch(staticParts,solid);batch(towerParts,walls);
 const vehicles=[],parts=[];
 function car(route,start,offset,speed,truck){
  const body=choose([metal,grey,dark,dark,C(.48,.48,.45),C(.53,.53,.54),C(.144,.019,.013),C(.065,.113,.179)]);
  const len=truck?8.8:R(4.09,4.91),width=truck?2.41:R(1.7,1.92);
  function add(x,y,z,a,b,c,color,rx=0){
   transform(x,y,z,a,b,c);obj.rotation.x=rx;obj.updateMatrix();parts.push([obj.matrix.clone(),color]);
  }
  const first=parts.length;
  const chrome=C(.19,.203,.234),rubber=C(.003,.003,.004),glass=C(.009,.026,.044);
  const high=truck?1.16:(start%4>2?.64:.48);
  add(0,.55,0,width,.72,len-.11,body);
  add(0,.29,0,width*.97,.19,len,rubber);
  add(0,.91,0,width*.93,.13,len*.953,body);
  if(truck){
   add(0,1.79,-1.03,width,2.51,len-2.05,metal);
   add(0,1.48,len*.5-1.13,width*.96,1.09,1.84,body);
   add(0,1.75,len*.5-.18,width*.91,.57,.07,glass);
  }else{
   add(0,1.+high*.5,-.27,width*.89,high,len*.39,glass);
   add(0,1.+high,-.27,width*.86,.085,len*.39,body);
   add(0,.99+high*.49,len*.19+.11,width*.87,.12,Math.hypot(high,.81),glass,Math.atan(high/.81));
   add(0,.99+high*.49,-len*.19-.57,width*.88,.12,Math.hypot(high,.61),glass,-Math.atan(high/.61));
   if(start%3<.85)add(0,1.05+high,-.02,width*.71,.021,len*.24,glass);
  }
  const tails=[];
  for(const s of [-1,1]){
   for(const k of [-1,1])add(s*width*.478,.311,k*len*.305,.167,.58,.61,rubber);
   add(s*width*.531,1.1,len*.196,.22,.11,.18,body);
   add(s*width*.448,1.22,-.37,.062,.51,.115,body);
   add(s*width*.36,.72,len*.5,.362,.145,.13,C(16.7,17.4,18.9));
   tails.push(parts.length);add(s*width*.352,.756,-len*.5,.413,.157,.092,C(13.4,.084,.013));
  }
  add(0,.544,-len*.5,.43,.162,.044,chrome);
  add(0,.573,len*.5,.74,.27,.052,dark);
  if(start%3<1.12)add(0,.761,-len*.501,width*.68,.055,.088,C(2.9,.019,.004));
  const stop=parts.length;
  add(0,truck?2.83:1.23,-len*(truck?.5:.349),.62,.087,.068,dark);
  vehicles.push({route,start,offset,speed,first,end:parts.length,len,tails,stop});
 }
 for(const dir of [-1,1])for(let lane=0;lane<3;lane++){
  const spacing=dir===1?[29,25,36][lane]:[19,16,22][lane];
  for(let i=0;i<Math.floor(1540/spacing);i++)if(R()>.22)
   car(-1,i*spacing+R(-.24,.24)*spacing+lane*53,-dir*(2.77+3.64*lane),dir*([19.4,16.3,13.9][lane]-(dir<0?4.7:0)),lane===2&&R()<.21);
 }
 for(let r=0;r<12;r++)for(const dir of [-1,1])for(let i=0;i<31;i++)
  car(r,i*37+R(-9,9),dir*2.1,dir*(7.92+.38*sin(r)),false);
 const autos=batch(parts,solid),matrix=new T.Matrix4(),base=new T.Matrix4();
 const shadows=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,vertexShader:`varying vec2 p;
  void main(){p=uv-.5;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;void main(){gl_FragColor=vec4(.002,.003,.004,.93*(1.-smoothstep(.21,.51,max(abs(p.x),abs(p.y)))));}`
 }),vehicles.length);shadows.frustumCulled=false;scene.add(shadows);
 const pools=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`
  varying vec2 p;varying vec3 tint;
  void main(){p=uv;vec4 v=viewMatrix*instanceMatrix*vec4(position,1.);tint=instanceColor*exp(v.z*.0031);gl_Position=projectionMatrix*v;}`,
  fragmentShader:`varying vec2 p;varying vec3 tint;
  void main(){float z=1.-p.y;float s=(p.x-.5)/(.094+.28*z);
  gl_FragColor=vec4(tint,exp(-s*s*1.6-z*3.3)*smoothstep(0.,.16,z));}`
 }),vehicles.length*2);
 pools.frustumCulled=false;scene.add(pools);
 vehicles.forEach((car,i)=>{pools.setColorAt(i*2,C(.81,.88,.99));pools.setColorAt(i*2+1,C(.95,.032,.003))});
 // A deceleration wave travels upstream. Evaluate all trajectories once at 144 Hz.
 const lanes=new Map();
 vehicles.forEach(v=>{
  if(v.route!==-1)return;
  if(!lanes.has(v.offset))lanes.set(v.offset,[]);
  lanes.get(v.offset).push(v);
 });
 const count=12*144+4;
 for(const lane of lanes.values()){
  const direction=Math.sign(lane[0].speed);
  lane.sort((a,b)=>direction*(b.start-a.start));
  for(let i=0;i<lane.length;i++){
   const v=lane[i],lead=lane[i-1];
   const cruise=Math.abs(v.speed)*(.98+.084*sin(v.start*.75));
   v.trajectory=new Float32Array(count);
   v.braking=new Float32Array(count);
   let at=v.start,velocity=cruise,brake=0;
   for(let k=0;k<count;k++){
    const t=(k-1)/144;
    v.trajectory[k]=at;
    const zone=(at-1210-4.6*t+9*sin(v.offset)) / 38;
    const desired=cruise*(1-(direction<0?.35:.17)*exp(-zone*zone));
    let accel=(desired-velocity)*1.32;
    if(lead){
     const separation=direction*(lead.trajectory[k]-at)-(v.len+lead.len)*.5;
     if(separation<.5)throw Error('Vehicle spacing: '+separation);
     const leadSpeed=k?direction*(lead.trajectory[k]-lead.trajectory[k-1])*144:Math.abs(lead.speed);
     accel=Math.min(accel,(separation-1.6-velocity*.81)*.72+(leadSpeed-velocity)*1.14);
    }
    brake+=((accel<-.47?1:0)-brake)*.051;
    v.braking[k]=brake;
    velocity=Math.max(0,velocity+Math.max(-4.6,Math.min(accel,1.54))/144);
    at+=direction*velocity/144;
   }
  }
 }
 const tailColor=new T.Color();
 function drive(t){
  vehicles.forEach(({route,start,offset,speed,first,end,len,tails,stop,trajectory,braking},i)=>{
   const tick=Math.round(t*144)+1;
   const dir=Math.sign(speed),s=trajectory?trajectory[tick]:start+t*speed;
   if(braking){
    const b=braking[tick];
    tailColor.setRGB(6.52+21*b,.03+.23*b,.008+.022*b);
    for(const j of tails)autos.setColorAt(j,tailColor);
    autos.setColorAt(stop,tailColor.setRGB(.01+16*b,.008+.036*b,.004));
    pools.setColorAt(i*2+1,tailColor.setRGB(.61+1.39*b,.017+.063*b,.003));
   }
   const z=route<0?(s+1540)%1540-1240:122.5-route*65+offset;
   const p=route<0?path(z,offset,deck):V((s+1160)%1160-580,.134,z);
   const yaw=route<0?heading(z)+(dir<0?PI:0):dir*PI/2;
   base.makeRotationY(yaw);base.setPosition(p);
   shadows.setMatrixAt(i,matrix.multiplyMatrices(base,transform(0,.025,0,3.42,1,len*1.39)));
   for(let j=first;j<end;j++)autos.setMatrixAt(j,matrix.multiplyMatrices(base,parts[j][0]));
   for(let k=0;k<2;k++){
    const d=k?5:13;
    pools.setMatrixAt(i*2+k,matrix.multiplyMatrices(base,transform(0,.042,(k?-1:1)*(len+d)*.5,5.5,1,d)));
   }
  });
  autos.instanceColor.needsUpdate=pools.instanceColor.needsUpdate=true;
  shadows.instanceMatrix.needsUpdate=autos.instanceMatrix.needsUpdate=pools.instanceMatrix.needsUpdate=true;
 }
 // A 180-degree shutter integrates three subframes in linear light.
 const samples=3;
 const buffers=Array.from({length:samples},()=>new T.WebGLRenderTarget(w,h,{
  type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(w,h),
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
 }));
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const fx=new T.ShaderMaterial({uniforms:{images:{value:buffers.map(b=>b.texture)},depth:{value:buffers[1].depthTexture},px:{value:new T.Vector2(1/w,1/h)},clock:{value:0}},vertexShader:`
 varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:glsl+`
 uniform sampler2D images[3],depth;uniform vec2 px;uniform float clock;varying vec2 st;
 vec3 sampleColor(vec2 uv,float level){
  return (textureLod(images[0],uv,level).rgb+textureLod(images[1],uv,level).rgb+textureLod(images[2],uv,level).rgb)/3.;
 }
 float linearZ(vec2 uv){return .8*5300./(5300.-texture2D(depth,uv).r*(5300.-.8));}
 void main(){
  vec2 p=st-.5;
  vec3 c=sampleColor(st,0.)*.87+sampleColor(st,1.)*.13;
  float z=linearZ(st);
  float radius=clamp(850./z,2.,18.),occlusion=0.;
  for(int j=0;j<16;j++){
   float a=float(j)*2.39996,r=sqrt(float(j)+.5)*radius*.59;
   float dz=z-linearZ(st+px*r*vec2(cos(a),sin(a)));
   occlusion+=smoothstep(.026,.39,dz)*(1.-smoothstep(1.4,5.5,dz));
  }
  c*=1.-occlusion*.048;
  vec3 glow=sampleColor(st,2.).rgb*.112+sampleColor(st,4.).rgb*.146+sampleColor(st,6.).rgb*.098;
  c=(c+glow*1.12)*(.76-.43*dot(p,p));
  c=max(vec3(0.),c-vec3(.007,.01,.014));
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=mix(c,vec3(dot(c,vec3(.21,.72,.07))),.064);
  gl_FragColor=vec4(pow(c,vec3(.455))+(hash(gl_FragCoord.xy+clock)-.5)*.011,1.);
 }`});
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
 return {frame(time){
  for(let k=0;k<samples;k++){
   const t=time+(k-1)/144;
   drive(t);
   camera.position.set(76-4.63*t+.053*t*t,106-1.83*t+.23*sin(.46*t),181-8.14*t);
   camera.lookAt(-23-.76*t,14,-89-4.6*t);
   camera.rotateZ(.0017*sin(t*.52)-.00038*cos(t*1.83));
   camera.setViewOffset(w,h,(k-1)*.255,[.18,-.23,.05][k],w,h);
   renderer.setRenderTarget(buffers[k]);renderer.render(scene,camera);
  }
  fx.uniforms.clock.value=time;renderer.setRenderTarget(null);renderer.render(post,lens);
  return renderer.domElement;
 }};
}
