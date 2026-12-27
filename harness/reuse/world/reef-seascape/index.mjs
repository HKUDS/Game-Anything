export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 let seed=195;
function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const o=new T.Mesh(geo,color)
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
}
const noise=`
float h(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.54+n(p*2.11)*.26+n(p*4.52)*.13+n(p*9.6)*.07;}
`;
function sea(clock){
 const water=new T.ShaderMaterial({uniforms:{t:clock},side:T.BackSide,
 vertexShader:`varying vec3 D;void main(){D=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:noise+`varying vec3 D;uniform float t;
 void main(){
  vec3 d=normalize(D);
  float depth=smoothstep(-.47,.38,d.y);
  vec3 c=mix(vec3(.003,.012,.06),vec3(.006,.33,.41),depth*depth);
  vec2 sun=vec2(.126,.341);
  float r=length((d.xy-sun)*vec2(.8,1.18));
  float u=(d.x-.155)/max(.21,.59-d.y);
  float k=fb(vec2(u*10.+.24*sin(t*.31),t*.11))+.13*n(vec2(71.*u,t*.38));
  float rays=pow(k,4.)*exp(-r*3.2);
  c+=vec3(.53,1.5,1.)*rays;
  c+=vec3(1.,1.18,.8)*exp(-r*8.)+vec3(.025,.33,.33)*exp(-r*3.3);
  if(d.y>.135){
   vec2 p=d.xz*3.6/max(.05,d.y);
   float a=fb(p*.72+fb(p+t*.17)*2.9-t*.13);
   float b=fb(p*1.48+a*2.6+t*.19);
   c+=vec3(.74,.91,.72)*(a+b-.86+2.*pow(b,6.))*smoothstep(.142,.47,d.y);
  }
  c*=1.-.49*smoothstep(.21,.72,length(d.xy));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`})
 mesh(scene,new T.SphereGeometry(94,36,20),water)
 const ridge=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{t:clock},
 vertexShader:`varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
 fragmentShader:noise+`varying vec3 P,N;uniform float t;void main(){
  float dist=length(P-cameraPosition);
  float top=max(0.,dot(normalize(N),normalize(vec3(.2,1.,-.38))));
  float moss=fb((P.xz+P.y)*2.4)+.19*n(P.xy*43.);
  vec3 c=mix(vec3(.003,.011,.047),vec3(.003,.146,.14),top*moss);
  float a=smoothstep(-.47,.38,normalize(P-cameraPosition).y);vec3 haze=mix(vec3(.003,.012,.06),vec3(.006,.33,.41),a*a);c=mix(c,haze,smoothstep(9.,36.,dist));
  gl_FragColor=vec4(c,1.-smoothstep(14.,34.,dist-max(0.,cameraPosition.z-10.)));
  #include <colorspace_fragment>
 }`})
 const g=new T.PlaneGeometry(1,1,300,190),pos=g.attributes.position
 function bed(x,z){
  const d=Math.min(1,Math.max(0,(Math.abs(x+1.2*Math.sin(.6*z))-2+z*.16)/8))
  return -5.4+.19*Math.cos(x*.8+z)+d*d*(3.2+.34*Math.max(0,-z)+1.65*Math.sin(z*.79+x*.24)+.53*Math.sin(x*2.8-z*.84)+.18*Math.cos(x*6+z*5))
 }
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i)*74,z=-pos.getY(i)*46-17
  pos.setXYZ(i,x,bed(x,z),z)
 }
 g.computeVertexNormals();mesh(scene,g,ridge).renderOrder=-1
 const forest=new T.BufferGeometry(),verts=[],st=[],ix=[]
 for(let j=0;j<880;j++){
  const z=5-rng()*24,x=(rng()-.5)*40,y=bed(x,z)
  if(Math.abs(x)<4.9-z*.28)continue
  const l=.6+rng()**2*3.25,w=.026+rng()*.12
  for(let k=0;k<=18;k++){
   const f=k/18,a=verts.length/3
   for(const d of [-1,1]){
    verts.push(x+d*w*(1.-f*f)+.24*Math.sin(j+f*6)*f,y-.2+l*f,z+.23*Math.cos(6*f+j))
    st.push((d+1)*.5,f)
   }
   if(k)ix.push(a-2,a-1,a,a,a-1,a+1)
  }
 }
 forest.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 forest.setAttribute('uv',new T.Float32BufferAttribute(st,2));forest.setIndex(ix)
 mesh(scene,forest,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:clock},side:T.DoubleSide,
 vertexShader:`uniform float t;varying vec2 p;varying float z,opacity;void main(){
 vec3 b=position;b.x+=uv.y*uv.y*.44*sin(t*1.1+.36*b.x+b.z+uv.y*5.);
 p=uv;z=b.z;opacity=1.-smoothstep(13.,31.,length(b-cameraPosition)-max(0.,cameraPosition.z-10.));gl_Position=projectionMatrix*viewMatrix*vec4(b,1.);}`,
 fragmentShader:`varying vec2 p;varying float z,opacity;void main(){
 vec3 c=mix(vec3(.002,.006,.023),vec3(.009,.129,.122),p.y*(.66+.3*sin(z*14.)));
 c=mix(c,vec3(.006,.086,.144),smoothstep(1.,17.,-z));
 gl_FragColor=vec4(c,opacity*smoothstep(0.,.33,p.y));
 #include <colorspace_fragment>
 }`}))
 const motes=new T.BufferGeometry(),points=[]
 for(let i=0;i<2600;i++)points.push((rng()-.5)*40,(rng()-.5)*23,7-rng()*25)
 motes.setAttribute('position',new T.Float32BufferAttribute(points,3))
 scene.add(new T.Points(motes,new T.ShaderMaterial({uniforms:{t:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`uniform float t;varying float p;void main(){
 vec3 b=position;b.x+=sin(t*.35+b.y)*.4;b.y+=sin(t*.45+b.z)*.54;
 vec4 m=modelViewMatrix*vec4(b,1.);gl_Position=projectionMatrix*m;
 p=.12+.62*pow(.5+.5*cos(t*1.62+b.x*3.),4.);
 gl_PointSize=clamp((28.+89.*pow(.5+.5*sin(b.z*21.),12.))/-m.z,1.,25.);}`,
 fragmentShader:`varying float p;void main(){
 float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.68,.91,.72,p*(1.-smoothstep(.0,.48,r)));}`})))
 const loose=[]
 for(let j=0;j<3;j++){
  const flock=group(),skin=new T.MeshBasicMaterial({color:0x045672,transparent:true,opacity:.41,side:T.DoubleSide})
  const shape=new T.Shape()
  shape.moveTo(-.31,.12);shape.lineTo(-.19,.03);shape.quadraticCurveTo(.06,.154,.234,.0);shape.quadraticCurveTo(.06,-.12,-.19,-.02);shape.lineTo(-.31,-.1);shape.lineTo(-.28,0)
  const geo=new T.ExtrudeGeometry(shape,{depth:.021,bevelEnabled:false})
  for(let i=0;i<38;i++){
   const x=rng()*8,a=rng()*.7+.42
   mesh(flock,geo,skin,x,Math.sin(x*.58)+rng()*.97,rng()*2,a,a,a).rotation.z=.22*Math.cos(x*.58)
  }
  loose.push(flock)
 }
 return t=>loose.forEach((o,i)=>o.position.set((t*.74+10+i*17)%50-29,2.2+i*.58+.31*Math.cos(.54*t+i),-12-i*2))
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const clock={value:0},move=sea(clock)
 parent.add(scene);
 return {root:scene,
 update(t,phase=1){clock.value=t;move(t)},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}