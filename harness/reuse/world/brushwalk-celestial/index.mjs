export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function constellations(T, scene) {
  const {PI,sin,cos,exp,pow,abs,max} = Math;
  const tau=2*PI;
  let seed=60738;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=palette=>palette[Math.floor(rand()*palette.length)];
  const palette=(...colors)=>colors.map(hex=>new T.Color(hex));
  const depth=palette(0x122c64,0x113470,0x0f2151,0x214685,0x23518c,0x142558,0x25437d);
  const mid=palette(0x2d5797,0x3267ae,0x3775a6,0x3869a1,0x284585,0x3967a6);
  const surf=palette(0x6dabc7,0x87c1ce,0xa3cecf,0x78abc4,0x5f99ca,0x5993bc,0xc4ded9);
  const lemon=palette(0xffda54,0xffc439,0xffec94,0xe9a83a,0xfff3aa,0xffb837);
  const straw=palette(0xb0b68a,0x99b5ae,0xf9d568,0xeddd95,0x82b5b3);
  const vault=new T.Group();
  vault.name='Night currents';
  vault.visible=false;
  scene.add(vault);
  const currents={value:0},strength={value:0},clock={value:0};
  // A unit measures one arc unit at radius 160, including for the nearer
  // streams. Their different depths supply lateral parallax in banked turns.
  function spherical(x,y,r) {
    const a=x/160,b=y/160;
    return [r*sin(a)*cos(b),9+r*sin(b),-r*cos(a)*cos(b)];
  }

  const xyz=[],rgba=[],idx=[];
  function vertex(p,c,v,a){
    xyz.push(...p);rgba.push(c.r*v,c.g*v,c.b*v,a);
  }
  // A dab has a raised, lighter spine, two chipped edges and a trailing point.
  function dab(x,y,r,angle,length,width,c,alpha,bow=0){
    const ux=cos(angle),uy=sin(angle),z=r+1.48*(rand()-.5);
    const shade=.81+rand()*.33;
    const start=xyz.length/3;
    for(let i=0;i<4;i++){
      const u=i/3;
      const center=(u-.5)*length;
      const h=width*[.13,.51,.38,.037][i];
      for(let j=-1;j<=1;j++){
        const v=h*j*(.63+.58*rand())+bow*sin(PI*u);
        const point=spherical(x+center*ux-v*uy,y+center*uy+v*ux,z+(j===0?-h*.35:0));
        vertex(point,c,shade*(j===0?1.23:j<0 ? .75 : 1.02),alpha*(j===0?1:.84));
      }
      if(i>0)for(let j=0;j<2;j++){
        const k=start+3*(i-1)+j;
        idx.push(k,k+1,k+3,k+1,k+4,k+3);
      }
    }
  }
  const stars=[
    // Angular location, luminous radius. The last body is the moon.
    [-137,36,1.4],[-111,23,1.8],[-96,58,1.25],[-81,40,2.65],
    [-69,58,1.26],[-53,50,1.45],[-44,23,1.16],[-30,61,1.88],
    [-4,54,1.57],[11,65,1.24],[25,38,1.1],[51,22,1.83],
    [65,49,2.42],[90,31,1.35],[107,59,1.12],[135,41,1.66],[32,43,7.4],
  ];

  // Marks in the deep blue layer bend around the centres of the sky currents.
  for(let i=0;i<3920;i++){
    const x=rand()*320-160,y=rand()*92-4;
    let a=.18*sin(x*.084+y*.067)+.19*cos(y*.27);
    for(const [cx,cy,w] of [[-21,38,34],[12,29,16],[34,53,18],[-81,40,18]]){
      const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);
      if(d<w)a=Math.atan2(dx,-dy)+.1*sin(d*.61);
    }
    dab(x,y,205,a+.12*(rand()-.5),1.7+rand()*6,.32+rand()*1.17,
      pick(rand()<.23?mid:depth),.33+rand()*.43,.12);
  }
  // Bundle many adjacent arcs into a broad current. Each filament follows
  // the tangent of the same centreline, with its own broken rhythm.
  function current(path,n,radius,width,brightness) {
    for(let row=-9;row<=9;row++){
      const flow=row/9, bright=exp(-flow*flow*2.3)*(.48+.52*rand());
      const hue=abs(flow)>.76?depth:bright>.48?surf:mid;
      for(let j=0;j<n;j++){
        if(rand()<.13)continue;
        const t=(j+rand())/n, [x,y,size]=path(t),[u,v]=path(t+.001);
        const a=Math.atan2(v-y,u-x);
        const spread=size*width;
        const off=spread*(flow+.032*sin(t*31+row)+.068*(rand()-.5));
        const tone=pick(rand()<.1?mid:hue);
        dab(x-sin(a)*off,y+cos(a)*off,radius+flow*3,a,
          (.77+rand()*.87)*max(1.3,Math.hypot(u-x,v-y)*1000/n),
          max(.16,spread*(.083+.132*rand())),tone,
          brightness*(.47+.49*rand()),(.5-rand())*.14);
      }
    }
  }
  function curl(x,y,r,a,turns,width,depth) {
    current(t=>{
      const phase=a+turns*t*tau, d=r*pow(max(0,1-t),1.13)+.36;
      return [x+d*cos(phase),y+d*.8*sin(phase),.13+.87*(1-t)];
    },65,depth,width,.95);
  }
  current(t=>[-147+103*t,13+5.6*sin(t*8.1)+16*t**5,.7+.23*sin(t*8)],44,187,6,.83);
  current(t=>[-145+290*t,11.1+4.5*sin(12*t)+2*sin(28*t)+27*exp(-((t-.8)**2)*65),.7+.31*sin(16*t)],100,179,6.4,.78);
  current(t=>[-45+92*t,24+5.3*cos(t*8+1.7)+1.8*sin(t*13),.56+.43*sin(PI*t)],45,172,4.6,.83);
  curl(-21,38,24,3.46,-1.62,6.1,165);
  curl(12,29,11,.15,1.33,3.36,160);

  for(const [x,y,r] of stars){
    const moon=r>5;
    for(let k=0;k<11;k++){
      const d=r*(moon?1+k*.145:1.1+k*.29);
      const n=Math.ceil(tau*d/(moon?3.4:1.54));
      const c=k<3?lemon:k<6?straw:k<8?surf:mid;
      for(let j=0;j<n;j++){
        if(rand()<.16)continue;
        const a=(j+.49*rand())*tau/n+.18*k;
        const arc=d+(rand()-.5)*r*.17+.12*sin(a*4);
        dab(x+arc*cos(a),y+arc*sin(a),156+k*.67,a+PI/2+.19*(rand()-.5),
          tau*d/n*(.68+.69*rand()),(moon?1.24:.65)*(.5+rand()),pick(c),.88-.045*k,
          -.083*d*(tau/n)**2);
      }
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geom.setAttribute('paint',new T.Float32BufferAttribute(rgba,4));
  geom.setIndex(idx);
  const strokes=new T.Mesh(geom,new T.ShaderMaterial({
    uniforms:{strength:currents,clock},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 paint;
      varying vec4 pigment;
      uniform float clock;
      void main(){
        pigment=paint;
        vec3 p=position;
        p.y+=.29*sin(.27*clock+.08*p.x+.04*p.y);
        p.x+=.37*cos(.24*clock+.053*p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 pigment;
      uniform float strength;
      void main(){
        gl_FragColor=vec4(pigment.rgb,pigment.a*strength);
        #include <colorspace_fragment>
      }`,
  }));
  strokes.name='Brush currents';
  strokes.renderOrder=-35;
  vault.add(strokes);

  // A second, translucent sphere around each body scatters light. Its
  // falloff is given by the angle of the surface to the actual eye ray.
  const moonlight={value:0};
  const sphere=new T.SphereGeometry(1,40,24);
  sphere.setAttribute('starInfo',new T.InstancedBufferAttribute(
    new Float32Array(stars.flatMap(([, ,r],i)=>[r,i])),2));
  for(const glow of [true,false]){
    const material=new T.ShaderMaterial({
      uniforms:{clock,strength,moonlight},transparent:true,depthWrite:false,
      blending:glow?T.AdditiveBlending:T.NormalBlending,
      vertexShader:`
        attribute vec2 starInfo;
        varying vec2 info;
        varying vec3 eye, surface;
        void main(){
          vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
          eye=-p.xyz;
          surface=normalMatrix*normal;
          info=starInfo;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 info;
        varying vec3 eye, surface;
        uniform float strength, clock, moonlight;
        void main(){
          vec3 n=normalize(surface);
          float f=clamp(dot(n,normalize(eye)),0.,1.);
          float radius=sqrt(max(0.,1.-f*f));
          bool moon=info.x>5.;
          float visibility=moon?moonlight:strength;
          float pulse=moon?1.:.94+.06*sin(clock*1.4+info.y*2.39);
          ${glow?`
            float a=pow(1.-radius,2.2)*pulse;
            vec3 hue=mix(vec3(1.,.64,.18),vec3(.33,.52,.54),smoothstep(.18,.8,radius));
            gl_FragColor=vec4(hue,visibility*a*.8);
          `:`
            float phase=dot(n,normalize(vec3(.84,.32,-.36)));
            float grain=sin(phase*43.+2.*sin(n.y*7.))+sin(phase*112.+n.x*23.);
            float lit=smoothstep(-.1,.09,phase+.023*grain);
            vec3 shade=mix(vec3(.98,.51,.065),vec3(1.,.85,.22),lit);
            shade+=.055*grain*vec3(.4,1.,.4)+.2*max(0.,phase);
            vec3 sun=mix(vec3(1.,.54,.06),vec3(1.,.98,.63),smoothstep(.15,.9,f));
            gl_FragColor=vec4((moon?shade:sun)*pulse,visibility);
          `}
          #include <colorspace_fragment>
        }`,
    });
    const bodies=new T.InstancedMesh(sphere,material,stars.length);
    bodies.name=glow?'Stellar halos':'Moon and stars';
    stars.forEach(([x,y,r],i)=>{
      const size=r*(glow?(r>5?3.1:5.5):.94);
      bodies.setMatrixAt(i,new T.Matrix4().makeScale(size,size,size).setPosition(...spherical(x,y,151)));
    });
    bodies.renderOrder=glow?-34:-33;
    vault.add(bodies);
  }
  return function update(t,z,amount,swirl){
    strength.value=T.MathUtils.smoothstep(amount,0,1);
    moonlight.value=strength.value*swirl;
    currents.value=moonlight.value;
    vault.visible=strength.value>0;
    vault.position.z=z;
    clock.value=t;
  };
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const move=constellations(T,scene)
 parent.add(scene);
 return {root:scene,
 update(t,phase=1){move(t,camera.position.z,1,phase)},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}