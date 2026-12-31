import {T,V,R} from './nature.js';
export function ferns(scene,groundAt){
 const vertices=[],colors=[],tri=(a,b,c,col)=>{for(const p of [a,b,c]){vertices.push(p.x,p.y,p.z);colors.push(col.r,col.g,col.b)}};
 for(let j=0;j<385;j++){
  const sign=j%2?1:-1,x=sign*R(2.65,12),z=R(-13,18),y=groundAt(x,z)+R(.02,.16),height=R(.6,1.65);
  for(let k=0;k<9;k++){
   const angle=k*2.4+j*.71,spread=R(.6,1.1)*height;
   const point=t=>V(x+Math.sin(angle)*spread*t,y+height*Math.sin(t*2.36),z+Math.cos(angle)*spread*t);
   const forward=V(Math.sin(angle),0,Math.cos(angle)),side=V(Math.cos(angle),0,-Math.sin(angle));
   for(let n=1;n<18;n++){
    const t=n/19,p=point(t),q=point((n+1)/19),w=height*.012*(1-t);
    const col=new T.Color().setRGB(.026+R(0,.02),.065+R(0,.052),.014+R(0,.01));
    tri(p.clone().addScaledVector(side,-w),p.clone().addScaledVector(side,w),q,col);
    for(let s of [-1,1]){
     const l=spread*.29*(1-t)*Math.sin(t*2.8),tip=p.clone().addScaledVector(side,s*l).addScaledVector(forward,l*.23);
     tip.y+=l*.17;
     const middle=p.clone().lerp(tip,.6).addScaledVector(forward,.041*height*(1-t));middle.y+=l*.12;
     const back=p.clone().lerp(tip,.58).addScaledVector(forward,-.025*height*(1-t));
     tri(p,middle,tip,col);tri(p,tip,back,col.clone().multiplyScalar(.8));
    }
   }
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const time={value:0},mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.81,emissive:0x081604,emissiveIntensity:.13});
 mat.onBeforeCompile=s=>{s.uniforms.seconds=time;s.vertexShader='uniform float seconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed.x+=sin(position.z*1.3+seconds*.53)*.023*max(0.,sin(position.y*.71));`)};
 const m=new T.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;scene.add(m);return t=>time.value=t;
}
