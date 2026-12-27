import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
export function rain(clock){
 const scene=new T.Scene();
 let seed=17;
 const u=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const geo=new T.PlaneGeometry();
 const count=7650,coords=new Float32Array(4*count);
 for(let k=0;k<count;k++){
  const x=u()*11-5.5,z=u()*16-6.5;
  coords.set([x,z,u(),u()],4*k);
 }
 geo.setAttribute('origin',new T.InstancedBufferAttribute(coords,4));
 const mat=new T.ShaderMaterial({
  vertexShader:`
   attribute vec4 origin;
   uniform float time;
   varying vec2 st;
   varying float gain;
   void main(){
    float rate=.71+.39*origin.w;
    float v=fract(time*rate+origin.z);
    vec3 p=vec3(origin.x+.29*v,7.*(1.-v),origin.y+.05*v);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    float dist=-eye.z;
    float width=.0013+.00038*dist+.003*(1.-smoothstep(.3,1.32,dist));
    gain=smoothstep(.4,1.31,dist)*(.107+.18*origin.w)*(1.-smoothstep(6.,14.,dist));
    if(p.z< -5.66||abs(p.z)<.42)gain=0.;
    if(v<.974){
     eye.y+=position.y*rate*.138;
     eye.x+=position.x*width-position.y*.0057;
    }else{
     float t=(v-.974)/.026;
     p.y=.023+t*(1.-t)*.091;
     p.x+=sin(origin.w*66.)*t*.042;
     eye=modelViewMatrix*vec4(p,1.);
     eye.xy+=position.xy*width*2.;
     gain*=1.8;
    }
    st=uv;
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`
   varying vec2 st;
   varying float gain;
   void main(){
    float a=sin(st.x*3.14159)*sin(st.y*3.14159);
    gl_FragColor=vec4(.68,.72,.77,gain*a);
   }`,
  uniforms:{time:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending
 });
 const mesh=new T.InstancedMesh(geo,mat,count);mesh.frustumCulled=false;scene.add(mesh);
 return scene
}
