function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
export function create(ctx){const T=ctx.THREE,scene=new T.Scene(),camera=ctx.camera,renderer=ctx.renderer;const root=scene,previous={background:ctx.scene?.background,fog:ctx.scene?.fog};ctx.scene?.add(root);const v=(...a)=>new T.Vector3(...a);
const pi=Math.PI;
let h;
let seed=195;
function rng(){seed=(seed*16807)%2147483647;return seed/2147483647}
function group(parent=scene,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
const mat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.78,...opt});
const mats=new Map();
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,mat(color))
 const o=new T.Mesh(geo,color?.isMaterial?color:mats.get(color))
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.castShadow=!o.material.transparent;o.receiveShadow=true;return o
}
const cube=new T.BoxGeometry();
const round=new T.SphereGeometry(1,12,9);
const tube=new T.CylinderGeometry(1,1,1,24);
const pole=new T.CylinderGeometry(1,1,1,8);
const geos=new Map();
const box=(p,col,...a)=>mesh(p,cube,col,...a);
const orb=(p,col,...a)=>mesh(p,round,col,...a);
function cyl(p,col,x,y,z,r,h,b=r){
 const key=b/r
 if(key!==1&&!geos.has(key))geos.set(key,new T.CylinderGeometry(1,key,1,32))
 return mesh(p,key===1?tube:geos.get(key),col,x,y,z,r,h,r)
}
function line(p,col,a,b,r){
 const A=v(...a),B=v(...b),d=B.clone().sub(A),m=A.lerp(B,.5)
 const o=mesh(p,pole,col,...m.toArray(),r,d.length(),r);o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o
}
function batch(p){
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert(),sets=new Map()
 p.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||o.material.transparent)return
  const key=o.geometry.uuid+o.material.uuid
  if(!sets.has(key))sets.set(key,[])
  sets.get(key).push(o)
 })
 for(const a of sets.values()){
  if(a.length<2)continue
  const m=new T.InstancedMesh(a[0].geometry,a[0].material,a.length)
  m.castShadow=a[0].castShadow;m.receiveShadow=true
  a.forEach((o,i)=>{m.setMatrixAt(i,inv.clone().multiply(o.matrixWorld));o.removeFromParent()})
  p.add(m)
 }
 return p
}
function world(bg,fog,hemi=1.8,sun=2.7,shadow=0){
 scene.background=new T.Color(bg);scene.fog=new T.FogExp2(bg,fog)
 scene.add(new T.HemisphereLight(0xfff7f3,0x91aec9,hemi))
 const l=new T.DirectionalLight(0xffe3b4,sun);l.position.set(-8,13,7);scene.add(l)
 if(shadow){
  if(renderer?.shadowMap){renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;}l.castShadow=true
  Object.assign(l.shadow.camera,{left:-shadow,right:shadow,top:shadow,bottom:-shadow,near:.3,far:50})
  l.shadow.mapSize.set(1024,1024);l.shadow.normalBias=.015;l.shadow.bias=-.0003
 }
 return l
}
function glow(p,col,x,y,z,size,alpha=.65){
 const o=mesh(p,new T.PlaneGeometry(1,1),new T.ShaderMaterial({uniforms:{col:{value:new T.Color(col)},power:{value:alpha}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 q;void main(){q=uv;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);center.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*center;}`,
 fragmentShader:`varying vec2 q;uniform vec3 col;uniform float power;void main(){float k=max(0.,1.-length(q-.5)*2.);gl_FragColor=vec4(col,power*k*k*k);}`}),x,y,z,size,size,1)
 return o
}
function conservatory(){
 const sun=world(0xffebb9,.069,1.22,2.58,7);sun.position.set(-5,8,-4)
 scene.add(new T.HemisphereLight(0xf1fbff,0xeab18a,.58))
 const g=group(),iron=0x26534a,gold=0xb78440,cedar=0x593226
 box(g,0x3c5943,0,-1.25,0,36,.4,30)
 for(let i=-5;i<=5;i++){
  const x=i*1.48
  box(g,iron,x,2.8,-5.9,.081,7.7,.094)
  for(const y of [1.15,4.59])box(g,gold,x,y,-5.9,.145,.197,.16)
  if(i<5){
   for(let j=0;j<12;j++){
    const a=j*pi/12,b=(j+1)*pi/12
    line(g,iron,[x+.74+.74*Math.cos(a),3.65+.94*Math.sin(a),-5.9],[x+.74+.74*Math.cos(b),3.65+.94*Math.sin(b),-5.9],.034)
   }
   box(g,iron,x+.74,2.5,-5.9,.026,4.23,.028)
  }
 }
 for(let y of [-.2,1.15,2.4,4.61,5.6])box(g,iron,0,y,-5.9,17,.08,.14)
 // Curved roof carries the baskets and closes off the projecting posts.
 for(let i=-5;i<=5;i++){
  const x=i*1.48,h=6.6+2.28*(1-(x/7.4)**2)
  line(g,iron,[x,6.57,-5.9],[x,h,-5.9],.046)
  line(g,iron,[x,h,-5.9],[x,h,8],.052)
  if(i%2===0)line(g,iron,[x,6.04,-5.9],[x,6.04,1],.042)
 }
 for(let z of [-5.9,-2.2,1,4.5]){
  for(let k=-18;k<18;k++){
   const pt=j=>[7.4*j/18,6.6+2.28*(1-(j/18)**2),z]
   line(g,iron,pt(k),pt(k+1),.081)
   const a=pt(k),b=pt(k+1)
   line(g,gold,[a[0],a[1]-.17,z],[b[0],b[1]-.17,z],.028)
  }
  box(g,iron,0,6.04,z,14.86,.11,.12)
  for(let x of [-5.92,-2.96,0,2.96,5.92]){
   line(g,iron,[x,6.04,z],[x,6.6+2.28*(1-(x/7.4)**2),z],.04)
   orb(g,gold,x,6.04,z,.116,.132,.116)
  }
 }
 for(let j=0;j<1200;j++){
  const x=rng()*32-16,y=rng()*8-2,z=-7-rng()*12
  const r=.3+rng()*.85
  if(y>2&&Math.abs(x)<3.4)continue
  orb(g,[0x205249,0x58873e,0x315b37,0xa79d36][j%4],x,y,z,r*1.2,r,r)
 }
 for(const d of [-1,1]){
  for(let j=0;j<17;j++){
   const x=d*(1.66+rng()*5.7),z=-2.2-rng()*3,l=rng()*2.9
   const y=6-l
   line(g,iron,[x,6.04,z],[x,6.04,z<-3.9?-5.9:-2.2],.025)
   cyl(g,0x194634,x,6-l*.5,z,.022,l+.1)
   cyl(g,0xb26239,x,y-.37,z,.47,.63,.29)
   for(let a=0;a<6;a++){
    let u=x,v=z
    for(let b=0;b<10;b++){
     const q=x+.48*Math.cos(a*1.05)+.1*Math.sin(b),r=z+Math.sin(a*1.05)*.49
     const m=y-.08-b*.14
     line(g,0x365630,[u,m+.14,v],[q,m,r],.017)
     orb(g,[0x4a7739,0x789a46,0x224e32][b%3],q,m,r,.091,.17,.059).rotation.z=Math.cos(a*7+b)
     u=q;v=r
    }
   }
  }
 }
 for(let j=0;j<1000;j++){
  const x=rng()*16-8,z=-2-rng()*3.9,y=rng()*3-1
  if(Math.abs(x)<3.12&&y>.58)continue
  const d=orb(g,[0x234f39,0x305c35,0x4f7a33,0x86ac36][j%4],x,y,z,.13,.4,.08);d.rotation.z=rng()*2-1
  if(j%4===1)orb(g,[0xec7758,0xf2af41,0xf8ede1][j%3],x,y+.3,z,.12,.22,.12)
 }
 const wood=mat(0xb57141)
 wood.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 plank;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nplank=position;')
  shader.fragmentShader='varying vec3 plank;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float f=plank.z*180.+sin(plank.x*13.+plank.z*21.)*2.+sin(plank.x*11.);
  diffuseColor.rgb*=.86+.1*sin(f)+.05*cos(4.*f)+.05*sin(31.*f)+.12*sin(.13*f);
  diffuseColor.rgb*=1.-.55*smoothstep(.482,.5,abs(plank.z));`)
 }
 for(let i=-5;i<=5;i++)box(g,wood,0,-.16,i*.458,10,.32,.455)
 for(let i=-1;i<=1;i++){
  const x=i*2.28
  cyl(g,cedar,x,.028,0,.96,.058)
  cyl(g,gold,x,.061,0,.9,.02)
  cyl(g,0x334639,x,.075,0,.863,.015)
 }
 for(let i=0;i<107;i++){
  let x=rng()*9-4.5,z=rng()*4.5-2.3
  if(Math.abs(x)<3.5&&Math.abs(z)<1.6)continue
  const o=orb(g,[0xf6d458,0xff9250,0xffdbca][i%3],x,.025,z,.043,.012,.104)
  o.rotation.y=rng()*pi
 }
 batch(g)
 const motes=new Float32Array(3*220)
 for(let i=0;i<motes.length;i+=3){motes[i]=rng()*14-7;motes[i+1]=rng()*7;motes[i+2]=rng()*8-5}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(motes,3))
 const dust=new T.Points(geo,new T.PointsMaterial({color:0xffde81,transparent:true,opacity:.74,size:.021}));scene.add(dust)
 const light=glow(scene,0xffbf50,-2.81,4.68,-4.81,8.6,.79)
 return t=>{dust.rotation.y=t*.05;dust.position.y=.23*Math.sin(t*.58);light.material.uniforms.power.value=.77+.09*Math.sin(t*.88)}
}
const update=conservatory();if(ctx.scene){ctx.scene.background=root.background;ctx.scene.fog=root.fog}return {root,update,dispose(){if(ctx.scene?.background===root.background)ctx.scene.background=previous.background;if(ctx.scene?.fog===root.fog)ctx.scene.fog=previous.fog;release(root)}};
}
