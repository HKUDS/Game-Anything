import {T,V,R,shaderNoise,setup,reflectiveWater} from './nature.js';
const {sin,cos,abs,pow,floor,max,min,exp}=Math;
const blend=(a,b,t)=>a+(b-a)*t;
function hash(x,y){let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function ns(x,y){let i=floor(x),j=floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return blend(blend(hash(i,j),hash(i+1,j),u),blend(hash(i,j+1),hash(i+1,j+1),u),v)}
function fb(x,y,n=6){let v=0,a=.5;for(let i=0;i<n;i++){v+=a*ns(x,y);let t=x;x=x*1.83-y*1.03+5.62;y=y*1.83+t*1.03-7.44;a*=.52}return v;}
const middle=z=>667*sin(z/1037)+162*sin(z/570+.7)+114*sin(z/1930);
const width=z=>249+74*sin(z/654+.6)+127*fb(z/694,3.4)+33*fb(z/144,4.6);
function elev(d,z,side){
 let x=middle(z)+side*(width(z)+d);
 const ax=x+374*(fb(x/1004,z/899)-.5),az=z+381*(fb(z/718,x/1091)-.5);
 const a=ns(ax/942,az/1330),b=fb(ax/692,az/947);
 const base=87+524*pow(a,1.7)+755*pow(b,1.81);
 const plateau=1-exp(-d/(219+370*ns(7+z/433,side)));
 const ridge=pow(1-abs(2*fb(x/534,z/427)-1),2);
 const ridgelet=fb(x/197,z/345);
 const terraces=8*sin((base*plateau+z*.08)*.045+fb(x/181,z/112)*.5);
 const detail=102*(ridgelet-.5)+99*(ridge-.62)+29*(fb(x/41,z/57)-.5)+terraces;
 const land=base*plateau+detail*min(1,d/94);
 return land-8+28*(fb(x/63,z/77)-.5);
}
export function movie(w,h){
 const {scene,camera,renderer,sun,sky}=setup(w,h,33500);
 scene.fog=new T.FogExp2(0xffdab4,.000044);
 renderer.toneMappingExposure=.92;
 sun.position.set(-2520,1504,-6700);sun.intensity=6.4;sun.color.set(0xffbe75);
 sun.target.position.set(0,160,-1100);scene.add(sun.target);
 Object.assign(sun.shadow.camera,{left:-3800,right:3800,top:3500,bottom:-3800,near:10,far:13500});
 sun.shadow.mapSize.set(4096,4096);sun.shadow.normalBias=1.45;
 // Project the mountain horizon downsun for volumetric light shafts.
 const dim=1024,cut=new Float32Array(dim*dim);
 const horizon=new T.DataTexture(cut,dim,dim,T.RedFormat,T.FloatType);
 horizon.minFilter=horizon.magFilter=T.LinearFilter;
 const air=`
 uniform sampler2D horizon;
 float sunlit(vec3 p){
  vec2 uv=(p.xz+vec2(6144.,9216.))/12288.;
  return smoothstep(-34.,36.,p.y-texture2D(horizon,uv).r);
 }
 vec3 haze(vec3 p,vec3 raw){
  vec3 delta=cameraPosition-p;
  float d=length(delta),illum=0.,density=0.;
  float seed=hash3(vec3(gl_FragCoord.xy,1.));
  for(int i=0;i<36;i++){
   vec3 q=p+delta*((float(i)+seed)/36.);
   float rho=.45+exp(-max(0.,q.y)*.0029);
   illum+=rho*sunlit(q);
   density+=rho;
  }
  float transmission=exp(-density*d*.0000042);
  vec3 shaft=mix(vec3(.062,.112,.163),vec3(.86,.61,.391),pow(illum/density,1.55));
  float toward=pow(max(0.,dot(normalize(-delta),normalize(vec3(-.45,.24,-1.)))),7.); return raw*transmission+mix(vec3(.048,.091,.128),shaft,.14+.86*toward)*(1.-transmission);
 }`;
 const stone=new T.MeshStandardMaterial({color:0xffffff,roughness:.97,side:T.DoubleSide});
 stone.onBeforeCompile=s=>{
  s.uniforms.horizon={value:horizon};
  s.vertexShader='varying vec3 worldP,worldN;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>\nworldP=(modelMatrix*vec4(transformed,1.)).xyz;worldN=inverseTransformDirection(transformedNormal,viewMatrix);`);
  s.fragmentShader='varying vec3 worldP,worldN;\n'+shaderNoise+air+"\n"+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 p=worldP;
   float n=f3(p*.023),grain=ns3(p*.65),v=f3(p*vec3(.018,.005,.021)),crown=f3(p*.16+3.12);
   float seam=ns3(vec3(p.x*.018,p.y*.37+p.x*.028+v*4.,p.z*.017));
   float bands=f3(p*vec3(.085,.006,.085)+n*.78);
   vec3 lithic=mix(vec3(.073,.069,.063),vec3(.378,.357,.332),.46*n+.19*grain+.35*v);
   lithic*=(.41+.78*seam)*(.16+1.48*bands);
   float upright=normalize(worldN).y;
   float trees=smoothstep(.13,.396,upright+.43*(n-.5)+.49*(v-.5)+.59*(crown-.5));
   vec3 forest=mix(vec3(.009,.024,.014),vec3(.124,.146,.059),smoothstep(.28,.82,crown*.52+n*.29+.19*grain));
   forest*=(.36+grain*1.22)*(.28+1.51*v);
   vec3 zone=mix(vec3(.37,.331,.231),lithic,smoothstep(2.,8.,p.y+grain*2.));
   diffuseColor.rgb=mix(zone,forest,trees*smoothstep(5.,15.,p.y+grain*3.));
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float bump=2.7*crown+.81*seam+4.21*bands+1.13*grain;
   vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
   normal=normalize(abs(det)*normal+sign(det)*(dFdx(bump)*r1+dFdy(bump)*r2));
  `).replace('#include <opaque_fragment>',`
   float layer=1.-exp(-length(cameraPosition-p)*.000137);
   float low=exp(-max(0.,p.y)*.0062)*(.54+.41*v);
   outgoingLight=haze(p,outgoingLight*.69);
   #include <opaque_fragment>`);
 };
 const nX=512,nZ=1520;
 for(const side of [-1,1]){
  const positions=new Float32Array((nX+1)*(nZ+1)*3),indices=new Uint32Array(nX*nZ*6);
  let index=0;
  for(let j=0;j<=nZ;j++){
   const z=2900-13900*pow(j/nZ,1.53),center=middle(z)+side*width(z);
   for(let k=0;k<=nX;k++){
    const d=pow(k/nX,1.7)*4770,x=center+side*d,i=j*(nX+1)+k;
    positions[3*i]=x;positions[3*i+1]=elev(d,z,side);positions[3*i+2]=z;
    if(j&&k){
     const a=i-1,b=i-nX-2,c=i-nX-1;
     indices[index++]=i;indices[index++]=side>0?a:c;indices[index++]=b;
     indices[index++]=i;indices[index++]=b;indices[index++]=side>0?c:a;
    }
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setIndex(new T.BufferAttribute(indices,1));geo.computeVertexNormals();
  const mountain=new T.Mesh(geo,stone);mountain.castShadow=mountain.receiveShadow=true;scene.add(mountain);
 }
 for(let j=0;j<dim;j++){
  const z=j*12-9216,mid=middle(z),w=width(z);
  for(let i=0;i<dim;i++){
   const x=i*12-6144,d=abs(x-mid)-w;
   const prev=j&&i>0?blend(cut[(j-1)*dim+i],cut[(j-1)*dim+i-1],.45)-2.88:-500;
   cut[j*dim+i]=max(prev,d<0?-500:elev(d,z,x>mid?1:-1));
  }
 }
 horizon.needsUpdate=true;
 sky.material.fragmentShader=sky.material.fragmentShader.replace('vec3(.79,.82,.79)','vec3(1.,.814,.614)').replace('vec3(.29,.44,.57)','vec3(.314,.411,.54)');
 const water=reflectiveWater(scene,renderer,w,h,26500);
 water.water.material.uniforms.horizon={value:horizon};
 water.water.material.fragmentShader=water.water.material.fragmentShader.replace("void main()",air+"void main()").replace('p.x*2.1,p.y*5.-time*.74','p.x*.045,p.y*.124-time*.141').replace('p*3.7-time*.13','p*.076-time*.073').replace('vec3(.018,.055,.047)','vec3(.037,.133,.134)').replace('*.005;vec3 ref','*.043;vec3 ref').replace('gl_FragColor=vec4(col,1.);',`
 float foggy=1.-exp(-length(wp-cameraPosition)*.00018);
 float shade=sunlit(wp);
 vec3 eyeDir=normalize(cameraPosition-wp);
 vec3 halfVec=normalize(eyeDir+normalize(vec3(-.45,.24,-1.)));
 float glint=pow(max(0.,halfVec.y),90.)*shade;
 col*=.45+.65*shade;
 col+=vec3(.92,.618,.287)*glint*(.36+pow(m,6.)*13.+.7*n);
 col=haze(wp,col);
 float trail=abs(p.x-(-83.+.17*(p.y)));
 float run=p.y-65.+time*4.;
 col+=vec3(.44,.51,.49)*smoothstep(.0,3.,run)*exp(-max(0.,run)*.008)*exp(-.087*abs(trail-.186*run))*(.46+1.25*m);
 gl_FragColor=vec4(col,1.);`);
 // Small river ferry below the camera establishes distance.
 const boat=new T.Group();scene.add(boat);
 for(const [x,y,z,l,b,d,c] of [[0,.5,0,8,1.7,33,0x263a41],[0,2.7,0,6.7,2.8,26,0xf4e8ce],[0,4.2,0,7,.7,26,0x80331b],[0,5.34,-8,5,2.02,4,0xe5e8dd]])
 {const o=new T.Mesh(new T.BoxGeometry(l,b,d),new T.MeshStandardMaterial({color:c}));o.position.set(x,y,z);boat.add(o)}
 renderer.shadowMap.needsUpdate=true;
 return {frame(t,i=0,u=t/12){
  camera.position.set(671-207*u,791-48*u,2150-391*u);camera.lookAt(-182-98*u,80,-931-338*u);camera.fov=34-1.3*u;camera.updateProjectionMatrix();
  boat.position.set(-83+.17*(54-t*4),.2,54-t*4);boat.rotation.y=.17;
  water.draw(camera,sky,t);return renderer.domElement;
 }};
}
