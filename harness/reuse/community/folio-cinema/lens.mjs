// All shaders operate in scene-linear radiance before a shared rolloff.
const library=`#version 300 es
precision highp float;
uniform vec2 size;
uniform vec4 control;
#define t control.x
#define mouse control.yz
#define k control.w
#define PI 3.141592654
out vec4 pixel;
mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),w=fract(p);w=w*w*(3.-2.*w);
 return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),mix(hash(i+vec2(0,1)),hash(i+1.),w.x),w.y);
}
float fb(vec2 p){
 float v=0.,a=.51;
 for(int i=0;i<6;i++){v+=a*noise(p);p=mat2(1.73,1.12,-1.12,1.73)*p+11.;a*=.51;}
 return v;
}
vec3 stars(vec2 uv,float scale){
 vec2 v=uv*scale,id=floor(v);
 float h=hash(id);
 vec2 f=fract(v)-.17-.66*vec2(hash(id+1.),hash(id+2.));
 float d=length(f),a=pow(h,40.);
 float blink=.74+.26*sin(6.*h+t*2.);
 return mix(vec3(.46,.72,1.),vec3(1.,.69,.41),hash(id+4.))*blink*a*(exp(-d*d*183.)*2.3+exp(-d*10.)*.35);
}
float sdBox(vec3 p,vec3 extent){vec3 d=abs(p)-extent;return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.);}
float sdRing(vec3 p,float r,float w){return length(vec2(length(p.xz)-r,p.y))-w;}
vec3 film(vec2 uv);
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*size)/size.y;
 vec3 c=max(film(uv),vec3(0.));
 c*=1.18/(1.+.79*dot(uv,uv));
 c=pow(1.-exp(-c),vec3(.505));
 pixel=vec4(c+(hash(gl_FragCoord.xy)-.5)*.025,1.);
}
`
export function lens(canvas,source){
 const gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('WebGL2 required')
 const program=gl.createProgram()
 function shader(type,source){
 const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh)
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
 gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
 shader(gl.FRAGMENT_SHADER,library+source);gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 const size=gl.getUniformLocation(program,'size'),control=gl.getUniformLocation(program,'control')
 let a=0,x=0,y=0,u=0,v=0,q=0,active=false
 return {draw(dt){
 const mix=1-Math.exp(-dt*3.5)
 a+=dt;q+=(Number(active)-q)*mix;x+=(u-x)*mix;y+=(v-y)*mix
 gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height)
 gl.uniform2f(size,canvas.width,canvas.height);gl.uniform4f(control,a,x,y,q);gl.drawArrays(gl.TRIANGLES,0,3)
 },walk(i,j=.5){u=i-.5;v=.5-j},action(){return active=!active},dispose(){gl.deleteProgram(program)},get state(){return {x,y,q,active}}}
}
export function screen(create,labels,width){
 const canvas=document.querySelector('canvas'),button=document.querySelector('button'),art=create(canvas)
 const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
 const limited=ext&&/swiftshader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
 function resize(){
 const ratio=Math.min(devicePixelRatio,(limited?width:1700)/Math.max(innerWidth,innerHeight))
 canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio)
 }
 addEventListener('resize',resize);resize()
 button.onclick=()=>button.textContent=labels[+art.action()]
 canvas.onpointermove=e=>art.walk(e.clientX/innerWidth,e.clientY/innerHeight)
 let last=0
 function loop(ms){art.draw(Math.min(.12,(ms-last)/1000));last=ms;requestAnimationFrame(loop)}
 requestAnimationFrame(loop)
}
