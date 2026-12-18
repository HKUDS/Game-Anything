// Wind-sculpted cloud banks. Each bank is a closed sweep with a fluted surface,
// separate curls and short, raised strokes. All positions are in world space.
export function clouds(T,scene){
  const {sin,cos,PI,abs,pow}=Math, tau=PI*2
  let seed=6327
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const group=new T.Group()
  group.name='Rolling cloud banks'
  group.visible=false
  scene.add(group)
  const uniforms={time:{value:0},amount:{value:0},haze:{value:new T.Color(0xf1e1c8)}}
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.FrontSide,
    vertexShader:`
      uniform float time;
      attribute vec4 paint;
      varying vec4 ink;
      varying vec3 n;
      varying vec3 ray;
      void main(){
        vec3 p=position;
        p.x+=1.21*sin(.133*time+.065*p.z)+.38*sin(.23*time+.17*p.y);
        p.y+=.25*sin(.21*time+.13*p.x+.18*p.z);
        vec4 world=modelMatrix*vec4(p,1.);
        ray=cameraPosition-world.xyz;
        n=normal;
        ink=paint;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec4 ink;
      varying vec3 n;
      varying vec3 ray;
      uniform float amount;
      uniform vec3 haze;
      void main(){
        float d=length(ray);
        float visibility=smoothstep(6.,17.,d)*(1.-smoothstep(109.,188.,d));
        // Wax-like ridges follow the flowing cross-section. Modulate each band
        // along its length so the pigment separates into discrete knife marks.
        float u=ink.x, v=ink.y;
        float curl=2.7*sin(14.*u+1.8*v)+1.9*cos(23.*u-v)+.53*sin(56.*u+5.*v);
        float band=sin(v*28.+curl)+.41*sin(v*62.+curl*2.+36.*u);
        float marks=smoothstep(.42,1.27,band)*smoothstep(-.57,.76,sin(74.*u+curl+11.*v));
        vec3 N=n*inversesqrt(max(.00001,dot(n,n)));
        float sheen=dot(N,normalize(vec3(-.49,.79,.36)));
        float edge=smoothstep(.01,.56,abs(dot(N,normalize(ray))));
        float light=clamp(.59+.37*sheen+.167*ink.z+.067*band,0.,1.);
        vec3 col=mix(vec3(.451,.485,.701),vec3(.773,.828,.899),smoothstep(.0,.57,light));
        col=mix(col,vec3(1.,.973,.837),smoothstep(.42,.88,light));
        col+=vec3(.085,.074,.049)*marks;
        if(ink.w>1.){
          col=mix(vec3(.67,.718,.884),vec3(1.,.989,.892),clamp(ink.z,0.,1.));
          edge=1.;
        }
        col=mix(col,haze,.48*smoothstep(42.,163.,d));
        float alpha=ink.w>1.?ink.w-1.:ink.w;
        gl_FragColor=vec4(col,amount*visibility*alpha*(.19+.81*edge));
      }`
  })
  material.forceSinglePass=true

  const rows=[]
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  let xyz,paint,indices
  function add(p,u,v,light,opacity){
    xyz.push(p.x,p.y,p.z)
    paint.push(u,v,light,opacity)
  }
  // Subdivide along the centreline rather than across the screen: even the
  // detached wisps have depth when the bird flies beside them.
  function stroke(path,width,tone,density,count){
    const first=xyz.length/3
    for(let j=0;j<=count;j++){
      const u=j/count, a=path(u), tangent=path(u+.001).sub(path(u-.001)).normalize()
      const breadth=width*pow(Math.max(0,sin(PI*u)),.58)*(.91+.09*sin(21*u))
      const side=V(-tangent.y,tangent.x,.21*sin(PI*2*u)).normalize().multiplyScalar(breadth)
      add(a.clone().sub(side),u,0,tone-.14,1+density)
      add(a.clone().add(side),u,1,tone,1+density)
      if(j){
        const k=first+2*j
        indices.push(k-2,k,k-1,k-1,k,k+1)
      }
    }
  }
  function bank(cx,cy,cz,length,h,depth,angle,opacity,detail){
    const phase=random()*tau, bend=random()*2-1
    const a=cos(angle),b=sin(angle)
    function local(x,y,z){return V(cx+x*a-z*b,cy+y,cz+x*b+z*a)}
    const wave=u=>.24*sin(7*u+phase)+.18*sin(14*u+phase*.5)+.14*cos(4*u)
    function point(u,v,extra=0){
      const middle=Math.max(0,sin(PI*u))
      const flare=pow(middle,.58)
      const lobe=.26*sin(18*u+phase)+.13*cos(32*u-1.2)+.07*sin(49*u+phase)
      const height=h*flare*(1+wave(u)+lobe)
      const curl=v+.53*sin(u*8+phase)+.35*cos(17*u+phase)*flare
      const feather=1+.054*sin(curl*7+17*u)+.03*cos(13*curl-7*u)
      const lift=sin(curl)*(sin(curl)>0?1:.53)
      const x=length*(u-.5)+.27*height*lift
      const y=h*(wave(u)+.42*bend*(u-.5))+(height+extra)*lift*feather
      const z=depth*(.41*sin(6*u+phase)+.2*sin(13*u))+(depth*flare+extra)*cos(curl)*feather
      return local(x,y,z)
    }
    const cols=detail?68:52, around=detail?20:16, first=xyz.length/3
    for(let i=0;i<=cols;i++)for(let j=0;j<=around;j++){
      const u=i/cols,v=tau*j/around
      const p=point(u,v)
      add(p,u,v,(p.y-cy)/h,opacity* Math.min(1,12*u,12*(1-u)))
      if(i&&j){
        const k=first+i*(around+1)+j,prev=k-around-1
        indices.push(prev-1,k-1,prev,prev,k-1,k)
      }
    }
    // Curving highlights and broken shadows physically trace the cloud surface.
    const count=detail?67:42
    for(let j=0;j<count;j++){
      const start=.025+random()*.814,run=Math.min(.973-start,.053+random()*.213)
      const v=(random()-.39)*3.1,twist=(random()-.5)*1.07
      const brightness=.68+.45*sin(v+wave(start))+.16*random()
      stroke(u=>point(start+u*run,v+u*twist,.061*h),h*(.007+.029*random()),
        brightness,opacity*(.28+.54*random()),8)
    }
    // A loose hooked end, with two neighbouring sweeps echoing the same gust.
    const hook=.26+random()*.47,sign=bend>0?1:-1
    const center=point(hook,.62,.01)
    for(let j=0;j<3;j++){
      stroke(u=>{
        const angle=sign*(u*4.66-.76)-.28
        const r=h*(.94-.69*u+j*.094)
        const x=r*cos(angle)*1.56-sign*h*4.1*(1-u)**4
        const y=r*sin(angle)*.69+h*(.45-.35*(1-u))
        return center.clone().add(V(x*a,y,x*b+.46*depth+.38*h*u))
      },h*(.036-.006*j),.96-.19*j,opacity*.73,28)
    }
    for(let i=0;i<4;i++){
      const k=(i-2)*.095,slant=.58+.54*random()
      stroke(u=>local((u-.5)*length*slant,h*(-.61+k+wave(.94*u)*.94),depth*.51),
        h*(.012+.026*random()),.58+.36*random(),opacity*.68,26)
    }
  }
  // Bank depth is bounded. A recycled row is fully behind the camera before
  // the move and outside the far fade when it reappears. No advancing UVs.
  const spacing=33,period=264
  for(let i=0;i<8;i++){
    xyz=[];paint=[];indices=[]
    const side=i%2?1:-1
    bank(side*(28+random()*10),18.67+random()*6,0,29+random()*8,3.2+random()*2.16,
      4.3+random()*2.11,side*(.38+.25*random()),.91,true)
    bank(-side*(35+random()*20),23+random()*14,-6,41+random()*19,3.45+random()*4.3,
      5+random()*3.61,-side*.28,.83,false)
    if(i%2===1){
      bank(side*(random()*26-13),33+random()*12,5,58+random()*22,4.12+random()*2.5,
        6+random()*3.63,.16,.69,false)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geometry.setAttribute('paint',new T.Float32BufferAttribute(paint,4))
    geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere()
    geometry.boundingSphere.radius+=2
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Curling cirrus '+i
    group.add(mesh);rows.push(mesh)
  }
  xyz=paint=indices=null
  return function update(t,z,amount){
    group.visible=amount>0
    if(!group.visible)return
    uniforms.time.value=t
    uniforms.amount.value=amount
    if(scene.fog?.color)uniforms.haze.value.copy(scene.fog.color).convertLinearToSRGB()
    for(let i=0;i<rows.length;i++){
      const base=-i*spacing
      const mesh=rows[i]
      mesh.position.z=base+period*Math.floor((z+43-base)/period)
      const depth=z-mesh.position.z
      mesh.visible=depth>-32 && depth<215
      mesh.renderOrder=-10-depth/256
    }
  }
}
