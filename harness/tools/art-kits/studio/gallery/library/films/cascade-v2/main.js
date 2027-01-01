import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
// Metres, y up. Camera faces a broken wall of jointed volcanic rock.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 renderer.setSize(w,h);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,w/h,.15,60),clock={value:0};
 const {abs,sin,cos,floor,pow,PI,sqrt}=Math;
 let seed=5533;
 const R=(a=0,b=1)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const grain=Uint8Array.from({length:512*512},()=>R()*256);
 const tex=new T.DataTexture(grain,512,512,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
 const uniforms={clock,field:{value:tex}};
 const lib=`
 uniform float clock;uniform sampler2D field;
 float n(vec2 p){return texture2D(field,(p+.5)/512.).r;}
 float fb(vec2 p){
  mat2 r=mat2(1.68,-1.19,1.19,1.68);
  return .5*n(p)+.26*n(r*p)+.14*n(r*r*p)+.07*n(r*r*r*p)+.034*n(r*r*r*r*p);
 }
 float sat(float x){return clamp(x,0.,1.);}
 `;
 function noise(x,y){
  const v=(a,b)=>grain[(a&511)+512*(b&511)]/255;
  let i=floor(x),j=floor(y),u=x-i,t=y-j;
  u=u*u*(3-2*u);t=t*t*(3-2*t);
  return (1-t)*(v(i,j)*(1-u)+v(i+1,j)*u)+t*(v(i,j+1)*(1-u)+v(i+1,j+1)*u);
 }
 function geo(xyz,attrs={},indices){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  for(const [k,[a,s]] of Object.entries(attrs))g.setAttribute(k,new T.Float32BufferAttribute(a,s));
  if(indices)g.setIndex(indices);
  return g;
 }
 const pos=[],tri=[],root=[],tone=[];
 function crag(x,y,z,a,b,c,yaw,lean,tilt,level){
  const m=level,l=floor(level*.76),start=pos.length/3,s=R(0,340),t=R(.6,1.1);
  const rounded=x=>Math.sign(x)*pow(abs(x),.39);
  for(let j=0;j<=l;j++)for(let i=0;i<=m;i++){
   let u=i/m*2*PI,v=(j/l-.5)*PI;
   let A=cos(v)*cos(u),B=sin(v),C=cos(v)*sin(u);
   let X=rounded(A)*a,Y=rounded(B)*b,Z=rounded(C)*c;
   let d=0;
   for(let k=0;k<6;k++){
    let f=(.95*2.09**k),p=f*(X+.67*Z),q=f*(Y-.4*Z-.23*X);
    d+=(noise(p+s,q)-.5)*(.53/2**k);
   }
   d*=Math.min(1,a,b,c);
   let dx=X+d*A,dy=Y+d*B,dz=Z+d*C;
   const wx=x+dx*cos(yaw)+dz*sin(yaw)+lean*dy,wy=y+dy+tilt*dx,wz=z+dz*cos(yaw)-dx*sin(yaw);
   pos.push(wx,wy,wz);tone.push(t);
   if(i&&j){let q=start+j*(m+1)+i;tri.push(q-m-2,q-1,q,q-m-2,q,q-m-1)}
   if(C>0&&B>-.35&&noise(wx*1.8,wy*2)>.54&&R()<.04)root.push([wx,wy,wz,B]);
  }
 }
 for(let i=-6;i<=6;i++)for(let j=-1;j<=6;j++)
  crag(i*2+R(-.4,.4),j*2+R(-.3,.3),-6+R(-.6,1.),R(1.5,2.5),R(1.4,2.3),R(.9,1.9),R(-.5,.5),.18,R(-.23,.21),74);
 for(let j=0;j<148;j++){
  let x=R(-11,11),y=R(-1,14),z=R(-4,-2.2);
  if(abs(x)<2.1)z-=1.2;
  crag(x,y,z,R(.54,2.3),R(.4,1.53),R(.44,1.26),R(-.7,.7),R(-.42,.32),R(-.34,.19),48);
 }
 const restoreSeed=seed;
 for(let i=-6;i<=6;i++){
   crag(i*2.,15.,-5.1,2.91,3.81,1.86,R(-.44,.43),.19,R(-.18,.12),51);
 }
 for(let j=0;j<91;j++){
   let x=R(-9,9),y=R(.9,14.);
   if(abs(x)<1.8)continue;
   crag(x,y,R(-2.99,-1.71),R(.31,1.37),R(.28,1.28),R(.4,1.1),R(-.55,.48),R(-.36,.31),R(-.48,.53),38);
 }
 seed=restoreSeed;
 for(const p of [
 [1.91,2.32,-.92,1.49,2.38,1.15,.36,.211,-.23],[3,1.3,-.6,3.25,2.8,1.5,.08,.33,-.04],[2.4,3,-.75,1.61,1.52,1.32,-.18,.13,-.2],
 [1.13,2.14,.21,1.35,1.94,1.28,.28,.21,-.19],[.73,1.98,1.52,1.12,1.76,.86,.21,.22,-.16],
 [3.1,1.32,1.19,1.72,1.9,.99,.29,-.22,.08],[-.38,.49,.89,.92,1.64,1.13,.47,.35,.06],
 [-1.16,-.53,.68,1.32,1.21,1.34,.31,.43,0],[3.92,1.84,-.42,1.36,1.42,1.17,-.44,-.22,.24],
 [-7,-.54,2.12,2.98,1.3,1.66,.24,.2,-.07],[-6.73,-.31,3.21,1.87,1.14,1.4,.33,.31,.14]
 ])crag(...p,148);
 const rock=geo(pos,{shade:[tone,1]},tri);rock.computeVertexNormals();
 scene.add(new T.Mesh(rock,new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
 attribute float shade;varying vec3 P,N;varying float value;
 void main(){P=position;N=normal;value=shade;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
 fragmentShader:lib+`
 varying vec3 P,N;varying float value;
 void main(){
  vec2 p=P.xy+vec2(.52,-.31)*P.z;
  vec2 q=p*vec2(1.,1.27)+vec2(.22,-.16)*fb(p*3.);
  float wet=(1.-smoothstep(.51,4.1,abs(P.x)))*(.18+1.42*fb(p*3.));
  float bedding=P.y+(.47-value*.59)*P.x+.19*fb(p*3.)+.35*P.z+value*4.31;
  float joint=abs(fract(bedding*1.42+.31*fb(p*1.2))-.5);
  float seam=smoothstep(.009,.076,joint);
  float large=fb(q*2.4),fine=fb(q*33.),grain=n(q*132.);
  float h=.034*fb(q*13.)+.013*fine+.0018*grain+.008*seam;
  vec3 normal=normalize(N);if(normal.z<0.)normal=-normal;
  vec3 dx=dFdx(P),dy=dFdy(P);
  vec3 bump=normalize(cross(dx+normal*dFdx(h),dy+normal*dFdy(h)));
  vec3 norm=normalize(mix(normal,bump,.81));
  float moss=smoothstep(.55,.71,fb(p*1.05)+.29*(fine-.5)+.15*normal.y-.15*wet);
  vec3 sun=normalize(vec3(.69,.82,-.29));
  float light=max(0.,dot(norm,sun));
  float sky=.6+.4*norm.y;
  float canopy=fb(p*.47+P.z*.25);
  float shaft=smoothstep(.39,.68,canopy+.08*wet)*smoothstep(-4.,1.,P.z);
  float beam=exp(-.52*pow(abs(P.x-.76*(P.y-4.)),2.));
  shaft=max(shaft,.74*beam*smoothstep(-2.,.5,P.z));
  vec3 base=mix(vec3(.114,.086,.078),vec3(.039,.058,.063),large);
  base=mix(base,vec3(.033,.071,.018)*(.47+1.51*fine),moss)*value;
  base*=pow(.47+.94*fine+.13*grain,2.)*(.46+.54*seam);
  vec3 c=base*(vec3(.162,.197,.224)*sky*(.32+canopy)+vec3(2.71,2.36,1.89)*shaft*light*light);
  vec3 eye=normalize(cameraPosition-P);
  float spec=max(dot(norm,normalize(sun+eye)),0.);
  c+=vec3(1.24,1.34,1.31)*wet*(.01+shaft*shaft)*(pow(spec,156.)*1.68+.06*pow(spec,18.))*(1.-moss);
  c+=vec3(.035,.064,.087)*wet*pow(max(norm.y,0.),6.)*fine;
  c+=vec3(.003,.005,.007)*(1.-smoothstep(-5.,1.,P.z));
  float rim=exp(-.9*abs(P.y-4.18+.16*P.x))*exp(-.18*abs(P.x));
  vec3 bounce=vec3(.16,.27,.31)*smoothstep(-5.,-1.,P.z);
  c+=bounce*wet*(.26+fine)*pow(max(0.,norm.y),3.)*.51;
  c+=vec3(.96,.79,.54)*rim*max(0.,norm.y)*smoothstep(-1.,1.4,P.z)*(.07+1.2*pow(grain,9.));
  c+=vec3(.012,.01,.008)*smoothstep(.28,.73,canopy)*smoothstep(4.,12.,P.y);
  c*=.95-.21*(1.-smoothstep(-1.,1.,P.z));
  gl_FragColor=vec4(c,1.);
 }`})));
 // Curved blades on drooping stems. Each blade folds along its midrib.
 const leaves=[],lc=[],idx=[];
 function blade(x,y,z,L,W,a,depth,sag,light){
  const i=leaves.length/3;
  for(let j=0;j<=4;j++){
   let f=j/4,dx=L*f*cos(a),dy=L*f*sin(a)-sag*f*f,dz=depth*f;
   for(let k=-1;k<=1;k++){
    const r=W*k*pow(sin(PI*f),.75);
    leaves.push(x+dx-r*sin(a),y+dy+r*cos(a),z+dz-abs(r)*.56);
    lc.push(light*(k<0?.6:k===0?1.22:.93),f,L);
    let b=i+j*3+k+1;if(j&&k>-1)idx.push(b-4,b-1,b,b-4,b,b-3);
   }
  }
 }
 function sprig(x,y,z,l,exposure){
  const a=R(.16,2.97),d=R(-.3,.6);
  for(let i=0;i<9;i++){
   let f=i/9,X=x+l*cos(a)*f,Y=y+l*(sin(a)*f-f*f*.75),Z=z+d*f*l;
   blade(X,Y,Z,l*.14,.002,a-f,.02*l,.012*l,.24*exposure);
   for(let k of [-1,1]){
    let len=l*R(.16,.36)*(1.3-.6*f);
    blade(X,Y,Z,len,len*R(.088,.22),a+k*R(.55,1.6)-f,len*R(-.53,.57),.38*len,R(.37,1.83)*exposure);
   }
  }
 }
 for(let j=0;j<4300;j++){
  const [x,y,z]=root[floor(R(0,root.length))];
  if(abs(x)<1.4&&z>-.9)continue;
  sprig(x,y,z+.055,R(.062,.52),.1+.54*noise(x,y)+1.31*noise(x*1.7,y*1.6)**5);
 }
 for(let j=0;j<180;j++){
  let x=R(-7,-3.1),z=R(2.6,4);
  sprig(x,R(.16,1.15),z,R(.47,1.26),.25+3.6*noise(x,z)**3);
 }
 for(let j=0;j<47;j++)sprig(R(-8,-2.53),R(10.21,11.91),R(2,4),R(.43,1.23),R(.45,2.98));
 // Fissures collect soil. Build fans of grasses, fragmented mats of tiny
 // leaves and pendulous roots, sharing a stem instead of isolated tufts.
 for(let k=0;k<980;k++){
  const [x,y,z]=root[floor(R(0,root.length))];
  if(abs(x)<1.33||noise(.61*x+51,.75*y)<.43)continue;
  let sun=(.22+noise(x,y)**3*1.75)*(x< -3?1.33:.8);
  for(let j=0;j<48;j++){
   const a=R(.16,3.02),l=R(.1,.57),q=R(.01,.24);
   blade(x+R(-.18,.18),y+R(-.12,.11),z+.06,l,R(.003,.012),a,q,l*R(.51,1.91),sun*R(.2,1.43));
  }
 }
 for(const [x,y,z,L] of [[-6.31,11.5,.76,5.74],[-4.76,12.,-.36,4.4],[5.6,9.,-1.85,4.66],[3.42,3.18,2.08,2.51],[1.76,3.52,2.39,1.54],[-5.55,5.1,-.69,2.49],[-6.1,13.7,.7,6.97],[-5.45,11.3,.22,5.83]]){
  for(let b=0;b<14;b++){
   let X=x+R(-.47,.47),Y=y,Z=z,v=R(-.036,.036),m=R(18,89),p=R(),d=L*R(.32,1.)/m;
   for(let j=0;j<m;j++){
    let u=v+.022*sin(p*61+j*.37),r=R(.001,.014);
    blade(X,Y,Z,Math.hypot(u,d)*1.09,r,Math.atan2(-d,u),.005,0.,.32);
    X+=u;Y-=d;Z+=.005;
    if(p<.23||R()<.31)continue;
    let a=R(-3.14,3.14),s=R(.032,.192);
    blade(X,Y,Z,s,.21*s,a,R(-.09,.09),.31*s,R(.23,1.4)*(x<0?.73:.68));
   }
  }
 }
 for(let j=0;j<390;j++){
   let y=R(4.7,13.66),x=-7.17+1.29*sin(y*.86)+R(-1.33,1.5);
   sprig(x,y,R(-1.51,.22),R(.24,.67),(.28+1.89*noise(x,y)**3)*(.16+1.65*noise(x+1,y+3)));
 }
 scene.add(new T.Mesh(geo(leaves,{lt:[lc,3]},idx),new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:lib+`
 attribute vec3 lt;varying vec3 tint;
 void main(){
  vec3 p=position;
  p.xy+=vec2(.037,.017)*lt.z*lt.y*sin(2.8*clock+p.x*3.+p.y+sin(clock+p.z));
  tint=vec3(.092,.153,.036)*lt.x*(.29+.74*lt.y)*(.71+.61*n(p.xy*61.));
  tint+=vec3(.004,.009,.012)*(1.-smoothstep(-4.,0.,p.z));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`})));
 // Advect density using the inverse time-of-flight under gravity.
 const sheets=new T.Mesh(new T.PlaneGeometry(8,16),new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
 vertexShader:`varying vec3 p;void main(){p=position+vec3(0.,6.,-.25);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
 fragmentShader:lib+`varying vec3 p;
 void main(){
  float fall=max(.01,15.-p.y);
  float travel=sqrt(2.*fall/9.81),epoch=clock-travel;
  float x=p.x+.25-.13*sin(travel*4.);
  float hit=smoothstep(3.11,4.21,p.y);
  float w=.33+fall*.022+.079*sin(epoch*6.+fall*.3);
  float rho=0.;
  for(int i=0;i<6;i++){
   float k=float(i);
   vec2 uv=vec2(x*4.+k*13.,epoch*6.3);
   float bend=fb(uv*.57)-.5;
   float radius=(x+.59*bend+.093*cos(k*2.4))/w;
   float core=exp(-radius*radius*(1.53+.72*sin(k)));
   float clump=fb(uv*vec2(1.2,1.09)+bend);
   float streak=n(vec2(uv.x*17.+bend*8.,uv.y*13.));
   rho+=core*clump*clump*(.29+1.36*streak);
  }
  float shade=.52+.27*fb(p.xy*.7)+.13*x+.045*sin(epoch*9.);
  float drift=x-.52-.048*fall-.21*sin(p.y*1.3+clock);
  float veil=.19*exp(-1.57*drift*drift)*fb(vec2(drift*4.,epoch*6.));
  rho+=veil;
  gl_FragColor=vec4(vec3(.94,.917,.896)*shade,hit*(1.-exp(-rho*1.12)));
 }`}));
 sheets.frustumCulled=false;sheets.renderOrder=1;scene.add(sheets);
 // Project drops to short shutter streaks, then eject a second spray at the ledge.
 function emitter(type,count,order){
  const data=[],props=[];
  const gauss=()=>R()+R()+R()-1.5;
  for(let i=0;i<count;i++){
   data.push(gauss(),R(),gauss());props.push(R(),R(),R());
  }
  const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,defines:{MODE:type},
  vertexShader:lib+`
   attribute vec3 params;varying float fade,ratio;varying vec2 axis;varying vec3 tint;
   void main(){
    float life=1./(.91+.05*params.y);
    #if MODE==0
     life=1.12;
    #elif MODE==1
     life=1.14;
    #elif MODE==3
     life=1.23;
    #elif MODE==4
     life=1.21;
    #else
     life=1.55;
    #endif
    float age=fract(position.y+clock/life);
    vec3 p;vec2 speed;float size;
    float a=params.x*6.283185;
    tint=vec3(.96,.92,.88);
    #if MODE==0
     float t=.45+age*1.12;
     p=vec3(-.25+.61*position.x*t,15.-4.905*t*t,-.21+.78*position.z*t);
     p.x+=.105*sin(4.*t)+.072*sin(clock*5.-5.*t+position.x*13.);
     speed=vec2(.78*position.x,-9.81*t);
     size=.011+.043*params.z;
     fade=(.059+.54*pow(params.y,4.))*smoothstep(3.,4.26,p.y);
     ratio=.11+.13*params.z;
    #elif MODE==1
     float t=age*1.14;
     float vx=-1.84+cos(a)*(.83+1.87*params.z);
     float vy=1.62*params.y;
     p=vec3(-.14+.59*position.x+vx*t,3.83+.33*position.z+vy*t-4.905*t*t,.28+.21*position.z+sin(a)*t*2.8);
     speed=vec2(vx,vy-9.81*t);
     size=.011+.004*length(speed);ratio=.46;
     fade=.24*(1.-age)*(.25+.91*params.z);
    #elif MODE==3
     float t=.36+age*1.23;
     float side=pow(params.x,2.7)*1.98;
     p=vec3(-.27+.49*position.x*t+side*t+.18*sin(clock*2.-t*2.+3.*side),15.-4.905*t*t,-.19+.8*position.z*t);
     speed=vec2(side,-9.81*t);
     size=.011+.049*params.z;ratio=.29+.19*params.z;
     fade=.35*(1.-smoothstep(.48,1.,params.x))*(.18+.82*params.y)*smoothstep(2.98,4.63,p.y)*(1.-age*.43);
    #elif MODE==4
     float t=age*1.21;
     p=vec3(-.11+.46*position.x+(1.18+2.77*cos(a))*t,3.97+.17*position.z+(1.89+params.y)*t-3.86*t*t,1.28+.69*position.z+1.4*t);
     speed=vec2(1.,0.);size=.26+t*.95;ratio=1.;
     fade=.023*(1.-age)*(.44+.48*params.z);
     tint*=.84;
    #else
     float t=age*1.55;
     p=vec3(-.12+.53*position.x+(-1.36+2.14*cos(a))*t+.11*sin(t*4.+clock),3.82+.42*position.z+1.26*params.y*t-2.11*t*t,.32+sin(a)*t*1.83+.52*position.z);
     speed=vec2(1.,0.);size=.26+t*.81;ratio=1.;
     fade=.022*(1.-age)*(.41+.56*params.z);
     tint*=.79;
    #endif
    vec4 mv=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;gl_PointSize=clamp(2249.*size/-mv.z,1.15,190.);
    axis=normalize(vec2(speed.x,-speed.y));
   }`,fragmentShader:lib+`
   varying float fade,ratio;varying vec2 axis;varying vec3 tint;
   void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float d=dot(q,axis),b=dot(q,vec2(-axis.y,axis.x))/ratio;
    float r=d*d+b*b;if(r>1.)discard;
    gl_FragColor=vec4(tint,fade*(1.-r)*(1.-r));
   }`});
  const obj=new T.Points(geo(data,{params:[props,3]}),m);
  obj.frustumCulled=false;obj.renderOrder=order;scene.add(obj);
 }
 emitter(0,89100,2);emitter(1,46300,3);emitter(2,946,4);emitter(3,94700,5);emitter(4,851,6);
 // The deflected branch follows the broken left shoulder before breaking up again.
 const skirt=new T.Mesh(new T.PlaneGeometry(7,8),new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:`
 varying vec3 p;void main(){p=position+vec3(-1.,1.,.89);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
 fragmentShader:lib+`
 varying vec3 p;
 void main(){
  float d=max(0.,3.93-p.y),t=(sqrt(1.+19.62*d)-1.)/9.81;
  float center=-.08-1.5*t-2.08*t*t+.139*sin(7.*t)+.093*sin(17.*t);
  float x=p.x-center;
  float s=clock-t;
  float density=0.;
  for(int i=0;i<5;i++){
   vec2 uv=vec2(x*5.+float(i)*16.,s*8.);
   float drift=fb(uv*.46)-.5;
   float r=(x+drift*.58+.12*sin(float(i)*8.)) / (.54+.41*t);
   density+=exp(-r*r*3.)*pow(fb(uv*vec2(4.,1.)+drift),2.);
  }
  float a=(1.-exp(-density*.48))*(1.-smoothstep(3.61,3.99,p.y));
  gl_FragColor=vec4(vec3(.71,.72,.69)*(.28+.41*fb(p.xy*2.)),a);
 }`}));
 skirt.frustumCulled=false;skirt.renderOrder=2;scene.add(skirt);
 const target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:2,depthTexture:new T.DepthTexture(w,h)});
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{...uniforms,image:{value:target.texture},depth:{value:target.depthTexture}},vertexShader:`
 varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:lib+`
 varying vec2 p;uniform sampler2D image,depth;
 float z(vec2 u){return 9./(60.-texture2D(depth,u).r*59.85);}
 void main(){
  vec2 px=vec2(1./1920.,1./1080.);
  vec3 c=texture2D(image,p).rgb;
  float d=z(p),occ=0.;vec3 glow=vec3(0.);
  for(int i=0;i<20;i++){
   float j=float(i)+.5,a=j*2.39996;
   vec2 v=px*sqrt(j)*vec2(cos(a),sin(a));
   float dz=d-z(p+v*4.);
   occ+=smoothstep(.035,.48,dz)*(1.-smoothstep(.6,2.4,dz));
   glow+=texture2D(image,p+v*7.).rgb;
   c+=texture2D(image,p+v*.19).rgb;
  }
  c=c/21.*(1.-.033*occ*(1.-smoothstep(.085,.32,c.g/21.)))+glow*.005;
  c+=vec3(.011,.023,.036)*exp(-pow(abs((p.x-.63)*7.8),2.))*smoothstep(.58,1.,p.y);
  c*=1.13-.67*dot(p-.5,p-.5);
  c=c/(.87+c*.51);
  gl_FragColor=vec4(pow(c,vec3(.48))+.021*(n(gl_FragCoord.xy+floor(clock*61.))-.5),1.);
 }`})));
 return {frame(t){
  clock.value=t;
  const u=t/12,s=u*u*(3-2*u);
  camera.position.set(-1.41+1.77*u,6.6-.68*s,20.-1.54*u);
  camera.lookAt(-.45+.33*s,8.13-4.48*s,0);
  renderer.setRenderTarget(target);renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(post,lens);return renderer.domElement;
 }};
}
