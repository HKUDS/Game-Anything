import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
import {decorate} from '../../../integrations/skills/ga-threejs/references/sculpt.mjs';
function build(shape,part={}){
 const scene=new T.Scene(),hero=spawnHero({T,kit:{scene,...workshop(T)},stage:{track(){}},plan:{subject:'fantasy quadruped',body:'runner',shape,parts:[{kind:'fin',at:'back',length:.45,spread:.38,radius:.09,...part}]},decorate});
 return {scene,hero,torso:hero.root.getObjectByName('torso'),fin:hero.root.getObjectByName('design-0-fin')};
}
test('short dorsal blades attach at the upper body with a broad longitudinal root and sharp tip',()=>{
 for(const profile of ['round','pear','taper','box']){
  const {hero,fin}=build({profile,height:.8,length:1.25});
  assert.ok(fin.position.y>1.7);assert.ok(fin.position.z<0);
  const mesh=fin.children.find(n=>n.isMesh),p=mesh.geometry.attributes.position;
  mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox,size=b.getSize(new T.Vector3());
  assert.ok(size.y>.4);assert.ok(size.x<size.z*.3);
  const section=(ring)=>{const pts=Array.from({length:16},(_,i)=>new T.Vector3().fromBufferAttribute(p,ring*16+i));return new T.Box3().setFromPoints(pts).getSize(new T.Vector3()).length();};
  assert.ok(section(0)>section(24)*50);
  assert.ok(Math.abs(new T.Box3().setFromObject(hero.root).min.y+1.64)<1e-5);
  hero.act(1);hero.tick(.3,.3,{outcome:'won'});hero.reset();hero.dispose();
 }
});
test('authored paths preserve the final endpoint and finite geometry with bands',()=>{
 const path=[[.1,.22,-.1],[.25,.7,-.4]];
 const {hero,fin}=build({width:1.25,profile:'pear'},{path,bands:3});
 const p=fin.children[0].geometry.attributes.position,centre=new T.Vector3();
 for(let i=0;i<16;i++)centre.add(new T.Vector3().fromBufferAttribute(p,24*16+i));centre.multiplyScalar(1/16);
 assert.ok(centre.distanceTo(new T.Vector3(...path.at(-1)))<1e-6);
 fin.traverse(n=>{if(n.isMesh)assert.ok([...n.geometry.attributes.position.array].every(Number.isFinite));});
 hero.dispose();
});
