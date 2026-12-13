import {threeSurface} from '../textures/textures.js';

export function material(T,id){
  if(['metal','wood','fabric'].includes(id)){
    const m=threeSurface(T,id,{size:256,seed:313,repeat:[3,2]});
    if(id==='metal'){m.roughness=.31;m.color.set('#ffdb99');}
    if(id==='fabric')m.color.set('#67baca');
    return m;
  }
  if(id==='fur')return new T.MeshStandardMaterial({color:0xab6032,roughness:1});
  if(!['glass','crystal'].includes(id))throw new Error('Unknown material');
  const cut=id==='crystal';
  return new T.MeshPhysicalMaterial({color:cut?0x67dcc9:0x8ac9ff,roughness:cut?.085:.04,
    transmission:cut?.52:.76,thickness:1.7,ior:cut?2.05:1.48,clearcoat:1,
    flatShading:cut,side:T.DoubleSide,iridescence:cut?.42:0});
}

// Fine tapered fibre ribbons follow the comb direction on the sample sphere.
function coat(T){
  const p=[],rgb=[];
  const v=new T.Vector3(),side=v.clone(),bend=v.clone();
  let seed=9;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<36000;i++){
    const a=2*Math.PI*rnd(),y=2*rnd()-1,b=Math.sqrt(1-y*y);
    v.set(b*Math.sin(a),y,b*Math.cos(a));
    side.set(Math.cos(a),0,-Math.sin(a));
    bend.set(y*v.x,y*y-1,y*v.z).normalize().addScaledVector(side,.45*Math.cos(6*y)+rnd()*.23);
    const tip=v.clone().multiplyScalar(1.04+rnd()*.08).addScaledVector(bend,.15+rnd()*.07);
    const shade=.52+.44*rnd()+.14*Math.sin(y*11+Math.sin(a*4));
    p.push(...v.clone().addScaledVector(side,.012).toArray(),...v.clone().addScaledVector(side,-.012).toArray(),...tip.toArray());
    rgb.push(.23,.055,.014,.3,.07,.02,shade,shade*.54,shade*.24);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}));
}
export const items=[['metal','拉丝金属'],['glass','海蓝玻璃'],['crystal','切面水晶'],['wood','胡桃木'],['fabric','编织布料'],['fur','绒毛']].map(([id,name])=>({
  id,name,group:'materials',build(T){
    const root=new T.Group();
    const sample=new T.Mesh(id==='crystal'?new T.IcosahedronGeometry(1,1):new T.SphereGeometry(1,88,64),material(T,id));
    if(id==='fur')sample.add(coat(T));
    root.add(sample);
    return {root,update(t){sample.rotation.y=t*2*Math.PI/2.4;}};
  }
}));
