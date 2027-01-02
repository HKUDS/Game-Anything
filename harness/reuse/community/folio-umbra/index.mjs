// Stylized gravitational lens. Integrate a central force in ray space,
// evaluate the hot disk on each equatorial crossing, then sample the sky.
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 resolution;
uniform vec4 flight;
#define clock flight.x
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),w=fract(p);w=w*w*(3.-2.*w);
 return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),mix(hash(i+vec2(0,1)),hash(i+1.),w.x),w.y);
}
float clouds(vec2 p){
 float v=0.,k=.51;
 for(int i=0;i<6;i++){v+=k*noise(p);p=rot(.62)*p*2.11+11.;k*=.51;}
 return v;
}
vec3 heavens(vec3 d){
 d.xz*=rot(.41+flight.y);
 vec2 uv=vec2(atan(d.x,d.z),asin(d.y));
 float mist=clouds(uv*3.7);
 float m=exp(-abs(uv.y+.42*sin(uv.x*2.)+mist*.39-.31)*6.);
 float dust=clouds(uv*12.+mist*5.);
 vec3 gas=mix(vec3(.12,.23,.48),vec3(.78,.29,.16),smoothstep(.37,.76,mist));
 vec3 col=gas*(.05+.84*m)*pow(dust,3.)*2.;
 for(int i=0;i<3;i++){
 vec2 q=uv*(72.+float(i)*192.),id=floor(q);
 float a=hash(id+12.3);
 if(a>.949){
 vec2 f=fract(q)-.2-.6*vec2(hash(id+22.),hash(id));
 float k=exp(-dot(f,f)*(i==0?105.:20.))*pow(a,76.);
 col+=mix(vec3(.5,.74,1.),vec3(1.,.73,.34),hash(id+13.))*k*(i==0?2.:.57);
 }}
 return col;
}
vec4 accrete(vec3 p,vec3 d){
 float r=length(p.xz);
 float a=atan(p.x,p.z)+clock*.94/pow(r,.92)+r*.54;
 vec2 q=vec2(r*3.+sin(a)*.13,cos(a)*.64);
 float n=clouds(q+noise(q*2.)*.28);
 float fibres=noise(vec2(r*112.+4.*n,sin(a)*3.));
 float waves=sin(r*42.+n*8.)*.5+.5;
 float k=smoothstep(2.04,2.44,r)*(1.-smoothstep(5.2,10.5,r));
 float hot=pow(2.55/r,2.4)*(.14+2.5*n*n+.48*fibres+.23*waves);
 float beam=1.22+.88*dot(normalize(vec3(-p.z,0.,p.x)),d);
 vec3 c=mix(vec3(1.,.16,.025),vec3(1.,.78,.52),smoothstep(.02,1.64,hot));
 return vec4(c*hot*beam*beam*3.*k,k*(.56+.39*n));
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*resolution)/resolution.y;
 uv*=rot(-.145+.084*sin(clock*.21)+flight.y*.24);
 vec3 p=vec3(0.,0.,12.),d=normalize(vec3(uv,-1.09*flight.w));
 mat2 pitch=rot(.17+flight.z);p.yz*=pitch;d.yz*=pitch;
 vec3 c=vec3(0);
 float through=1.;
 for(int i=0;i<72;i++){
 float r=length(p);
 if(r<.91){through=0.;break;}
 if(r>16.)break;
 float dt=.105*r;
 vec3 last=p;
 d=normalize(d-.98*dt*p/(r*r*r));
 p+=d*dt;
 if(last.y*p.y<0.){
 vec3 q=mix(last,p,last.y/(last.y-p.y));
 if(length(q)>2.04&&length(q)<10.5){
 vec4 glow=accrete(q,d);
 c+=through*glow.rgb;through*=1.-glow.a;
 }}
 float haze=exp(-abs(p.y)*4.-.59*abs(r-3.))*smoothstep(1.8,2.5,r);
 c+=vec3(.28,.092,.024)*haze*dt*through;
 }
 if(through>0.)c+=heavens(d)*through;
 float edge=length(uv)/flight.w;
 c+=vec3(.75,.42,.24)*exp(-abs(edge-.23)*102.)*.23;
 c*=1.12/(1.+dot(uv,uv)*1.2);
 c=pow(1.-exp(-c),vec3(.51));
 pixel=vec4(c+(hash(gl_FragCoord.xy)-.5)*.028,1.);
}`
export function create(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('WebGL2 required')
 const program=gl.createProgram()
 function shader(type,source){
 const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh)
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
 gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
 shader(gl.FRAGMENT_SHADER,fragment);gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 const res=gl.getUniformLocation(program,'resolution'),flight=gl.getUniformLocation(program,'flight')
 let x=0,y=0,t=0,close=false,z=1
 return {draw(dt){
 t+=dt;z+=((close?1.57:1)-z)*(1-Math.exp(-dt*2))
 gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height)
 gl.uniform2f(res,canvas.width,canvas.height);gl.uniform4f(flight,t,x,y,z);gl.drawArrays(gl.TRIANGLES,0,3)
 },walk(u,v=.5){x=(u-.5)*2.7;y=(v-.5)*1.84},action(){return close=!close},dispose(){gl.deleteProgram(program)},get state(){return {x,y,z,close}}}
}
