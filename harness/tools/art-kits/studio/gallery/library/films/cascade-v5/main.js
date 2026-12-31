import {mist} from './mist.js';
import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
// Metres, y up. Camera faces a broken wall of jointed volcanic rock.
export function movie(w,h){
 const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 renderer.setSize(w,h);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(22.6,w/h,.15,60),clock={value:0};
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
 [1.91,2.32,-.92,1.49,2.83,1.15,.36,.211,-.23],[3,1.3,-.6,3.25,2.8,1.5,.08,.33,-.04],[2.4,3,-.75,1.61,1.52,1.32,-.18,.13,-.2],
 [1.13,2.14,.21,1.35,1.94,1.28,.28,.21,-.19],[.74,1.92,1.69,1.47,2.19,.83,.16,.183,-.18],
 [3.1,1.32,1.19,1.72,1.9,.99,.29,-.22,.08],[-.43,.72,1.21,1.08,2.44,1.15,.47,.35,.08],
 [-1.16,-.53,.68,1.32,1.21,1.34,.31,.43,0],[3.92,1.84,-.42,1.36,1.42,1.17,-.44,-.22,.24],
 [-7,-.82,2.12,2.98,1.3,1.66,.24,.2,-.07],[-6.73,-.76,3.21,1.87,1.14,1.4,.33,.31,.14]
 ])crag(...p,148);
 // Fractured shelves give the spray several lips to clear.
 const afterRocks=seed;
 for(const p of [
  [.55,3.61,1.28,.88,.52,.69,.14,-.29,-.097],
  [1.32,3.16,1.82,.59,.96,.77,-.34,.18,-.22],
  [1.31,3.84,-.61,.71,.97,.76,.21,-.22,-.24],
  [1.82,3.4,-.18,.61,.87,.68,.67,.1,.19],
  [2.61,2.22,1.64,.73,1.18,1.03,-.67,.31,-.26],
  [.19,2.46,2.33,.72,.56,.38,.19,-.43,-.05]
 ])crag(...p,94);
 seed=afterRocks;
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
  float moss=smoothstep(.49,.67,fb(p*1.05)+.29*(fine-.5)+.15*normal.y-.15*wet);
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
  // Water seeps down hairline cracks, leaving delayed glints below the ledge.
  float film=fb(vec2(18.*P.x+P.z*7.+.81*fb(p*4.),3.9*P.y+.43*fb(p*2.)));
  float drip=smoothstep(.58,.7,film)*smoothstep(.4,1.67,P.z)*(1.-smoothstep(3.6,4.22,P.y));
  float beads=pow(n(vec2(P.x*46.+P.z*19.,P.y*12.+clock*16.+4.*film)),4.);
  c+=vec3(.31,.43,.46)*drip*wet*(.006+.56*beads)*(.14+1.94*max(0.,norm.y));
  float rim=exp(-1.39*abs(P.y-4.18+.16*P.x))*exp(-.18*abs(P.x));
  vec3 bounce=vec3(.16,.27,.31)*smoothstep(-5.,-1.,P.z);
  c+=bounce*wet*(.26+fine)*pow(max(0.,norm.y),3.)*.51;
  c+=vec3(.96,.79,.54)*rim*max(0.,norm.y)*smoothstep(-1.,1.4,P.z)*(.214+2.81*pow(grain,8.));
  c+=vec3(.019,.014,.011)*smoothstep(.28,.73,canopy)*smoothstep(4.,12.,P.y);
  c*=.74-.11*(1.-smoothstep(-1.,1.,P.z));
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
  tint=vec3(.089,.146,.034)*lt.x*(.29+.74*lt.y)*(.71+.61*n(p.xy*61.));
  tint+=vec3(.004,.009,.012)*(1.-smoothstep(-4.,0.,p.z));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`})));
 // Evaluate density over the camera ray, clipped to the foreground rock depth.
 const cloud=mist(T,R);
 uniforms.volume={value:cloud.texture};
 uniforms.eye={value:camera.position};uniforms.basis={value:camera.matrixWorld};
 const volumeShader=`
 uniform highp sampler3D volume;uniform vec3 eye;uniform mat4 basis;
 float flux(float t){return .97+.17*sin(t*6.7)+.12*sin(t*11.9+1.3)+.09*sin(t*19.8);}
 vec3 scatter(vec3 src,vec2 uv,float depth){
  vec3 ray=mat3(basis)*vec3((uv-.5)*vec2(.71046,.39964),-1.);
  vec3 mid=eye-ray*(eye.z/ray.z);
  if(abs(mid.x)>6.8||mid.y>14.5)return src;
  float fog=0.,jet=0.,foam=0.;
  float jitter=n(gl_FragCoord.xy+floor(clock*24.)*17.);
  for(int i=0;i<36;i++){
   float z=-1.57+(float(i)+jitter)*.126;
   float d=(z-eye.z)/ray.z;
   if(d>depth)continue;
   vec3 p=eye+d*ray;
   if(p.y<6.64&&p.y>-.5){
    vec3 s=(p+vec3(5.3,.52,1.6))/vec3(10.6,7.2,4.6);
    float m=texture(volume,s).r;
    if(m>.002){
     float eddy=fb((p.xy+.6*p.z)*6.-vec2(1.6,-1.)*clock);
     fog+=m*(.096+1.1*eddy)*smoothstep(.01,.12,min(s.z,1.-s.z));
    }
   }
   if(abs(p.x)>5.1||p.y< -2.)continue;
   if(p.x< -1.4&&p.y<.98){
    vec3 a=p-vec3(-3.32,.046,1.2);
    float impact=fb(a.xy*vec2(6.,9.)+vec2(2.1,6.3)*clock+z*2.);
    float froth=exp(-dot(a*a,vec3(1.38,16.,2.9)));
    foam+=1.24*froth*impact;
    vec2 tail=vec2(a.x-.66*p.y+.14*impact,a.z+.43*p.y);
    foam+=.56*impact*exp(-dot(tail,tail)*4.)*(1.-smoothstep(-.29,.08,p.y));
   }
   if(p.y>3.35&&z<1.12){
    float t=sqrt(max(.001,2.*(15.-p.y)/9.81));
    float birth=clock-t+.018*(fract(jitter+float(i)*.618)-.5);
    // Only windborne droplets persist outside the channels.
    float u=p.x+.18-.64*t;
    float scatterNoise=fb(vec2(u*5.+z,birth*17.+3.*z));
    jet+=.084*exp(-1.54*u*u-abs(z)*1.73)*scatterNoise*scatterNoise;
   }
   if(p.y<4.09){
    float t=(sqrt(1.+19.62*max(0.,3.97-p.y))-1.)/9.81;
    float birth=clock-1.493-t;
    // Three sheets leave different lips at independent exit speeds.
    float pulse=fb(vec2(birth*7.,z*3.7));
    vec2 q=vec2(p.x+.21+2.51*t+1.04*t*t,z-.34-.82*t);
    q.x+=.53*t*(pulse-.5)+.154*sin(3.71*birth+z*4.);
    float grouping=fb(vec2(q.x*4.+z,birth*11.3+q.y*2.6));
    float lace=n(vec2(q.x*25.+grouping*6.,birth*87.+q.y*22.));
    float fan=1.7+1.5*t;
    float broad=exp(-dot(q,q)*fan);
    vec2 rear=q+vec2(.41*t+.18,.38);
    vec2 front=q-vec2(.94*t+.09,.51);
    float strips=exp(-dot(rear,rear)*4.3)+.87*exp(-dot(front,front)*3.2);
    foam+=smoothstep(-.27,.29,p.y)*(.07*broad+.12*strips)*(.26+1.5*grouping*lace)*flux(birth)*(1.-smoothstep(3.31,4.08,p.y));
   }
  }
  vec3 lit=vec3(.87,.839,.815);

  // Integrate separate rivulets. Each has its own depth, discharge,
  // initial velocity and breakup point. No continuous white core.
  float lightSum=0.;
  if(mid.y>3.15 && abs(mid.x)<2.9){
   for(int channel=0;channel<21;channel++){
    float k=float(channel),id=fract(k*.61803+.137);
    float z=.73*sin(k*2.4)-.13;
    float dist=(z-eye.z)/ray.z;
    if(dist>depth)continue;
    vec3 sampleP=eye+ray*dist;
    float v0=.33+1.35*id;
    float tau=(sqrt(v0*v0+19.62*max(0.,15.-sampleP.y))-v0)/9.81;
    for(int sub=0;sub<2;sub++){
    float birth=clock-tau+.019*((float(sub)+jitter)/2.-.5);
    float upstream=fb(vec2(1.62*birth,k*7.3));
    float wandering=fb(vec2(birth*3.6,k*3.+13.));
    float drain=fb(vec2(3.42*birth,k*2.77+3.));
    float wave=fb(vec2(birth*7.31,k*.28+1.));
    float flow=.12+.79*smoothstep(.21,.77,.67*drain+.33*wave);
    // In a cluster, some discharge detaches into a much looser tail.
    float fraction=smoothstep(.32,.71,fb(vec2(k*.19+7.1,birth*2.31)));
    float torn=smoothstep(.68,1.45,tau)*(.23+.72*fraction);
    // A notch at the lip splits off a narrow, less aerated side stream.
    float side=smoothstep(12.7,15.3,k);
    float lateral=(k-10.)*.027+.113*side-.038;
    float pull=sin(1.985*birth+id*3.1)*.031;
    lateral+=.033*sin(k*1.41+pull)+pull+.077*smoothstep(14.5,20.,k)*tau;
    float x=-.28+lateral*(.42+.81*tau)+tau*(.275*(upstream-.5)+.108*(wandering-.5))+.061*sin(2.49*birth+id*4.3)+.14*tau*tau*(id-.33);
    float width=(.017+.033*id+.025*flow)*(.78+.49*tau*tau);
    // Conservation of flux: as the stream breaks up, spread density
    // over a wider irregular trail rather than stretching the opaque part.
    float gust=fb(vec2(k*.47+tau*.9,birth*4.68));
    x+=side*tau*(.069+.092*sin(2.63*birth+1.12))-.031*tau*tau;
    float dx=sampleP.x-x-.41*torn*(id-.29)-.136*(gust-.5)*tau;
    float diffuse=smoothstep(.31,.78,fb(vec2(k*.33,birth*9.77+1.9)));
    width*=.82+.38*diffuse;
    float corrugation=fb(vec2(dx*19.+k*2.15,birth*55.+k));
    float r=(dx+.211*(corrugation-.5))/width;
    float grain=n(vec2(dx*53.+3.*corrugation,birth*192.+k*14.));
    float extinction=(.51-.15*smoothstep(16.,20.,k))*exp(-r*r*1.22)*(.149+.78*flow)*(.82+.49*id)/(.72+.39*tau*tau)*(.26+1.48*grain)*smoothstep(3.42,4.17,sampleP.y);
    float blown=(dx-.49*torn)/(.17+.39*tau);
    extinction=extinction*(1.-.81*torn)*(.86+.23*diffuse)+.064*torn*exp(-blown*blown*1.34)*grain*smoothstep(3.53,4.31,sampleP.y);
    jet+=extinction;
    lightSum+=extinction*(.63+.63*id+.27*upstream);
    }
   }
  }
  float backlight=.41+.76*smoothstep(3.87,9.3,mid.y);
  backlight*=.92+.19*fb(mid.xy*vec2(1.71,.71)+clock*.06);
  vec3 shade=lit*backlight*(.985+.097*mid.x)*(.83+.22*lightSum/max(.01,jet));
  src=mix(src,shade,1.-exp(-jet*.709));
  src=mix(src,lit*.73,1.-exp(-foam*.29));
  // Finer backlit spray is carried over the lip before it settles.
  float x=mid.x,y=mid.y;
  vec2 drifting=vec2(x-clock*1.19,y-.16*sin(clock*2.48-x*2.51));
  float swirl=fb(drifting*2.6+.47*fb(drifting*3.));
  float lip=y-4.17+.08*x-.61*(swirl-.5);
  float vapor=exp(-abs(lip)*2.93-abs(x-.38)*.97)*swirl;
  fog+=vapor*2.95*smoothstep(15.,19.5,depth);
  return mix(src,lit*(.47+.34*smoothstep(2.,4.3,mid.y)),1.-exp(-fog*.082));
 }`;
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
     p=vec3(-.25+.21*t*sin((clock-t)*2.8+position.z)+.66*position.x*t,15.-4.905*t*t,-.21+.78*position.z*t);
     p.x+=.085*sin(4.*t)+.092*sin(clock*5.-5.*t+position.x*13.);
     speed=vec2(.78*position.x,-9.81*t);
     size=.032+.084*params.z;
     fade=(.021+.204*pow(params.y,4.))*smoothstep(3.,4.26,p.y);
     ratio=.073+.067*params.z;
    #elif MODE==1
     float t=age*1.14;
     float vx=-1.64+cos(a)*(.89+2.61*params.z);
     if(params.z<.53)vx=-2.92+.73*position.x+.41*cos(4.3*(clock-t));
     float vy=params.z<.53?-1.31*params.y:2.37*params.y;
     p=vec3(-.14+.59*position.x+vx*t,3.83+.33*position.z+vy*t-4.905*t*t,.28+.21*position.z+sin(a)*t*1.89);
     speed=vec2(vx,vy-9.81*t);
     size=.012+.008*length(speed);ratio=.17;
     fade=.163*(1.-age*.77)*(.25+.91*params.z);
    #elif MODE==3
     float t=.36+age*1.23;
     float side=pow(params.x,1.87)*2.57;
     p=vec3(-.27+.49*position.x*t+side*t+.18*sin(clock*2.-t*2.+3.*side),15.-4.905*t*t,-.19+.8*position.z*t);
     speed=vec2(side,-9.81*t);
     size=.035+.079*params.z;ratio=.076+.103*params.z;
     fade=.251*(1.-smoothstep(.61,1.,params.x))*(.123+.91*params.y)*smoothstep(2.98,4.63,p.y)*(1.-age*.43);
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
 emitter(0,127000,2);emitter(1,69800,3);emitter(3,98200,5);
 const target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:2,depthTexture:new T.DepthTexture(w,h)});
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{...uniforms,image:{value:target.texture},depth:{value:target.depthTexture}},vertexShader:`
 varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:lib+volumeShader+`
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
  c+=vec3(.009,.026,.043)*exp(-pow(abs((p.x-.63)*7.8),2.))*smoothstep(.58,1.,p.y);
  // Cool reflected light from the shaded canopy.
  float wall=smoothstep(18.,23.,d);
  c*=mix(vec3(1.),vec3(.75,1.05,1.15),wall);
  c=scatter(c,p,d);
  c*=1.12-.66*dot(p-.5,p-.5);
  c=c/(.88+c*.46);
  gl_FragColor=vec4(pow(c,vec3(.48))+.021*(n(gl_FragCoord.xy+floor(clock*61.))-.5),1.);
 }`})));
 return {frame(t){
  clock.value=t;cloud.deposit(t);
  const u=t/12,s=u*u*(3-2*u);
  camera.position.set(-1.41+1.77*u,6.6-.68*s,18.7-1.38*u);
  camera.lookAt(-.51+.48*s,8.94-5.69*(.56*s+.44*u),0);
  renderer.setRenderTarget(target);renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(post,lens);return renderer.domElement;
 }};
}
