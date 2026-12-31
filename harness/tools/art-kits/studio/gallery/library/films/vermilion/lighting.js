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
 uniform sampler2D skyD,sunD;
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
   albedo=mix(vec3(.011,.045,.029),albedo,smoothstep(.275,.51,patina));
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
  float nl=max(0.,dot(N,sun));
  vec3 ambient=mix(vec3(.37,.25,.17),vec3(.49,.65,.90),N.y*.5+.5);
  vec3 env=ambient*(.49+.41*hemi)*(.47+.53*ao);
  vec3 direct=vec3(1.,.695,.374)*4.24*nl*vis;
  if(plant){
    direct=vec3(1.,.66,.24)*vis*(.98+2.36*abs(dot(N,sun)));
    env+=vec3(.21,.088,.025);
    shade*=.61+.71*dust;
  }
  vec3 col=albedo*shade*(env+direct);
  if(k==7){
   float lamp=exp(-1.6*pow(abs(p.y-1.97),2.))*pow(.5+.5*cos((p.x+1.84)*2.53),3.);
   float window=(.06+.09*m+.35*fb(p.xy*vec2(1.47,.73))+.55*lamp)*(.47+.51*smoothstep(.0,.22,min(p.y-1.27,3.49-p.y)));
   window*=.65+.46*smoothstep(.32,.62,fb(p.xy*vec2(3.43,1.62)+.032*sin(time*.94)));
   window+=pow(abs(dot(V,N)),4.)*.04;
   float lantern=.165+2.25*pow(max(.0,dot(N,V)),2.);
   col=albedo*(.81+.32*dust)*(albedo.g<.34?lantern:window);
  }
  if(k==4||k==8||k==3||k==2){
    float d=dot(reflect(-V,N),sun);
    float fres=pow(1.-clamp(dot(V,N),0.,1.),4.);
    float lit=vis*pow(max(0.,d),k==4?32.:15.);
    if(k==4){
     vec3 r=reflect(-V,N);
     float sheen=smoothstep(-.18,.39,r.y+.31*(m-.5));
     col*=.216;
     col+=albedo*(.029+2.7*pow(max(0.,dot(r,normalize(vec3(-.48,.65,.62)))),13.)+1.4*fres+.42*sheen)*dust;
     col+=vec3(1.,.77,.39)*pow(max(0.,dot(r,normalize(vec3(-.46,.84,.11)))),42.)*2.;
    }else{
     col+=(.02+.11*fres)*hemi*vec3(.86,.91,1.);
     col+=lit*vec3(1.,.76,.47)*.18;
    }
  }
  float dist=length(p-cameraPosition);
  float mist=1.-exp(-.00067*dist*dist);
  col=mix(col,vec3(.55,.53,.46),mist);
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
  float blur=clamp(abs(1./max(.18,z)-1./focus)*aperture-.4,0.,22.);
  vec3 col=texture2D(pic,uv).rgb,glow=vec3(0.);
  float phase=hash(uv)*6.28;
  for(int i=0;i<24;i++){
   float t=float(i)*2.4+phase,f=(float(i)+.5)/24.;
   vec2 dir=vec2(cos(t),sin(t))*pixel;
   col+=texture2D(pic,uv+blur*dir*sqrt(f)).rgb;
   glow+=max(texture2D(pic,uv+dir*f*f*40.).rgb-.87,0.);
  }
  col=col/25.+glow*.006;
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
  col+=vec3(1.,.71,.38)*rays*.00027*min(z,16.);
  col*=.89-.67*dot(uv-.5,uv-.5);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  col=mix(vec3(dot(col,vec3(.27,.64,.09))),col,.89);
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
 scene.overrideMaterial=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:vert,fragmentShader:frag,uniforms:{time,sunVP,sunD,skyD:val(skylight.depthTexture),skyVP:val(transforms),axis:val(axes),sun:val(sun)}});
 const buffer=new T.WebGLRenderTarget(w,h,{samples:4,type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h)});
 const postScene=new T.Scene(),quad=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const params={pic:val(buffer.texture),depth:val(buffer.depthTexture),pixel:val(new T.Vector2(1/w,1/h)),sunVP,sunD,eye:val(camera.position),inverseVP:val(new T.Matrix4()),focus:val(3),time,aperture:val(20)};
 postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:post,uniforms:params})));
 return {frame(t,index,u){
  time.value=t;
  const s=u*u*(3-2*u),a=u*.61+s*.39;
  const shots=[
   [[-.26,1.63,8.21],[-.69,1.46,7.64],[-1.33,1.42,6.93],[-1.1,1.38,6.93],29,31,28],
   [[-.82,1.29,8.91],[-.46,1.57,2.17],[-.59,1.58,.38],[-.37,1.49,-2.88],41,51,19],
   [[-.68,.53,1.08],[.76,1.44,-3.29],[-.37,1.01,-2.3],[-1.52,2.76,-6.26],45,41,24]
  ];
  const [p,q,x,y,f,g,ap]=shots[index];
  const target=V(...x).lerp(V(...y),s);
  camera.position.set(...p).lerp(V(...q),a);
  camera.lookAt(target);camera.fov=f+(g-f)*s;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  params.focus.value=camera.position.distanceTo(target);params.aperture.value=ap*w/1920;
  if(index===2){
   const rack=T.MathUtils.smoothstep(u,.42,.96);
   params.focus.value=T.MathUtils.lerp(params.focus.value,camera.position.distanceTo(V(-1.84,3.08,-6.08))-.08,rack);
   params.aperture.value+=rack*41*w/1920;
  }
  params.inverseVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  renderer.setRenderTarget(buffer);renderer.setClearColor(0xffefce,1);renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(postScene,quad);
  return renderer.domElement;
 }};
}
