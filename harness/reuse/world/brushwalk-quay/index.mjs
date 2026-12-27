export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 function quay(T){
 const group=new T.Group()
 group.name='Rhône · moored boats and gas lamps'
 const {sin,cos,PI}=Math
 const hull=[],shine=[],lanterns=[]
 const blue=0x102751,ink=0x101e36,brass=0xb77d38
 function face(batch,c,a,b,d,e){
  const color=new T.Color(c)
  for(const [x,y,z] of e?[a,b,d,a,d,e]:[a,b,d])batch.push(x,y,z,color.r,color.g,color.b)
 }
 function post(batch,c,x,z,y,top,r0,r1,n=8){
  function point(i,r,h){const a=2*PI*i/n;return [x+r*cos(a),h,z+r*sin(a)]}
  for(let i=0;i<n;i++){
   face(batch,c,point(i,r0,y),point(i+1,r0,y),point(i+1,r1,top),point(i,r1,top))
   if(r1)face(batch,c,[x,top,z],point(i,r1,top),point(i+1,r1,top))
  }
 }
 function rope(a,b,dip){
  let last=a
  for(let i=1;i<=10;i++){
   const f=i*.1,p=a.map((v,k)=>v+(b[k]-v)*f)
   p[1]-=dip*4*f*(1-f)
   const high=([x,y,z])=>[x,y+.039,z]
   face(hull,0xe6b364,last,p,high(p),high(last))
   last=p
  }
 }
 function boat(x,z,length,width,angle,edge){
  // Planks follow a swept, hollow hull. The stern is broader than the bow.
  const pt=(u,h,v)=>[x+u*cos(angle)+v*sin(angle),h,z+v*cos(angle)-u*sin(angle)]
  const w=f=>width*(.035+.97*Math.pow(Math.max(0,1-f*f),.68))*(1+.18*f)
  const rim=f=>.61+.33*f*f-.08*f
  const at=(f,u,h)=>pt(w(f)*u,h,length*f)
  for(let i=0;i<24;i++){
   const f=i/12-1,g=(i+1)/12-1
   for(const side of [-1,1]){
    const strip=(batch,c,u,v,h,k)=>face(batch,c,at(f,side*u,h(f)),at(g,side*u,h(g)),at(g,side*v,k(g)),at(f,side*v,k(f)))
    strip(hull,blue,.68,1,()=>-.19,rim)
    strip(hull,ink,.92,.56,rim,()=>.18)
    strip(shine,i%4===1?0x6f968d:edge,1,.92,rim,rim)
    strip(shine,i%3?0x277188:0x20527b,1.005,.96,rim,t=>rim(t)-.09)
   }
   face(hull,i%3?ink:blue,at(f,-.65,.17),at(f,.65,.17),at(g,.65,.17),at(g,-.65,.17))
  }
  for(const f of [-.62,-.2,.22,.64]){
   face(hull,0xb16f35,at(f,-1,.56),at(f,1,.56),at(f+.085,1,.56),at(f+.085,-1,.56))
   face(shine,0xdba550,at(f,-1,.57),at(f,1,.57),at(f+.014,1,.57),at(f+.014,-1,.57))
  }
  for(const side of [-1,1]){
   face(hull,0x795139,pt(side*.28,.66,-2.5),pt(side*.35,.66,-2.5),pt(side*.74,.66,2.2),pt(side*.66,.66,2.2))
   face(hull,brass,pt(side*.63,.67,1.9),pt(side*.79,.67,1.9),pt(side*.97,.67,2.86),pt(side*.69,.67,2.86))
  }
  const bollard=-12.45
  post(hull,ink,bollard,z+5,-.8,1.53,.14,.11)
  post(shine,brass,bollard,z+5,1.43,1.5,.15,.15)
  rope(at(1,0,rim(1)),[bollard,1.37,z+5],.29)
 }
 boat(-10.55,-3.8,4.45,1.09,.125,0xe09439)
 boat(-7.98,-1.63,4.17,.96,.156,0xffcb5f)
 for(const side of [-1,1])for(let i=0;i<9;i++){
  const x=side*(14.2+1.28*sin(i*.79+side)),z=3-i*7.34+(side>0?1.3:-.6)
  const y=4.43+.28*sin(i*4.9)
  post(hull,ink,x,z,-.75,1.69,.33,.23)
  post(hull,blue,x,z,1.69,y-.61,.105,.065)
  post(hull,brass,x,z,y-.65,y-.47,.1,.36)
  post(shine,i%3?0xffcd4d:0xffac35,x,z,y-.47,y+.39,.31,.47,6)
  post(shine,0xfff7aa,x,z,y-.27,y+.23,.39,.47,6)
  post(hull,ink,x,z,y+.39,y+.49,.55,.53)
  post(hull,blue,x,z,y+.49,y+.8,.54,.065)
  post(hull,brass,x,z,y+.8,y+.97,.067,.018)
  lanterns.push([x,y,z])
 }
 for(const batch of [hull,shine]){
  const geometry=new T.BufferGeometry()
  const data=new T.InterleavedBuffer(new Float32Array(batch),6)
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
  geometry.setAttribute('color',new T.InterleavedBufferAttribute(data,3,3))
  geometry.computeVertexNormals()
  const Material=batch===shine?T.MeshBasicMaterial:T.MeshLambertMaterial
  group.add(new T.Mesh(geometry,new Material({vertexColors:true,side:T.DoubleSide})))
 }
 // A translucent shell around each lamp gives a golden aureole in both views.
 const glow=new T.InstancedMesh(new T.SphereGeometry(2.2,16,12),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
    varying float light;
    void main(){
     vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
     float k=max(0.,dot(normalMatrix*normal,normalize(-p.xyz)));
     light=pow(k,8.)*(1.-smoothstep(43.,111.,-p.z));
     gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`
    varying float light;
    void main(){gl_FragColor=vec4(1.,.52,.087,light*.68);}`
 }),lanterns.length)
 lanterns.forEach((p,i)=>glow.setMatrixAt(i,new T.Matrix4().makeTranslation(...p)))
 group.add(glow)
 return group
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 
 const object=quay(T);scene.add(object);
 
 const box3=new T.Box3().setFromObject(object);
 // Normal matrix must be normalized when scaling a local world.
 object.traverse(o=>{if(o.isInstancedMesh)o.material.vertexShader=o.material.vertexShader.replace('normalMatrix*normal','normalize(normalMatrix*normal)')});
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}