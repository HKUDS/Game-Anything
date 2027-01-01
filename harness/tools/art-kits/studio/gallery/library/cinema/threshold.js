import {tea} from "./tea.js";
import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
export function threshold(scene){
 const {sin,cos,PI}=Math;
 const clock={value:0};
 const wood=new T.MeshStandardMaterial({roughness:.58});
 const bronze=new T.MeshStandardMaterial({roughness:.41,metalness:.46});
 const base=new T.MeshStandardMaterial({color:0x33221b});
 for(const m of [wood,bronze]){
  const metal=m===bronze;
  m.customProgramCacheKey=()=>metal?'brass':'lacquer';
  m.onBeforeCompile=p=>{
   p.uniforms.clock=clock;
   p.vertexShader='varying vec3 localP,worldP;\n'+p.vertexShader.replace('#include <project_vertex>',`
     localP=position;
     worldP=(modelMatrix*vec4(position,1.)).xyz;
     #include <project_vertex>`);
   p.fragmentShader=`varying vec3 worldP,localP;uniform float clock;
    float h2(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float ns(vec2 p){vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(q),h2(q+vec2(1,0)),f.x),mix(h2(q+vec2(0,1)),h2(q+1.),f.x),f.y);}
    float oct(vec2 p){return ns(p)*.45+ns(p*2.27)*.26+ns(p*5.34)*.17+ns(p*11.2)*.08+ns(p*24.)*.04;}
    `+p.fragmentShader.replace('#include <color_fragment>',`
    vec2 q=localP.xy+localP.z*.29;
    float d=oct(q*vec2(90.,4.)+ns(q*8.)*.53);
    float pitting=oct(q*87.)*.65+.35*ns(q*556.);
    float patina=oct(q*26.)*.57+pitting*.43;
    ${metal?`diffuseColor.rgb=mix(vec3(.032,.014,.007),vec3(.64,.302,.065),smoothstep(.35,.67,patina));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.097,.074),1.-smoothstep(.29,.39,patina));`:`
    diffuseColor.rgb=mix(vec3(.083,.004,.001),vec3(.44,.031,.009),d)*(.41+pitting);
    diffuseColor.rgb=mix(vec3(.06,.023,.009),diffuseColor.rgb,smoothstep(.29,.33,d));`}`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.94*(.5-pitting),.29,.8);`)
   .replace('#include <opaque_fragment>',`
     vec2 pos=worldP.xy+vec2(sin(clock*1.9+worldP.y*5.),cos(clock*1.38))*.021;
     float s=oct(pos*vec2(4.,6.)+3.);
     outgoingLight*=.27+.85*smoothstep(.36,.54,s);
     ${metal?`outgoingLight+=diffuseColor.rgb*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*.78;`:''}
     #include <opaque_fragment>`);
  };
 }
 const root=new T.Group();scene.add(root);
 const doors=[];
 function piece(group,g,m,x,y,z){
   const a=new T.Mesh(g,m);a.position.set(x,y,z);group.add(a);return a
 }
 const sphere=new T.SphereGeometry(1,32,18);
 const cube=(g,x,y,z,w,h,d,m)=>piece(g,new T.BoxGeometry(w,h,d),m,x,y,z);
 for(const sign of [-1,1]){
  const hinge=new T.Group();root.add(hinge);
  hinge.position.set(sign*1.26,2.32,12.6);doors.push(hinge);
  const x=sign*(.238-1.26);
  const orb=(x,y,z,w,h,d,m=bronze)=>{
   const a=piece(hinge,sphere,m,x,y,z);a.scale.set(w,h,d);return a;
  };
  const hoop=(r,t,z,m=bronze,y=0)=>piece(hinge,new T.TorusGeometry(r,t,18,96),m,x,y,z);
  cube(hinge,-sign*.628,0,-.088,1.247,5,.104,base);
  for(let j=0;j<6;j++)cube(hinge,-sign*(j+.5)*.209,0,-.03,.207,5,.06,wood);
  cube(hinge,-sign*1.22,0,.007,.057,5,.03,wood);
  for(let j=0;j<3;j++)for(let k=-4;k<=4;k++){
   if(!j&&!k)continue;
   const px=x+sign*j*.404,py=k*.46;
   orb(px,py,0,.051,.051,.018,base);
   orb(px,py,.008,.045,.045,.032);
  }
  orb(x,0,0,.154,.154,.023,base);
  for(const [r,t,z] of [[.15,.004,.012],[.127,.005,.018],[.109,.003,.025],[.072,.005,.035],[.053,.005,.042]])hoop(r,t,z);
  for(const [count,r,l,w,z] of [[24,.136,.019,.011,.011],[16,.09,.036,.016,.023],[12,.046,.023,.012,.033],[48,.118,.005,.005,.016]]){
   for(let k=0;k<count;k++){
    const a=2*PI*k/count;
    orb(x+r*sin(a),r*cos(a),z,w,l,Math.min(w*1.3,.015)).rotation.z=-a;
   }
  }
  orb(x,0,.049,.042,.042,.052);
  const ring=hoop(.108,.014,.095,bronze,-.094);
  ring.rotation.x=-.22;
  hinge.userData.ring=ring;
  orb(x,0,.103,.024,.024,.01);
 }
 const fill=new T.DirectionalLight(0xffddaf,1.18);fill.position.set(3,4,15);scene.add(fill);
 // Steam rises from the cups in world space, drifting across the dark lattice.
 const service=tea(scene);const wisps=[];
 for(const [j,x] of [-2.27,-1.77,-1.61,-2.06].entries()){
  const shader=new T.ShaderMaterial({
   uniforms:{clock,phase:{value:j*3.1}},side:T.DoubleSide,transparent:true,depthWrite:false,
   vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 st;uniform float clock,phase;
   void main(){
    float v=st.y,t=clock*1.64+phase;
    float x=st.x-.5-v*(.24*sin(v*7.-t)+.14*cos(17.*v-t*.81))-.039*sin(v*26.-t*2.);
    float density=exp(-x*x/(.002+.023*v))*(.075+.04*sin(v*33.-t*3.))*smoothstep(0.,.09,v)*(1.-v);
    gl_FragColor=vec4(.94,.95,1.,density);
   }`
  });
  wisps.push(piece(scene,new T.PlaneGeometry(.35,.45),shader,x,j===3?1.978:1.817,j===3?-.26:-.09));
 }
 const bead=new T.MeshPhongMaterial({color:0xffd8dd,specular:0xffffff,shininess:90,transparent:true,opacity:.61});
 for(let j=0;j<23;j++){
  const a=j*2.39996,l=j/30,u=.52+.35*sin(j*13);
  const r=.035+.064*l+(.045+.127*l)*u*u;
  const drop=piece(scene,sphere,bead,-1.48+cos(a)*r,.335+.166*u-.097*l*u*u-.28*sin(a)*r,8.32+sin(a)*r);
  drop.scale.setScalar(.0023+.0013*cos(j*5.1));
 }
 return (i,t)=>{
  service.visible=i===3;wisps.forEach(o=>o.visible=i===3);
  root.visible=fill.visible=i===0;
  clock.value=t;
  if(!root.visible)return;
  doors.forEach((h,k)=>{
   const sign=k?1:-1,u=T.MathUtils.smoothstep(t,1.52+k*.17,5.85);
   h.rotation.y=-sign*u*1.49;
   const ring=h.userData.ring;
   ring.rotation.x=-.25-.26*Math.sin(u*PI)*Math.sin(5*t+k);
   ring.position.z=.074-.105*Math.sin(ring.rotation.x);
   ring.position.y=-.105*Math.cos(ring.rotation.x);
  });
 };
}
