import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// Metres, seconds, linear light. Origin at Oriental Pearl. +X south, +Z west.
export function movie(w,h,duration=12,lapse=false){
 const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 renderer.setSize(w,h,false);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(18.9,w/h,.8,5300);
 const {sin,cos,atan,abs,PI,exp}=Math;
 let seed=83071;
 const R=(a=0,b=1)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const choose=a=>a[Math.floor(R(0,a.length))];
 const V=(...v)=>new T.Vector3(...v),C=(x,y,z)=>new T.Color().setRGB(x,y,z);
 const sky=C(.35,.315,.308),amber=C(2.5,.85,.21),led=C(4,4.35,4.9),signal=C(6,.04,.004);
 scene.background=sky;
 const glsl=`
 float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 vec3 air(vec3 color,vec3 wp){
  float d=distance(cameraPosition,wp);
  float h=max(0.,wp.y);
  float lowFog=exp(-.009*h);
  float path=max(d-1600.,0.);
  float extinction=d*.000165+path*(.00022+.00019*lowFog);
  vec3 trans=exp(-extinction*vec3(.97,1.04,1.13));
  vec3 airlight=mix(vec3(.002,.001,.004),vec3(.032,.022,.061),smoothstep(1920.,4100.,d));
  float district=.5+.5*sin(wp.z*.005+wp.x*.0023);
  airlight+=mix(vec3(.007,.009,.019),vec3(.019,.009,.003),district)*lowFog*smoothstep(1950.,3150.,d);
  return color*trans+airlight*(1.-trans);
 }
 `;
 const clock={value:0};
 const solid=new T.ShaderMaterial({uniforms:{animation:clock},vertexShader:`
 varying vec3 tint,wp,n;
 void main(){wp=(instanceMatrix*vec4(position,1.)).xyz;n=normalize(mat3(instanceMatrix)*normal);tint=instanceColor;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,fragmentShader:glsl+`
 varying vec3 tint,wp,n;
 uniform float animation;
 void main(){
 vec3 c=tint;
 if(wp.z>280.&&wp.z<367.&&wp.x>331.&&wp.x<413.&&wp.y>6.&&tint.g>1.7&&tint.b<1.){
  float sweep=smoothstep(-.18,.16,sin(animation*1.27+.015*(wp.x-332.)));
  c=mix(vec3(1.7,.13,.041),vec3(.09,1.45,.71),sweep);
 }
 if(wp.y<19.&&wp.z>170.&&tint.g>tint.r*1.25&&tint.b<.013)
  c*=.044+1.49*pow(noise(wp.xz*.049+wp.y*.09),4.);
 
 if(tint.g>tint.r*1.25&&tint.b<.013){
   float leaves=noise(wp.xz*2.+wp.y)*.81+.33*noise(wp.xy*5.);
   c*=leaves*leaves*(.06+1.92*max(0.,-.51*n.y+.43*n.x+.23*n.z));
  }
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
  vec3 light=bulb*(.14+1.32*office*office)*(.12+1.24*deck)*lit*(roomDepth*curtain*.72+fittings*.98)*inner;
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
  light=mix(light,bulb*.095,smoothstep(1.,2.6,fwidth(grid.x)));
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
  if(wp.y<5.)col+=bulb*.83*step(.49,office)*frame;
  if(wp.y<4.45)col+=bulb*.63*step(.4,office)*frame;
  if(abs(n.y)>.5)col=vec3(.013,.017,.023)*(.54+.46*noise(wp.xz*.7)+.28*noise(wp.xz*.12));
  float activity=hash(vec2(key,225.));
  float bright=hash(vec2(cell.y,key+2.));
  col=(col-light*frame)*.155+light*frame*(.12+2.96*activity*activity)*smoothstep(.14,.7,bright);
  col=max(col,vec3(.002,.003,.005));
  if(wp.y>65.&&style>.72)col+=vec3(.5,.28,.099)*rib*step(.83,signLight);
  if(wp.y<12.)col+=.46*bulb*frame*office;
  if(dim.y>55.&&dim.y-local.y-.5*dim.y<5.&&abs(n.y)<.4&&activity>.57){
   col+=mix(vec3(.33,.085,.02),vec3(.45,.66,1.23),step(.82,activity))*frame;
  }
  col*=.98+.02*exp(-max(0.,length(cameraPosition-wp)-1650.)*.0011);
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
 function batch(data,mat){
  const mesh=new T.InstancedMesh(cube,mat,data.length);
  data.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
  mesh.frustumCulled=false;scene.add(mesh);return mesh;
 }
 // Building footprints projected onto the local tangent plane.
 const geo=(lat,lon)=>[(31.2416694-lat)*110879,(121.4947167-lon)*95260];
 const [sx,sz]=geo(31.2355,121.501),[jx,jz]=geo(31.237222,121.501389),[fxc,fz]=geo(31.236667,121.502778);
 const warm=C(3.1,1.66,.6),ice=C(.084,.42,1.38),pink=C(3.4,.042,.46);

 const tubeParts=[];
 function rod(a,b,r,c){
  const delta=b.clone().sub(a);
  obj.position.copy(a).lerp(b,.5);obj.scale.set(r,delta.length(),r);
  obj.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());obj.updateMatrix();
  tubeParts.push([obj.matrix.clone(),c]);
 }
 function ring(x,y,z,r,thickness,color,n=48){
  for(let i=0;i<n;i++){
   const p=a=>V(x+r*cos(a),y,z+r*sin(a));
   rod(p(i*2*PI/n),p((i+1)*2*PI/n),thickness,color);
  }
 }
 // The same panel shader is wrapped around swept cross sections and spheres.
 // A locally typeset vertical LED programme. No loaded artwork.
 const typeCanvas=document.createElement('canvas');
 typeCanvas.width=256;typeCanvas.height=1280;
 const ink=typeCanvas.getContext('2d');
 ink.fillStyle='#000';ink.fillRect(0,0,256,1280);
 ink.textAlign='center';ink.textBaseline='middle';
 ink.font='bold 190px sans-serif';ink.fillStyle='#fff';
 ['我','','上','海'].forEach((glyph,i)=>ink.fillText(glyph,128,165+i*308,227));
 const letters=new T.CanvasTexture(typeCanvas);
 const elevations=new T.WebGLRenderTarget(2048,1536,{
  minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,type:T.HalfFloatType,depthBuffer:false
 });
 const reflectedCity=new T.Scene(),baking={value:false},facades={value:null};
 const envelope=Array.from({length:12},()=>new T.Vector4(0,0,1,0));
 const extent=envelope.map(()=>new T.Vector4(0,0,0,0));
 function facade(g,kind,wallIndex=-1){
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{kind:{value:kind},clock,baking,letters:{value:letters},wallIndex:{value:wallIndex},elevations:facades,envelope:{value:envelope},extent:{value:extent}},vertexShader:`
  varying vec3 wp,N;varying vec2 st;
  uniform bool baking;uniform float wallIndex;uniform vec4 extent[12];
  void main(){
   wp=position;N=normal;st=uv;
   if(baking){
    vec4 dims=extent[int(wallIndex)];
    vec2 xy=vec2(uv.x/dims.w,uv.y/dims.z);
    xy+=vec2(mod(wallIndex,4.),floor(wallIndex*.25));
    gl_Position=vec4(xy/vec2(2.,1.5)-1.,0.,1.);
   }else gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`,
  fragmentShader:glsl+`
  // Intersect a reflected ray with oriented envelopes of the neighbouring
  // curtain walls. The atlas is rendered from the same meshes and clock.
  uniform vec4 envelope[12],extent[12];
  uniform float wallIndex;
  uniform sampler2D elevations,letters;
  uniform bool baking;
  vec3 glassRay(vec3 origin,vec3 ray,vec3 horizonColor){
   float distanceHit=4000.;
   vec2 sampleAt=vec2(-1.);
   for(int i=0;i<12;i++){
    vec4 e=envelope[i],b=extent[i];
    if(b.z<1.||float(i)==wallIndex)continue;
    mat2 inv=mat2(e.z,e.w,-e.w,e.z);
    vec3 o=vec3(inv*(origin.xz-e.xy),origin.y-b.z*.5);
    vec3 v=vec3(inv*ray.xz,ray.y);
    vec3 r=vec3(b.xy,b.z*.5);
    vec3 div=sign(v)/max(abs(v),vec3(.00001));
    vec3 mid=-o*div,rad=r*abs(div),lo=mid-rad,hi=mid+rad;
    float nearT=max(lo.x,max(lo.y,lo.z)),farT=min(hi.x,min(hi.y,hi.z));
    if(nearT<.3||nearT>farT||nearT>=distanceHit)continue;
    vec3 hit=o+nearT*v;
    float s=lo.x>lo.y?(hit.x>0.?hit.y:2.*(r.x+r.y)-hit.y)
                       :(hit.y>0.?r.y+r.x-hit.x:3.*(r.x+r.y)+hit.x);
    float u=fract(s/(4.*(r.x+r.y)));
    vec2 local=clamp(vec2(u,hit.z/b.z+.5),.004,.996);
    sampleAt=(local+vec2(mod(float(i),4.),floor(float(i)*.25)))/vec2(4.,3.);
    distanceHit=nearT;
   }
   if(sampleAt.x<0.)return horizonColor;
   return textureLod(elevations,sampleAt,1.1).rgb*exp(-distanceHit*.00086);
  }
  varying vec3 wp,N;varying vec2 st;uniform float kind,clock;
  void main(){
   vec3 eye=normalize(cameraPosition-wp),n=normalize(N);
   if(dot(n,eye)<0.)n=-n;
   float y=wp.y;
   vec3 ref=reflect(-eye,n);
   float az=atan(ref.x,ref.z);
   float neighbor=noise(vec2(floor(az*31.),1.))*.33+.18*noise(vec2(floor(az*88.),.3));
   float glass=smoothstep(neighbor-.06,neighbor+.04,ref.y+y*.0011+.08);
   vec3 steel=mix(vec3(.003,.004,.007),mix(vec3(.009,.019,.032),vec3(.043,.032,.023),smoothstep(-.77,.72,ref.x)),glass);
   steel*=.69+.35*noise(vec2(az*73.,y*.02));
   vec2 p=vec2(st.x,y/4.33);
   vec2 uv=fract(p),q=floor(p);
   float r=hash(q),room=hash(vec2(floor(p.x/5.),q.y));
   float tenants=hash(vec2(floor(p.x/10.),floor(q.y/2.)));
   float occ=step(.55,.39*room+.25*r+.16*tenants+.20*hash(vec2(q.y,kind)))*step(.14,hash(vec2(q.y,kind)));
   occ*=.22+.85*hash(vec2(floor(p.x*.44),q.y));
   float pane=smoothstep(.022,.078,min(uv.x,1.-uv.x))*smoothstep(.05,.18,min(uv.y,1.-uv.y));
   vec3 window=mix(vec3(.51,.78,1.),vec3(1.42,.76,.29),room)*occ*(.05+.94*r*r)*smoothstep(.05,.67,uv.y);
   vec3 color=steel*(.56+.44*pane)+window*pane;
   if(kind==1.){
    float belt=1.-smoothstep(.006,.023,abs(fract((y+4.)/65.)-.5));
    float seam=pow(max(0.,cos(st.x*6.283185/64.)),230.);
    float lamp=hash(vec2(53.,q.y));
    float section=smoothstep(.1,.91,lamp);
    color=steel*.63+window*pane*section*1.36;
    color+=vec3(1.01,.89,.76)*belt*(.26+.78*step(.41,lamp));
    float seam2=pow(max(.0001,.5+.5*cos(st.x*.098175+.31)),145.);
    color+=vec3(.075,.073,.071)*seam2;
    float sign=pow(max(.0001,.5+.5*cos(st.x*.033+clock*.14+y*.024)),8.);
    if(y>574.)color=vec3(.019,.034,.071)+vec3(.86,.79,1.12)*(.18+sign)*(.42+.58*uv.x)*smoothstep(575.,622.,y);
    if(y>618.)color+=vec3(.95,.98,1.48)*smoothstep(618.,632.,y);
   }else if(kind==2.){
    float rib=pow(max(0.,cos(st.x*1.5708)),8.);
    color=color*.39+vec3(.26,.137,.043)*(.68*rib+.19*(1.-pane));
    if(y>345.)color+=vec3(.86,.48,.15)*(.27+rib);
   }else if(kind==3.){
    color=color*.155+vec3(.001,.009,.021)*(.75+.48*uv.y);
    float diamond=abs(fract((wp.x+wp.y)*.022)-.5);
    color+=vec3(.007,.026,.051)*(1.-smoothstep(.002,.033,diamond));
    if(y>477.)color+=vec3(.04,.14,.47)*(.55+.55*uv.x);
   }else if(kind==4.){
    float a=fract(p.x*.5),b=fract(st.y);
    float line=1.-smoothstep(.018,.078,min(min(a,1.-a),min(b,1.-b)));
    float lattice=1.-smoothstep(.01,.07,abs(a-b));
    float spec=pow(max(0.,dot(n,normalize(vec3(.54,.43,.78)))),19.);
    float pixel=hash(floor(vec2(st.x,st.y*2.)));
    float power=smoothstep(.54,.98,pixel)*(.14+.86*smoothstep(-.85,.97,cos(st.x*.22+clock*.68+y*.21)));
    color=steel*.52+vec3(.009,.037,.12)*(.5+n.z*.5);
    color+=vec3(.05,.36,1.62)*(power+.055*line+.034*lattice)+spec*vec3(.14,.31,.56);
    if(y>114.&&y<241.)color=vec3(.88,.43,.108)*(.08+.61*line)*(.6+.4*n.z);
    if(y>340.)color=vec3(.54,.007,1.25)*(.32+power);
    if(abs(y-263.)<3.5||abs(y-98.)<3.4||abs(y-272.)<1.6)color=window*.43+steel*.58;
   }else if(kind>=6.){
    float u=fract(st.x),i=floor(st.x);
    float stripe=1.-smoothstep(.041,.16,abs(uv.y-.54));
    float vlight=1.-smoothstep(.03,.19,abs(u-.5));
    float control=hash(vec2(i,kind));
    // Recessed blinds, spandrel, mullion, reflected skylight, strip fixtures.
    vec2 inset=fract(p+vec2(dot(eye,vec3(n.z,0.,-n.x))*.94,eye.y*.64));
    float bay=hash(vec2(floor(p.x*.34),q.y+kind));
    float floorPower=hash(vec2(q.y+kind,17.));
    float blind=smoothstep(.01,.11,1.-uv.y-.47*bay);
    float tube=smoothstep(.71,.82,inset.y)*(1.-smoothstep(.87,.95,inset.y))*step(.13,inset.x);
    float back=step(.17,uv.y)*(.08+.28*inset.y+.67*tube)*(.3+.7*blind);
    // Orthogonal partitions at three depths, with off-axis visibility.
    vec2 sight=vec2(dot(eye,vec3(n.z,0.,-n.x)),eye.y)/max(.23,dot(eye,n));
    vec2 roomCoord=p+vec2(2.3,.92)*sight;
    float desk=hash(floor(roomCoord*vec2(2.,1.))+kind*8.);
    float screen=step(.79,desk)*step(.18,uv.y)*step(uv.y,.52);
    float wall=step(.88,fract(roomCoord.x*.25));
    back*=mix(.14,1.72,hash(vec2(q.x+kind,q.y*.71)))*(.4+.6*smoothstep(.02,.19,uv.x));
    back*=1.-.86*max(screen,wall);
    back+=.34*step(.83,r)*step(.74,uv.y);
    float open=step(.53,.39*bay+.38*floorPower+.23*r);
    float shine=pow(max(.001,noise(vec2(az*7.3,0.))),4.);
    vec3 mirror=steel*.34+vec3(.031,.058,.123)*shine*(.5+r);
    // Bowing and imperfect fitting of each pane shift the reflected image.
    vec3 tangent=vec3(n.z,0.,-n.x);
    vec3 glassN=normalize(n+tangent*(.009*(r-.5)+.011*(uv.x-.5))
                          +vec3(0.,.005*(bay-.5)+.016*(uv.y-.5),0.));
    float fresnel=.171+.73*pow(max(.0001,1.-abs(dot(eye,glassN))),5.);
    vec3 reflected=baking?vec3(0.):glassRay(wp,reflect(-eye,glassN),mirror*2.);
    vec3 coating=vec3(.72,.96,1.13)*fresnel*(.8+.3*r)*pane;
    vec3 lamp=mix(vec3(1.52,.71,.18),vec3(.62,1.,1.2),step(.55,bay));
    color=mix(vec3(.003,.002,.004),mirror+back*open*lamp*(.21+bay)*(.28+.72*r),pane);
    if(kind==6.){
     float reveal=.23*sin(st.x*.14)+.063*sin(st.x*.46)+.7*abs(n.x);
     float row=1.-smoothstep(.13,.51,abs(mod(y+2.+reveal,8.93)-4.465));
     color*=.36;
     float ballast=hash(vec2(floor(y/8.93),floor(p.x/11.)));
     color+=vec3(5.71,5.19,4.16)*row*(.64+.32*control)*(.42+.49*abs(n.x))*(.37+1.21*ballast);
     color+=vec3(.44,.49,.29)*step(.92,bay)*pane*back;
     if(y>260.&&wp.x<244.)color+=vec3(1.51,1.26,1.13)*(.31+.52*r)*pane;
    }else if(kind==11.||kind==13.){
     float face=abs(n.x);
     float activeBay=hash(vec2(floor(p.x/5.),q.y));
     color=mirror*.58+pane*back*vec3(.68,.71,.79)*step(.45,activeBay*.56+.44*floorPower)*(.07+1.13*activeBay);
     color+=vec3(.007,.025,.034)*shine*pane;
     if(kind==11.&&face>=.59){
      color*=.66;
      color+=vec3(.43,.79,.74)*stripe*step(.68,floorPower)*(.16+control);
      color+=vec3(.21,.26,.09)*exp(-.18*abs(wp.z-127.))*step(.26,bay)*pane;
     }
     if(face<.59 && kind==11.&&y>18.&&y<206.&&abs(wp.x-339.)<26.){
      color*=.18;
      // Wrapped LED ribbon with a scrolling calligraphic arc and red emblem.
      float time=clock/1.62;
      float du=(wp.x-339.)/25.;
      float height=(y-19.)/186.;
      vec2 heart=vec2(du*1.34,(y-139.)/18.2);
      heart.y-=sqrt(abs(heart.x))*.56;
      float night=hash(vec2(floor(y*.683),floor(st.x/8.)));
      float beat=mod(time,4.63);
      float sweepY=fract(time*.97)*1.44-.22;
      float glyphU=du*.62+.5;
      vec2 letter=vec2(glyphU,height*1.06-.025);
      float text=texture2D(letters,clamp(letter,.0,1.)).r*step(abs(du),.805);
      // Program cues in thirds of a second. The alpha channel gates the lettering.
      const vec4 cues[25]=vec4[25](
       vec4(1.,.79,.82,0.),vec4(1.12,.04,.39,.25),vec4(.01,.43,.72,1.),
       vec4(.04,.23,.86,.32),vec4(.11,.14,.32,.18),vec4(.07,.04,.04,1.),
       vec4(1.,.78,.75,0.),vec4(.08,.02,.08,1.),vec4(1.,.82,.91,0.),
       vec4(.018,.69,.96,.13),vec4(.01,.62,.87,.1),vec4(1.3,.018,.27,.18),
       vec4(.81,.28,.46,0.),vec4(1.,.84,1.,0.),vec4(.99,.92,1.,0.),
       vec4(.07,.06,.08,1.),vec4(.03,.24,.71,.25),vec4(1.,.71,.65,0.),
       vec4(.95,.012,.013,.37),vec4(.005,.76,.97,.12),vec4(1.43,.018,.022,.12),
       vec4(1.,.74,.78,0.),vec4(.92,.77,.84,0.),vec4(.09,.11,.16,1.),vec4(1.,.75,.74,0.));
      float sequence=clamp(time*3.-.19+.18*height,0.,23.99);
      int cue=int(sequence);
      vec4 program=mix(cues[cue],cues[cue+1],smoothstep(.44,.92,fract(sequence)));
      float gate=program.a;
      float phase=sin(du*3.+height*13.+time*9.);
      vec3 wash=program.rgb;
      float panel=fract(y*.489+.045*du);
      float rail=1.-smoothstep(.145,.27,abs(panel-.45));
      float linePower=hash(vec2(floor(y*.489),floor(beat*10.)*.02));
      float lit=step(.27,linePower)*(.116+1.24*linePower);
      vec3 show=wash*(.56+.11*phase+.31*r)*lit;
      show+=vec3(.14,.19,.26)*smoothstep(.69,.99,phase)*(.24+.74*night);
      float scanner=exp(-abs(height-sweepY)*15.);
      show=show*(.75+.64*scanner)+vec3(.97,.85,.69)*scanner*night;
      show=mix(show,vec3(.006,.004,.012),gate*.89);
      show+=text*vec3(1.73,1.39,1.68)*(.024+gate);
      float pulse=1.-smoothstep(.77,.89,length(heart));
      show=mix(show,vec3(3.51,.041,.003),pulse*gate);
      color+=show*rail*2.26*(.45+.86*r);
     }
     if(y>(kind==11.?214.:205.))color*=.11;
     color+=step(.94,hash(vec2(q.x+kind,q.y)))*pane*back*vec3(1.,.88,.6);
     if(kind==13.){
      color*=vec3(.28,.22,.19);
      color+=vec3(2.78,.84,.079)*(.13+.52*vlight)*exp(-y*.048);
     }
     if(kind==11.){
      float signGlow=exp(-.22*abs(y-220.));
      color+=vec3(.23,.31,.61)*signGlow*(.28+.68*control);
      float baseLine=step(32.,y)*step(y,37.)*step(.13,uv.y);
      color+=vec3(1.22,.019,.068)*baseLine*step(.39,control);
     }
     if(kind==13.)color+=vec3(1.04,.26,.003)*exp(-.16*abs(y-212.))*(.07+.53*control);
     if(y<16.)color+=vec3(1.9,.61,.04)*stripe;
    }else if(kind==12.){
     color=mirror*.17+vec3(1.17,.56,.19)*pane*back*step(.64,bay)*(.16+2.7*r*r)+vec3(.011,.007,.009)*(1.-pane);
     color+=vec3(.054,.021,.006)*pow(max(.001,1.-y/136.),4.)*(.2+vlight);
     if(wp.x>190.)color+=vec3(1.07,.55,.19)*pane*step(.79,r)*back*step(.5,control);
     if(wp.x>190.){
      color*=.42;
      color+=vec3(.94,.53,.26)*step(.91,desk)*step(.63,room)*pane;
     }
     if(wp.x<190.){
      // Alternating limestone spandrels and deep hotel window reveals.
      vec2 hotel=vec2(st.x*.61,(y-1.)/3.94);
      vec2 hq=floor(hotel),within=fract(hotel);
      float guest=hash(hq+vec2(143.,27.)),shade=hash(hq+36.);
      float jamb=abs(within.x-.5),sill=abs(within.y-.54);
      float hole=(1.-smoothstep(.235,.31,jamb))*(1.-smoothstep(.27,.33,sill));
      float joint=smoothstep(.025,.055,min(fract(hotel.x*2.),fract(hotel.y*3.)));
      float cone=pow(max(.001,cos(st.x*.38)),10.);
      float top=exp(-.052*(154.-min(154.,y)));
      vec3 limestone=vec3(.106,.059,.068)*(.53+.39*abs(n.x))*(.73+.27*joint);
      limestone+=vec3(.24,.107,.041)*cone*(.24+top);
      limestone+=vec3(.075,.033,.103)*smoothstep(.11,.84,sin(y*.043+clock*.31));
      vec3 interior=mix(vec3(1.21,.56,.17),vec3(.78,.91,1.29),step(.83,guest));
      float occupied=step(.744,guest)*(.38+5.41*shade*shade);
      float drape=1.-.82*step(.38+.56*shade,within.y);
      float trim=step(.18,within.y)*step(.81,within.y);
      interior=interior*occupied*(drape*.72+trim)+mirror*.49;
      vec3 spill=mix(vec3(.323,.008,.016),vec3(.11,.117,.27),smoothstep(-.37,.35,sin(clock*.88-1.1)));
      limestone+=spill*(.38+.62*abs(n.x))*(.31+.37*joint);
      color=mix(limestone,interior,hole);
      color+=vec3(1.04,.57,.22)*top*cone;
     }
    }else if(kind==14.){
     float t=mod(clock/1.62,4.4);
     vec3 program=mix(vec3(.18,.076,1.04),vec3(.019,.32,1.31),smoothstep(.27,.6,t));
     program=mix(program,vec3(2.69,.019,.04),smoothstep(1.21,1.31,t)*(1.-smoothstep(1.91,2.1,t)));
     program=mix(program,vec3(.31,.12,.74),smoothstep(3.03,3.63,t));
     float x=(wp.x+128.)*.064;
     float arch=abs(sin(.053*y+sin(x*1.8+clock*.91)*1.3-clock*1.15));
     float edge=smoothstep(.83,.97,arch);
     color=program*(.26+.54*stripe+.23*edge)*(.69+.55*r);
     color+=vec3(.59,.34,.41)*smoothstep(.974,.999,arch)*(.31+.42*control);
     color*=smoothstep(69.,84.,y);
     color+=vec3(.72,.67,1.3)*smoothstep(210.,221.,y)*(.6+.49*cos(x*3.));
     float motif=length(vec2(x*1.12,(y-151.)*.048));
     color+=vec3(.92,1.2,1.43)*(1.-smoothstep(.03,.15,abs(motif-.77)))*smoothstep(.12,.81,sin(clock*3.72));
     color+=vec3(.74,.68,.81)*exp(-.29*abs(y-211.-2.8*cos(x*2.3)));
    }else if(kind==10.){
     float lintel=step(.83,uv.y)*step(.6,hash(vec2(q.y,33.)));
     color=steel*.49+window*pane*vec3(1.2,.84,.53)*(.4+control);
     color+=vec3(.21,.12,.05)*lintel+vec3(.41,.14,.026)*vlight*step(.927,control);
    }else if(kind==8.){
     float sweep=smoothstep(.055,.92,.5+.5*sin(y*.051+st.x*.12-clock*.56));
     color+=vec3(.007,.07,.71)*sweep*vlight*(.32+.52*room);
     color+=vec3(.28,.84,1.2)*stripe*step(.67,sweep)*.44;
    }else{
     float wave=sin(y*.058+sin(st.x*.18)+clock*.65);
     float dotGrid=smoothstep(.1,.33,uv.x)*smoothstep(.1,.33,uv.y);
     vec3 panel=wp.x<190.?vec3(1.4,.007,.027):wp.x<400.?vec3(.013,.31,.43):vec3(.328,.021,.13);
     float sweep=.14+.86*smoothstep(-.44,.52,wave);
     color+=panel*dotGrid*(.19+.38*control)*sweep*step(.17,fract(st.x*.025));
    }

    color+=min(reflected,vec3(3.1))*coating*(.62+1.12*bay);
    // Pressure plates, dark transoms and narrow top-edge catches.
    float transom=smoothstep(.77,.91,uv.y);
    float seam=1.-smoothstep(.015,.085,min(uv.x,1.-uv.x));
    float metallic=hash(vec2(floor(st.x*.333),floor(y/24.)));
    color*=1.-.45*seam-.38*transom;
    color+=vec3(.049,.072,.093)*transom*metallic*metallic*step(.51,control);
    if(kind==11.&&abs(n.x)>.59){
     float fixtures=step(.61,hash(vec2(q.y,13.1)))*step(.63,uv.y);
     color+=fixtures*vec3(.24,.61,.54)*(.37+1.31*bay);
    }
    if(kind==12.&&wp.x>190.){
     float stack=hash(floor(vec2(st.x/5.,y/17.)));
     color*=.35+.9*stack;
     color+=vec3(.62,.34,.16)*pane*back*step(.876,stack)*step(.61,room);
    }
    float veil=exp(-abs(y-86.)*.014)*smoothstep(.2,.92,abs(n.z));
    color+=vec3(.008,.006,.015)*veil;
    if(kind==11.||kind==13.){
     float wash=exp(-.059*abs(y-209.));
     color+=vec3(.048,.039,.076)*wash;
     color*=.64+.42*smoothstep(-.83,.8,sin(st.x*.37+kind));
    }
   }else if(kind==5.){
    color=steel*.51+vec3(.005,.015,.025)+window*.43;
   }
   gl_FragColor=vec4(baking?color:air(color,wp),1.);
  }`});
  scene.add(new T.Mesh(g,m));
  if(wallIndex>=0){
   const proxy=new T.Mesh(g,m);
   proxy.frustumCulled=false;
   reflectedCity.add(proxy);
  }
 }
 function shell(kind,num,levels,fn,columns){
  const xyz=[],uv=[],idx=[];
  for(let i=0;i<=levels;i++)for(let j=0;j<=num;j++){
   const at=fn(j/num,i/levels);
   xyz.push(...at);uv.push(j/num*columns,i/levels*24);
   if(i&&j){const k=i*(num+1)+j;idx.push(k-num-2,k-num-1,k,k-num-2,k,k-1)}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();facade(g,kind);
 }
 function globe(x,y,z,r,kind=4){
  shell(kind,96,48,(u,v)=>{
   const a=u*2*PI,b=(v-.5)*PI;return [x+r*cos(a)*cos(b),y+r*sin(b),z+r*sin(a)*cos(b)];
  },128);
 }
 // Oriental Pearl: three load-bearing columns, raking struts and observation decks.
 for(let k=0;k<3;k++){
  const a=k*2*PI/3+.22,pt=(r,y)=>V(r*cos(a),y,r*sin(a));
  rod(pt(8,0),pt(8,273),4.5,C(.026,.021,.017));
  rod(pt(60,0),pt(9,83),3.5,C(.54,.21,.061));
  rod(pt(61,0),pt(11,83),.79,pink);
  rod(pt(12.45,0),pt(12.45,269),.78,C(.132,.091,.038));
  rod(pt(10.4,0),pt(10.4,274),.62,C(.12,.046,.16));
  for(let i=0;i<5;i++){
   const y=135+i*23;
   rod(pt(9,y),V(9*cos(a+2*PI/3),y,9*sin(a+2*PI/3)),2.1,grey);
  }
 }
 globe(0,93,0,25);globe(0,272.5,0,22.5);globe(0,351,0,8);
 for(let i=0;i<5;i++){
  const y=135+i*23;
  ring(0,y,0,12.5,.51,C(1.09,.58,.11));
  ring(0,y+4,0,12.4,.38,grey);
 }
 for(let i=0;i<5;i++)globe(0,135+i*23,0,8.9,4);
 for(const [y,r] of [[90,25.8],[95,25.5],[102,24],[259,19.5],[266,22.5],[274,23.2],[279,22.1],[349,8.4],[353,8.4]])ring(0,y,0,r,.44,C(.57,.47,.32));
 for(const [a,b,r] of [[287,341,4.8],[341,368,2.6],[368,403,1.9],[403,438,1.26],[438,468,.62]]){
  rod(V(0,a,0),V(0,b,0),r,C(.115,.104,.103));
  for(let y=a;y<b;y+=7)ring(0,y,0,r+.11,.37,Math.floor(y/7)%2?C(.61,.019,.21):C(.94,.92,.86),12);
 }
 rod(V(0,466,0),V(0,468,0),1.24,signal);
 // Shanghai Tower: taper and rotate a rounded triangle through 120 degrees.
 function twisting(u,v){
  const a=2*PI*u,b=a+2*PI/3*v-.12;
  const r=(62-28*v)*(1+.129*cos(3*a)-.007*cos(6*a));
  return [sx+r*cos(b),v*(624+8*sin(a+.48)),sz+r*sin(b)];
 }
 shell(1,192,146,twisting,192);
 for(let i=0;i<144;i++)rod(V(...twisting(i/144,1)),V(...twisting((i+1)/144,1)),.83,warm);
 for(let k=0;k<3;k++)for(let j=0;j<92;j++){
  const u=k/3+.141;rod(V(...twisting(u,j/92)),V(...twisting(u,(j+1)/92)),.46,C(.18,.16,.125));
 }
 // Jin Mao's diminishing octagonal setbacks.
 let base=0;
 for(const [height,r] of [[80,39],[141,37],[191,35],[234,33],[267,31],[295,29],[318,26],[337,23],[352,20],[365,17],[375,13],[382,10]]){
  const floor=base;
  const point=(i,y,d=r)=>V(jx+d*cos(i*PI/4+.21),y,jz+d*sin(i*PI/4+.21));
  shell(2,8,1,(u,v)=>point(8*u,floor+v*(height-floor)).toArray(),112);
  for(let j=0;j<8;j++){
   rod(point(j,floor),point(j,height+2),1.37,C(.27,.17,.061));
   rod(point(j,height),point(j+1,height),.54,C(.94,.67,.33));
   const r0=point(j,floor,r+1.05);
   rod(r0,point(j,height+3,r+1.05),.32,C(.51,.31,.096));
  }
  base=height;
 }
 rod(V(jx,375,jz),V(jx,411,jz),2.32,warm);
 rod(V(jx,410,jz),V(jx,420.5,jz),.68,led);
 // SWFC: separate piers leave a real opening under the sky deck.
 const sw=(x,y,z)=>V(fxc+.918*x+.396*z,y,fz-.396*x+.918*z);
 function pier(y0,y1,l0,r0,l1,r1,d0,d1){
  shell(3,4,1,(u,v)=>{
   const j=Math.round(u*4)%4;
   return sw(j===0||j===3?l0+(l1-l0)*v:r0+(r1-r0)*v,y0+v*(y1-y0),(j<2?1:-1)*(d0+(d1-d0)*v)).toArray();
  },184);
 }
 pier(0,423,-52,52,-38,38,50,12);
 pier(423,477,-38,-17,-36,-27,12,7);
 pier(423,477,17,38,27,36,12,7);
 pier(477,492,-36,36,-35,35,7,5);
 for(const sign of [-1,1]){
  for(const side of [-1,1]){
   rod(sw(sign*52,0,side*50),sw(sign*38,423,side*12),.91,ice);
   rod(sw(sign*38,423,side*12),sw(sign*35,492,side*5),.98,ice);
   rod(sw(sign*17,423,side*12),sw(sign*27,477,side*7),.92,ice);
  }
  for(const [y,r,d] of [[423,18,12],[477,27,7],[492,35,5]])rod(sw(-r,y,sign*d),sw(r,y,sign*d),.91,ice);
 }
 // Approximate bend of the Pudong embankment. Road, park and wharf follow it.
 const shore=x=>368+192*exp(-((x+64)*(x+64))/36981)-.22*x+31*sin(x/212)-610/(1+exp((x+112)/71))-1260/(1+exp((x+382)/69))-1450/(1+exp((x+631)/60))-260/(1+exp((x-1420)/-110));
 const land=[],indices=[];
 for(let j=0;j<=900;j++){
  const x=-1700+j*5,z=shore(x);
  land.push(x,3,z,x,3,-4600);
  if(j){let k=j*2;indices.push(k-2,k,k+1,k-2,k+1,k-1)}
  const a=-atan((shore(x+5)-z)/5),l=5.15/cos(a);
  box(x,1.4,z, l,3.4,3,grey,a);
  box(x,3.46,z,l,.59,.82,j%29<7?dark:C(.09,.12,.18),a);
  box(x,3.83,z-49,l,.28,28,grey,a);
  if(j%3===0)box(x,7,z-36,.8,.99,.94,amber);
  if(j%13===0)box(x,5.18,z-4,.56,1.44,.58,led);
 }
 const ground=new T.BufferGeometry();ground.setAttribute('position',new T.Float32BufferAttribute(land,3));ground.setIndex(indices);
 scene.add(new T.Mesh(ground,new T.ShaderMaterial({side:T.DoubleSide,vertexShader:`varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`varying vec3 pos;
 void main(){
 float a=noise(pos.xz*.049),b=noise(pos.xz*.42);
 gl_FragColor=vec4(air(vec3(.003,.004,.005)+vec3(.057,.027,.007)*pow(a,2.)*(.43+.86*b),pos),1.);
 }`})));
 // Smaller commercial towers, the IFC pair and the riverfront hotel.
 const lots=[
 [-158,-253,91,82,54],[-86,-458,71,73,178],[16,-434,65,64,141],[131,-366,67,63,171],
 [255,-261,62,59,260],[381,-173,67,65,250],[306,-212,161,141,39],
 [555,-87,67,76,189],[734,-35,79,74,167],[896,-169,72,69,197],
 [965,-342,87,70,209],[780,-342,65,70,156],[930,-525,71,62,252],
 [788,-832,74,68,226],[701,-1015,58,57,199],[344,-844,61,64,163],
 [48,-883,72,72,226],[-141,-712,65,68,172],[-247,-612,63,64,158],
 [643,67,111,59,77],[463,67,64,68,94],[272,34,82,71,84],[208,110,96,56,35],
 [70,-171,182,105,32],[542,-345,91,92,56],[615,-554,207,179,27]
 ];
 // A family of curved glass facades. Each elevation has its own lighting schedule.
 function frontage(x,z,w,d,h,type,angle=0){
  const transformPoint=(a,b,y)=>[x+a*cos(angle)+b*sin(angle),y,z+b*cos(angle)-a*sin(angle)];
  const profile=(u,v)=>{
   const a=u*PI*2;
   const curve=t=>Math.sign(t)*abs(t)**(type===6?.49:.32);
   const px=curve(cos(a)),pz=curve(sin(a));
   const setback=type===8?1-.12*v:1;
   return transformPoint(px*w*.5*setback,pz*d*.5*setback, v*(h+(type===8?px*15:type===6?pz*4:0)));
  };
  shell(type,96,36,profile,160);
  const tint=type===10?C(.54,.26,.082):type===6?C(3.52,2.46,1.24):type===7?C(1.51,1.72,2.33):C(.49,.82,2.81);
  for(let j=0;j<96;j++){
   const a=V(...profile(j/96,1)),b=V(...profile((j+1)/96,1));
   rod(a,b,.33,tint);
   if(j%3===0)rod(a,a.clone().add(V(0,-(type===6?7:3.8),0)),.22,tint);
   if(j%24===12&&type===8)rod(a,V(...profile(j/96,0)),.64,tint);
  }
  box(x,h-4,z,w*.78,1,d*.78,grey,angle);
 }
 // Use distance along the perimeter for equal-width glazing around rounded corners.
 function curtain(x,z,w,d,h,style,yaw,round=.32){
  const at=(i,y,out=0)=>{
   const t=i*Math.PI/64,shape=a=>Math.sign(a)*abs(a)**round;
   const a=(w/2+out)*shape(cos(t)),b=(d/2+out)*shape(sin(t));
   return V(x+a*cos(yaw)+b*sin(yaw),y,z+b*cos(yaw)-a*sin(yaw));
  };
  const path=[0];
  for(let i=1;i<=128;i++)path.push(path[i-1]+at(i,0).distanceTo(at(i-1,0)));
  const corners=[],uv=[],idx=[];
  for(let j=0;j<2;j++)for(let i=0;i<=128;i++){
   corners.push(...at(i,j*h).toArray());uv.push(path[i]/1.65,j*h);
   if(i&&j)idx.push(i-1,i,i+129,i-1,i+129,i+128);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const slot=reflectedCity.children.length;
  if(slot>=extent.length)throw Error('No free elevation atlas slot');
  envelope[slot].set(x,z,cos(yaw),sin(yaw));
  extent[slot].set(w/2,d/2,h,path[128]/1.65);
  facade(g,style,slot);
  const brass=C(.41,.24,.12),cap=style===6?C(2.5,2.1,1.6):style===12?C(1.44,.68,.17):metal;
  for(let i=0;i<128;i++){
   const rail=(y,r,c)=>rod(at(i,y,.24),at(i+1,y,.24),r,c);
   rail(h,.32,cap);
   if(style===6||style===12){
    rail(h-6,.35,cap);
    if(i%2===0)rod(at(i,h),at(i,h-6),.21,brass);
   }
   if(i%16===0||i%32===15||i%32===17)rod(at(i,0,.33),at(i,h,.33),.46,style===12?dark:grey);
   if(style===12&&i%3===0)rod(at(i,0,.42),at(i,h-7,.42),.27,C(.026,.017,.012));
  }
  box(x,h-1,z,w*.86,2,d*.86,grey,yaw);
  box(x,h+1,z,w*.58,3,d*.55,dark,yaw);
  for(let i=-2;i<=2;i++)box(x+i*4,h+3,z,3,2,7,grey,yaw);
  for(let i of [12,76])rod(at(i,h+2),at(i,h+3),.46,signal);
 }
 curtain(178,-82,52,47,269,6,.19,.31);
 curtain(305,-91,51,46,264,6,.19,.31);
 curtain(332,117,61,58,226,11,.23,.105);
 curtain(216,109,63,56,220,13,.29,.12);
 // Suspended window-washing rails and projecting slab edges.
 for(let j=0;j<42;j++){
  const y=24+j*4.37;
  box(338.91,y,145.59,52,.33,1.18,C(.039,.041,.058),.23);
  if(j%4===0)box(361.8,y,109.94,1.25,.35,50,C(.058,.069,.082),.23);
 }
 // Concealed gold lighting inside the setback.
 for(let j=0;j<5;j++){
  box(216,19+j*1.02,109,68-j,.52,61-j,C(2.7-j*.43,.84-.13*j,.061),.29);
 }
 for(let i=0;i<37;i++){
  const a=i*PI/18;
  box(216+35*cos(a),21,109+33*sin(a),1.03,.74,.93,warm);
 }
 // Riverfront hotel wings, inset balconies and a service core on each tower.
 for(const [x,z,w,d,h,a] of [[150,194,43,38,153,.29],[450,107,27,28,174,.47],[555,45,43,41,187,.32],[640,69,51,45,190,.31]]){
  curtain(x,z,w,d,h,12,a,.15);
  const place=(u,y,v,W,H,D,col)=>box(x+u*cos(a)+v*sin(a),y,z-u*sin(a)+v*cos(a),W,H,D,col,a);
  place(-w*.24,h*.47,d*.49,w*.19,h*.94,4,grey);
  const stone=x<200?C(.48,.275,.13):C(.09,.055,.038);
  if(x>190)for(let j=0;j<4;j++){
   const s=j%2?1:-1;
   for(let y=11;y<h-10;y+=x<200?4.1:3.31){
    const L=w*(x===450?.21:.26);
    const u=j<2?s*w*.305:w*.5+1.1,v=j<2?d*.5+1.1:s*d*.305;
    place(u,y,v,j<2?L:2.5,.28,j<2?2.5:L,stone);
    place(u,y+.63,v,j<2?L:2.46,.86,j<2?2.46:L,C(.019,.014,.022));
    place(u,y+1.11,v,j<2?L:2.52,.088,j<2?2.52:L,C(.063,.04,.035));
   }
  }
  place(0,h-6,0,w+3,1,d+3,stone);
  place(0,h+.8,0,w+1,.81,d+1,C(.092,.061,.021));
  for(let k=-8;k<=8;k++){
   place(k*w/17,h-2.8,d*.5+.41,.64,5.6,.47,C(.76,.52,.28));
   place(w*.5+.41,h-2.8,k*d/17,.47,5.6,.64,C(.61,.47,.26));
  }
  if(x===150){
   for(const side of [-1,1]){
    for(let i=0;i<4;i++){
     place(w*.5+.33,75,side*(d*.5-i*.99-1.43),.84,127,.75,C(.51-.11*i,.29-.06*i,.15-.03*i));
    }
   }
   for(let y=26;y<142;y+=3.94)place(w*.5+.25,y,0,.51,.23,d*.83,C(.053,.044,.071));
   for(let j=-1;j<=1;j++){
    place(j*3,161+3*cos(j*2),0,1,6,1,warm);
    place(0,163,0,6,.84,.89,warm);
   }
   for(const side of [-1,1]){
    for(let j=0;j<5;j++){
     const dx=side*(w*.5-1.3-j*.77);
     place(dx,78,d*.5+.29,.66,140,.59,C(1.13-.173*j,.49-.062*j,.17-.022*j));
    }
    place(w*.5,78,side*d*.455,.79,139,1.84,C(.64,.255,.07));
   }
   place(0,150,0,w+2,1.47,d+3,C(.98,.56,.24));
   for(let j=-7;j<=7;j++)place(j*3.11,144,d*.5+.13,1.48,7.39,1.32,C(.48,.36,.26));
   for(let i=0;i<13;i++)place(0,h+i*.72,0,w-i*3,.76,d-i*3,C(.46,.239,.083));
   rod(V(x,h,z),V(x,h+16,z),.56,warm);
  }
 }
 // North bank crowns, illuminated piers and setbacks, seen through river mist.
 for(let j=0;j<37;j++){
  const x= -1140-((j*137)%520),z=210-j*44;
  const height=54+71*(.5+.5*sin(j*137.5))**3+21*cos(j*3.21);
  const width=29+14*sin(j*1.53),face=x+width/2+.51;
  building(x,z,width,39,height,false);
  const tone=[C(1.52,.87,.28),C(.51,.65,1.22),C(.32,.19,.12),C(1.4,1.1,.65)][j%4];
  if(j%3!==2){
   box(face,height-1,z,.7,1.44,38,tone);
   for(let i=-4;i<=4;i++){
    if(j%4===0||abs(i)===4)box(face,height*.54,z+i*4.39,.6,height*.91,.96,tone);
    if(j%5===0)box(face,height+11-2.3*abs(i),z+i*4.4,.7,2,4.8,tone);
   }
   for(let i=0;i<8;i++)box(face,height+2,z-14+i*3,.67,3.67,2.1,i%3?tone:dark);
  }
 }
 curtain(-31,68,51,42,92,7,.19);
 curtain(-134,-36,50,56,107,7,-.07);
 curtain(-128,2,39,34,220,14,.25);
 frontage(555,-87,73,72,124,10,.22);
 frontage(734,-35,82,67,167,8,.22);
 frontage(131,-366,71,62,171,9,-.12);
 frontage(896,-169,67,67,197,9,.1);
 frontage(-122,-544,68,62,218,7,-.51);
 frontage(62,-510,79,56,191,10,.43);
 frontage(202,-679,58,73,222,7,-.16);
 // Roof mechanical floors and screening fins
 const custom=new Set([255,381,555,734,131,896,643,463,272]);
 for(const args of lots)if(!custom.has(args[0]))building(...args,true);
 for(const [x,z,a,b,h] of lots){
  if(h<49||custom.has(x))continue;
  const r=h>185?C(.12,.38,.62):C(.61,.383,.163);
  for(let k=0;k<1;k++){
   const width=a*(k===0?.9:.81);
   for(const edge of [-1,1]){
    box(x,h+k*2.61,z+edge*b*.42,width,.58,.67,r);
    box(x+edge*width*.5,h+k*2.61,z,.69,.58,b*.84,r);
   }
  }
  for(const side of [-1,1]){
   box(x+side*(a/2+.21),h*.54,z+b*.4,.59,h*.9,.84,r);
   for(let y=19;y<h-4;y+=12.6)box(x,y,z+side*b*.5,a*.84,.44,.55,C(.71,.47,.25));
  }
 }
 for(const [x,z,width,depth,h] of [[-185,-1087,68,65,294],[-372,-1724,92,64,363],[-483,-1891,69,74,325],[1150,-364,71,76,262],[1322,-615,86,71,321]]){
  building(x,z,width,depth,h,true);
  for(const k of [-1,1])box(x+k*width*.42,h*.5,z+depth*.5,.92,h,1.1,ice);
 }
 for(let j=0;j<48;j++)for(let i=0;i<53;i++){
  const x=-2020+i*88+R(-12,12),z=153-j*87+R(-12,12);
  if(z>shore(x)-118||(x>-320&&x<1000&&z>-1100))continue;
  const high=R(14,49)+R()**4*(z<-1850?97:121);
  building(x,z,R(31,59),R(35,61),high,z>-1150&&abs(x)<1420);
 }
 // Two glass globes of the waterfront convention centre.
 building(95,160,155,62,37,true);
 for(const [x,r] of [[12,24],[178,19]]){
  globe(x,22,174,r,5);
  for(let i=-2;i<3;i++)ring(x,22+i*6,174,Math.sqrt(r*r-i*i*36),.41,ice);
 }
 // Curved riverfront pavilions and towers.
 function drum(x,z,r,h,style){
  shell(style,72,1,(u,v)=>[x+r*cos(u*PI*2),h*v,z+r*sin(u*PI*2)],124);
  for(let i=0;i<3;i++)ring(x,h-i*3,z,r+.5,.53,i===1?ice:warm);
  for(let i=0;i<26;i++){
   const a=i*PI/13;box(x+(r+.28)*cos(a),h*.48,z+(r+.28)*sin(a),.41,h*.96,.41,C(.48,.29,.15));
  }
  rod(V(x,h-1,z),V(x,h,z),r,grey);
 }
 drum(260,-469,29,205,5);drum(160,-536,31,238,0);
 drum(805,48,36,148,0);drum(-213,-891,36,202,5);
 for(let i=0;i<54;i++){
  const a=i*PI/27,b=(i+1)*PI/27;
  const p=t=>V(166+84*cos(t),12,-75+84*sin(t));
  rod(p(a),p(b),3.7,grey);rod(p(a).add(V(0,2,0)),p(b).add(V(0,2,0)),1,led);
  if(i%3===0)rod(p(a),p(a).add(V(0,-10,0)),1.7,metal);
 }
 for(const x of [420,839,1034,1327,1505,1650]){
  const end=shore(x)-60;
  box(x,3.78,(end-2050)*.5,23,.28,end+2050,grey);
  for(let z=-2050;z<end;z+=21)for(const s of [-1,1])box(x+10*s,9,z,.85,.91,1.2,amber);
 }
 const treeData=[];
 for(let i=0;i<6900;i++){
  const x=R(-394,1700),z=shore(x)-R(7,34),r=R(1.61,6.89)*(.89+.18*cos(x*.032))*(.81+.19*sin(x*.13));
  if(i%2===0)treeData.push([transform(x,r+4,z,r*1.12,r*1.37,r).clone(),C(.024,R(.073,.19),.008)]);
  if(i%5===0)box(x,4.6,z+1,.84,.61,1.2,amber);
 }
 // Individual overhanging crowns with irregular clusters of illuminated leaves.
 for(let k=0;k<230;k++){
  const x=-157+4.1*k,z=shore(x)-9.4-8.7*sin(k*91),y=7.4+3.9*cos(k*7.41);
  if(k%11<3)continue;
  const lit=.026+.55*Math.max(0.,cos(k*.718))**5;
  for(let j=0;j<21;j++){
   const u=j*2.4,b=Math.sqrt(j)*.83,dy=sin(j*7.1);
   const p=transform(x+b*cos(u),y+dy*1.91,z+b*sin(u),1.27+dy*.37,.93,1.15);
   treeData.push([p.clone(),C(lit*.43,lit*(.74+.51*dy),.008)]);
  }
  if(k%3===0)box(x,4.2,z+3,.58,.44,.4,C(.72,.94,.17));
 }
 // Set back from the river: podium, service roof and four asymmetric piers.
 building(245,-96,41,42,185,true);
 for(let j=-5;j<=5;j++){
  const tint=j%2?C(.28,.13,.041):C(.86,.53,.21);
  box(265.9,97,-96+j*3.78,.78,162,.66,tint);
  box(245+j*3.83,97,-74.8,.6,162,.62,tint);
 }
 for(let i=0;i<32;i++)box(245,16+4.87*i,-96,42.5,.31,43,metal);
 box(245,182,-96,42,5,44,C(1.84,.028,.009));
 box(245,188,-96,27,6,32,grey);
 for(let k=0;k<4;k++){
  const x=221+k*14;
  building(x,-39,12,32,58-4*k,false);
  for(let j=0;j<17;j++)box(x-5+j*.62,45-4*k+3*sin(j*.78),-22,.68,1.36,.69,warm);
 }
 lightbox('金融中心',266.8,182,-96,35,5.41,C(6.,1.88,.84),PI*.5);
 // A stepped hotel podium rises above the tree line.
 for(let i=0;i<3;i++){
  const x=76+i*12,z=225-i*5,H=48+i*6;
  box(x,H*.5,z,13,H,34,C(.031,.028,.032));
  for(let j=0;j<11+i;j++){
   const y=6+4.28*j;
   box(x,y,z,14,.31,36,metal);
   for(let k=-2;k<=2;k++){
    const tint=sin(k*417.11+j*2.77+i)>.21?C(.79,.57,.32):C(.018,.012,.016);
    box(x+k*2.24,y+2.44,z+17.2,1.76,1.43,.29,tint);
    box(x+6.71,y+2.28,z+k*6.6,.31,.58,6.15,tint);
   }
  }
  box(x,H,z,13,.58,36,C(.77,.68,.53));
 }
 // Exhibition centre: offset stair tower, louvered eaves and terraces.
 for(let k=0;k<6;k++){
  const x=-93+21*k,z=291-4*k,H=21+(k===0?21:k===1?5:-2);
  box(x,H*.5,z,20.8,H,39,grey);
  for(let j=0;j<Math.floor(H/3.88);j++){
   const y=4+j*3.78;
   box(x,y,z,21.25,.53,40,dark);
   box(x,y+.82,z+19.7,20,.68,.47,k===0?C(.46,.49,.36):dark);
   box(x+10.64,y+.82,z,.51,.68,38,k===0?C(.88,.74,.47):grey);
  }
  for(let j=0;j<5;j++){
   box(x-9+4*j,H+1,z+6,3.2,2.27,8,metal);
   box(x-9+4*j,8,z+20.3,2.88,.73,.51,j===3?warm:grey);
  }
  box(x,H+1,z,21.25,.51,41,grey);
 }
 for(let j=0;j<98;j++){
  const x=-116+j*3.15,z=Math.min(shore(x)-36,322+11*sin(j*.13));
  const height=8+3.6*sin(j*.26);
  box(x,height*.5,z,3.27,height,12,dark);
  box(x,height,z,3.38,.51,13,grey);
  for(let n=-1;n<=1;n++)box(x+n*.94,height-1.74,z+6.23,.72,2,.26,sin(j*7.4+n*.7)>.71?C(2.23,.97,.29):dark);
 }
 // Low path lights catch the tips of leaves above the granite sea wall.
 for(let j=0;j<328;j++){
  const x=-105+2.51*j,z=shore(x)-4.3-3.3*cos(j*.72);
  const burst=Math.max(0,sin(x*.05+sin(x*.14)))**6+2.6*exp(-((x-214)**2)/280);
  for(let n=0;n<13;n++){
   const a=2.4*n+j*2.13,r=.9+2.7*sin(n*13.8);
   const power=(.018+burst*.87)*(.51+.49*cos(a*6));
   const leaf=transform(x+r*cos(a),5.7+1.52*sin(n*17.1+j),z+sin(a)*r,1.08,1.31,.85);
   treeData.push([leaf.clone(),C(power*.56,power,.006)]);
  }
  if(j%5===0)box(x,4.88,z+1,.56,.63,.61,C(.94,1.44,.54));
 }
 // Stepped stone revetment, fence bays and uplights in the tree canopy.
 for(let i=0;i<322;i++){
  const x=-122+i*2.66,z=shore(x),yaw=-atan((shore(x+1)-shore(x-1))/2),dx=2.68/cos(yaw);
  for(let j=0;j<3;j++)box(x,1.4+j*.55,z+3-j*.6,dx,.53,1.25,C(.072,.061,.059),yaw);
  box(x,4.22,z,.092,1.4,.096,metal);
  box(x,4.86,z,dx,.08,.079,metal,yaw);
  if(i%2===0&&cos(i*.44)<.86){
   const v=.49+.47*cos(i*1.6);
   box(x,3.41,z+2.1,.77,.44,.47,C(2.4*v,2.5*v,6.2*v));
  }
  if(i%7===0){
   const l=(.5+.5*sin(i*37))**3;
   box(x,7,z-9,.13,7,.14,metal);
   box(x,10.5,z-9,.52,.34,.49,led);
   for(let j=0;j<14;j++){
    const a=i*9.24+j*2.4,r=1.61+j*.46;
    treeData.push([transform(x+cos(a)*r,8+sin(j)*2,z-11+sin(a)*r,1.73,2.43,2.05).clone(),C(.012+l*.19,.023+l*.48,.006)]);
   }
  }
 }
 // Pedestrian crossing over the mooring inlet.
 for(let k=0;k<60;k++){
  const x=332+k*1.32,z=shore(x)+7,h=7+3.15*sin(PI*k/59);
  box(x,h,z,1.41,.92,7,dark);
  for(const s of [-1,1]){
   box(x,h+1,z+3.43*s,.13,1.43,.11,metal);
   box(x,h+1.62,z+3.43*s,1.43,.29,.36,C(.16,1.75,.94));
   box(x,h-.46,z+3.43*s,1.42,.25,.22,C(1.74,.032,.44));
  }
  if(k%10===0)box(x,h*.5,z,1.6,h,4,grey);
 }
 // Floating landing stages along the promenade.
 for(const x of [542,751,913]){
  const z=shore(x)+18,angle=-atan((shore(x+15)-shore(x-15))/30);
  const place=(u,y,v,w,h,d,c)=>box(x+u*cos(angle)+v*sin(angle),y,z-u*sin(angle)+v*cos(angle),w,h,d,c,angle);
  const pin=(u,y,v)=>V(x+u*cos(angle)+v*sin(angle),y,z-u*sin(angle)+v*cos(angle));
  place(0,1.27,0,68,2.19,12,C(.019,.017,.023));
  place(0,2.46,0,69,.24,12.23,C(.103,.082,.072));
  place(0,2.65,0,68,.19,11.96,C(.032,.037,.041));
  // A waiting shelter with tinted glazing, opaque end panels and a seam roof.
  place(-4,4.42,-.63,49,3.53,7.3,C(.017,.023,.03));
  place(-4,6.39,-.63,50.7,.41,8.7,C(.058,.052,.049));
  for(let i=-17;i<=17;i++)place(-4+i*1.45,6.68,-.63,.068,.23,8.58,metal);
  for(let i=-10;i<=10;i++){
   const u=-4+i*2.32,open=cos(x*.11+i*1.14)>.28;
   const tint=open?C(.125,.093,.033):C(.009,.017,.021);
   place(u,4.56,3.07,2.15,2.19,.09,tint);
   place(u-1.11,4.34,3.22,.13,3.52,.14,metal);
   place(u,5.48,3.19,1.73,.095,.09,open?C(.72,.81,.83):metal);
   if(i%4===0)place(u,6.03,3.6,.49,.17,.29,C(.92,.59,.19));
  }
  for(const side of [-1,1]){
   for(let j=-4;j<=4;j++){
    const u=j*7.82;
    place(u,3.17,5.52*side,.106,1.1,.13,metal);
    if(j%2===0){
     place(u,2.92,5.44*side,.47,.48,.47,dark);
     place(u,3.19,5.44*side,.69,.15,.51,metal);
    }
   }
   place(0,3.68,5.52*side,64,.09,.08,metal);
   place(0,3.27,5.52*side,64,.06,.06,grey);
   place(33*side,3.64,0,.86,7.23,.98,C(.04,.029,.015));
   place(33*side,7.38,0,.53,.33,.58,side===1?signal:led);
  }
  for(let i=-6;i<=6;i++){
   place(5.24*i,1.38,6.16,1.83,1.89,.52,C(.004,.006,.011));
   place(5.24*i+.71,2.39,6.46,.26,.19,.16,C(.57,.28,.083));
  }
  // The boarding ramp runs from the pontoon to the higher embankment.
  for(let i=0;i<26;i++)place(26,2.8+.063*i,-5-i*.79,3.78,.21,.82,grey);
  for(const side of [-1,1]){
   const u=26+side*1.77;
   rod(pin(u,3.93,-5),pin(u,5.53,-25),.082,metal);
   for(let i=0;i<=10;i++)rod(pin(u,2.8+.16*i,-5-i*2),pin(u,3.93+.16*i,-5-i*2),.061,metal);
  }
 }
 // Recessed glazing, twin domes and two ranks of colonnades facing the river.
 for(let j=0;j<36;j++){
  const x=17+4.22*j,z=193+6*sin(j/35*PI);
  box(x,18,z,4.24,28,4,C(.041,.067,.073));
  box(x,21,z+2.2,.8,21,.71,C(.14,.13,.094));
  for(let floor=0;floor<4;floor++){
   const v=.46+.42*cos(j*4.75)*sin(floor*12.6+j);
   box(x+1.9,12+floor*4.52,z+2.21,3.17,2.46,.22,C(v*1.5,v*.92,v*.33));
  }
  box(x,32.7,z+1.2,4.45,.53,6.27,C(.17,.21,.26));
  box(x,8,z+4.6,4.6,.47,5.8,led);
 }
 for(let i=0;i<19;i++){
  const x=39+i*5.74;
  rod(V(x,3.6,204),V(x,26,204),1.26,C(.042,.055,.05));
  rod(V(x,3.6,205),V(x,26,205),.43,C(.12,.06,.035));
 }
 box(90.5,26,204,111,1.92,6,grey);
 box(90.5,28.8,204,112,.66,5,grey);
 for(const [x,r] of [[12,24],[178,19]]){
  for(let j=0;j<22;j++){
   const a=j*PI/11;
   const p=k=>V(x+(r+.3)*sin(k*PI/18)*cos(a),22+(r+.3)*cos(k*PI/18),174+(r+.3)*sin(k*PI/18)*sin(a));
   for(let k=0;k<14;k++)rod(p(k),p(k+1),.212,C(.098,.28,.39));
  }
  for(let j=-3;j<=3;j++)ring(x,22+j*4.6,174,Math.sqrt(r*r-(j*4.6)**2)+.33,.28,C(.051,.21,.3));
 }
 // Backlit panels are drawn directly on a procedural LED grid.
 function lightbox(text,x,y,z,width,height,color,rotation=0){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=208;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';
  ctx.font='bold 168px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(text,512,108,992);
  const map=new T.CanvasTexture(canvas);
  const m=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,color,transparent:true,depthWrite:false,side:T.DoubleSide}));
  m.position.set(x,y,z);m.rotation.y=rotation;scene.add(m);
 }
 // Stepped bank crown behind the river residences.
 frontage(479,-54,65,50,221,7,.29);
 for(let i=0;i<3;i++){
  box(479,221+i*2,-54,66-i*5,1.8,51-i*4,grey,.29);
  box(479,222+i*2,-54,66-i*5,.28,51-i*4,C(1.2,.94,.56),.29);
 }
 for(let i=-6;i<=6;i++)box(487+i*4.7,224,-28-i*1.41,.32,12,.32,metal,.29);
 lightbox('BEA 东亚银行',489,227,-23,55,9,C(5.7,.39,.034),.29);
 for(let i=0;i<33;i++){
  const x=157+1.91*i,peak=Math.pow(.5+.5*cos(i*1.67),3);
  const h=25+4*cos(i*.16);
  box(x,h*.5,219,1.92,h,22,C(.37+.94*peak,.082+.23*peak,.013),.29);
  box(x,h,219,2,.83,23,C(.56,.17,.05),.29);
  for(let j=0;j<5;j++)box(x,5+j*4,230.1,1.12,2,.81,(j+i)%7===1?amber:dark);
 }
 lightbox('上海国际会议中心' ,91,37.2,193,75,10,C(1.72,.83,.32));
 lightbox('花旗银行',339,220,146,46,10,C(4.42,5.51,6.64),.31);
 lightbox('花旗银行',362.5,220,110,44,10,C(3.3,4.3,5.4),1.88);
 lightbox('震旦国际',224,212,137,49,9,C(9.4,2.84,.47),.35);
 lightbox('上海国金中心',289,40,-130,69,14,C(1.8,1.5,1.21));
 lightbox('上海中心',sx,595,sz+39,46,12,C(1.11,1.2,1.37),.12);
 // Street-level retail strips, terrace roofs and individual pier bollards.
 for(let i=0;i<154;i++){
  const x=218+i*5.77,z=shore(x)-77-(i%27)*.26;
  if(i%27>9||cos(i*.23)>.35)continue;
  const h=8+Math.floor(i/27)%3*2.7+1.7*sin(i*.2);
  box(x,h*.5,z,5.84,h,15,grey);
  box(x,h,z+6,5.88,.44,5,C(.66,.54,.23));
  for(let j=0;j<3;j++){
   const l=.14+.91*cos(i*1.1+j*4.58)**4;
   box(x+1.85*(j-1),h-2.1,z+7.62,1.5,2.97,.24,C(l*1.9,l*.91,l*.353));
  }
  if(i%3===0)box(x,8.1,z+9,.64,1.43,.76,amber);
 }
 // The low river-facing exhibition wing and landscaped roof.
 for(let i=0;i<28;i++){
  const x=-46+i*4.7,z=258+3*sin(i*.21);
  box(x,29,z,4.81,51,42,dark);
  box(x,54,z,4.93,1,43,grey);
  box(x,54,z+21.55,4.81,.54,1.21,C(1.27,1.11,.98));
  box(x,49,z+21.55,.88,4,.63,C(1.78,1.46,1.04));
  box(x,43,z+21.55,1.49,7.1,.63,C(.27,.19,.18));
  box(x,39,z,4.85,1,43,C(.075,.059,.041));
  box(x,39,z+21,4.85,.36,1.22,C(.17,.14,.11));
  box(x,37,z+21,4.85,.47,1.27,C(.35,.28,.21));
  box(x,41,z+1,4.84,3,28,dark);
  box(x,34,z+21.33,.66,2.7,1,C(.97,.82,.39));
  box(x,25,z+21.33,.81,24,.68,C(.16,.14,.165));
  for(let j=0;j<4;j++)box(x+2.32,15+j*5.38,z+21.5,3.2,2.15,.21,(i*17+j*12)%11?C(.038,.025,.021):C(.33,.21,.099));
 }
 for(let i=-4;i<=4;i++){
  box(84,30,257+i*4.55,1.4,45,.73,C(.23,.19,.16));
  box(84,37,257+i*4.55,1.51,.66,4.65,warm);
  for(let j=0;j<5;j++)box(84.4,12+j*5,259+i*4.55,.77,3.27,3.3,cos(j*i)>0?C(.057,.039,.02):grey);
 }
 for(let i=0;i<5;i++){
  box(85,10.5+i*5.1,257,2,.41,43,metal);
  box(32+i*5,43,257,4.3,2.83,10,grey);
 }
 globe(-19,52,256,18,5);globe(52,52,256,15,5);
 for(let i=0;i<9;i++)ring(-19,53+1.84*i,256,Math.sqrt(324-(1+1.84*i)**2),.28,C(.51,1.12,.78));
 for(let j=0;j<6;j++){
  const x=-937-j*23,z=-210-j*158;
  building(x,z,39,46,37+j*7,false);
  for(let i=0;i<6;i++)box(x+21,16+i*3.2,z,1,.76,33,i%3?C(.57,.21,.07):warm);
 }
 // Rooftop spandrels, skylights and lanterns on the waterfront masonry block.
 for(let i=0;i<6;i++){
  const y=6.6+3.62*i;
  box(245,y,218,1,.28,22,metal);
  for(let j=-2;j<3;j++)box(245.2,y+1,218+j*4.22,.91,2.7,2.21,dark);
 }
 for(let i=0;i<19;i++){
  const x=116+i*7.2;
  box(x,12,255,6.53,18,11,dark);
  box(x,21,255,7.34,.51,12,metal);
  for(let j=0;j<3;j++)box(x+2.1*j-2,14,261,1.32,6,.43,i%3===0?C(.21,.115,.016):C(.028,.017,.018));
 }
 for(let i=0;i<740;i++){
  const x=-105+(i*17.234)%920,z=shore(x)-13-24*(.5+.5*cos(i*17));
  const y=4.76+1.4*sin(i*.54);
  box(x,y,z,.28,.52,.32,i%7?C(.56,.65,1.6):C(2.51,.87,.12));
  if(i%11===0){
   box(x,7,z,.16,7,.16,grey);
   box(x,10.46,z,.66,.46,.61,i%2?warm:led);
  }
 }
 // Pilasters and arch braces on the outer edge of the North Bund.
 for(let k=0;k<19;k++){
  const x=-914-k*5,z=32-k*62,H=31+18*cos(k*1.71);
  building(x,z,41,44,H,false);
  for(let j=-4;j<=4;j++){
   const c=k%5===0?C(1.74,.72,.17):C(.22,.125,.06);
   box(x+21,H-1,z+4.6*j,1.37,.81,4.58,c);
   box(x+21,H*.55,z+4.6*j,.65,H*.67,.61,c);
   box(x+21,H*.69,z+4.6*j,.74,.54,4.61,metal);
  }
 }
 for(let i=0;i<120;i++){
  const x=275+3.8*i,z=shore(x)-36;
  const phase=.5+.5*cos(i*1.71);
  if(phase>.44)box(x,9+4*phase,z,.74,.45,.63,phase>.88?warm:ice);
 }
 // More distant office blocks along the shoulder of the river.
 for(let k=0;k<13;k++){
  const x=-962-k%3*38,z=-67-66*k,h=86+46*(.5+.5*sin(k*25.7))+18*cos(k*4);
  const tone=[C(1.2,.59,.08),C(2.9,2.41,1.52),C(.45,.71,1.46),C(.81,.17,.12)][k%4];
  building(x,z,39,43,h,false);
  for(let i=-5;i<=5;i++){
   if(k%5===2||k%5===1||abs(i)===5)box(x+20,h*.55,z+i*3.86,.81,h*.88,.71,tone);
   box(x+20,h-2,z+i*3.51,.72,1+3*sin(k)**2,2.7,tone);
   if(k%4===0)box(x+20,h+.8*(5-abs(i)),z+i*3.5,.93,3.1,3.5,tone);
  }
 }
 // Masonry office with rooftop screen and recessed mechanical bays.
 building(47,191,58,43,107,true);
 for(let i=-5;i<=5;i++){
  box(76.6,62,191+i*3.95,1.21,87,1.02,C(.53,.48,.57));
  box(47+i*5.37,62,213,1.09,87,.73,C(.41,.37,.51));
 }
 for(let j=0;j<8;j++)box(47,23+11.5*j,191,60,.67,45,C(.19,.18,.27));
 for(let j=0;j<4;j++)box(47,107+j*1.2,191,59-j,.66,44-j,C(1.11,.45,.54));
 building(-16,167,67,33,56,true);
 building(-72,120,43,61,93,true);
 // Pool of amber uplight around the hotel and lobby cornice.
 for(let j=0;j<40;j++){
  const a=j*PI/20;
  box(216+46*cos(a),19,78+48*sin(a),7.45,.94,1.1,C(3.82,1.15,.04),-a-PI/2);
 }
 for(let k=0;k<9;k++){
  const x=142+12*k,z=218+4*sin(k);
  box(x,15,z,11,23,22,C(.16,.061,.017));
  box(x,26,z,12,1,24,C(.155,.065,.023));
  box(x,25,z+11.9,12,.53,.62,C(.41,.24,.061));
  box(x,22,z+11.9,12,.21,.62,C(.84,.23,.06));
  if(k===8)for(let i=0;i<5;i++){
   box(x+6.33,6+i*4,z,.73,.32,22,grey);
   for(let j=-2;j<=2;j++)box(x+6.1,8+i*4,z+j*4,.71,2.7,2.6,C(.038,.017,.014));
  }
  for(let i=0;i<4;i++){
   box(x,6+i*5.2,z,12,.6,23,grey);
   for(let j=-1;j<=1;j++)box(x+3*j,8+i*5.2,z+11.6,1.61,3,.21,dark);
  }
  for(let j=-1;j<2;j++)box(x+j*3,14,z+11.1,1.49,18,.36,C(.83,.29,.024));
 }
 for(let j=0;j<25;j++){
  const x=-887-j*11,z=253-62*j,y=51+22*cos(j*4.12);
  if(j%4===0)continue;
  const color=j%3===2?C(.63,.73,1.75):j%3===1?C(2.21,.31,.09):warm;
  building(x,z,38,34,y,false);
  for(let i=0;i<6;i++){
   box(x+19.5,y-3,z+i*2.8-7,1,3.7,1.68,color);
   box(x+19.5,y-2,z+i*2.8-7,1.1,1,.69,dark);
  }
  box(x+19.5,y-7,z,.74,.51,34,metal);
 }
 // North Bund across the channel and a second line of towers behind it.
 // Staggered slab apartments, service penthouses and roof antennas.
 // Buildings share a street alignment by block rather than by row.
 for(let i=0;i<17;i++)for(let j=0;j<38;j++){
  const x=-1071-i*88+R(-10,10),z=510-j*87+R(-13,13);
  const sector=Math.floor(j/4)+Math.floor(i/3)*3;
  const zone=.5+.5*cos(sector*12.734);
  const h=R(13,43)+(29+92*zone)*R()**2.8;
  const width=R(29,61),depth=R(36,63);
  building(x,z,width,depth,h,false);
  if(i>11||j>29)continue;
  const rib=i%3===0?metal:grey;
  const sign=j%5===1?C(5.21,.048,.016):j%5===3?C(.31,.72,2.81):C(1.12,.87,.53);
  if(h>48){
   box(x+3,h+2.1,z-4,width*.52,5.2,depth*.42,dark);
   box(x+4,h+5,z-4,width*.44,.92,depth*.44,metal);
   for(let n=-1;n<=1;n++)box(x-6,h+6,z+n*3,4.8,1.48,2.31,grey);
   const face=x+width*.5;
   if((j+i)%3===0){
    for(let n=0;n<6;n++){
     box(face+.21,h-4,z+n*2.21,.58,2.8,1.32,sign);
     box(face+.44,h-4.1,z+n*2.21,.21,.32,.84,grey);
    }
   }
   for(let n=-2;n<=2;n++)box(face+.28,h*.51,z+n*depth*.22,.59,h*.98,.73,rib);
   if(h>108){
    rod(V(x,h,z),V(x,h+14,z),.53,metal);
    box(x,h+14,z,1.36,1.61,1.31,signal);
   }
  }
  if(zone>.45&&h>31){
   for(let level=6;level<h-2;level+=8.6){
    for(const side of [-1,1]){
     box(x+width*.5+.42,level,z+side*depth*.31,1.64,.54,depth*.28,rib);
     box(x+width*.5+.53,level+.87,z+side*depth*.31,1.58,.61,depth*.26,dark);
    }
   }
  }
 }
 box(-1980,1,-950,1930,4,3150,dark);
 // A continuous quay connects the waterfront parcels to the rear blocks.
 for(let i=0;i<185;i++){
  const z=601-i*14,edge=-843-12*sin(i*.16)-.5*i;
  box(edge-118,1.38,z,236,3.51,14.15,dark);
  box(edge,3.31,z,1.91,.45,14.13,metal);
  if(i%3===0)box(edge,6.2,z,1.27,.96,1.61,i%7?amber:led);
 }
 for(let j=0;j<95;j++){
  const z=602-j*29;
  if(j%7===0)box(-1014,4,z,2,.44,8,warm);
  const height=18+14*sin(.731*j);
  box(-1052,height*.5,z,48,height,28,grey);
  for(let i=0;i<6;i++)box(-1027,height*.5,z-12+i*4,1.3,height*.86,.67,C(.095,.061,.022));
 }
 for(let j=0;j<138;j++){
  const z=495-j*19;
  box(-1016,10,z,.8,1.4,1.1,led);
 }
 // Waterfront podiums, roof terraces and illuminated parapets.
 function podium(x,z,w,d,h){
  building(x,z,w,d,h,false);
  box(x,h+.23,z,w+1,.63,d+1,grey);
  for(const k of [-1,1]){
   box(x,h,z+k*d*.5,w,.55,.76,warm);
   box(x+k*w*.5,h,z,.67,.55,d,warm);
   for(let i=0;i<8;i++)box(x+k*w*.37,h+1,z+(i-3.5)*d*.088,5.1,2.3,3.4,metal);
  }
  box(x,h+.68,z,w*.44,.61,d*.41,dark);
 }
 for(const args of [[321,130,76,38,26],[358,49,45,64,44],[109,-242,127,65,48],[552,75,71,61,22],[941,4,72,88,53],[715,76,67,66,32],[-75,-94,87,68,24],[-28,89,79,57,23],[303,-601,105,81,60],[848,-64,83,51,39],[240,-62,64,81,46],[560,-235,86,79,48],[682,-272,67,76,110],[46,-660,91,68,183]])podium(...args);
 // Columns of street trees alternate with warm and cool lights.
 function boulevard(x1,z1,x2,z2,span){
  const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz),a=atan(dx/dz),yaw=Math.atan2(dx,dz);
  box(x1+dx*.5,3.88,z1+dz*.5,span,.3,len,grey,yaw);
  for(const side of [-1,1]){
   for(let i=0;i<len;i+=5){
    const x=x1+dx*i/len,z=z1+dz*i/len;
    const q=(span/2+3)*side;
    const h=R(2.6,5.6);
    treeData.push([transform(x+q*dz/len,7,z-q*dx/len,h,h*1.2,h).clone(),C(.007,R(.013,.023),.009)]);
    if(i%20===0){
     box(x+q*.74*dz/len,8,z-q*.74*dx/len,1.27,1.65,1.32,amber);
     box(x+q*.74*dz/len,4.18,z-q*.74*dx/len,2.1,.18,4.3,C(.49,.28,.078),yaw);
    }
    if(R()<.25){
     box(x+q*.42*dz/len,4.75,z-q*.42*dx/len,1.93,1.45,4.39,metal,yaw);
     box(x+q*.42*dz/len+dx/len*2,4.89,z-q*.42*dx/len+dz/len*2,1.79,.68,.3,side<0?signal:led,yaw);
    }
   }
  }
 }
 for(const seg of [[-112,44,115,16,15],[115,16,394,-33,22],[394,-33,819,-174,20],[427,183,411,-609,20],[132,-126,27,-548,18],[243,-129,469,-398,21],[439,-428,1398,-447,33],[829,89,813,-634,23],[88,-589,210,-807,19],[404,-106,1487,-126,14],[1031,63,1034,-1060,22]])boulevard(...seg);
 for(let i=0;i<6500;i++){
  const x=R(-240,1310),z=R(-917,shore(x)-62);
  if(lots.some(([bx,bz,bw,bd])=>abs(bx-x)<bw/2&&abs(bz-z)<bd/2))continue;
  const r=R(1.9,5.55);
  treeData.push([transform(x,5.2+r*.32,z,r,r*1.11,r).clone(),C(.012,R(.017,.049),.018)]);
  if(i%13===0)box(x,6,z,1.4,1.6,1.2,i%2?amber:led);
 }
 function instanced(geom,data){
  const m=new T.InstancedMesh(geom,solid,data.length);
  data.forEach(([mat,c],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,c)});
  m.frustumCulled=false;scene.add(m);return m;
 }
 instanced(new T.IcosahedronGeometry(1,1),treeData);
 instanced(new T.CylinderGeometry(1,1,1,10),tubeParts);
 // Staggered terrace floors with braced glass around the atrium.
 for(let j=0;j<4;j++){
  const x=537-j*3,y=24+j*4.25,z=83-j*1.2,w=57-6*j;
  box(x,y,z,w,4,43,dark,.2);
  box(x,y+2,z,w+1,.46,44,grey,.2);
  for(let i=-9;i<=9;i++){
   const a=x+i*w/19+4.39,b=z+21.52-i*w/19*.203;
   const lit=R()<.52?C(.12,.19,.224):C(.008,.012,.016);
   box(a,y,b,w/19-.29,2.87,.47,lit,.2);
   if(j===1||j===3)box(a,y+1.23,b+.3,w/19-.23,.31,.26,R()<.7?warm:grey,.2);
  }
  for(let i=-5;i<5;i++){
   const at=(k,h)=>V(x+(w/2+1)*cos(.2)+k*.83,y+h,z-(w/2+1)*sin(.2)+k*4.1);
   rod(at(i,-2),at(i+1,2),.23,i%3?metal:ice);
   rod(at(i,2),at(i+1,-2),.19,grey);
  }
 }
 // Recessed riverside residential lighting and roof utility rooms.
 for(let j=0;j<36;j++){
  const x=624+j*1.17,z=93-(x-624)*.32;
  box(x,187,z,.62,3+1.9*sin(j*.77),.85,j%3===0?warm:grey,.32);
  if(j%8===1)box(x,164,z,.24,43,.2,metal);
 }
 for(let i=0;i<290;i++){
  const x=R(15,340),z=shore(x)-R(0,23),h=R(6.3,11.4);
  box(x,h,z,R(.21,1.04),R(.3,1.16),.69,choose([led,ice,C(.28,.52,4.1),amber]),.1);
 }
 // River bend towers with individual, vertical grazing lights.
 for(const [x,z,h] of [[-1445,152,120],[-1350,88,123]]){
  box(x,h/2,z,39,h,46,dark,.18);
  for(let j=-5;j<=5;j++){
   const v=j*4.04,b=j*3.64;
   const c=j%4===0?C(.13,.13,.16):R()>.31?C(1.48,1.27,1.13):C(.43,.32,.26);
   box(x+19.7+v*.18,h*.55,z+v-3.5,1.39,h*.88,1.06,c,.18);
   box(x+b+4.2,h*.55,z+23.21-b*.18,.88,h*.88,1.6,c,.18);
  }
  for(let j=0;j<5;j++)box(x,h+j*.72,z,40-j,.39,47-j,j%2?warm:grey,.18);
 }
 // Walkway LED strips broken by trunks and cuts at the landing stairs.
 for(let i=0;i<1400;i++){
  const x=-99+i*.62,z=shore(x),a=-atan(shore(x+1)-z);
  const power=R(.11,1.4)*(.35+.65*Math.pow(Math.sin(.023*x),2));
  if(i%127<101)box(x,3.61,z+1.22,.57,.22,.22,C(.54*power,.46*power,4.19*power),a);
  if(i%5===0){
   const u=R(-2,2),h=R(4,8),t=R(),c=t<.22?C(1.6,.93,.29):C(.64,.79,2.6);
   box(x+u,h,z-R(2,12),R(.36,1.18),.72,.55,c,a);
  }
  if(x>164&&x<316&&i%2===1){
   const y=R(5.,12.),v=R(.2,1.9);
   treeData.push([transform(x,y,z-R(1.,8.),v,v*.87,v).clone(),C(.39*v,1.13*v,.007)]);
  }
 }
 batch(staticParts,solid);batch(towerParts,walls);
 const traffic=[];
 for(let lane=0;lane<4;lane++){
  const sign=lane<2?1:-1;
  for(let x=-300;x<1600;x+=R(11,37)){
   const car=new T.Group(),body=new T.Mesh(cube,new T.MeshBasicMaterial({color:choose([0x484853,0x999999,0x252833])}));
   body.scale.set(4.6,1.39,2.04);car.add(body);
   for(const end of [-1,1]){
    const light=new T.Mesh(cube,new T.MeshBasicMaterial({color:end===sign?led:signal}));
    light.position.x=end*2.28;light.scale.set(.91,.74,1.91);car.add(light);
   }
   scene.add(car);traffic.push({car,x,lane,speed:sign*(10+lane%2*3.7)});
  }
 }
 const vessels=[],trimLights=[],launchLight=C(1,1,1);
 const launchCues=[C(4.8,3.8,2.4),C(.07,1.43,5.2),C(3.5,4.1,.88),C(3.4,2.91,2.7),C(.04,.56,5.8),C(1.1,4.2,1.53),C(.18,4.6,.58),C(.18,1.2,5.7),C(4.8,3.8,2.4)];
 for(const [x,z,speed,size] of [[-496,199,-5.8,.62],[-371,318,6.2,.57],[372,505,6,.69],[807,207,0,1.28],[565,388,-6.4,.81],[973,279,-4,.9],[484,572,5,.89]]){
  const group=new T.Group();
  function part(y,l,h,d,color,dx=0){
   const o=new T.Mesh(cube,new T.MeshBasicMaterial({color}));
   o.position.set(dx,y,0);o.scale.set(l,h,d);group.add(o);return o;
  }
  // Loft horizontal sections of a displacement hull. The bow rises above the transom.
  function hull(length,beam,shift,sections,tint){
   const pos=[],tri=[];
   const width=u=>Math.sqrt(Math.max(0,1-Math.pow(Math.max(0,(u-.52)/.48),2.2)))*(1-.33*Math.exp(-u*32));
   for(let i=0;i<sections.length;i++){
    const [height,scale,fore,sheer]=sections[i];
    for(let j=0;j<64;j++){
     const u=1-abs(j-32)/32;
     const x=shift+(u-.5)*length+fore*u*u;
     pos.push(x,height+sheer*u**5,(j<32?-1:1)*width(u)*beam*scale*.5);
     const a=i*64+j,b=i*64+(j+1)%64;
     if(i>0)tri.push(a-64,a,b,b,b-64,a-64);
    }
   }
   const mesh=new T.BufferGeometry();
   mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));mesh.setIndex(tri);
   group.add(new T.Mesh(mesh,new T.MeshBasicMaterial({color:tint,side:T.DoubleSide})));
  }
  if((x===484&&!lapse)||x===973){
   hull(74,12,0,[[-.6,.81,-4,0],[1.7,1,0,.82],[2.45,1,2,1.18]],0x12161e);
   hull(74,12,0,[[2.45,1,2,1.18],[2.69,.99,2,1.27],[2.69,0,2,1.27]],0x382828);
   part(1.22,.24,2.81,8.1,0x17191f,-37);
   part(3.16,57,1.13,9.71,0x0e1017,3);
   part(4.16,9.53,3.17,8.73,0x3a3734,-28.6);
   part(5.81,10.47,.37,9.31,0x827465,-28.6);
   part(6.6,5.2,1.44,7.81,0x222331,-26);
   part(7.51,6.6,.36,8.42,0x544e49,-26);
   for(let k=-2;k<=2;k++)part(6.74,.25,.61,1.14,k===1?C(.81,.47,.13):0x111627,-23.32).position.z=k*1.47;
   for(const side of [-1,1]){
    for(let i=0;i<7;i++)part(4.31,.61,.62,.18,i===2?C(.22,.133,.061):0x0a0b11,-32+i*1.12).position.z=4.42*side;
    part(4.17,.67,.51,.68,side===1?signal:C(.034,1.34,.2),30).position.z=side*4.1;
    part(3.15,57,.28,.24,0x38302b,1).position.z=side*5.48;
   }
   part(9.3,.21,6.3,.23,metal,-28);
   part(12.51,.41,.48,.49,C(.71,.7,.51),-28);
   for(let k=0;k<10;k++)part(3.97,5.07,.55,9.56,k%4?0x22191b:0x1b1c23,k*5.23-19.8);
  }else{
  const violet=x===372||x===-496,moored=x===807;
  const neon=x===484?C(4.26,.008,.023):violet?C(1.21,.032,6.1):moored?C(4.36,3.62,3.81):C(1.93,1.04,.31);
  hull(62,13,0,[[-.61,.66,-5,0],[.9,.93,-3,.5],[2.4,1,1,1.1]],0x100e1c);
  hull(62,13,0,[[2.4,1,1,1.1],[2.62,1,1,1.1]],neon);
  hull(62,13,0,[[2.62,1,1,1.1],[3.28,.97,2,1.25],[3.28,0,2,1.25]],0x211c20);
  part(1.56,.45,3.1,8.84,dark,-31);
  part(2.59,.44,.28,8.84,neon,-31);
  const count=moored?3:violet?2:3;
  for(let j=0;j<count;j++){
   const l=(moored?56:51)-j*(violet?6:9),y=4.69+j*3.19,shift=-2-j;
   part(y,l,2.84,9.9,0x090911,shift);
   part(y+.41,l+.28,.23,10.21,0x624232,shift);
   for(let i=-l*.5+1;i<l*.5;i+=2.42){
    const light=R()<.71?(violet?C(.24,.048,.82):moored?C(1.64,.318,.011):C(.86,.35,.094)):dark;
    part(y+.1,1.91,1.51,10.04,light,shift+i);
    part(y,.13,2.99,11.63,j%2?metal:grey,shift+i);
   }
   for(let n=-2;n<=2;n++){
    part(y,.32,1.41,1.48,n%2?C(.32,.19,.093):grey,shift+l*.5).position.z=n*1.86;
    part(y,.33,1.47,1.32,dark,shift-l*.5).position.z=n*1.86;
   }
   const stripe=moored&&j===0?C(3.9,.041,.012):j===1&&!violet?C(.71,.31,.089):neon;
   hull(l+6,12.7,shift,[[y+1.32,1,1,.31],[y+1.59,1,1,.31]],stripe);
   hull(l+6,12.7,shift,[[y+1.59,1,1,.31],[y+1.71,.98,1,.31],[y+1.71,0,1,.31]],0x231f28);
   part(y+1.45,.38,.26,8.74,stripe,shift-l*.5-3);
   for(const side of [-1,1]){
    const z=side*5.67;
    for(let k=0;k<3;k++)part(y-.49*k-.16,l*.89,.066,.085,metal,shift-1).position.z=z;
    for(let k=-3;k<=3;k++)part(y-.57,.29,1.16,.29,grey,shift+k*l*.124).position.z=z;
    part(y+.14,2.8,.48,.33,0x992b0d,shift-l*.36).position.z=z;
   }
  }
  const top=3.21+3.19*count;
  part(top+.86,7.52,1.78,6.98,0x282631,8);
  part(top+1,7.91,.72,7.21,0x0d1425,8.24);
  part(top+1.97,8.11,.23,7.48,C(.86,.79,.73),8.1);
  part(top+2.84,.15,6.67,.16,metal,2.56);
  part(top+6.2,.58,.51,.61,signal,2.56);
  part(top+.71,5.2,.72,4.31,violet?C(.06,.19,3.34):C(4.3,.009,.03),-5.4);
  part(top+1.46,3.4,1.76,2.91,0x181625,-9.6);
  for(const side of [-1,1]){
   part(4.05,.72,.66,.61,side<0?signal:C(.01,1.7,.31),17).position.z=side*5.8;
   part(top+1.3,7,.26,.29,violet?C(.43,.04,2.19):C(.72,.38,.21),-13).position.z=side*3.1;
  }
  if(x===484||x===565){
   for(let j=0;j<3;j++){
    for(let i=-3;i<=3;i++)part(4.52+3.18*j,.28,1.42,1.06,i%3?C(1.23,.69,.37):dark,-27.71+j*3.48).position.z=i*1.28;
    part(5.78+3.18*j,.37,.56,10.7,j===1?led:signal,-27.92+j*3.48);
   }
  }
  if(moored){
   for(let j=-2;j<=2;j++)part(14,.54,3.53,10.5,metal,j*7);
   for(let j=0;j<3;j++)for(let k=-2;k<=2;k++){
    const o=new T.Mesh(cube,new T.MeshBasicMaterial({color:k%2?0x161320:0x714027}));
    o.position.set(23.6-4*j,4.57+j*3.37,k*1.95);o.scale.set(.31,1.87,1.47);group.add(o);
   }
   for(let i=0;i<7;i++)part(14+i*.51,38-i*4,.54,13-i,i===0?C(.97,.32,.051):0x4d2813);
   for(let i=-22;i<=22;i+=3)part(7,.16,9,12.22,C(.36,.33,.21),i);
  }
  }
  for(const obj of [...group.children]){
   if(obj.scale.z<2)continue;
   if(obj.position.y>3.3&&obj.position.y<11.7&&obj.scale.x>18){
    const edge=new T.Mesh(cube,new T.MeshBasicMaterial({color:0x111126}));
    edge.scale.set(.39,Math.min(1.87,obj.scale.y),obj.scale.z*.94);
    edge.position.set(obj.position.x+obj.scale.x*.5,obj.position.y,0);
    group.add(edge);
   }
  }
  if(x===807)for(const {material} of group.children){
   if(material.color.b>3.7&&material.color.r>4.)trimLights.push(material.color);
  }
  scene.add(group);group.scale.setScalar(size);vessels.push({group,x,z,speed});
 }
 const dome=new T.Mesh(new T.SphereGeometry(4550,48,36),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:`
 varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`varying vec3 dir;uniform float clock;
 void main(){
  vec3 d=normalize(dir);float h=max(.0,d.y+.019);
  vec3 c=mix(vec3(.013,.008,.017),vec3(.043,.027,.055),exp(-h*10.));
  vec2 p=d.xz/(.13+h)+vec2(clock*.003,0.);
  float cloud=noise(p*vec2(.93,2.21))*.58+noise(p*vec2(2.5,6.5))*.28+noise(p*vec2(5.,17.))*.14;
  c=mix(c,vec3(.026,.017,.028),smoothstep(.39,.84,cloud)*.67);
  // Light scattered above the business district through moist air.
  float mist=exp(-pow(abs((d.z+.45)*10.),2.)-h*24.);
  c+=vec3(.023,.024,.064)*mist*(.81+.31*cloud);
  gl_FragColor=vec4(c,1.);
 }`,uniforms:{clock}}));
 scene.add(dome);
 const mirror=camera.clone(),rt=new T.WebGLRenderTarget(1920,1080,{
  type:T.HalfFloatType,depthTexture:new T.DepthTexture(1920,1080),generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
 });
 const waveTime={value:0};
 const reflectedVP=new T.Matrix4(),fleet=vessels.map(()=>new T.Vector4());
 const water=new T.Mesh(new T.PlaneGeometry(6500,5600).rotateX(-PI/2),new T.ShaderMaterial({uniforms:{launchLight:{value:launchLight},emitted:{value:elevations.texture},exposureTime:{value:lapse?1.:0.},clock:waveTime,river:{value:rt.texture},riverZ:{value:rt.depthTexture},fleet:{value:fleet},reflectedVP:{value:reflectedVP}},vertexShader:`
 varying vec3 wp;varying vec4 clip;
 void main(){wp=position;gl_Position=clip=projectionMatrix*viewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 varying vec3 wp;varying vec4 clip;uniform float clock;uniform sampler2D river,riverZ;uniform float exposureTime;
 uniform mat4 reflectedVP;
 uniform vec4 fleet[7];uniform vec3 launchLight;
 // Angular dispersion of deep-water gravity waves with a downstream current.
 // Integrate tall sources along their full elevation. The slope distribution
 // spreads emitters vertically at grazing angles. Sample the live atlas
 // rather than estimating screen colours from the time of day.
 uniform sampler2D emitted;
 vec3 towerPath(vec2 p,vec3 view,vec2 slope,vec2 tower,float height,float width,
                vec2 atlasSlot,float sideU,float rough,float glitter){
  vec2 delta=tower-p;
  float farD=length(delta);
  vec2 towardTower=delta/max(1.,farD);
  vec2 viewXZ=normalize(view.xz);
  float crossAngle=dot(towardTower,vec2(-viewXZ.y,viewXZ.x));
  float sigma=width*.269/max(90.,farD)+.009*rough;
  float grazing=clamp(view.y,.02,.55);
  float off=crossAngle+2.*grazing*dot(slope,vec2(-viewXZ.y,viewXZ.x));
  if(abs(off)>4.8*sigma||dot(viewXZ,towardTower)>-.3)return vec3(0.);
  float lateral=exp(-.5*off*off/(sigma*sigma));
  float rms=.052+.033*rough;
  float meanTan=grazing-1.9*dot(slope,viewXZ);
  vec3 energy=vec3(0.);
  float integral=0.;
  for(int i=0;i<9;i++){
   float v=(float(i)+.5)/9.;
   float theta=height*v/max(1.,farD);
   float q=(meanTan-theta)/rms;
   float weight=1./((1.+q*q)*(1.+q*q));
   float u=sideU+.035*clamp(off/sigma,-1.,1.);
   vec2 st=(vec2(u,v)+atlasSlot)/vec2(4.,3.);
   energy+=textureLod(emitted,st,4.37).rgb*weight;
   integral+=weight;
  }
  return energy/max(1.2,integral)*lateral*glitter;
 }
 vec2 swell(vec2 p,float t,float wind){
  vec2 slope=vec2(0.);
  for(int i=0;i<14;i++){
   float j=float(i);
   float angle=.49+1.15*sin(23.17*j+.83)+.28*wind;
   vec2 dir=vec2(cos(angle),sin(angle));
   float k=.42*exp(.236*j);
   float phase=k*dot(dir,p-vec2(.65,.06)*t)-sqrt(9.81*k)*t+15.73*j;
   slope+=dir*cos(phase)*(.0069-.00019*j)/(1.+.16*k);
  }
  return slope;
 }
 void main(){
  vec2 p=wp.xz;
  vec3 toward=normalize(cameraPosition-wp);
  vec2 current=p-clock*vec2(.69,.11);
  float wind=noise(current*.011);
  vec2 flow=current+3.7*vec2(noise(current*.025+clock*.04),noise(current*.022-clock*.043));
  float slick=noise(flow*vec2(.013,.044));
  float eddy=noise(flow*vec2(.124,.039)+clock*.17);
  float riffle=smoothstep(.18,.87,.64*slick+.36*eddy);
  wind=.42*wind+.58*riffle;
  vec2 crossWind=vec2(dot(current,vec2(.48,-.877)),dot(current,vec2(.877,.48)));
  float chop=noise(crossWind*vec2(.66,.49)+vec2(.21,-1.1)*clock);
  float fine=noise(crossWind*vec2(.71,.81)+clock*.66);
  vec2 gradient=swell(p,clock,0.)*(.54+.81*wind);
  gradient+=vec2(.031,.025)*(chop-.5)+vec2(.007,-.009)*(fine-.5);
  float foam=0.;
  float churn=0.;
  float lee=0.;
  vec3 lampGlow=vec3(0.);
  for(int i=0;i<7;i++){
   vec4 vessel=fleet[i];
   vec2 q=vessel.xy-p;
   vec2 axis=vec2(cos(vessel.z),-sin(vessel.z));
   float lengthToStern=i==2?21.4:i==4?25.1:i>=5?33.:18.;
   float trail=dot(q,axis)-lengthToStern;
   float lateral=dot(q,vec2(-axis.y,axis.x));
   float speed=abs(vessel.w);
   float fade=smoothstep(-7.,8.,trail)*exp(-.0087*max(0.,trail))*step(.5,speed);
   float arm=abs(lateral)-4.-.29*trail-1.48*(chop-.5);
   float crest=cos(1.87*arm+.22*clock+.36*trail);
   float wake=fade*exp(-abs(arm)*.29);
   // Aerated core, expanding divergent wave train and smoother trailing slick.
   float travelTime=max(0.,trail)/max(1.,speed);
   float gate=step(.5,speed)*smoothstep(-5.,18.,trail);
   float displacement=2.3*sin(travelTime*.33+vessel.y*.22)+3.4*(eddy-.5);
   float width=3.9+1.23*sqrt(travelTime);
   float sideDistance=abs(lateral+displacement);
   float core=gate*exp(-.032*travelTime-sideDistance*sideDistance/(width*width));
   float front=gate*exp(-.018*travelTime-abs(arm)/(.25*width+1.));
   float waveTrain=sin(arm*1.6+travelTime*.41);
   churn+=core+.78*front;
   lee+=core*(.76+.24*waveTrain);
   gradient+=vec2(-axis.y,axis.x)*waveTrain*.034*front;
   gradient+=axis*core*(fine-.5)*.093;
   gradient+=vec2(-axis.y,axis.x)*sign(lateral)*wake*crest*.028;
   foam+=wake*(.57+.43*crest)+fade*.51*exp(-.18*abs(lateral));
   float depth=-dot(q,toward.xz);
   float spread=abs(dot(q,vec2(-toward.z,toward.x))+(chop-.5)*6.);
   float streak=exp(-spread/(3.2+.023*max(0.,depth))-.021*max(depth,0.))*smoothstep(0.,8.,depth);
   vec3 lamps=i==2?vec3(.27,.002,1.31):i==4?vec3(1.07,.002,.003):i==3?launchLight*.27:i==6&&exposureTime>.5?vec3(1.23,.012,.003):vec3(.013,.005,.002);
   lampGlow+=lamps*streak*(.06+1.19*fine);
  }
  gradient*=1.+.43*churn;
  // At accelerated shutter intervals, independent capillary phases
  // redistribute bright reflections over wider bands.
  gradient+=exposureTime*vec2(.021,.012)*(slick-.5);
  float crossSea=noise(crossWind*vec2(.18,.027)+vec2(.73,-.81)*clock+eddy*1.43);
  gradient+=exposureTime*vec2(.083,.063)*(crossSea-.5);
  vec3 normal=normalize(vec3(-gradient.x,1.,-gradient.y));
  vec3 reflected=reflect(-toward,normal);
  float fresnel=.021+.979*pow(max(.001,1.-dot(normal,toward)),5.);
  // The depth at the flat-water intersection estimates how far the
  // reflected ray travels. A launch close to a pier needs much less
  // displacement than a high office floor across the river.
  vec4 base=reflectedVP*vec4(wp,1.);
  vec2 flatUV=base.xy/base.w*.5+.5;
  float rawDepth=texture2D(riverZ,flatUV).r;
  float viewDepth=.8*5300./(5300.-rawDepth*(5300.-.8));
  float travel=clamp(viewDepth-base.w,12.,1200.);
  float farWeight=smoothstep(0.,520.,travel);
  vec4 hit=reflectedVP*vec4(wp+reflected*(.53*travel+220.),1.);
  vec2 uv=hit.xy/hit.w*.5+.5;
  vec3 col=vec3(0.);
  float rough=(.65+.46*wind+.43*foam+.58*churn)*(.64+.36*farWeight);
  for(int j=0;j<40;j++){
   float k=float(j)+.5;
   vec2 disk=sqrt(k/40.)*vec2(cos(2.39996*k),sin(2.39996*k));
   vec2 sampleUV=uv+disk*vec2(.012,.119)*rough*(1.+.14*exposureTime);
   col+=textureLod(river,clamp(sampleUV,.001,.999),1.72+.24*exposureTime).rgb/40.;
  }
  col=vec3(.0004,.0002,.0018)+col*vec3(.21,.20,.213)*(1.+fresnel*1.83)*(.76+.19*chop+.17*eddy)*(.69+.51*riffle);
  // Silhouettes and wind lanes reduce the reflected sky, leaving light paths intact.
  float level=dot(col,vec3(.21,.72,.07));
  col*=.69+.39*smoothstep(.009,.12,level);
  // Wavelets illuminated by the sky between the specular tracks.
  vec2 bandWind=crossWind*vec2(.73,.33)+vec2(.86,.38)*clock;
  float capillary=noise(bandWind+vec2(eddy,2.*slick));
  float gap=1.-smoothstep(.009,.052,level);
  col+=vec3(.0028,.0024,.0039)*gap*(.49+capillary);
  col*=.84+.31*capillary;
  float glitter=(.18+.72*chop+.37*fine+.5*capillary)*(.77+.37*eddy);
  vec3 midLight=towerPath(p,toward,gradient,vec2(339.,145.),226.,53.,vec2(2.,0.),.25,rough,glitter);
  vec3 sideLight=towerPath(p,toward,gradient,vec2(362.,110.),226.,49.,vec2(2.,0.),.956,rough,glitter);
  vec3 northLight=towerPath(p,toward,gradient,vec2(-121.,19.),220.,35.,vec2(2.,2.),.25,rough,glitter);
  col+=.67*midLight+.39*sideLight+.133*northLight;
  // Track light from low windows and signs along the grazing specular plane.
  vec2 horizon=normalize(toward.xz);
  vec2 across=vec2(-horizon.y,horizon.x);
  vec2 glintP=p+across*(7.*(chop-.5)+1.8*(fine-.5)+68.*dot(gradient,across));
  vec4 offset=vec4(dot(glintP-vec2(479.,12.),across),
                   dot(glintP-vec2(153.,197.),across),
                   dot(glintP-vec2(216.,137.),across),
                   dot(glintP-vec2(12.,174.),across));
  vec4 track=exp(-abs(offset)*vec4(.066,.037,.042,.096))*glitter;
  col+=vec3(.136,.003,.009)*track.x+vec3(.042,.023,.011)*track.y
      +vec3(.041,.009,.003)*track.z+vec3(.013,.024,.012)*track.w;
  float caustic=max(.0,1.-dot(normal,toward));
  col+=vec3(.008,.007,.009)*caustic*(.16+.81*eddy);
  vec2 bridgeAxis=vec2(.83,-.56);
  float bridgeRange=dot(p-vec2(371.,315.),vec2(.56,.83));
  float bridgeWidth=dot(p-vec2(371.,315.),bridgeAxis);
  float glint=exp(-.048*abs(bridgeRange)-.19*max(0.,abs(bridgeWidth+6.*gradient.x)-28.));
  col+=mix(vec3(.061,.003,.019),vec3(.001,.037,.025),smoothstep(-.01,.5,gradient.x*19.+eddy))*glint;
  col*=1.-.76*clamp(lee,0.,1.);
  col+=lampGlow*(1.-.37*clamp(lee,0.,1.));
  col+=foam*vec3(.025,.029,.044)*(.19+fine);
  col+=vec3(.034,.043,.061)*churn*chop*fine;
  gl_FragColor=vec4(col,1.);
 }`}));
 scene.add(water);
 const routes=[
  [-1180,42,8.7],[-603,-6,6.1],[336,71,-9.1],null,
  [498,63,-7.72],[1680,109,-5.8],[844,168,-9.7]
 ];
 function drive(t){
  clock.value=t*12.96/duration;
  const cue=Math.max(0,Math.min(7.999,t*8/duration)),index=Math.floor(cue);
  launchLight.copy(launchCues[index]).lerp(launchCues[index+1],T.MathUtils.smoothstep(cue-index,.62,.97));
  for(const light of trimLights)light.copy(launchLight);
  waveTime.value=lapse?t*27.:clock.value;
  for(const {car,x,lane,speed} of traffic){
   const a=lapse?-360+((x+360+speed*t*27+2000)%2000):x+t*speed;car.position.set(a,4.68,shore(a)-55+lane*4);
   car.rotation.y=-atan(shore(a+1)-shore(a));
  }
  for(const [i,{group,x,z,speed}] of vessels.entries()){
   group.position.set(x+t*speed,.11*sin(t*1.24+i*1.8),z-(x<0?t*speed*1.14:0));
   group.rotation.y=(speed<0?PI:0)+(x<0?.85:x===807?.33:0);
   group.rotation.z=.005*cos(t*1.17+i*.78);
   let forward=speed;
   if(lapse&&i!==3){
    // Accelerate the simulation clock. Parallel lanes curve away from the
    // shallows, turning along the northern reach before reaching the Bund.
    const [start,lane,velocity]=routes[i];
    const south=start+velocity*27*t;
    const bend=1/(1+exp((south-98)/82));
    const turn=i===6?Math.tanh((south-797)/101):0;
    const west=400-.21*(south-500)+lane+68*bend+48*turn;
    const slope=-.21-68/82*bend*(1-bend)+(i===6?48/101*(1-turn*turn):0);
    group.position.set(south,.12*sin(waveTime.value*.61+i),west);
    group.rotation.y=(velocity<0?PI:0)-atan(slope);
    forward=velocity;
   }
   fleet[i].set(group.position.x,group.position.z,group.rotation.y,forward);
  }
 }
 // A 180-degree shutter integrates three subframes in linear light.
 const samples=3;
 const buffers=Array.from({length:samples},()=>new T.WebGLRenderTarget(w,h,{
  type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(w,h),
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
 }));
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const fx=new T.ShaderMaterial({uniforms:{images:{value:buffers.map(b=>b.texture)},depth:{value:buffers[0].depthTexture},px:{value:new T.Vector2(1/w,1/h)},clock:{value:0}},vertexShader:`
 varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:glsl+`
 uniform sampler2D images[3],depth;uniform vec2 px;uniform float clock;varying vec2 st;
 vec3 sampleColor(vec2 uv,float level){
  return (textureLod(images[0],uv,level).rgb+textureLod(images[1],uv,level).rgb+textureLod(images[2],uv,level).rgb)/3.;
 }
 float linearZ(vec2 uv){return .8*5300./(5300.-texture2D(depth,uv).r*(5300.-.8));}
 void main(){
  vec2 p=st-.5;
  // Approximate radial falloff, lateral chromatic aberration and the lens PSF.
  vec2 delta=.87*p*px;
  vec3 fine=sampleColor(st,0.);
  vec3 split=vec3(sampleColor(st+delta,0.).r,fine.g,sampleColor(st-delta,0.).b);
  vec3 c=split*.68+sampleColor(st,1.)*.32;
  float z=linearZ(st);
  float radius=clamp(4400./z,2.,18.),occlusion=0.;
  for(int j=0;j<16;j++){
   float a=float(j)*2.39996,r=sqrt(float(j)+.5)*radius*.59;
   float dz=z-linearZ(st+px*r*vec2(cos(a),sin(a)));
   occlusion+=smoothstep(.026,.39,dz)*(1.-smoothstep(1.4,5.5,dz));
  }
  c*=1.-occlusion*.048;
  vec3 scatter=vec3(0.);
  for(int i=0;i<8;i++){
   float phi=float(i)*.785398;
   vec2 dir=vec2(cos(phi),sin(phi));
   scatter+=max(vec3(0.),sampleColor(st+dir*px*5.,2.)-.68)*.021;
   scatter+=max(vec3(0.),sampleColor(st+dir*px*17.,3.)-.44)*.013;
  }
  c+=scatter;
  vec3 glow=sampleColor(st,2.).rgb*.112+sampleColor(st,4.).rgb*.146+sampleColor(st,6.).rgb*.098;
  vec3 wide=sampleColor(st,5.);
  c+=vec3(.21,.17,.29)*max(vec3(0.),wide-.22);
  vec3 skyScatter=.25*(sampleColor(st+px*vec2(46.,13.),7.)+sampleColor(st+px*vec2(-46.,-13.),7.)+sampleColor(st+px*vec2(-13.,46.),7.)+sampleColor(st+px*vec2(13.,-46.),7.));
  c+=vec3(.079,.084,.159)*smoothstep(.006,.44,skyScatter)*smoothstep(.18,.78,st.y);
  c=(c+glow*.93)*(1.11-.39*dot(p,p));
  c=max(vec3(0.),c-vec3(.0106,.0113,.0112));
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=mix(c,vec3(dot(c,vec3(.21,.72,.07))),-.09);
  c+=max(vec3(0.),c-.51)*.27;
  c=max(vec3(.00003),c*vec3(1.,.992,1.019));
  gl_FragColor=vec4(pow(c,vec3(.466))+(hash(gl_FragCoord.xy+clock)-.5)*.021,1.);
 }`});
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
 return {frame(time){
  for(let k=0;k<samples;k++){
   // Render reflection maps at shutter centre, then integrate the two extremities.
   const t=time+[0,-1/144,1/144][k];
   drive(t);
   camera.position.set(1420+5*t,157-.58*t,824-5.5*t);
   const aim=V(33+t,-11+141*t/duration,95);
   camera.lookAt(aim);
   const roll=.0017*sin(t*.52)-.00038*cos(t*1.83);
   camera.rotateZ(roll);
   camera.setViewOffset(w,h,[0,-.255,.255][k],[-.23,.18,.05][k],w,h);
   if(k===0){
    baking.value=true;facades.value=null;
    renderer.setRenderTarget(elevations);
    renderer.render(reflectedCity,camera);
    baking.value=false;facades.value=elevations.texture;
    mirror.position.copy(camera.position);mirror.position.y*=-1;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);
    mirror.rotateZ(-roll);
    mirror.fov=23.5;mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
    reflectedVP.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    dome.position.copy(mirror.position);water.visible=false;renderer.setRenderTarget(rt);
    renderer.render(scene,mirror);water.visible=true;
   }
   dome.position.copy(camera.position);
   renderer.setRenderTarget(buffers[k]);renderer.render(scene,camera);
  }
  fx.uniforms.clock.value=time;renderer.setRenderTarget(null);renderer.render(post,lens);
  return renderer.domElement;
 }};
}
