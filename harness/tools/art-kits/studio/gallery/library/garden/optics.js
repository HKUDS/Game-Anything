import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const noise=`
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fbm(vec2 p){
  float sum=0.,a=.5;
  for(int i=0;i<6;i++){sum+=noise(p)*a;p=mat2(1.7,1.2,-1.2,1.7)*p+2.7;a*=.5;}
  return sum;
}`;
export function optics(scene,camera,width,height,glows,random){
  const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:false});
  renderer.setSize(width,height,false);
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const sky=new T.Mesh(new T.SphereGeometry(138,40,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{night:{value:false}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
    varying vec3 ray;uniform bool night;
    void main(){
      vec3 d=normalize(ray);
      vec2 st=d.xz/(.12+max(0.,d.y));
      float n=fbm(st*vec2(1.27,2.9));
      float h=smoothstep(.03,.61,d.y);
      vec3 col=mix(vec3(.91,.39,.22),vec3(.087,.168,.38),h);
      col=mix(col,vec3(1.,.51,.31),smoothstep(.42,.82,n)*.54);
      float r=length(d-normalize(vec3(-.093,.242,-1.)));
      col+=vec3(1.,.62,.21)*(.48*exp(-8.*r)+3.*(1.-smoothstep(.029,.031,r)));
      if(night){
        col=mix(vec3(.18,.23,.41),vec3(.015,.042,.12),smoothstep(.02,.46,d.y));
        col+=.055*n*n+smoothstep(.997,1.,hash(floor(d.xy*280.)))*.55;
      }
      gl_FragColor=vec4(col,1.);
    }`
  }));
  sky.renderOrder=-10;scene.add(sky);
  // Soft halos and drifting pollen, generated on a radial falloff.
  const sprite=document.createElement('canvas');sprite.width=sprite.height=128;
  const c=sprite.getContext('2d'),grad=c.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.12,.56],[.36,.15],[.75,.025],[1,0]])grad.addColorStop(r,'rgba(255,255,255,'+a+')');
  c.fillStyle=grad;c.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(sprite);
  for(const [x,y,z,w] of glows){
    const o=new T.Sprite(new T.SpriteMaterial({map,color:0xff8224,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.55}));
    o.scale.set(w,w,1);o.position.set(x,y,z+.26);scene.add(o);
  }
  const maple=new T.Shape();
  maple.moveTo(0,-.55);
  for(const [x,y] of [[-.91,-.34],[-.5,-.12],[-.98,.51],[-.32,.26],[0,1.1],[.32,.26],[.98,.51],[.5,-.12],[.91,-.34],[0,-.55]])maple.lineTo(x,y);
  const petals=new T.InstancedMesh(new T.ShapeGeometry(maple),new T.MeshLambertMaterial({color:0xff7624,emissive:0x5b1c05,side:T.DoubleSide}),88);
  const fireflies=Array.from({length:70},(_,i)=>{
    const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xffc153,depthWrite:false,blending:T.AdditiveBlending,transparent:true}));
    glow.scale.setScalar(.16);scene.add(glow);return glow;
  });
  petals.frustumCulled=false;scene.add(petals);
  const seeds=Array.from({length:88},()=>[random(),random(),random(),random()]);
  const tmp=new T.Object3D();
  const reflected=new T.WebGLRenderTarget(Math.round(width*.68),Math.round(height*.68),{type:T.HalfFloatType});
  const mirror=camera.clone();
  const water=new T.Mesh(new T.PlaneGeometry(85,85),new T.ShaderMaterial({
    uniforms:{reflection:{value:reflected.texture},time:{value:0}},
    vertexShader:`varying vec4 clip;varying vec3 pos;
      void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:noise+`
      uniform sampler2D reflection;uniform float time;varying vec4 clip;varying vec3 pos;
      float drop(vec2 p,float t){
        float r=length(p),f=fract(t*.31);
        return sin(82.*(r-1.6*f))*exp(-48.*pow(abs(r-1.6*f),2.))*(1.-f)*smoothstep(0.,.13,f);
      }
      void main(){
        vec2 uv=clip.xy/clip.w*.5+.5;uv.y=1.-uv.y;
        vec2 p=pos.xz;
        float t=time;
        vec2 q=p*vec2(2.,8.);
        float w=(noise(q+vec2(t*.48,t*.8))-.5)*.63+(noise(q*2.75-t*.54)-.5)*.36+
          .13*sin(q.y*5.+t+noise(q*.68)*6.);
        w+=.57*(drop(p-vec2(-1.1,5.),t)+drop(p-vec2(1.7,3.9),t+1.8)+drop(p-vec2(-3.7,3.4),t+.55));
        float facing=normalize(cameraPosition-pos).y;
        vec2 shift=vec2(.004,.023)*w;
        vec3 reflectColor=texture2D(reflection,uv+shift).rgb;
        vec3 deep=mix(vec3(.009,.044,.054),vec3(.046,.14,.118),noise(p*1.6));
        vec3 col=mix(reflectColor,deep,.13+.67*smoothstep(.12,.8,facing));
        col+=vec3(.8,.52,.26)*smoothstep(.403,.54,w)*.43;
        gl_FragColor=vec4(col,1.);
      }`
  }));
  water.rotation.x=-Math.PI/2;scene.add(water);
  const target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(width,height)});
  const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const material=new T.ShaderMaterial({
    uniforms:{rack:{value:0},night:{value:false},sun:{value:new T.Vector2()},image:{value:target.texture},depth:{value:target.depthTexture},focus:{value:12},pixel:{value:new T.Vector2(1/width,1/height)}},
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D image,depth;uniform float focus;uniform vec2 pixel,sun;uniform bool night;uniform float rack;
    ${noise}
    void main(){
      float d=texture2D(depth,st).x;
      float z=.08*180./(180.-d*(180.-.08));
      float blur=clamp(abs(1./max(.1,z)-1./focus)*(15.+rack*28.)-.42,0.,18.);
      vec3 col=texture2D(image,st).rgb,glow=vec3(0);
      float phase=hash(st)*6.28;
      for(int i=0;i<18;i++){
        float f=(float(i)+.5)/18.;
        float a=phase+float(i)*2.4;
        vec2 dir=vec2(cos(a)*pixel.x/pixel.y,sin(a))/780.;
        col+=texture2D(image,st+dir*sqrt(f)*blur).rgb;
        glow+=max(vec3(0.),texture2D(image,st+dir*f*f*32.).rgb-.68);
      }
      col=col/19.+glow*.031;
      vec2 delta=sun-st;
      float fog=0.;
      for(int i=0;i<18;i++){
        vec2 loc=st+delta*.87*(float(i)+phase/6.28)/18.;
        fog+=smoothstep(.996,.9998,texture2D(depth,loc).x);
      }
      if(!night)col+=vec3(.92,.43,.18)*fog*.012*exp(-length(delta*vec2(1.55,1.))*3.7);
      if(night)col*=vec3(.8,.91,1.16);
      col*=1.17-.75*dot(st-.5,st-.5);
      col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
      col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.09);
      col+=vec3(.002,.011,.023)*pow(1.-clamp(col.g,0.,1.),3.);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(hash(st*326.)-.5)*.016;
    }`
  });
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  function draw(t,focus,night,rack){
    sky.material.uniforms.night.value=night;material.uniforms.night.value=night;material.uniforms.rack.value=rack;
    fireflies.forEach((o,i)=>{
      o.visible=night;
      const [x,y,z]=seeds[i];
      o.material.opacity=(.6+.55*Math.sin(i+t*2.5))*2.2;
      o.position.set(-4+10*x+Math.sin(t*.82+i)*.43,.48+1.76*y+.33*Math.sin(i*6+t),1+z*5);
    });
    seeds.forEach(([x,y,z,w],i)=>{
      const k=(y+t*(.078+w*.052))%1;
      tmp.position.set(-7+9*x+Math.sin(t*1.7+x*31)*.67+k*1.7,6.7*(1-k),.6+z*6+Math.sin(k*8)*.46);
      tmp.rotation.set(t*2+x*14,t*1.8+y,t*3+z);tmp.scale.set(.036,.043,.028);tmp.updateMatrix();petals.setMatrixAt(i,tmp.matrix);
    });
    petals.instanceMatrix.needsUpdate=true;
    const v=camera.getWorldDirection(new T.Vector3());v.y*=-1;
    mirror.position.copy(camera.position);mirror.position.y*=-1;mirror.lookAt(v.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    water.visible=false;renderer.setRenderTarget(reflected);renderer.render(scene,mirror);
    water.visible=true;water.material.uniforms.time.value=t;
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    material.uniforms.focus.value=focus;
    const sun=camera.position.clone().add(new T.Vector3(-.093,.242,-1)).project(camera);
    material.uniforms.sun.value.set(sun.x*.5+.5,sun.y*.5+.5);
    renderer.setRenderTarget(null);renderer.render(post,lens);
    return renderer.domElement;
  }
  function dispose(){
    for(const s of [scene,post])s.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose();o.shadow?.dispose();});
    map.dispose();target.dispose();reflected.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  return {draw,dispose,canvas:renderer.domElement};
}
