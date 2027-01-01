import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';

// Metres, seconds, linear light. Origin at Oriental Pearl. +X south, +Z west.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 renderer.setSize(w,h,false);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38.9,w/h,.8,5300);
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
  float a=exp(-d*(.00029+.00014*exp(-wp.y*.021)));
  vec3 veil=mix(vec3(.005,.008,.011),vec3(.018,.029,.043),smoothstep(1500.,4200.,d));
  return color*a+veil*(1.-a)+vec3(.022,.013,.006)*exp(-wp.y*.013)*smoothstep(1480.,2890.,d);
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
  if(abs(n.y)>.5)col=vec3(.018,.024,.034)*(.54+.46*noise(wp.xz*.7)+.28*noise(wp.xz*.12));
  float activity=hash(vec2(key,225.));
  float bright=hash(vec2(cell.y,key+2.));
  col=(col-light*frame)*.155+light*frame*(.12+2.34*activity*activity)*smoothstep(.14,.7,bright);
  col=max(col,vec3(.002,.003,.005));
  if(wp.y>65.&&style>.72)col+=vec3(.326,.165,.046)*rib*step(.83,signLight);
  if(wp.y<12.)col+=.46*bulb*frame*office;
  if(dim.y>55.&&dim.y-local.y-.5*dim.y<5.&&abs(n.y)<.4&&activity>.57){
   col+=mix(vec3(.33,.085,.02),vec3(.13,.239,.43),step(.82,activity))*frame;
  }
  col*=.34+.66*exp(-max(0.,length(cameraPosition-wp)-1650.)*.0011);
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
 const clock={value:0};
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
 function facade(g,kind){
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{kind:{value:kind},clock},vertexShader:`
  varying vec3 wp,N;varying vec2 st;
  void main(){wp=position;N=normal;st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:glsl+`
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
    color=steel*.47+window*pane*(.32+control*.96);
    if(kind==6.){
     float edge=pow(abs(n.x),2.);
     vec3 gold=vec3(2.12,1.64,.83)*(.48+.46*edge);
     color+=gold*stripe*(.51+.28*room)*(.72+.28*cos(q.y*3.14159));
     color+=gold*.009*vlight;
    }else if(kind==7.){
     color+=vec3(.61,.68,.71)*(.08+room)*stripe*step(.65,hash(vec2(q.y,13.)))+.018*vec3(.76,.84,.98)*vlight;
     color+=vec3(.022,.048,.081)*step(.85,control);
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
   }else if(kind==5.){
    color=steel*.51+vec3(.005,.015,.025)+window*.43;
   }
   gl_FragColor=vec4(air(color,wp),1.);
  }`});
  scene.add(new T.Mesh(g,m));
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
 const shore=x=>352-.22*x+31*sin(x/212)-610/(1+exp((x+112)/71))-1260/(1+exp((x+382)/69))-1450/(1+exp((x+631)/60))-260/(1+exp((x-1420)/-110));
 const land=[],indices=[];
 for(let j=0;j<=900;j++){
  const x=-1700+j*5,z=shore(x);
  land.push(x,3,z,x,3,-4600);
  if(j){let k=j*2;indices.push(k-2,k,k+1,k-2,k+1,k-1)}
  const a=-atan((shore(x+5)-z)/5),l=5.15/cos(a);
  box(x,1.4,z, l,3.4,3,grey,a);
  box(x,3.46,z,l,.59,.82,j%29<7?dark:C(.17,.192,.31),a);
  box(x,3.83,z-49,l,.28,28,grey,a);
  if(j%3===0)box(x,7,z-36,.8,.99,.94,amber);
  if(j%4===0)box(x,5.18,z-4,.56,1.44,.58,led);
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
 frontage(255,-261,68,60,260,6,.18);
 frontage(381,-173,71,65,250,6,-.23);
 frontage(555,-87,73,72,124,10,.22);
 frontage(734,-35,82,67,167,8,.22);
 frontage(131,-366,71,62,171,9,-.12);
 frontage(896,-169,67,67,197,9,.1);
 frontage(643,67,111,59,71,7,-.12);
 frontage(463,67,66,68,88,10,.31);
 frontage(-122,-544,68,62,218,7,-.51);
 frontage(62,-510,79,56,191,10,.43);
 frontage(202,-679,58,73,222,7,-.16);
 // Roof mechanical floors and screening fins
 for(const [x,z,w,h] of [[555,-87,51,124],[463,67,44,88],[643,67,76,71],[62,-510,52,191],[-122,-544,49,218]]){
  box(x,h+1,z,w,8,32,grey);
  for(let i=-6;i<=6;i++)box(x+w*i/13,h+2,z+16,.48,6,1.5,C(.23,.155,.087));
  for(const side of [-1,1]){
   box(x+w*.4*side,h+7,z,.35,10,.35,metal);
   box(x+w*.4*side,h+12,z,.91,.88,.92,signal);
  }
 }
 frontage(272,34,82,71,84,9,.18);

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
  const high=R(14,83)+R()**3*(z<-1850?122:159);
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
  const x=R(-394,1700),z=shore(x)-R(7,34),r=R(1.22,4.93)*(.66+.34*cos(x*.032))*(.81+.19*sin(x*.13));
  if(i%2===0)treeData.push([transform(x,r+4,z,r*1.12,r*1.37,r).clone(),C(.006,R(.011,.027),.009)]);
  if(i%7===0)box(x,4.6,z+1,.84,.61,1.2,amber);
 }
 // Floating landing stages along the promenade.
 for(const x of [379,712,913]){
  const z=shore(x)+18,angle=-atan((shore(x+15)-shore(x-15))/30);
  box(x,1.62,z,72,2.31,12,dark,angle);
  box(x,3.1,z,71,.42,12,metal,angle);
  box(x,5.2,z,59,3.72,8,C(.027,.035,.046),angle);
  box(x,7.33,z,62,.46,10.6,grey,angle);
  box(x,5.94,z+4.23,59,.65,.52,C(.12,.21,.33),angle);
  box(x,3.4,z-9,7,.43,21,metal);
  for(let i=-4;i<5;i++)box(x+7*i,4,z+5.43-7*i*sin(angle),.6,7.6,.6,metal);
 }
 // Recessed glazing, twin domes and two ranks of colonnades facing the river.
 for(let j=0;j<36;j++){
  const x=17+4.22*j,z=193+6*sin(j/35*PI);
  box(x,18,z,4.24,28,4,C(.041,.067,.073));
  box(x,21,z+2.2,.8,21,.71,C(.7,.63,.44));
  for(let floor=0;floor<4;floor++){
   const v=.46+.42*cos(j*4.75)*sin(floor*12.6+j);
   box(x+1.9,12+floor*4.52,z+2.21,3.17,2.46,.22,C(v*1.5,v*.92,v*.33));
  }
  box(x,32.7,z+1.2,4.45,.53,6.27,C(1.24,1.72,1.9));
  box(x,8,z+4.6,4.6,.47,5.8,led);
 }
 for(let i=0;i<19;i++){
  const x=39+i*5.74;
  rod(V(x,3.6,204),V(x,26,204),1.26,C(.24,.27,.25));
  rod(V(x,3.6,205),V(x,26,205),.43,C(.42,.28,.13));
 }
 box(90.5,26,204,111,1.92,6,led);
 box(90.5,28.8,204,112,.66,5,warm);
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
 lightbox('上海国际会议中心',91,37.2,193,75,10,C(1.72,.83,.32));
 lightbox('上海国金中心',289,40,-130,69,14,C(1.8,1.5,1.21));
 lightbox('上海中心',sx,595,sz+39,46,12,C(1.11,1.2,1.37),.12);
 // Street-level retail strips, terrace roofs and individual pier bollards.
 for(let i=0;i<154;i++){
  const x=218+i*5.77,z=shore(x)-77-(i%27)*.26;
  if(i%27>20||cos(i*.23)>.75)continue;
  const h=8+Math.floor(i/27)%3*2.7+1.7*sin(i*.2);
  box(x,h*.5,z,5.84,h,15,grey);
  box(x,h,z+6,5.88,.44,5,C(.66,.54,.23));
  for(let j=0;j<3;j++){
   const l=.14+.91*cos(i*1.1+j*4.58)**4;
   box(x+1.85*(j-1),h-2.1,z+7.62,1.5,2.97,.24,C(l*1.9,l*.91,l*.353));
  }
  if(i%3===0)box(x,8.1,z+9,.64,1.43,.76,amber);
 }
 // North Bund across the channel and a second line of towers behind it.
 for(let i=0;i<17;i++)for(let j=0;j<38;j++){
  const x=-1060-i*86,z=510-j*87+R(-8,8);
  const high=R(22,84)+R()**3.2*184;
  building(x,z,R(38,68),R(38,62),high,false);
 }
 box(-1980,1,-950,1930,4,3150,dark);
 for(let j=0;j<95;j++){
  const z=602-j*29;
  box(-1014,4,z,4,.44,19,j%5?warm:led);
  const height=18+14*sin(.731*j);
  box(-1052,height*.5,z,48,height,28,grey);
  for(let i=0;i<6;i++)box(-1027,height*.5,z-12+i*4,1.3,height*.86,.67,C(.73,.35,.115));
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
 for(const args of [[321,130,76,38,26],[358,49,45,64,44],[109,-242,127,65,48],[550,75,79,72,43],[941,4,72,88,53],[715,76,67,66,32],[-75,-94,87,68,24],[-28,89,79,57,23],[303,-601,105,81,60],[848,-64,83,51,39],[240,-62,64,81,46],[560,-235,86,79,48],[682,-272,67,76,110],[46,-660,91,68,183]])podium(...args);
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
 const vessels=[];
 for(const [x,z,speed,size] of [[-32,337,6,.68],[505,394,-5.4,.87],[973,279,-4,.9],[145,482,5,.89]]){
  const group=new T.Group();
  function part(y,l,h,d,color,dx=0){
   const o=new T.Mesh(cube,new T.MeshBasicMaterial({color}));
   o.position.set(dx,y,0);o.scale.set(l,h,d);group.add(o);
  }
  if(x===145||x===973){
   part(1,75,3.4,12,0x293139);
   part(3,68,.83,10,0x512922);
   part(5,9,5,11,0x79808a,-27);
   part(7,9.4,.69,11.4,C(.65,.78,.92),-27);
   part(5,1.3,2,1,signal,36);
   part(10,.48,6,.48,metal,-28);
   for(let h=0;h<6;h++)part(4.73,8,3,9,h%3?0x462e2e:0x1a273a,h*9-15);
  }else{
  part(1,63,2.8,13,0x132437);part(2.7,61,.48,13.4,C(.31,.046,.65));
  for(let j=0;j<3;j++){
   const l=53-j*7,y=4+j*3.15;
   part(y,l,2.92,11,0x30303e);part(y+1.4,l+.9,.48,12.3,C(.91,.17,.055));
   for(let i=-l/2+1;i<l/2-1;i+=2.5)part(y,1.94,1.73,11.12,R()<.79?C(1.08,.51,.13):grey,i);
  }
  part(13,13,2,9,grey);part(12.1,32,.55,10,C(.21,.26,.41));part(15,.31,5,.31,led);
  }scene.add(group);group.scale.setScalar(size);vessels.push({group,x,z,speed});
 }
 const dome=new T.Mesh(new T.SphereGeometry(4550,48,36),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:`
 varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`varying vec3 dir;uniform float clock;
 void main(){
  vec3 d=normalize(dir);float h=max(.0,d.y+.019);
  vec3 c=mix(vec3(.003,.007,.014),vec3(.019,.032,.056),exp(-h*9.7));
  vec2 p=d.xz/(.13+h)+vec2(clock*.003,0.);
  float cloud=noise(p*vec2(.93,2.21))*.58+noise(p*vec2(2.5,6.5))*.28+noise(p*vec2(5.,17.))*.14;
  c=mix(c,vec3(.007,.011,.019),smoothstep(.39,.84,cloud)*.67);
  gl_FragColor=vec4(c,1.);
 }`,uniforms:{clock}}));
 scene.add(dome);
 const mirror=camera.clone(),rt=new T.WebGLRenderTarget(1280,720,{type:T.HalfFloatType});
 const water=new T.Mesh(new T.PlaneGeometry(6500,5600).rotateX(-PI/2),new T.ShaderMaterial({uniforms:{clock,river:{value:rt.texture}},vertexShader:`
 varying vec3 wp;varying vec4 clip;
 void main(){wp=position;gl_Position=clip=projectionMatrix*viewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 varying vec3 wp;varying vec4 clip;uniform float clock;uniform sampler2D river;
 void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  vec2 p=wp.xz;
  vec2 field=vec2(.92*p.x+.39*p.y,-.39*p.x+.92*p.y);
  float wave=noise(field*vec2(.018,.076)+clock*.07);
  float a=noise(field*vec2(.088,.49)+clock*.64+wave*2.8)-.5;
  float b=noise(field*vec2(.27,1.65)-clock*.98)-.5;
  float f=noise(p*vec2(.067,.53)-clock*.16)-.5;
  vec3 col=vec3(0.);
  for(int j=0;j<5;j++){
   float k=float(j)-2.;
   vec2 offset=vec2(.017*(a+f)+.0023*k,.071*(a+b*.49+f*.57)+k*.014);
   col+=texture2D(river,vec2(1.-uv.x,uv.y)+offset).rgb*.2;
  }
  col=vec3(.0021,.004,.007)+col*(.43+.42*a+.37*b)*(.22+1.26*wave)+vec3(.005,.009,.015)*wave*wave*(.93+a+b);
  for(int i=0;i<4;i++){
   vec3 ship=i==0?vec3(-32,337,6):i==1?vec3(505,394,-5.4):i==2?vec3(973,279,-4):vec3(145,482,5);
   float behind=(ship.x+clock*ship.z-p.x)*sign(ship.z)-25.;
   float width=abs(p.y-ship.y);
   float peak=abs(width-4.-behind*.195+2.2*b);
   float wash=smoothstep(0.,12.,behind)*exp(-.017*max(behind,0.));
   col+=vec3(.031,.035,.046)*wash*(exp(-peak*.36)+.65*exp(-width*.17))*(1.+b);
  }
  gl_FragColor=vec4(col,1.);
 }`}));
 scene.add(water);
 function drive(t){
  clock.value=t;
  for(const {car,x,lane,speed} of traffic){
   const a=x+t*speed;car.position.set(a,4.68,shore(a)-55+lane*4);
   car.rotation.y=-atan(shore(a+1)-shore(a));
  }
  for(const {group,x,z,speed} of vessels){
   group.position.set(x+t*speed,.13*sin(t*1.24),z);group.rotation.y=speed<0?PI:0;group.rotation.z=.005*cos(t*1.17);
  }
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
  c=(c+glow*.94)*(.78-.34*dot(p,p));
  c=max(vec3(0.),c-vec3(.002,.002,.003));
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=mix(c,vec3(dot(c,vec3(.21,.72,.07))),.064);
  gl_FragColor=vec4(pow(c,vec3(.455))+(hash(gl_FragCoord.xy+clock)-.5)*.011,1.);
 }`});
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
 return {frame(time){
  for(let k=0;k<samples;k++){
   const t=time+(k-1)/144;
   drive(t);
   camera.position.set(566+14.3*t,168-1.2*t,988+6.5*t);
   const aim=V(299+2.3*t,188-.73*t,-301);
   camera.lookAt(aim);
   camera.rotateZ(.0017*sin(t*.52)-.00038*cos(t*1.83));
   camera.setViewOffset(w,h,(k-1)*.255,[.18,-.23,.05][k],w,h);
   if(k===0){
    mirror.position.copy(camera.position);mirror.position.y*=-1;mirror.up.set(0,-1,0);mirror.lookAt(aim.x,-aim.y,aim.z);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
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
