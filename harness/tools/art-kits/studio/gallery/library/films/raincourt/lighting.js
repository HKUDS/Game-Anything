import {rain} from './rain.js';
import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const vert=`
 attribute vec4 pigment;uniform float time;
 varying vec3 p,n; varying vec4 paint;
 void main(){
  paint=pigment;
  vec4 a=instanceMatrix*vec4(position,1.);
  int kind=int(paint.w);
  if(kind==12){
    float v=paint.w*81.;
    float f=fract((time*(.61+.21*sin(v))+instanceMatrix[3].y)/5.3);
    float t=time*3.21+v;
    vec3 b=position*.059;
    b.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*b.yz;
    b.xy=mat2(sin(t*.64),cos(t*.64),-cos(t*.64),sin(t*.64))*b.xy;
    a.xyz=instanceMatrix[3].xyz+vec3(.41*sin(t*.41)+.63*f,0.,.35*cos(t*.38));
    a.y=5.3*(1.-f);
    a.xyz+=b*smoothstep(.0,.053,1.-f);
  }
  if(kind==6||kind==11){
    float f=sin(a.x*2.31+a.y*1.24+time*1.77)+.43*sin(a.z*4.51+time*3.2);
    a.xz+=vec2(.021,.009)*f;
    a.y+=.012*f*sin(time*1.47+paint.w*20.);
  }
  p=a.xyz;
  mat3 m=mat3(instanceMatrix);
  n=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
  gl_Position=projectionMatrix*viewMatrix*a;
 }`;
const noise=`
 float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float ns(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(hash(i),hash(i+vec2(1,0)),q.x),mix(hash(i+vec2(0,1)),hash(i+1.),q.x),q.y);}
 float fb(vec2 p){return ns(p)*.43+ns(p*2.12)*.25+ns(p*4.7)*.17+ns(p*10.1)*.09+ns(p*23.6)*.06;}
`;
const frag=noise+`
 uniform sampler2D skyD,sunD,mirrorTex;
 uniform mat4 mirrorVP;
 uniform bool mirrorPass;
 uniform mat4 skyVP[16],sunVP;
 uniform vec3 axis[16],sun;
 uniform float time;
 varying vec3 p,n;varying vec4 paint;
 float shadow(vec3 world){
  vec3 q=(sunVP*vec4(world,1.)).xyz*.5+.5;
  if(min(q.x,q.y)<.002||max(q.x,q.y)>.998)return .8;
  float s=0.;
  for(int i=0;i<16;i++){
   float t=float(i)*2.4;
   vec2 off=vec2(sin(t),cos(t))*sqrt(float(i))*.00035;
   s+=smoothstep(-.00013,.00006,texture2D(sunD,q.xy+off).x-q.z+.00013);
  }
  return s/16.;
 }
 void main(){
  int k=int(paint.w);
  vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-p),albedo=paint.rgb;
  bool plant=k==6||k==11||k==10||k==12;
  vec2 uv=abs(N.y)>.63?p.xz:(abs(N.z)>.66?p.xy:p.zy);
  uv+=fract(paint.w)*8.;
  float grain=ns(uv*510.);
  float m=fb(uv*8.),dust=ns(uv*126.)*.48+ns(uv*51.)*.33+grain*.19;
  float slow=fb(uv*1.7);
  float shade=1.;
  if(k==2&&abs(p.z)<.56)shade*=.76+.38*slow;
  if(k==1){
    float stain=fb(p.xy*vec2(5.,.86));
    shade=(.71+.51*m)*(.65+.62*dust);
    shade*=1.-.67*smoothstep(.39,.72,stain)*smoothstep(.74,1.,abs(p.y-1.94)*.58);
    shade*=.8+.26*smoothstep(.51,.96,p.y);
    float moss=smoothstep(.51,.74,stain*.74+dust*.26)*smoothstep(.38,1.,abs(p.y-1.9)*.6);
    albedo=mix(albedo,vec3(.12,.127,.064),moss);
  }
  if(k==3){
   float grainW=fb(uv*vec2(56.,2.7)+.59*ns(uv*6.));
   shade=(.23+1.36*grainW)*(.51+.94*dust);
   albedo=mix(vec3(.039,.015,.004),albedo,smoothstep(.26,.37,grainW*.7+dust*.3));
  }
  if(k==2||k==5||k==8||k==9){
    shade=(.23+1.47*m)*(.32+1.25*dust)*(.44+slow);
    float moss=smoothstep(.54,.71,slow*.52+dust*.29+m*.19);
    if(k==9||k==5||k==2)albedo=mix(albedo,vec3(.068,.092,.016),moss*smoothstep(-.11,.64,N.y));
    if(k==9)shade*=.47+.93*fb(uv*vec2(28.,4.));
    if(k==8)shade*=.61+.49*slow;
  }
  if(k==4){
   float patina=m*.45+.55*dust;
   albedo=mix(vec3(.013,.039,.032),albedo,smoothstep(.275,.51,patina));
   shade=.45+patina;
  }
  vec3 p0=p+N*.048;
  float sky=0.,nearby=0.,total=.0;
  for(int i=0;i<16;i++){
   vec3 a=axis[i];float weight=pow(max(.0,dot(a,N)),1.6);
   if(plant)weight=.45;
   vec3 q=(skyVP[i]*vec4(p0,1.)).xyz*.5+.5;
   vec2 at=(clamp(q.xy,.001,.999)+vec2(i%4,i/4))*.25;
   float range=(q.z-texture2D(skyD,at).x)*46.;
   total+=weight;
   sky+=weight*(1.-smoothstep(.02,.135,range));
   nearby+=weight*(1.-smoothstep(.02,.135,range)*(1.-smoothstep(.07,1.36,range)));
  }
  float ao=nearby/(total+.001);
  float hemi=sky/(total+.001);
  float vis=shadow(p+N*.008);
  vis*=.916+.084*sin(1.18*time+2.*p.x+1.31*p.y);
  if(p.z>6.8)vis*=.14+.91*smoothstep(.33,.58,fb(p.xy*3.+vec2(.041*sin(1.5*time),.021*cos(1.1*time))));
  // Overcast skylight, specular from damp surfaces and short-range lantern bounce.
  if(k==1||k==3){
    float skyFacing=smoothstep(-.71,.81,N.y);
    hemi=mix(hemi,.27+.46*skyFacing,k==1?.96:.83);
    ao=mix(ao,.84,k==1?.86:.71);
   }
   float visibility=clamp(.16+.86*hemi,.03,1.);
  vec3 skyColor=vec3(.57,.72,.86);
  vec3 env=mix(vec3(.37,.295,.231),skyColor,smoothstep(-.93,.67,N.y));
  env*=mix(.17,1.21,visibility)*(.24+.76*ao*ao);
  env+=vec3(.11,.133,.15)*vis*max(0.,dot(N,sun));
  vec3 lanternBounce=vec3(0.);
  float glare=0.;
  for(int i=0;i<4;i++){
   vec3 lamp=i==0?vec3(-2.64,2.81,.465):i==1?vec3(1.89,2.84,.455):vec3(-.6+(float(i)-2.5)*3.71,2.81,-6.08);
   vec3 q=lamp-p;
   float r2=dot(q,q);
   float gain=1./(.083+r2);
   lanternBounce+=vec3(1.,.316,.077)*gain*(max(.0,dot(N,normalize(q)))+.062)*.54;
   glare+=pow(max(.0,dot(reflect(-V,N),normalize(q))),29.)*gain;
  }
  vec3 lit=env+lanternBounce;
  if(plant){
   float transmission=.14+.5*hemi+.36*abs(N.y);
   lit+=vec3(.29,.245,.152)*transmission;
   shade*=.61+.71*dust;
  }
  float nv=clamp(dot(N,V),0.,1.);
  float fres=pow(1.-nv,4.);
  vec3 col=albedo*shade*lit;
  if(k==1){
   float age=fb(p.xy*vec2(3.2,1.1)+.43*ns(p.xy*17.));
   float spores=fb(p.xy*vec2(66.,5.));
   float runoff=smoothstep(.46,.68,spores*.42+age*.58)*smoothstep(.53,.98,abs(p.y-1.93)*.56);
   col*=.95-.67*runoff;
   col*=.61+.42*smoothstep(.6,1.16,p.y+.28*(spores-.5));
   float ring=length(p.xy-vec2(-.35,1.53));
   col*=.55+.46*smoothstep(1.84,2.14,ring);
  }
  if(k==7){
   float paper=fb(p.xy*5.+vec2(time*.012,0.));
   float lamp=exp(-1.67*pow(abs(p.y-2.16),2.))*pow(.5+.5*cos((p.x+1.84)*2.53),3.);
   float window=(.031+.072*m+.41*lamp+.16*paper)*(.47+.51*smoothstep(.0,.22,min(p.y-1.27,3.49-p.y)));
   vec3 refl=reflect(-V,N);
   float canopy=fb(refl.xy*vec2(7.,13.)+p.xy*.14);
   vec3 glass=vec3(.061,.084,.094)*smoothstep(.4,.64,canopy)*(.85+fres);
   float warm=pow(max(.0,dot(N,V)),1.87);
   float core=exp(-27.*pow(abs(p.y-(p.z>0.?(p.x<0.?2.81:2.84):2.81)),2.));
   if(p.z< -9.){
    float outside=fb(vec2(p.x*2.21+.018*sin(time),p.y*2.79)+.86*fb(p.xy*5.5));
    float transmission=mix(.31,1.24,smoothstep(.35,.76,outside));
    float halo=exp(-.87*dot(p.xy-vec2(-1.21,1.78),p.xy-vec2(-1.21,1.78)));
    col=vec3(1.,.51,.21)*(.13+.24*m+.59*halo)*transmission;
   }
   else if(p.z> -6.58)col=vec3(1.,.263,.045)*(.072+.68*warm+2.31*core*warm)*(.61+.72*dust)*(.8+.38*paper);
   else col=albedo*window+glass;
  }
  if(k==4||k==13){
   // Curved brass reflects a high band of sky between the eaves and trees.
   vec3 r=reflect(-V,N);
   float h=fb(r.xy*11.+r.z*4.);
   float polish=smoothstep(.28,.72,dust*.33+m*.42+slow*.25);
   float band=smoothstep(-.03,.27,r.y-.122*h)*(1.-smoothstep(.71,.84,r.y));
   float skylight=(.08+.87*band+.15*smoothstep(.11,.24,r.y))*(.15+smoothstep(.36,.6,h));
   float window=pow(max(0.,dot(r,normalize(vec3(-.49,.55,.66)))),27.);
   col=albedo*(.17+.64*polish)*(skylight*1.39+.26+1.43*window)+vec3(.022,.025,.027)*fres;
   col+=vec3(1.,.77,.46)*pow(max(0.,dot(r,normalize(vec3(-.25,.56,.44)))),105.)*1.63;
   if(k==13)col=paint.rgb*.33+vec3(.75,.84,.87)*(.07*band+pow(max(0.,dot(r,normalize(vec3(-.44,.79,.21)))),37.)*1.91);
  }else if(k!=7){
   float rough=fb(uv*23.);
   float spec=pow(max(.0,dot(reflect(-V,N),normalize(vec3(-.3,.85,.55)))),14.);
   col+=skyColor*hemi*(.004+.08*fres+.024*spec)*(.46+rough);
   col+=vec3(.29,.077,.01)*glare*dust;
  }
  if(k==3&&p.z>6.79){
   float pores=fb(uv*vec2(286.,8.)+1.6*m);
   float wear=fb(p.xy*vec2(23.,4.)+pores*.26);
   col*=.66+.71*pores;
   col+=vec3(.008,.009,.009)*smoothstep(.25,.58,wear);
   col*=.28+.63*smoothstep(.163,.221,length(p.xy-vec2(p.x<0.?-1.258:1.178,1.44)));
  }
  if(k==9){
   col*=.51+.47*slow;
   col+=vec3(.011,.018,.006)*smoothstep(.51,.67,.4*dust+.6*m)*max(.0,N.y);
  }
  if(k==8){
   if(mirrorPass)discard;
   vec2 base=p.xz;
   vec2 shift=vec2(fb(uv*12.),fb(uv*10.+5.))-.5;
   float pool=smoothstep(.29,.57,fb(base*2.4)+.24*(m-.5));
   vec2 slope=shift*(.009+.023*(1.-pool));
   slope+=vec2(dust-.5,grain-.5)*(.002+.012*(1.-pool));
   // Three overlapping families of expanding capillary waves.
   for(int j=0;j<3;j++){
    vec2 q=base*(2.1+float(j)*.71)+float(j)*34.65;
    vec2 cell=floor(q);
    float f=fract(time*1.41+hash(cell+4.));
    vec2 a=fract(q)-(.19+.62*vec2(hash(cell),hash(cell+7.)));
    float d=length(a)-f*.46;
    slope+=.029*a/(length(a)+.0001)*sin(142.*d)*exp(-260.*d*d)*(1.-f);
   }
   vec4 proj=mirrorVP*vec4(p.x,.014,p.z,1.);
   vec2 coord=proj.xy/proj.w*.5+.5;
   coord+=slope*vec2(.58,1.17);
   vec3 bounce=texture2D(mirrorTex,coord).rgb;
   for(int j=0;j<6;j++){
    float angle=float(j)*2.4+grain;
    vec2 off=vec2(cos(angle),sin(angle)*2.)*.0023*(2.-pool);
    bounce+=texture2D(mirrorTex,coord+off).rgb;
   }
   bounce/=7.;
   float gloss=(.13+.68*pool+.17*slow)*(.32+.68*pow(1.-max(V.y,0.),2.));
   col=mix(col*(.31+.27*(1.-pool)),bounce,gloss);
  }
  float dist=length(p-cameraPosition);
  float mist=1.-exp(-.00066*dist*dist);
  col=mix(col,vec3(.29,.346,.39),mist);
  if(mirrorPass&&p.y<.022)discard;
  gl_FragColor=vec4(col,1.);
 }`;
const post=noise+`
 uniform sampler2D pic,depth,sunD;uniform vec2 pixel;
 uniform mat4 inverseVP,sunVP;uniform vec3 eye;
 uniform float focus,time,aperture;
 varying vec2 uv0;
 void main(){
  vec2 uv=uv0;
  float d=texture2D(depth,uv).x;
  vec4 pos=inverseVP*vec4(uv*2.-1.,d*2.-1.,1.);
  vec3 delta=pos.xyz/pos.w-eye;
  float z=.04*65./(65.-d*(65.-.04));
  float blur=clamp(abs(1./max(.18,z)-1./focus)*aperture-.4,0.,32.);
  vec3 col=texture2D(pic,uv).rgb,glow=vec3(0.);
  float phase=hash(uv)*6.28;
  for(int i=0;i<24;i++){
   float t=float(i)*2.4+phase,f=(float(i)+.5)/24.;
   vec2 dir=vec2(cos(t),sin(t))*pixel;
   col+=texture2D(pic,uv+blur*dir*sqrt(f)).rgb;
   glow+=max(texture2D(pic,uv+dir*f*f*40.).rgb-.87,0.);
  }
  col=col/25.+glow*.013;
  float contact=0.;
  for(int i=0;i<32;i++){
   float t=float(i)*2.4+phase;
   float r=(float(i)+1.)/32.;
   vec2 dir=vec2(cos(t),sin(t))*pixel;
   float other=texture2D(depth,uv+dir*(3.+43.*r*r)).x;
   float oz=.04*65./(65.-other*(65.-.04));
   float slope=(z-oz)/z;
   contact+=smoothstep(.001,.009,slope)*(1.-smoothstep(.018,.119,slope));
  }
  col*=exp(-.035*contact);
  float rays=0.;
  for(int i=0;i<24;i++){
   vec3 a=eye+delta*((float(i)+phase/6.28)/24.);
   vec3 q=(sunVP*vec4(a,1.)).xyz*.5+.5;
   rays+=step(q.z,texture2D(sunD,q.xy).x);
  }
  col+=vec3(.76,.84,.93)*rays*.000049*min(z,16.);
  col*=1.14-.73*dot(uv-.5,uv-.5);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.27,.64,.09))),col,.91);
  col+=vec3(.001,.003,.005);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(time*7.31))-.5)*.011;
 }`;
export function lighting(scene,w,h,preview){
 const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:false});
 renderer.setSize(w,h,false);
 const V=(...p)=>new T.Vector3(...p),val=value=>({value});
 const camera=new T.PerspectiveCamera(44,w/h,.04,65);
 const sun=V(-.77,1.,.69).normalize();
 const axes=[],transforms=[],time=val(0);
 const drizzle=rain(time);
 const res=preview?2048:4096;
 const depthTarget=()=>new T.WebGLRenderTarget(res,res,{depthTexture:new T.DepthTexture(res,res)});
 const skylight=depthTarget(),solar=depthTarget();
 const depthMat=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
 scene.overrideMaterial=depthMat;
 renderer.autoClear=false;
 function capture(target,a,size,i){
  const c=new T.OrthographicCamera(-size,size,size,-size,.1,46.1);
  c.position.copy(a).multiplyScalar(23).add(V(0,2,0));c.lookAt(0,2,0);c.updateMatrixWorld();
  renderer.setRenderTarget(target);
  if(!i)renderer.clear();
  if(i!==undefined)renderer.setViewport((i%4)*res/4,Math.floor(i/4)*res/4,res/4,res/4);
  renderer.render(scene,c);
  return new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
 }
 const sunVP=val(capture(solar,sun,11));
 for(let i=0;i<16;i++){
  const y=(i+.5)/16,r=Math.sqrt(1-y*y),a=V(r*Math.cos(i*2.4),y,r*Math.sin(i*2.4));
  axes.push(a);transforms.push(capture(skylight,a,12,i));
 }
 renderer.setViewport(0,0,w,h);renderer.autoClear=true;
 const sunD=val(solar.depthTexture);
 const mirrorTarget=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType});
 const mirrorCam=camera.clone(),mirrorVP=val(new T.Matrix4()),mirrorPass=val(false),mirrorTex=val(null);
 scene.overrideMaterial=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:vert,fragmentShader:frag,uniforms:{mirrorPass,mirrorTex,mirrorVP,time,sunVP,sunD,skyD:val(skylight.depthTexture),skyVP:val(transforms),axis:val(axes),sun:val(sun)}});
 const shader=scene.overrideMaterial;
 scene.overrideMaterial=null;
 for(const m of scene.children)m.material=shader;
 scene.add(drizzle);
 const buffer=new T.WebGLRenderTarget(w,h,{samples:4,type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h)});
 const postScene=new T.Scene(),quad=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const params={pic:val(buffer.texture),depth:val(buffer.depthTexture),pixel:val(new T.Vector2(1/w,1/h)),sunVP,sunD,eye:val(camera.position),inverseVP:val(new T.Matrix4()),focus:val(3),time,aperture:val(20)};
 postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:post,uniforms:params})));
 const taps=preview?1:3;
 const accum=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false});
 const pm=postScene.children[0].material;
 pm.transparent=true;pm.blending=T.AdditiveBlending;pm.depthTest=false;pm.depthWrite=false;
 const output=new T.Scene();
 output.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{sum:val(accum.texture),weight:val(1/taps)},
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 st;uniform sampler2D sum;uniform float weight;
   void main(){
    vec3 col=texture2D(sum,st).rgb*weight;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`
 })));
 return {frame(t0,index,u0){
  for(let i=0;i<taps;i++){
  const shutter=(i-(taps-1)*.5)*.007;
  const t=t0+shutter,u=u0+shutter/[4,6,8,6][index];
  time.value=t;
  const s=u*u*(3-2*u),a=u*.61+s*.39;
  const shots=[
   [[-.58,1.59,7.92],[-1.29,1.425,7.88],[-1.134,1.395,6.972],[-1.28,1.391,6.966],29,30,42],
   [[-.68,.221,6.11],[-.05,.58,3.72],[-.58,.016,4.75],[-.38,.24,.33],32,36,31],
   [[.68,1.253,8.58],[-.59,1.37,3.62],[-.56,1.56,.27],[-.38,1.73,-.27],39,47,31],
   [[-1.62,1.47,3.37],[-.42,1.67,1.36],[-2.21,2.59,.48],[-.54,1.77,-8.46],29,23,73]
  ];
  const [p,q,x,y,f,g,ap]=shots[index];
  const target=V(...x).lerp(V(...y),s);
  camera.position.set(...p).lerp(V(...q),a);
  camera.position.x+=.004*Math.sin(t*1.93)+.001*Math.sin(t*4.83);
  camera.position.y+=.003*Math.cos(t*1.76);
  camera.lookAt(target);
  if(!preview)camera.setViewOffset(w,h,[-.32,.02,.33][i],[.23,-.33,.08][i],w,h);
  camera.fov=f+(g-f)*s;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  params.focus.value=camera.position.distanceTo(target);params.aperture.value=ap*w/1920;
  if(index===3){
   const rack=T.MathUtils.smoothstep(u,.21,.82);
   params.focus.value=T.MathUtils.lerp(params.focus.value,camera.position.distanceTo(V(-.58,2.17,-6.21))-.08,rack);
   params.aperture.value+=rack*20*w/1920;
  }
  params.inverseVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  renderer.setClearColor(0xb5c2cb,1);
  if(index!==0){
   drizzle.visible=false;mirrorCam.copy(camera);mirrorCam.position.y=.028-camera.position.y;
   mirrorCam.up.set(0,-1,0);mirrorCam.lookAt(target.x,.028-target.y,target.z);
   mirrorCam.updateMatrixWorld();
   mirrorVP.value.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse);
   mirrorTex.value=null;mirrorPass.value=true;
   renderer.setRenderTarget(mirrorTarget);renderer.render(scene,mirrorCam);
   mirrorTex.value=mirrorTarget.texture;mirrorPass.value=false;
  }
  drizzle.visible=true;renderer.setRenderTarget(buffer);renderer.render(scene,camera);

  renderer.setClearColor(0,0);renderer.setRenderTarget(accum);
  renderer.autoClear=i===0;
  renderer.render(postScene,quad);
  renderer.autoClear=true;
  }
  renderer.setRenderTarget(null);renderer.render(output,quad);
  return renderer.domElement;
 }};
}
