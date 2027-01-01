// Coordinates are in metres. The lake is y=0. The reflected view is cached
// until the camera moves, so only the ripples need to animate each frame.
function landscape(T,style){
  const ink=style==='ink',temple=style==='temple',alpine=style==='alpine';
  const root=new T.Scene(),camera=new T.PerspectiveCamera(52,1,.1,180);
  let seed=237;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const color=c=>new T.Color(c);
  const horizon=ink?0xf7f3e8:temple?0xffc692:0xffead0;
  root.fog=new T.FogExp2(horizon,ink?.025:temple?.016:.009);
  function mesh(g,m,x=0,y=0,z=0,parent=root){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  const sky=mesh(new T.SphereGeometry(135,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{high:{value:color(ink?0xd8dbd3:temple?0x394a79:0x326cab)},low:{value:color(horizon)},ink:{value:ink}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray; uniform vec3 high, low; uniform bool ink;
      void main(){
        vec3 d=normalize(ray);
        float r=length(d-normalize(vec3(.219,.236,-1.)));
        vec3 c=mix(low,high,smoothstep(.02,.62,d.y));
        if(ink)c=mix(c,vec3(.64,.093,.051),1.-smoothstep(.058,.060,r));
        else c+=vec3(1.,.73,.37)*(.32*exp(-6.*r)+1.-smoothstep(.040,.042,r));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-1;
  const table=Float32Array.from({length:65536},random);
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y);
    const at=(a,b)=>table[(a&255)+256*(b&255)];
    const u=x-i,v=y-j;
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  // Layered ridges, with fine rock strata and a slope-dependent snow line.
  for(let k=0;k<4;k++){
    const depth=[70,45,26,12][k],width=depth*1.7+15;
    const geo=new T.PlaneGeometry(width,depth*.45,alpine?620:300,alpine?112:48);
    geo.rotateX(-Math.PI/2);
    const p=geo.attributes.position,colors=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),u=x/depth,v=z/depth;
      let f=0;
      for(let s=1;s<=256;s*=2)f+=(noise(4*s*u+11*k,3*v*s)-.48)/s**(alpine?.76:.88);
      const side=Math.min(1,Math.abs(u+.08)*2);
      let h=alpine?.22+.25*f+.16*side:.14+.28*f+.22*side;
      if(k===0)h+=.115*Math.exp(-55*(u+.19)**2)-.13*Math.exp(-28*(u-.22)**2);
      if(k===2)h*=alpine?.32:.56;
      if(k===3)h=(side-.67)*.58+f*.1;
      p.setY(i,depth*(h-8*v*v)-.4);
    }
    geo.computeVertexNormals();
    for(let i=0;i<p.count;i++){
      const h=p.getY(i),n=geo.attributes.normal;
      const sun=Math.max(0,.78*n.getX(i)+.57*n.getY(i)-.22*n.getZ(i));
      const grain=random(),base=color(ink?0x182e30:temple?0x212442:k<2?0x435672:0x122f32);
      if(ink)base.lerp(color(horizon),Math.min(.94,.11+sun*.36+grain*.14+.49*Math.exp(-h*.38)));
      else {
        base.lerp(color(temple?0xbc6962:k<2?0xdbad86:0x6b713c),sun*.84);
        if(alpine&&k<2&&h/depth+.09*n.getY(i)+.04*grain>.36)
          base.copy(color(0x92afcc)).lerp(color(0xfff6df),sun);
        base.multiplyScalar(.75+.38*grain);
      }
      colors.push(...base.toArray());
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(geo,new T.MeshBasicMaterial({vertexColors:true}),0,0,-depth+6);
  }
  const basic=c=>new T.MeshBasicMaterial({color:c});
  const dark=ink?0x1c3030:temple?0x281d32:0x10272a;
  // Trees follow the two banks. Instance the crowns to keep draw calls low.
  const sheet=document.createElement('canvas');sheet.width=384;sheet.height=768;
  const pen=sheet.getContext('2d');
  function stroke(x,y,u,v,w){
    pen.lineWidth=w;pen.beginPath();pen.moveTo(x,y);pen.lineTo(u,v);pen.stroke();
  }
  pen.strokeStyle='#fff';
  stroke(192,10,192,768,8);
  for(let j=0;j<235;j++){
    const y=13+random()*678,side=random()<.5?1:-1;
    const w=(.2+.8*random())*(12+y*.21)*side;
    const drop=random()*.42;
    pen.strokeStyle='hsl(0 0% '+(48+random()*52)+'%)';
    stroke(192,y,192+w,y+Math.abs(w)*drop,4);
    for(let k=0;k<42;k++){
      const t=random(),u=192+t*w,v=y+Math.abs(w)*drop*t;
      const end=u+side*random()*22;
      stroke(u,v,end,v+random()*38-19,1+random()*4);
    }
  }
  const map=new T.CanvasTexture(sheet);
  const trees=new T.InstancedMesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map,alphaTest:.38,side:T.DoubleSide}),600);
  const pose=new T.Object3D();
  for(let i=0;i<600;i++){
    const z=-random()*17,x=(i%2?1:-1)*(3.3-z*.17+random()*3+.6*Math.sin(z));
    const height=(.8+random()**3*3.4)*(temple?.62:ink?.7:1);
    const shade=color(ink?0x223235:temple?0x312039:0x254239).multiplyScalar(.6+random()*1.65);
    pose.position.set(x,height*.43,z);
    pose.scale.set(height*(.31+random()*.22),height,1);pose.updateMatrix();
    trees.setMatrixAt(i,pose.matrix);trees.setColorAt(i,shade);
  }
  root.add(trees);
  if(temple){
    const tower=new T.Group();root.add(tower);tower.position.set(-1.37,0,-2);tower.rotation.y=.38;
    const wood=basic(0x632637),gold=basic(0xffb64d),tile=basic(0x201d35);
    const box=(x,y,z,w,h,d,m)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z,tower);
    box(0,.12,0,3.3,.26,3.3,tile);
    for(let j=0;j<4;j++){
      const y=.26+j*.86,w=1.12-j*.14;
      box(0,y+.34,0,w*1.46,.68,w*1.46,wood);
      for(let side=0;side<4;side++){
        const face=new T.Group();tower.add(face);face.rotation.y=side*Math.PI/2;
        for(let l=-3;l<=3;l++)
          mesh(new T.BoxGeometry(.123*w,.34,.03),gold,l*w*.18,y+.36,w*.73,face);
        mesh(new T.BoxGeometry(w*2,.07,.07),wood,0,y+.1,w*.92,face);
        for(const s of [-1,1])mesh(new T.CylinderGeometry(.045,.054,.65),wood,s*w*.86,y+.31,w*.86,face);
        const g=new T.PlaneGeometry(2,1,32,12),p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const a=p.getX(i),b=p.getY(i)+.5;
          p.setXYZ(i,a*w*(1.32-.88*b),y+.57+.51*b*b+.19*a**4*(1-b),w*(1.32-.88*b));
        }
        tile.side=T.DoubleSide;mesh(g,tile,0,0,0,face);
        mesh(new T.SphereGeometry(.08),gold,w*1.22,y+.56,w*1.22,face);
      }
    }
    mesh(new T.ConeGeometry(.12,.8),gold,0,4.3,0,tower);
    for(let i=0;i<30;i++){
      const x=random()*6-3,z=random()*4;
      mesh(new T.CylinderGeometry(.044,.06,.135,6),gold,x,.068,z);
    }
  }
  if(ink){
    const hull=new T.SphereGeometry(1,16,6,0,Math.PI*2,Math.PI/2,Math.PI/2);
    mesh(hull,basic(dark),.87,.13,.9).scale.set(.76,.16,.21);
    mesh(new T.ConeGeometry(.09,.34),basic(dark),.75,.28,.9);
    mesh(new T.ConeGeometry(.14,.09),basic(0x9e3021),.75,.48,.9);
    mesh(new T.CylinderGeometry(.009,.009,1.16),basic(dark),.98,.23,.98).rotation.z=1.02;
  }
  const target=new T.WebGLRenderTarget(768,768);
  const water=mesh(new T.PlaneGeometry(180,180),new T.ShaderMaterial({
    uniforms:{reflection:{value:target.texture},phase:{value:0},tint:{value:color(ink?0xf4f0e5:temple?0x251c39:0x054354)},ink:{value:ink}},
    vertexShader:`varying vec4 clip;void main(){clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}`,
    fragmentShader:`uniform sampler2D reflection;uniform float phase;uniform vec3 tint;uniform bool ink;varying vec4 clip;
      void main(){
        vec2 uv=clip.xy/clip.w*.5+.5;uv.y=1.-uv.y;
        float a=uv.x*39.,b=uv.y*480.;
        float wave=sin(b+3.*sin(a+phase)+phase*3.)+sin(b*2.37+a*.6-phase*2.)*.6+sin(b*.28-a*.4+phase);
        uv.y+=wave*.009;
        vec3 c=texture2D(reflection,uv).rgb;
        gl_FragColor=vec4(mix(c,tint,ink?.71:.18+.52*smoothstep(.6,1.,uv.y)),1.);
        #include <colorspace_fragment>
      }`
  }));water.rotation.x=-Math.PI/2;
  const mirror=camera.clone();
  let last;
  function update(t,yaw=0){
    const x=1.7*Math.sin(yaw);
    camera.position.set(x,1.65,7);camera.lookAt(0,1.27,-2);
    mirror.position.set(x,-1.65,7);mirror.lookAt(0,-1.27,-2);
    water.material.uniforms.phase.value=t*Math.PI*2/12;
  }
  function draw(renderer){
    if(camera.position.x!==last){
      last=camera.position.x;
      water.visible=false;
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(target);renderer.render(root,mirror);renderer.setRenderTarget(previous);
      water.visible=true;
    }
    renderer.render(root,camera);
  }
  update(0);
  return {root,camera,update,draw,dispose:()=>{trees.dispose();target.dispose();}};
}
export const items=[
  ['lantern-lake','国风 · 灯照重楼','temple','lantern-song','古风 中国风 宝塔 灯笼 黄昏 夕阳 建筑 夜景 江南 pagoda sunset'],
  ['ink-river','水墨 · 寒江独钓','ink','ink-song','国画 留白 中国风 山水 渔舟 红日 雾 宣纸 安静 chinese ink mist'],
  ['alpine-lake','写实 · 雪岭松湖','alpine','alpine-song','仿真 现实 雪山 森林 倒影 湖泊 自然 风景 松林 alpine realistic nature']
].map(([id,name,style,pair,tags])=>({id,name,tags,pair,group:'landscapes',period:12,build:T=>landscape(T,style)}));
