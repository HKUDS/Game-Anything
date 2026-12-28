import {Model,ready,strength} from '../../../../../games/wreck-it/game/physics.js';
import fs from 'node:fs';
import path from 'node:path';
await ready;
const m=new Model(0);
const source=m.items.filter(i=>['base','ground','post','deck','window','brick','partition'].includes(i.kind));
const shapes=[];
for(const part of source){
  const b=m.body(part);
  for(let i=0;i<b.numColliders();i++){
    const c=b.collider(i);
    shapes.push({id:part.id,kind:part.kind,center:c.translation(),half:c.halfExtents(),rotation:c.rotation(),
      hits:m.parts.includes(part)?strength(part):0});
  }
}
fs.writeFileSync(path.join(process.argv[2],'site.json'),JSON.stringify(shapes));
console.log('Corner Café',source.length,'bodies',shapes.length,'colliders');
m.free();

// Compare occupied and empty cells against Rapier at every campaign slab.
const floors=[];
for(const level of [0,1,5,2,6,7,8,9]){
  const host=new Model(level);
  for(const slab of host.decks){
    const body=host.body(slab);
    const colliders=Array.from({length:body.numColliders()},(_,i)=>body.collider(i));
    const points=[];
    for(let i=-8;i<=8;i++)for(let j=-6;j<=6;j++){
      const p={x:i*.491+.037,y:body.translation().y,z:j*.472+.027};
      points.push([p.x,p.y,p.z,colliders.some(c=>c.containsPoint(p))]);
    }
    floors.push({level,id:slab.id,points,shapes:colliders.map(c=>({center:c.translation(),half:c.halfExtents(),rotation:c.rotation()}))});
  }
  host.free();
}
fs.writeFileSync(path.join(process.argv[2],'slabs.json'),JSON.stringify(floors));
