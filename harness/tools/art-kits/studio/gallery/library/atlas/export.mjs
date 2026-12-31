import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {Document,NodeIO} from '@gltf-transform/core';
export async function exportModels(source,names,dir,outputs,log=console.log){
const data=new Map();
const vec=new T.Vector3(),nrm=new T.Matrix3(),xf=new T.Matrix4(),color=new T.Color();
for(const name of names){
  const parts=source.children.filter(m=>m.isMesh&&m.name===name);
  let vertices=0,indices=0;
  for(const m of parts){
    const g=m.geometry;
    vertices+=g.attributes.position.count*(m.count??1);
    indices+=(g.index?.count??g.attributes.position.count)*(m.count??1);
  }
  const position=new Float32Array(3*vertices),normal=new Float32Array(3*vertices),rgb=new Uint8Array(4*vertices),index=new Uint32Array(indices);
  let v=0,k=0;
  for(const m of parts){
    const g=m.geometry,{position:p,normal:n}=g.attributes;
    m.updateMatrix();
    for(let i=0;i<(m.count??1);i++){
      if(m.isInstancedMesh){m.getMatrixAt(i,xf);xf.premultiply(m.matrixWorld);m.getColorAt(i,color);}
      else{xf.copy(m.matrixWorld);color.copy(m.material.color);}
      nrm.getNormalMatrix(xf);
      for(let j=0;j<(g.index?.count??p.count);j++)index[k++]=v+(g.index?g.index.getX(j):j);
      for(let j=0;j<p.count;j++,v++){
        vec.fromBufferAttribute(p,j).applyMatrix4(xf).toArray(position,v*3);
        vec.fromBufferAttribute(n,j).applyNormalMatrix(nrm).toArray(normal,v*3);
        rgb[4*v]=Math.min(255,Math.round(color.r*255));rgb[4*v+1]=Math.min(255,Math.round(color.g*255));
        rgb[4*v+2]=Math.min(255,Math.round(color.b*255));rgb[4*v+3]=Math.round(m.material.opacity*255);
      }
    }
  }
  data.set(name,{position,normal,rgb,index});
}
async function write(id,parts){
  const doc=new Document(),buffer=doc.createBuffer(),scene=doc.createScene(id);
  const mat=doc.createMaterial('Paint').setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(.81);
  const attr=(array,type)=>doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const box=new T.Box3();
  for(const name of parts)box.union(new T.Box3().setFromArray(data.get(name).position));
  const center=box.getCenter(new T.Vector3());center.y=box.min.y;
  for(const name of parts){
    const {position,normal,rgb,index}=data.get(name);
    const prim=doc.createPrimitive().setAttribute('POSITION',attr(position,'VEC3'))
      .setAttribute('NORMAL',attr(normal,'VEC3')).setAttribute('COLOR_0',attr(rgb,'VEC4').setNormalized(true))
      .setIndices(attr(index,'SCALAR')).setMaterial(mat);
    const mesh=doc.createMesh(name).addPrimitive(prim);
    scene.addChild(doc.createNode(name).setTranslation([-center.x,-center.y,-center.z]).setMesh(mesh));
  }
  await new NodeIO().write(dir+id+'.glb',doc);
  log(id,parts.reduce((n,p)=>n+data.get(p).index.length/3,0),'triangles');
}

for(const [id,parts] of outputs)await write(id,parts);
}
