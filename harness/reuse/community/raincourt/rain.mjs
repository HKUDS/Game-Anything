// Adapted from the MIT AGX source in original/rain.js. See provenance.json.
export function createRain({THREE:T,clock={value:0},count=7650,courtyard=true,width=11,depth=16,height=7}={}){
 if(!T || !Number.isInteger(count) || count<1 || count>20000)throw Error("Expected THREE and count 1..20000");
 if(typeof courtyard!=='boolean'||![width,depth,height].every(n=>Number.isFinite(n)&&n>0))
   throw Error("Expected positive rain dimensions and boolean courtyard");
 // Travel per falling drop in local X/Z units. The caller can animate this uniform.
 const wind=new T.Vector2(.29,.05);
 const scene=new T.Scene();
 let seed=17;
 const u=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const geo=new T.PlaneGeometry();
 const coords=new Float32Array(4*count);
 for(let k=0;k<count;k++){
  const x=(u()-.5)*width,z=(u()-.5)*depth+(courtyard?1.5:0);
  coords.set([x,z,u(),u()],4*k);
 }
 geo.setAttribute('origin',new T.InstancedBufferAttribute(coords,4));
 const mat=new T.ShaderMaterial({
  vertexShader:`
   attribute vec4 origin;
   uniform float time;
   uniform vec2 wind;
   uniform float heightRain;
   uniform float fadeDistance;
   uniform float streakScale;
   uniform bool courtyard;
   varying vec2 st;
   varying float gain;
   void main(){
    float rate=.71+.39*origin.w;
    float v=fract(time*rate+origin.z);
    vec3 p=vec3(origin.x+wind.x*v,heightRain*(1.-v),origin.y+wind.y*v);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    float dist=-eye.z;
    float width=.0013+.00038*dist+.003*(1.-smoothstep(.3,1.32,dist));
    gain=smoothstep(.4,1.31,dist)*(.107+.18*origin.w)*(1.-smoothstep(fadeDistance * (6./14.),fadeDistance,dist));
    // Larger cells would otherwise make a streak narrower than one pixel.
    if(!courtyard){
     width*=streakScale;
     gain=min(.8,gain*2.4);
    }
    if(courtyard && (p.z< -5.66||abs(p.z)<.42))gain=0.;
    if(v<.974){
     float line=position.y*rate*.138*streakScale;
     eye.y+=line;
     eye.x+=position.x*width-position.y*.0057;
     if(!courtyard)eye.xy-=line*(mat3(modelViewMatrix)*vec3(wind.x,0.,wind.y)).xy/heightRain;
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
  uniforms:{time:clock,wind:{value:wind},heightRain:{value:height},courtyard:{value:courtyard},
    streakScale:{value:courtyard?1:Math.min(5,Math.max(2,height/5))},
    fadeDistance:{value:Math.max(14,width*.5,depth*.5)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending
 });
 const mesh=new T.InstancedMesh(geo,mat,count);mesh.frustumCulled=false;scene.add(mesh);
 return {object:scene,clock,wind,update(seconds){if(!Number.isFinite(seconds))throw Error("Expected seconds");clock.value=seconds;},dispose(){scene.remove(mesh);geo.dispose();mat.dispose();}}
}
