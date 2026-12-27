export function create({THREE:T,scene:world,camera:cam,renderer}){
 const scene=new T.Group(),saved=cam.clone(),cleanup=[];
 world.add(scene);
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const vertexShader = `
varying vec3 wp;
void main(){
 vec4 w=modelMatrix*vec4(position,1.);
 wp=w.xyz;
 gl_Position=projectionMatrix*viewMatrix*w;
}`;
const common=`
uniform float dawn;
varying vec3 wp;
uniform float t,flash;
uniform sampler2D noiseMap;
float n(vec2 p){return texture2D(noiseMap,p/256.).r;}
float clouds(vec2 p){
 float a=.54,f=0.;
 for(int i=0;i<6;i++){
   f+=a*n(p); p=mat2(1.68,1.24,-1.24,1.68)*p+9.17; a*=.49;
 }
 return f;
}
`;
function shader(uniforms, code){
 return new T.ShaderMaterial({uniforms,vertexShader,side:T.DoubleSide,
 fragmentShader:common+code+`
 #include <colorspace_fragment>
 }`})
}
function ocean(scene) {
 const seed=new Uint8Array(65536)
 let hash=17367
 for(let j=0;j<seed.length;j++){hash=Math.imul(hash,16807)>>>0;seed[j]=hash>>>24}
 const map=new T.DataTexture(seed,256,256,T.RedFormat)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=map.minFilter=T.LinearFilter
 map.needsUpdate=true
 const mirror=new T.WebGLRenderTarget(640,400);cleanup.push(()=>{mirror.dispose();map.dispose()})
 const uniforms={seaMode:{value:0},dawn:{value:0},t:{value:0},flash:{value:0},noiseMap:{value:map},mirror:{value:mirror.texture},
 screen:{value:new T.Vector2()},wet:{value:1}}
 const sky=new T.Mesh(new T.SphereGeometry(245,48,24),shader(uniforms,`
 void main(){
  vec3 d=normalize(wp-cameraPosition);
  float h=max(.001,d.y);
  vec2 uv=d.xz/(h+.19)*3.;
  float storm=clouds(uv+vec2(t*.057,0.));
  float veil=clouds(uv*1.65+storm*3.+t*.025);
  float light=pow(max(dot(d,normalize(vec3(.36,.28,-1.))),0.),10.);
  float detail=smoothstep(.24,.79,.7*storm+.3*veil);
  vec3 fog=vec3(.135,.227,.288);
  vec3 horizon=mix(fog,vec3(.03,.065,.103),smoothstep(.01,.36,h));
  vec3 cloud=mix(vec3(.002,.009,.019),horizon*1.5,detail);
  cloud+=light*(vec3(.29,.43,.51)+flash)*pow(detail,2.2);
  cloud+=flash*vec3(.24,.38,.53)*detail;
  vec3 col=mix(fog,cloud,smoothstep(.0,.21,h));
  col+=dawn*vec3(.75,.31,.09)*exp(-h*4.)*(.58+.42*detail);
  gl_FragColor=vec4(col,1.);
 `))
 scene.add(sky)
 const water=new T.Mesh(new T.PlaneGeometry(380,380),shader(uniforms,`
 uniform sampler2D mirror;
 uniform vec2 screen;
 uniform float seaMode;
 void main(){
   vec2 p=wp.xz*vec2(.67,2.8);
   float chop=clouds(p+t*.72);
   float wave=clouds(p*1.8-chop*2.1-t*.52);
   float foam=smoothstep(.69,.88,chop*.35+wave*.65);
   float dist=distance(cameraPosition,wp);
   vec3 c=vec3(.003,.012,.025)+vec3(.13,.23,.29)*pow(wave,3.)+foam*vec3(.4,.58,.64);
   if(seaMode>.5){
    vec2 uv=gl_FragCoord.xy/screen;
    uv.y=1.-uv.y;
    vec2 riff=vec2(wave-.48,chop-.5)*vec2(.026,.115);
    vec3 m=texture2D(mirror,uv+riff).rgb;
    m+=texture2D(mirror,uv+riff*.58).rgb;
    m+=texture2D(mirror,uv+riff*1.36).rgb;
    c=c*.5+m*vec3(.145,.172,.19)+max(m-1.,0.)*.29;
   }
   c+=dawn*vec3(.44,.19,.06)*wave;
   gl_FragColor=vec4(mix(c,vec3(.135,.227,.288),smoothstep(14.,115.,dist)),1.);
 `))
 water.rotation.x=-Math.PI/2
 water.position.y=-3.4
 scene.add(water)
 const deck=new T.Mesh(new T.PlaneGeometry(10,34),shader(uniforms,`
 uniform sampler2D mirror;
 uniform float seaMode;
 uniform vec2 screen;
 void main(){
  vec2 p=wp.xz, st=gl_FragCoord.xy/screen;
  float dist=distance(cameraPosition,wp);
  float pools=clouds(p*2.);
  float wet=smoothstep(.36,.67,pools);
  vec2 ripple=vec2(n(p*vec2(11.,89.)-t*1.4),n(p*vec2(4.,46.)+t*2.))-.5;
  vec2 cell=p*2.6, id=floor(cell);
  float age=fract(t*1.74+n(id)*11.);
  float rad=length(fract(cell)-.5);
  float ring=sin(105.*(rad-age*.47))*(1.-smoothstep(.0,.09,abs(rad-age*.47)))*(1.-age);
  ripple+=vec2(.2,.65)*ring;
  vec2 uv=vec2(st.x,1.-st.y)+ripple*vec2(.008,.076)*(1.-wet*.7);
  vec3 refl=vec3(0.);
  for(int i=-2;i<=2;i++) refl+=texture2D(mirror,uv+vec2(.0,float(i)*.003)).rgb*.2;
  float f=abs(p.x), grain=n(p*355.);
  vec2 joint=abs(fract(p/vec2(2.5,2.))-.5);
  float edge=max(joint.x,joint.y);
  float seam=smoothstep(.493,.5,edge);
  float bolt=1.-smoothstep(.009,.018,length(joint-.46));
  float stripe=1.-smoothstep(.045,.06,abs(f-3.62));
  stripe+=step(3.81,f)*step(f,4.24)*step(.52,fract((p.y+p.x)*1.24));
  stripe*=smoothstep(.16,.47,n(p*56.)*.38+pools*.62);
  vec3 base=mix(vec3(.012,.021,.028),vec3(.32,.16,.032),stripe)*(.34+grain);
  float fresnel=pow(1.-max(.0,normalize(cameraPosition-wp).y),3.);
  vec3 c=base+refl*(1.-seaMode)*(.09+.44*wet+.33*fresnel);
  c*=1.-.87*seam;
  c+=.046*(1.-seam)*smoothstep(.482,.495,edge)+bolt*.06;
  for(int k=0;k<2;k++){
    float side=k==0?-1.:1.;
    float lampX=side*4.55;
    float dz=mod(19.-p.y,5.);
    float fall=exp(-2.6*abs(p.x-lampX)-.48*dz);
    c+=vec3(.9,.31,.047)*fall*(.3+wet+grain);
  }
  c+=vec3(.25,.51,.75)*flash*(.22+.4*wet);
  gl_FragColor=vec4(mix(c,vec3(.118,.196,.252),smoothstep(5.,55.,dist)*.36),1.);
 `))
 deck.rotation.x=-Math.PI/2
 deck.position.z=7
 scene.add(deck)
 const reflected=new T.PerspectiveCamera(),forward=new T.Vector3()
 return (renderer,camera,t,flash,dawn,sea)=>{
   uniforms.dawn.value=dawn
   uniforms.t.value=t; uniforms.flash.value=flash
   renderer.getDrawingBufferSize(uniforms.screen.value)
   const {x:w,y:h}=uniforms.screen.value
   const scale=Math.min(.55,820/Math.max(w,h))
   mirror.setSize(Math.floor(w*scale),Math.floor(h*scale))
   reflected.copy(camera)
   uniforms.seaMode.value=sea?1:0
   reflected.position.y=-camera.position.y-(sea?6.8:0)
   camera.getWorldDirection(forward);forward.y*=-1
   reflected.lookAt(forward.add(reflected.position))
   deck.visible=water.visible=false
   renderer.setRenderTarget(mirror)
   renderer.render(world,reflected)
   const count=renderer.info.render.calls
   renderer.setRenderTarget(null)
   deck.visible=water.visible=true
   return count
 }
}
 function rain(scene){
 const count=2600
 const g=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(count*6),3)
 g.setAttribute('position',pos)
 const drops=new T.LineSegments(g,new T.LineBasicMaterial({color:0xbfdeff,transparent:true,opacity:.23,depthWrite:false}))
 drops.frustumCulled=false
 scene.add(drops)
 return (t,camera)=>{
   for(let i=0;i<count;i++){
     const fall=t*(10.7+i%6)
     const x=(i*19.327+fall*.32)%30-15
     const y=14-(i*4.6032+fall)%14
     const z=(i*1.5397)%39-16
     const l=.11+.025*(i%8)
     pos.setXYZ(i*2,x,y,z);pos.setXYZ(i*2+1,x+.32*l,y-l,z+.037*l)
   }
   pos.needsUpdate=true
 }
}
  const lights=[]
 for(let x of [-3.84,3.84])for(let z of [3,13]){
   const lamp=new T.PointLight(0xff923d,55,10,2)
   lamp.position.set(x,5.16,z);lights.push(lamp);scene.add(lamp)
 }
 const draw=ocean(scene),weather=rain(scene);
 cam.near=.045;cam.far=380;
 function follow(t,x=0,z=14,moving=false,g=0){
  const s={x,z,moving},phone=cam.aspect<.85;
    cam.fov=phone?73:56
     const bob=s.moving?.036*Math.sin(15*t):.021*Math.sin(t*1.65)
   cam.position.set((phone?.81*s.x-.32:.42*s.x-1.5)*(1-g)+(phone?-.04:-.36)*g,2.88-1.32*g+bob,s.z+(phone?4.1:3.9)-g*(phone?1.05:.86))
   cam.lookAt((phone?.68:.51)*s.x-(phone?.15:.75)*g,1.18+g*(phone?1.37:.97),s.z-2.7)
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  // Leave the lower control strip clear. Dolly backwards on the ray, so
  // projected x and y shrink together without changing the authored pitch.
  const feet=new T.Vector3(x,0,z),depth=-feet.clone().applyMatrix4(cam.matrixWorldInverse).z;
  feet.project(cam);
  const fraction=Math.max(.46,1-2*68/Math.max(1,renderer.domElement.clientHeight));
  const fit=Math.max(-feet.y/fraction,Math.abs(feet.x)/.78);
  if(fit>1&&depth>0){
   cam.position.addScaledVector(cam.getWorldDirection(new T.Vector3()),-depth*(fit-1));
   cam.updateMatrixWorld();
  }
  weather(t,cam);
  const old=renderer.getRenderTarget();
  try{draw(renderer,cam,t,0,0,false)}finally{renderer.setRenderTarget(old)}
 }
 return {root:scene,follow,dispose(){for(const f of cleanup)f();release(scene);cam.copy(saved)}};
}