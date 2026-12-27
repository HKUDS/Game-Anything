export function create({THREE,scene:parent,camera,renderer}){
 const T=THREE,scene=new T.Group();
 const pi=Math.PI;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
const mat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.78,...opt});
const lit=(color,opt={})=>new T.MeshBasicMaterial({color,...opt});
const mats=new Map();
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,mat(color))
 const o=new T.Mesh(geo,color?.isMaterial?color:mats.get(color))
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.castShadow=!o.material.transparent;o.receiveShadow=true;return o
}
const cube=new T.BoxGeometry();
const tube=new T.CylinderGeometry(1,1,1,24);
const geos=new Map();
const box=(p,col,...a)=>mesh(p,cube,col,...a);
function cyl(p,col,x,y,z,r,h,b=r){
 const key=b/r
 if(key!==1&&!geos.has(key))geos.set(key,new T.CylinderGeometry(1,key,1,32))
 return mesh(p,key===1?tube:geos.get(key),col,x,y,z,r,h,r)
}
function ring(p,col,x,y,z,r,b){
 const o=mesh(p,new T.TorusGeometry(r,b,8,56),col,x,y,z);o.rotation.x=pi/2;return o
}
const glass=new T.ShaderMaterial({
 transparent:true,side:T.DoubleSide,depthWrite:false,
 vertexShader:`varying vec3 N,V;varying vec2 st;void main(){st=uv;N=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);V=-m.xyz;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec3 N,V;varying vec2 st;void main(){
 vec3 n=normalize(N),v=normalize(V);float a=abs(dot(n,v));vec3 R=reflect(-v,n);
 float f=pow(1.-a,2.7),w=atan(R.x,R.z);
 float stripe=pow(max(0.,cos(w*4.+.1)),45.)*.42+pow(max(0.,cos(w*7.+.2)),130.)*.63;
 float win=smoothstep(0.,.09,R.y)*step(.086,fract(R.y*6.+.5));
 float light=stripe*(.36+.7*win);float edge=pow(abs(st.y-.5)*2.,24.);
 float opacity=.08+.71*f+light*.72+edge*.24;
 vec3 col=mix(vec3(.17,.52,.49),vec3(.92,.99,.91),clamp(f+stripe+edge,0.,1.));
 gl_FragColor=vec4(col+vec3(light),min(1.,opacity));
 #include <colorspace_fragment>
 }`});
const rim=mat(0xc8f4ee,{transparent:true,opacity:.69,roughness:.28});
const tide={value:0};
const water=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{t:tide},
 vertexShader:`varying vec3 N,V,P;void main(){P=position;N=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);V=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`varying vec3 N,V,P;uniform float t;
 void main(){
 float a=abs(dot(normalize(N),normalize(V)));
 float k=pow(1.-a,2.2);
 float caustic=sin(11.*P.x+1.33*sin(P.y*7.+t))+sin(10.*P.z+P.y*3.-t);
 float band=pow(max(0.,1.-abs(caustic)*.62),6.)*exp(-P.y*3.);
 vec3 c=mix(vec3(.003,.092,.156),vec3(.009,.54,.57),.47*k+.53*smoothstep(.02,1.67,P.y));
 c+=vec3(.17,.68,.54)*(k*.74+.35*band);
 gl_FragColor=vec4(c,.73+.17*k);
 #include <colorspace_fragment>
 }`});
const red=lit(0xff4625);
const jars=[];
const heights=[];
const marks=[];
function meshFluid(g,geo){
 const f=new T.Mesh(geo,water);f.renderOrder=1;f.frustumCulled=false;g.add(f)
 const surf=new T.Mesh(new T.CircleGeometry(.69,48),mat(0x69e1db,{side:T.DoubleSide}))
 surf.rotation.x=-pi/2;surf.renderOrder=2;surf.frustumCulled=false;g.add(surf)
 const pos=geo.attributes.position,top=Array.from({length:pos.count},(_,i)=>pos.getY(i)>0)
 return (frac,H,angle)=>{
  f.visible=surf.visible=frac>.001;if(!f.visible)return
  const slope=-Math.tan(angle),minY=.035
  let lo=-1-Math.abs(slope),hi=H+1+Math.abs(slope)
  for(let k=0;k<12;k++){
   const mid=(lo+hi)/2;let vol=0,area=0
   for(let n=-12;n<=12;n++){const u=n/12,r=Math.sqrt(1-u*u);area+=r;vol+=r*clamp((mid+u*.688*slope)/H)}
   if(vol/area>frac)hi=mid;else lo=mid
  }
  const level=x=>Math.max(minY,Math.min(H,lo+slope*x))
  for(let j=0;j<pos.count;j++)pos.setY(j,top[j]?level(pos.getX(j)):minY)
  pos.needsUpdate=true
  const p=surf.geometry.attributes.position
  for(let j=0;j<p.count;j++)p.setZ(j,level(p.getX(j)))
  p.needsUpdate=true;surf.geometry.computeVertexNormals()
 }
}
function pourAngle(ratio,height){
 let a=.02,b=1.549
 for(let step=0;step<10;step++){
  const mid=(a+b)*.5,k=.688*Math.tan(mid)/height
  let sum=0,area=0
  for(let j=-12;j<=12;j++){
   const x=j/12,w=Math.sqrt(1-x*x)
   sum+=w*clamp(1-k*(1-x));area+=w
  }
  if(sum>ratio*area)a=mid;else b=mid
 }
 return (a+b)*.5
}
function construct(i){
const x=(i-1)*2.28
 const g=group(scene,x,.05,0);jars.push(g)
 const body=group(g);heights.push(body)
 cyl(body,glass,0,.5,0,.72,1).renderOrder=3
 ring(g,rim,0,0,0,.69,.044)
 const mouth=group(g);mouth.name='rim'
 ring(mouth,rim,0,0,0,.723,.049);ring(mouth,0xd69c50,0,-.11,0,.729,.034)
 for(let j=1;j<=10;j++)box(body,lit(0xfff7de),-.32,j/11,.65,j%2?.063:.114,.007,.016).rotation.y=-.46
 const m=ring(g,red,0,0,0,.75,.022);m.renderOrder=5;marks.push(m)
 const geo=new T.CylinderGeometry(.688,.688,1,48,1,false)
 const f=meshFluid(g,geo);
return {g,body,mouth,m,f};
}
 function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
 const {g,body,mouth,m,f}=construct(1),height=2;
 body.scale.y=height;mouth.position.y=height;m.visible=false;
 f(.5,height,0);
 const object=g;scene.add(object);
 
 const box3=new T.Box3().setFromObject(object);
 
 const size=box3.getSize(new T.Vector3()),center=box3.getCenter(new T.Vector3());
 object.position.sub(new T.Vector3(center.x,box3.min.y,center.z));
 function place(x=0,y=0,z=0,width=3,yaw=0){
  scene.scale.setScalar(width/Math.max(size.x,size.y,size.z));scene.position.set(x,y,z);scene.rotation.y=yaw;
 }
 place();
 parent.add(scene);
 return {root:scene,place,
 update(t,phase=.5,target=null,tilt=0){tide.value=t;
 const ratio=clamp(phase);
 g.rotation.z=-clamp(tilt,-1,1)*pourAngle(ratio,height);
 m.visible=target!=null;
 if(m.visible)m.position.y=Math.max(.055,clamp(target)*height);
 f(ratio,height,g.rotation.z);},
 dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});release(scene)}
 };
}