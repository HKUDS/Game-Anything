export function create(ctx){const T=ctx.THREE;if(!T?.Group||!ctx.scene)throw Error('Provide THREE and scene');const pi=Math.PI;
const tau=pi*2;
const v=(...a)=>new T.Vector3(...a);
const mat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.78,...opt});
const mats=new Map();
const pole=new T.CylinderGeometry(1,1,1,8);
function mesh(parent,geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,mat(color))
 const o=new T.Mesh(geo,color?.isMaterial?color:mats.get(color))
 o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.castShadow=!o.material.transparent;o.receiveShadow=true;return o
}
function line(p,col,a,b,r){
 const A=v(...a),B=v(...b),d=B.clone().sub(A),m=A.lerp(B,.5)
 const o=mesh(p,pole,col,...m.toArray(),r,d.length(),r);o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o
}
function glow(p,col,x,y,z,size,alpha=.65){
 const o=mesh(p,new T.PlaneGeometry(1,1),new T.ShaderMaterial({uniforms:{col:{value:new T.Color(col)},power:{value:alpha}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 q;void main(){q=uv;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);center.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*center;}`,
 fragmentShader:`varying vec2 q;uniform vec3 col;uniform float power;void main(){float k=max(0.,1.-length(q-.5)*2.);gl_FragColor=vec4(col,power*k*k*k);}`}),x,y,z,size,size,1)
 return o
}
const glsl=`
float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=noise(p)*w;p=mat2(1.64,1.25,-1.25,1.64)*p+7.2;w*=.51;}return a;}
`;
const end=`
#include <colorspace_fragment>
}`;
function envelope(root){
 const count=128,profile=[[-.1,.88],[.25,.9],[.65,1.11],[1.42,1.65],[2.46,2.45],[3.38,2.96],[4.42,3.16],[5.45,3.06],[6.25,2.74],[7,2.1],[7.56,1.16],[7.73,.08]]
 const path=new T.CatmullRomCurve3(profile.map(([y,r])=>v(r,y,0)))
 const p=[],uv=[],idx=[]
 for(let j=0;j<=48;j++){
  const f=j/48,b=path.getPoint(f)
  for(let i=0;i<=count;i++){
   const a=i*tau/count,r=b.x*(1+.037*Math.pow(Math.abs(Math.sin(a*8)),.65))
   p.push(r*Math.sin(a),b.y+2.22,r*Math.cos(a));uv.push(i/count,f)
   const k=j*(count+1)+i;if(i<count&&j<48)idx.push(k,k+1,k+count+1,k+1,k+count+2,k+count+1)
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals()
 const u={t:{value:0},color:{value:new T.Color()}}
 mesh(root,geo,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:`varying vec2 st;varying vec3 N;void main(){st=uv;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:glsl+`
 varying vec2 st;varying vec3 N;uniform vec3 color;uniform float t;
 void main(){
  float x=st.x*16.,y=st.y;
  float alt=step(1.,mod(x,2.));float seam=abs(fract(x)-.5);
  float band=abs(y-.44);if(band<.032||y<.112||y>.87)alt=1.-alt;
  vec3 c=mix(color,vec3(1.,.78,.46),alt);
  if(abs(band-.048)<.006||abs(y-.12)<.009||abs(y-.85)<.009)c=vec3(.98,.53,.11);
  c*=.64+.32*max(0.,dot(normalize(N),normalize(vec3(-.86,.3,.52))))+.17*noise(st*vec2(670.,240.));
  c*=1.-.33*smoothstep(.42,.5,seam);c+=vec3(1.,.245,.03)*exp(-y*3.)*(.8+.24*sin(t*5.));
  gl_FragColor=vec4(c,1.);`+end}))
 for(const d of [-1,1])for(const z of [-1,1]){
  line(root,0x473320,[.67*d,2.28,.55*z],[1.45*d,.31,1.08*z],.035)
 }
 const flame=glow(root,0xff9922,0,2.04,0,4,.8)
 return (t,leg)=>{u.t.value=t;u.color.value.set([0xc42a12,0x116e6d,0x244a92,0x9b214d,0xcd4d13][leg]);flame.material.uniforms.power.value=.62+.26*Math.sin(t*5)}
}
const root=new T.Group();root.name='Sky procedural balloon envelope';ctx.scene.add(root);const tick=envelope(root);let disposed=false;
return {root,update(seconds,palette=0){if(disposed)throw Error('Balloon disposed');if(!Number.isFinite(seconds)||!Number.isInteger(palette)||palette<0||palette>4)throw Error('Expected seconds and palette 0–4');tick(seconds,palette);},dispose(){if(disposed)return;disposed=true;root.removeFromParent();const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};}