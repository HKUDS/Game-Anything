import {makeCharacter} from './pilot.mjs';
export function create({THREE,scene}={}){
 if(!THREE||!scene)throw Error('THREE and scene are required');
 const actor=makeCharacter(THREE);scene.add(actor.root);let disposed=false;
 function update(time=0,state='idle',{dt=1/60,age=0,snap=false,heading=-actor.root.rotation.y,inclination=0}={}){
  if(disposed)throw Error('Character has been disposed');
  if(!['idle','walk','work','react','fail','celebrate'].includes(state))throw Error('Unknown crew pose');
  const {x,y,z}=actor.root.position;actor.draw({x,y,z,heading},{state,age},{time,dt,snap,inclination});return actor.root;
 }
 function dispose(){
  if(disposed)return;disposed=true;scene.remove(actor.root);
  const geometry=new Set(),materials=new Set(),textures=new Set();
  actor.root.traverse(o=>{if(o.geometry)geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])materials.add(m)});
  for(const m of materials)for(const v of Object.values(m))if(v?.isTexture){textures.add(v);if(Array.isArray(v.image))for(const face of v.image)if(face?.isTexture)textures.add(face)}
  for(const t of textures)t.dispose();for(const g of geometry)g.dispose();for(const m of materials)m.dispose();
 }
 update(0,'idle',{snap:true});return {root:actor.root,height:actor.height,update,dispose};
}
