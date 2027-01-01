import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
const noise=`
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fbm(vec2 p){
  float sum=0.,a=.5;
  for(int i=0;i<6;i++){sum+=noise(p)*a;p=mat2(1.7,1.2,-1.2,1.7)*p+2.7;a*=.5;}
  return sum;
}`;
export function lens(scene,camera,width,height,{cfg,ink,anime,night,water,skyColors,lights,rand}){
  const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true});
  renderer.setSize(width,height,false);renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const time={value:0};
  const sky=new T.Mesh(new T.SphereGeometry(143,42,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{time,high:{value:new T.Color(skyColors[0])},low:{value:new T.Color(skyColors[1])}},
    vertexShader:`varying vec3 ray;void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`uniform float time;uniform vec3 low,high;varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      vec2 st=d.xz/(.135+max(0.,d.y));
      float n=fbm(st*vec2(1.28,2.68)+time*.014);
      vec3 c=mix(low,high,smoothstep(-.06,.54,d.y));
      float r=length(d-normalize(vec3(${cfg.id==='sail'?'.19':cfg.id==='pagoda'?'.075':'-.13'},.221,-1.)));
      ${ink?`c+=vec3(.13)*n;c=mix(c,vec3(.74,.039,.018),1.-smoothstep(.061,.063,r));`:
      cfg.sky==='aurora'?`
        float a=d.y-.21-.084*sin(6.*d.x+time*.19)-.043*sin(13.*d.x-time*.23);
        c+=mix(vec3(.01,.79,.41),vec3(.18,.078,.46),smoothstep(.01,.18,a))*exp(-abs(a)*9.)*smoothstep(-.05,.025,a)*(.48+noise(vec2(d.x*115.+time*.55,a*2.)));
        c+=smoothstep(.996,1.,hash(floor(d.xy*370.)))*1.6;`:
      `c=mix(c,${night?'vec3(.19,.17,.24)':anime?'vec3(1.24,1.15,1.05)':'low*1.53'},smoothstep(.46,.74,n)*${anime?'.94':'.54'});
        c+=vec3(1.,.55,.19)*(.57*exp(-7.*r)+3.*(1.-smoothstep(.033,.035,r)))*${cfg.sky==='neon'?'0.':'1.'};`}
      gl_FragColor=vec4(c,1.);
    }`
  }));sky.renderOrder=-10;scene.add(sky);
  const sprite=document.createElement('canvas');sprite.width=sprite.height=96;
  const c=sprite.getContext('2d'),gradient=c.createRadialGradient(48,48,0,48,48,48);
  for(const [r,a] of [[0,1],[.12,.55],[.35,.13],[.72,.023],[1,0]])gradient.addColorStop(r,'rgba(255,255,255,'+a+')');
  c.fillStyle=gradient;c.fillRect(0,0,96,96);const map=new T.CanvasTexture(sprite);
  for(const [x,y,z,color,size] of lights){
    const o=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.71}));
    o.scale.set(size,size,1);o.position.set(x,y,z+.13);scene.add(o);
  }
  const rain=cfg.id==='rain',snow=['lodge','palace','plum'].includes(cfg.id),fall=['shrine','canal','pagoda','bamboo'].includes(cfg.id);
  const count=rain?2600:snow?930:fall?275:0;
  const drops=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:rain?0x96b5ff:snow?0xffffff:cfg.id==='shrine'?0xffabc7:0xf9a536,transparent:true,opacity:rain?.35:.82}),count);
  const seeds=Array.from({length:count},()=>[rand(),rand(),rand(),rand()]),tmp=new T.Object3D();
  if(count){drops.frustumCulled=false;scene.add(drops);}
  const reflected=new T.WebGLRenderTarget(Math.ceil(width*.65),Math.ceil(height*.65),{type:T.HalfFloatType});
  const mirror=camera.clone();
  let pond;
  if(water){
    pond=new T.Mesh(new T.PlaneGeometry(195,195),new T.ShaderMaterial({
      uniforms:{time,refl:{value:reflected.texture},tint:{value:new T.Color(water)}},
      vertexShader:`varying vec4 clip;varying vec3 pos;void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader:noise+`varying vec4 clip;varying vec3 pos;uniform sampler2D refl;uniform vec3 tint;uniform float time;
      void main(){
        vec2 uv=clip.xy/clip.w*.5+.5;uv.y=1.-uv.y;
        vec2 p=pos.xz,q=p*vec2(2.,7.);
        float w=(noise(q+time*.67)-.5)*.63+(noise(q*2.75-time*.53)-.5)*.38+.15*sin(q.y*5.+time+noise(q*.68)*6.);
        float f=normalize(cameraPosition-pos).y;
        vec3 reflection=texture2D(refl,uv+w*vec2(.006,.028)).rgb;
        vec3 col=mix(reflection,tint*(.77+noise(p*1.21)*.51),${ink?'.65':rain?'.52':'.23+.49*smoothstep(.08,.64,f)'});
        col+=vec3(.92,.83,.63)*smoothstep(.37,.56,w)*${rain?'.08':'.47'};
        gl_FragColor=vec4(col,1.);
      }`
    }));
    pond.rotation.x=-Math.PI/2;scene.add(pond);
  }
  const target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(width,height)});
  const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const mat=new T.ShaderMaterial({
    uniforms:{tex:{value:target.texture},depth:{value:target.depthTexture},focus:{value:13}},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:noise+`varying vec2 st;uniform sampler2D tex,depth;uniform float focus;
    void main(){
      vec2 uv=st;
      ${ink?'uv+=vec2(noise(st*372.),noise(st.yx*381.))*.00125;':''}
      float d=texture2D(depth,uv).x;
      float z=15.2/(190.-d*189.92);
      float blur=clamp(abs(1./max(.1,z)-1./focus)*14.-.55,0.,9.);
      vec3 col=texture2D(tex,uv).rgb,glow=vec3(0);
      float phase=hash(st)*6.28;
      for(int i=0;i<12;i++){
        float f=(float(i)+.5)/12.,a=phase+float(i)*2.4;
        vec2 dir=vec2(cos(a)*.5625,sin(a))/840.;
        col+=texture2D(tex,uv+dir*sqrt(f)*blur).rgb;
        glow+=max(vec3(0.),texture2D(tex,uv+dir*f*f*26.).rgb-.75);
      }
      col=col/13.+glow*.034;
      col*=1.16-.65*dot(st-.5,st-.5);
      col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
      ${ink?`
        float tone=dot(col,vec3(.27,.63,.1));
        tone+=(fbm(st*vec2(115.,18.))-.5)*.095*(1.-smoothstep(.52,.88,tone));
        vec3 paper=vec3(1.,.952,.82)*(.96+.085*fbm(st*40.));
        vec3 wash=mix(vec3(.008,.016,.017),paper,smoothstep(.028,.83,tone));
        col=mix(wash,col,smoothstep(.15,.43,col.r-col.g));
        col*=.91+.17*hash(floor(st*vec2(1450.,960.)));`:
        anime?`
        float a=texture2D(depth,uv+vec2(.00083,.00148)).x;
        col=mix(col,floor(col*10.+.5)/10.,.34);
        col=mix(vec3(dot(col,vec3(.28,.59,.13))),col,1.29);
        col*=1.-.48*smoothstep(.00018,.002,abs(d-a));`:
        'col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.08);'}
      col+=vec3(.002,.006,.014)*pow(1.-clamp(col.g,0.,1.),3.);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(hash(st*326.)-.5)*.011;
    }`
  });
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));
  function draw(t,focus){
    time.value=t;
    seeds.forEach(([x,y,z,w],i)=>{
      const f=(y+t*(rain?.91:.069+w*.055))%1;
      const r=rain?.007:snow?.008+.022*w:.047;
      tmp.position.set(x*27-13.5+Math.sin(t*1.54+x*60)*.47+f*1.9,11*(1-f),z*19-3);
      tmp.rotation.set(rain?0:t+x*50,rain?0:t*2,rain?.15:t*2+z*70);
      tmp.scale.set(r,rain?.17:snow?r:r*.5,r*.4);tmp.updateMatrix();drops.setMatrixAt(i,tmp.matrix);
    });drops.instanceMatrix.needsUpdate=true;
    if(water){
      const v=camera.getWorldDirection(new T.Vector3());v.y*=-1;
      mirror.position.copy(camera.position);mirror.position.y*=-1;mirror.lookAt(v.add(mirror.position));
      pond.visible=false;renderer.setRenderTarget(reflected);renderer.render(scene,mirror);pond.visible=true;
    }
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    mat.uniforms.focus.value=focus;renderer.setRenderTarget(null);renderer.render(post,lens);
    return renderer.domElement;
  }
  function dispose(){
    for(const s of [scene,post])s.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose();o.shadow?.dispose();});
    map.dispose();target.dispose();reflected.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  return {draw,dispose,canvas:renderer.domElement};
}
