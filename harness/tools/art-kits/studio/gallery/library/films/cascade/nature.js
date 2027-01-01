import * as T from '../../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
export {T};
export let seed=91417;
export function R(a=0,b=1){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export function noise(x,y,z=0){
 const lerp=(a,b,t)=>a+(b-a)*t,ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);let u=x-ix,v=y-iy,w=z-iz;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
 const h=(a,b,c)=>{let n=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
 return 2*lerp(lerp(lerp(h(ix,iy,iz),h(ix+1,iy,iz),u),lerp(h(ix,iy+1,iz),h(ix+1,iy+1,iz),u),v),lerp(lerp(h(ix,iy,iz+1),h(ix+1,iy,iz+1),u),lerp(h(ix,iy+1,iz+1),h(ix+1,iy+1,iz+1),u),v),w)-1;
}
export const shaderNoise=`
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float ns3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return ns3(p)*.5+ns3(p*2.03+3.1)*.26+ns3(p*4.12-7.4)*.13+ns3(p*8.37)*.065+ns3(p*16.81)*.033;}
`;
export function rockMaterial(){
 const mat=new T.MeshStandardMaterial({color:0x8e8f7f,roughness:.82});
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 wp,wn;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>\nvec4 p=vec4(transformed,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\nwp=(modelMatrix*p).xyz;wn=inverseTransformDirection(transformedNormal,viewMatrix);`);
  s.fragmentShader='varying vec3 wp,wn;\n'+shaderNoise+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float n=f3(wp*.87+f3(wp*2.7)*.41),grain=ns3(wp*177.),layers=f3(wp*vec3(.8,13.,1.2)+n*.5);
    float cracks=smoothstep(.009,.032,abs(f3(wp*vec3(2.7,.67,2.1))-.515));
    vec3 stone=mix(vec3(.105,.11,.101),vec3(.32,.33,.30),n)*(.75+.33*layers)*(.92+.08*grain);
    stone*=.84+.16*cracks;
    float wet=max(1.-smoothstep(.09,.52,wp.y),smoothstep(.43,.69,f3(wp*vec3(2.1,.18,1.7)))*.8);stone*=1.-wet*.46;
    float moss=smoothstep(.49,.66,f3(wp*1.8))*(.28+.72*smoothstep(.35,.8,normalize(wn).y))*(1.-smoothstep(5.,12.,wp.y));
    diffuseColor.rgb=mix(stone,vec3(.035,.087,.013)*(.6+n),moss);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=mix(.86,.24,wet);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float ht=f3(wp*27.)*.002+ns3(wp*137.)*.0004;
    vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
    normal=normalize(abs(det)*normal+sign(det)*(dFdx(ht)*r1+dFdy(ht)*r2));
   `);
 };
 return mat;
}
export function rock(scene,x,y,z,w,h,d,mat){
 const g=new T.IcosahedronGeometry(1,4),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=V().fromBufferAttribute(p,i),b=a.clone();
  const n=noise(a.x*3+1.21,a.y*3.7,a.z*3.5),f=noise(a.x*11,a.y*11,a.z*11);
  a.multiplyScalar(1+.17*n+.044*f);a.x+=.13*a.y+.033*Math.sin(a.z*14);a.y+=.06*Math.sin(a.x*8+a.z*4);
  p.setXYZ(i,a.x,a.y,a.z);
 }
 const index=new Map(),p2=g.attributes.position,averages=[];
 for(let i=0;i<p2.count;i++){const key=[p2.getX(i),p2.getY(i),p2.getZ(i)].map(n=>Math.round(n*100000)).join(',');if(!index.has(key))index.set(key,[]);index.get(key).push(i)}
 g.computeVertexNormals();const norm=g.attributes.normal;
 for(const group of index.values()){const n=V();for(const i of group)n.add(V().fromBufferAttribute(norm,i));n.normalize();for(const i of group)norm.setXYZ(i,n.x,n.y,n.z)}
 const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=R(0,6.28);m.castShadow=m.receiveShadow=true;scene.add(m);return m;
}
export function forest(scene,trees,scale=1){
 const wood=new T.MeshStandardMaterial({color:0x4f493b,roughness:.97}),leaves=new T.MeshStandardMaterial({color:0xffffff,side:T.DoubleSide,roughness:.86});
 const branchMatrices=[],leafData=[],dummy=new T.Object3D(),up=V(0,1,0);
 const rod=(a,b,r)=>{dummy.position.copy(a).add(b).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());dummy.scale.set(r,a.distanceTo(b),r);dummy.updateMatrix();branchMatrices.push(dummy.matrix.clone());};
 for(const [x,y,z,height] of trees){
  const h=height,top=V(x+R(-.13,.13)*h,y+h,z+R(-.12,.12)*h),base=V(x,y,z);
  const bend=base.clone().lerp(top,.55).add(V(h*.045,0,h*.033));
  rod(base,bend,h*.022);rod(bend,top,h*.016);
  for(let j=0;j<15;j++){
   const a=j*2.4+R(-.3,.3),lev=.43+j/27,reach=h*(.2+.17*(1-lev));
   const origin=base.clone().lerp(top,lev),tip=V(origin.x+Math.sin(a)*reach,origin.y+h*R(.08,.2),origin.z+Math.cos(a)*reach);
   rod(origin,tip,h*.008*(1.3-lev));
   for(let k=0;k<3;k++){
    const theta=a+R(-1.1,1.1),twig=tip.clone().add(V(Math.sin(theta)*h*.12,h*R(-.02,.12),Math.cos(theta)*h*.12));
    rod(origin.clone().lerp(tip,.74),twig,h*.0028);
    for(let n=0;n<Math.max(7,Math.floor(39*scale));n++){
     const u=R(0,1),v=R(0,6.28),r=h*.105*Math.sqrt(R());
     const p=tip.clone().lerp(twig,u).add(V(Math.sin(v)*r,R(-.035,.035)*h,Math.cos(v)*r));
     const l=h*R(.03,.046);leafData.push([p,l,R(0,6.28),R(-1.1,1.1),R(.65,1.4)]);
    }
   }
  }
 }
 const branches=new T.InstancedMesh(new T.CylinderGeometry(.64,1,1,7),wood,branchMatrices.length);
 branchMatrices.forEach((m,i)=>branches.setMatrixAt(i,m));branches.castShadow=branches.receiveShadow=true;scene.add(branches);
 const shape=new T.Shape();shape.moveTo(0,-.55);shape.quadraticCurveTo(-.31,-.04,0,.72);shape.quadraticCurveTo(.31,-.04,0,-.55);
 const geometry=new T.ShapeGeometry(shape,3),foliage=new T.InstancedMesh(geometry,leaves,leafData.length);
 leafData.forEach(([p,l,a,b,v],i)=>{
  dummy.position.copy(p);dummy.rotation.set(Math.PI*.5+b,a,R(-.4,.4));dummy.scale.set(l*.6,l,l);dummy.updateMatrix();foliage.setMatrixAt(i,dummy.matrix);
  foliage.setColorAt(i,new T.Color().setRGB(.05*v,.105*v,.026*v));
 });
 foliage.castShadow=foliage.receiveShadow=true;scene.add(foliage);
 return {foliage,branches};
}
export function setup(w,h,far=500){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,w/h,.1,far);
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setSize(w,h,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 const sun=new T.DirectionalLight(0xffefd7,2.7);sun.position.set(-22,42,12);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:.1,far:170});sun.shadow.bias=-.00015;sun.shadow.normalBias=.025;sun.shadow.radius=3;
 scene.add(sun,new T.HemisphereLight(0xc8d7e1,0x484d3c,1.45));
 const sky=new T.Mesh(new T.SphereGeometry(far*.85,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 v;${shaderNoise}void main(){vec3 d=normalize(v);vec3 col=mix(vec3(.79,.82,.79),vec3(.29,.44,.57),smoothstep(0.,.8,d.y));float n=f3(d*vec3(3.,14.,3.));col=mix(col,vec3(.87,.88,.85),smoothstep(.51,.7,n)*.7);gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>}`}));scene.add(sky);
 return {scene,camera,renderer,sun,sky};
}
export function reflectiveWater(scene,renderer,w,h,size=200){
 const time={value:0},matrix={value:new T.Matrix4()},target=new T.WebGLRenderTarget(w/2,h/2),mirror=new T.PerspectiveCamera();
 const g=new T.PlaneGeometry(size,size);g.rotateX(-Math.PI/2);
 const material=new T.ShaderMaterial({uniforms:{time,matrix,reflection:{value:target.texture}},vertexShader:'varying vec3 wp,wn;varying vec4 reflectUV;uniform mat4 matrix;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;reflectUV=matrix*vec4(wp,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:shaderNoise+`varying vec3 wp,wn;varying vec4 reflectUV;uniform float time;uniform sampler2D reflection;
 void main(){vec2 p=wp.xz;float n=f3(vec3(p.x*2.1,p.y*5.-time*.74,time*.11)),m=f3(vec3(p*3.7-time*.13,time*.22));vec2 uv=reflectUV.xy/reflectUV.w+vec2(n-.5,m-.5)*.005;vec3 ref=texture2D(reflection,uv).rgb;float facing=normalize(cameraPosition-wp).y;float fres=.06+.89*pow(1.-max(0.,facing),3.);vec3 col=mix(vec3(.018,.055,.047)*(.8+.4*n),ref,fres);float rip=pow(max(0.,1.-abs(n-.51)*60.),2.);col+=rip*.007;gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>}`});
 const water=new T.Mesh(g,material);water.position.y=0;scene.add(water);
 const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 function draw(camera,sky,t,mainTarget=null){
  time.value=t;
  const aim=camera.getWorldDirection(V()).add(camera.position);aim.y=-aim.y;
  mirror.position.copy(camera.position);mirror.position.y=-camera.position.y;mirror.up.set(0,-1,0);mirror.lookAt(aim);mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();matrix.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  water.visible=false;sky.position.copy(mirror.position);renderer.setRenderTarget(target);renderer.render(scene,mirror);water.visible=true;sky.position.copy(camera.position);renderer.setRenderTarget(mainTarget);renderer.render(scene,camera);
 }
 return {draw,water,time};
}
