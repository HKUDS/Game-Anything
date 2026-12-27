export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function orchard(T,scene){
  const {sin,cos,PI}=Math, turn=2*PI
  let seed=426128
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const choose=palette=>palette[Math.floor(random()*palette.length)]
  const bark=[0x223448,0x323340,0x473733,0x625339,0x285052,0x987343]
  const strokes=[0xb1985e,0x798256,0x47696a,0x192e41,0x577f7c]
  const spring=[0xfde1ce,0xffefdf,0xf8c6b9,0xfff9dd,0xffefc6,0xfff8ef]
  const silver=[0x6e964c,0x8ea95f,0x447b76,0xc3c366,0x739a80,0x9eb49a]
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{
    now:{value:0}, season:{value:0}, amount:{value:0}
  }])
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:true,vertexColors:true,fog:true,uniforms,
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 summer;
      attribute vec3 shape;
      attribute float flutter;
      uniform float now, season;
      varying vec3 tint;
      varying float depth;
      void main(){
        tint=mix(color,summer,season);
        vec3 p=position+shape*season;
        p.x+=flutter*(.112*sin(now*1.56+p.y*.58+p.z*.41)+.041*cos(now*2.21+p.x));
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        depth=-mvPosition.z;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 tint;
      varying float depth;
      uniform float amount;
      void main(){
        float fade=1.-smoothstep(76.,98.,depth);
        if(fade<=.001)discard;
        gl_FragColor=vec4(tint,amount*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  material.forceSinglePass=true
  const origin=new T.Group()
  origin.name='Almond and olive groves'
  origin.visible=false
  scene.add(origin)
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  const pigments=new Map()
  function paint(hex){
    if(!pigments.has(hex))pigments.set(hex,new T.Color(hex))
    return pigments.get(hex)
  }
  const rows=[]
  let data
  function vertex(p,c,o=c,motion=0,shift){
    const edge=x=>Math.sign(x)*Math.max(9.75,Math.abs(x))
    const x=edge(p.x)
    data.position.push(x,p.y,p.z)
    data.color.push(c.r,c.g,c.b)
    data.summer.push(o.r,o.g,o.b)
    data.flutter.push(motion)
    data.shape.push(shift?edge(p.x+shift.x)-x:0,shift?.y??0,shift?.z??0)
  }
  // A palette-knife mark has a bright ridge and a darker trailing edge.
  // Its lozenge stretches into a narrow leaf as olive pigments replace pink.
  function dab(p,dx,dy,dz,w,rose,olive,motion=1,stretch=1){
    const a=V(dx,dy,dz),b=V(-dy,dx,0).normalize().multiplyScalar(w)
    const start=data.flutter.length,c=paint(rose),o=paint(olive)
    const dark=c.clone().multiplyScalar(.77),shade=o.clone().multiplyScalar(.68)
    const stem=p.clone().addScaledVector(a,-.1)
    const extra=a.clone().multiplyScalar(stretch-1)
    vertex(stem,c,o,motion)
    vertex(p.clone().addScaledVector(a,.42).add(b),c,o,motion,extra.clone().multiplyScalar(.42))
    vertex(p.clone().add(a),c,o,motion,extra)
    vertex(p.clone().addScaledVector(a,.52).sub(b),dark,shade,motion,extra.clone().multiplyScalar(.52))
    const mid=p.clone().addScaledVector(a,.53)
    mid.z+=.44*w
    vertex(mid,c,o,motion,extra.clone().multiplyScalar(.53))
    for(let i=0;i<4;i++)data.index.push(start+i,start+(i+1)%4,start+4)
  }
  function stem(points,radii,sides){
    // Ring frames follow the tangent through each irregular elbow.
    const frames=[]
    let normal=V(0,0,1)
    points.forEach((p,j)=>{
      const along=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize()
      const u=along.clone().cross(normal).normalize()
      normal=u.clone().cross(along).normalize()
      frames.push(Array.from({length:sides},(_,k)=>{
        const angle=turn*k/sides+j*.23
        return p.clone().addScaledVector(u,cos(angle)*radii[j]).addScaledVector(normal,sin(angle)*radii[j])
      }))
    })
    for(let i=1;i<frames.length;i++)for(let k=0;k<sides;k++){
      const next=(k+1)%sides,a=frames[i-1][k],b=frames[i-1][next],c=frames[i][next],d=frames[i][k]
      const tint=paint(bark[(k+Math.floor(random()*2))%bark.length])
      const n=data.flutter.length
      for(const p of [a,b,c,d])vertex(p,tint)
      data.index.push(n,n+1,n+2,n,n+2,n+3)
      if(sides>4){
        const m=a.clone().lerp(b,.39)
        m.z+=.026
        const delta=d.clone().sub(a).multiplyScalar(.94)
        const hue=choose(strokes)
        dab(m,delta.x,delta.y,delta.z,.084*radii[i-1],hue,hue,0)
      }
    }
  }
  function spray(p,h,angle,detail){
    // Deep, curling olive underpainting punctuated by scattered flecks of sunlight.
    const leaves=detail?19:11
    for(let i=0;i<leaves;i++){
      const a=turn*i/leaves, r=Math.sqrt(random())
      const x=1.09*r*cos(a)*h,y=.64*r*sin(a)*h
      const base=p.clone().add(V(x,y,(random()-.5)*h))
      const line=angle+.75*sin(a)+random()*.31
      const l=(.34+random()*.62)*h
      const under=i<leaves*.48
      const cool=under?choose([0x174445,0x215965,0x286459]):choose([0x74a081,0x388579,0x95aa6a])
      const color=under?choose([0x284d42,0x244557,0x346358]):choose(silver)
      dab(base,l*cos(line),l*sin(line),.14*h,h*(under?.195:.094),cool,color,.78,1.55)
    }
    const count=detail?9:5
    for(let i=0;i<count;i++){
      const a=i*2.4,u=random()
      const center=p.clone().add(V(cos(a)*.94*h*u,sin(a)*.72*h*u,(.38+random()*.4)*h))
      const size=(.16+random()*.19)*h
      const tint=choose(spring)
      for(let j=0;j<5;j++){
        const t=a+turn*j/5,dx=size*cos(t),dy=size*sin(t)
        dab(center,dx,dy,.034,size*.43,j===2?0xf3a695:tint,choose(silver),1,1.95)
      }
      dab(center.clone().add(V(-size*.27,-size*.19,.063)),.58*size,.44*size,.018,.29*size,
        0xe7a22e,0xe1cb65,1,1.38)
    }
  }
  function tree(side,x,z,h,detail){
    // Keep branches out of the nine-metre flight corridor, even at full sway.
    const at=(dx,y,dz)=>V(side*Math.max(11.65,x+dx*h),h*y,z+dz*h)
    const bend=(random()-.52)*.2
    const trunk=[at(0,-.29,0),at(-.027,.19,.012),at(.05,.32,-.035),
      at(bend,.48,.016),at(bend-.084,.62,.038),at(.084,.76,0)]
    stem(trunk,[.092,.061,.046,.042,.031,.011].map(r=>r*h),7)
    const count=detail?6:4
    for(let i=0;i<count;i++){
      const root=trunk[2+i%3],az=i*2.4+side*.3
      const reach=.32+random()*.19
      const end=at(cos(az)*reach,.61+.36*random(),sin(az)*reach)
      const elbow=root.clone().lerp(end,.59).add(V(side*h*.07,-.098*h,.057*h))
      const spur=elbow.clone().lerp(end,.56).add(V(-side*h*.049,.018*h,0))
      stem([root,elbow,spur,end],[.028,.021,.012,.005].map(r=>r*h),5)
      for(let j=0;j<3;j++){
        const base=j===0?elbow:j===1?spur:end
        const dx=(random()-.54)*.39,dy=.06+random()*.18
        const tip=base.clone().add(V(h*dx,h*dy,h*(random()-.5)*.26))
        tip.x=side*Math.max(11.58,Math.abs(tip.x))
        const joint=base.clone().lerp(tip,.54).add(V(side*h*.034,-.041*h,0))
        stem([base,joint,tip],[.012*h,.007*h,.002*h],4)
        spray(tip,h*(.076+random()*.045),Math.atan2(dy,dx),detail)
      }
    }
  }
  // One geometry per row, with both seasons baked into vertex attributes.
  for(let i=0;i<6;i++){
    data={position:[],color:[],summer:[],shape:[],flutter:[],index:[]}
    for(const side of [-1,1]){
      tree(side,12.4+random()*1.8,(side===1?4:-4)+random()*2,9+random()*4.9,true)
      tree(side,22.2+random()*4.1,random()*13-6,7.3+random()*5.1,false)
    }
    const geometry=new T.BufferGeometry()
    for(const key of ['position','color','summer','shape','flutter']){
      geometry.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='flutter'?1:3))
    }
    geometry.setIndex(data.index)
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius+=2
    const mesh=new T.Mesh(geometry,material.clone())
    mesh.name='Orchard row '+i
    origin.add(mesh);rows.push(mesh)
  }
  data=null

  // A shallow veil of loose petals on either side of the route. Each petal rotates
  // independently in a periodic breeze, at its own fixed world-space depth.
  const petalGeo=new T.BufferGeometry(), petalPos=[], petalUV=[], phase=[]
  for(let i=0;i<460;i++){
    const x=(i%2?1:-1)*(2.9+random()*15),y=2+random()*15,z=random()*66,k=random()*turn
    for(const [u,v] of [[0,1],[-1,0],[0,-1],[0,1],[0,-1],[1,0]]){
      petalPos.push(x,y,z);petalUV.push(u,v);phase.push(k)
    }
  }
  petalGeo.setAttribute('position',new T.Float32BufferAttribute(petalPos,3))
  petalGeo.setAttribute('uv',new T.Float32BufferAttribute(petalUV,2))
  petalGeo.setAttribute('phase',new T.Float32BufferAttribute(phase,1))
  const petalMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{now:uniforms.now,season:uniforms.season,amount:uniforms.amount,z:{value:0}},
    vertexShader:`
      attribute float phase;
      uniform float now,season,z;
      varying float light;
      varying float alpha;
      void main(){
        vec3 p=position;
        float depth=mod(z-p.z+9.,66.)-9.;
        p.z=z-depth;
        float a=phase+now*(.87+.3*sin(phase)),c=cos(a),s=sin(a);
        p.x+=1.86*s+.53*sin(a*2.+position.y);
        p.y+=1.38*c;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vec2 petal=uv*vec2(.051+.03*sin(2.*a),.097+.031*season);
        mv.xy+=mat2(c,-s,s,c)*petal;
        light=.72+.28*c;
        alpha=(1.-smoothstep(33.,56.,depth))*smoothstep(.45,2.,-mv.z);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float season,amount;
      varying float light;
      varying float alpha;
      void main(){
        vec3 ink=mix(vec3(1.,.94,.83),vec3(.85,.89,.47),season);
        gl_FragColor=vec4(ink*light,alpha*amount*(1.-.73*season));
      }`
  })
  petalMat.forceSinglePass=true
  const petals=new T.Mesh(petalGeo,petalMat)
  petals.name='Windblown petals';petals.frustumCulled=false;petals.renderOrder=4
  origin.add(petals)

  return function update(t,z,{sample,blossom,olive}){
    uniforms.now.value=t
    uniforms.amount.value=blossom+olive
    uniforms.season.value=olive/Math.max(.001,blossom+olive)
    petals.visible=uniforms.amount.value>0
    petalMat.uniforms.z.value=z
    origin.visible=petals.visible
    for(let i=0;i<rows.length;i++){
      const base=-22*i,row=rows[i],u=row.material.uniforms
      row.position.z=base+132*Math.floor((z+20-base)/132)
      const d=-row.position.z,a=sample(d,'blossom'),b=sample(d,'olive')
      row.visible=a+b>.06
      if(!row.visible)continue
      origin.visible=true
      u.now.value=t
      u.amount.value=1
      u.season.value=b/(a+b)
      row.scale.y=.52+.48*(a+b)
    }
  }
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const move=orchard(T,scene)
 parent.add(scene);
 return {root:scene,
 update(t,phase=1){move(t,camera.position.z,{sample:(_,name)=>name==="blossom"?1-phase:phase,blossom:1-phase,olive:phase})},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}