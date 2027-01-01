import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
import {decorate} from '../../../integrations/skills/ga-threejs/references/sculpt.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan,decorate});
test('craft choices are bounded and preserve support for distinct skeletons',()=>{
 assert.throws(()=>make({subject:'兔子',craft:'ornate'}));
 for(const subject of ['机器人','兔子','螃蟹','燕子','海豚'])for(const craft of ['auto','plain','carved','inlaid']){
  const a=make({subject,craft,accessory:false});a.root.updateMatrixWorld(true);
  assert.equal(a.root.getObjectByName('accessory'),undefined);
  const bounds=new T.Box3().setFromObject(a.root,true),size=bounds.getSize(new T.Vector3());
  assert.ok(size.x<=4.08&&size.y<=2.85&&size.toArray().every(Number.isFinite));
  if(!['glider','swimmer'].includes(a.body))assert.ok(Math.abs(bounds.min.y+1.64)<1e-5);
  a.act(-1);a.tick(.28,.28,{outcome:'lost'});a.reset();a.dispose();
 }
});
test('body material regions follow the real surface without a second protruding belly',()=>{
 for(const profile of ['round','pear','taper','box']){
  const a=make({subject:'兔子',shape:{profile,width:.8,height:1.2},craft:'carved',accessory:false});
  const body=a.root.getObjectByName('body-volume'),region=a.root.getObjectByName('surface-region');
  assert.ok(region);assert.equal(a.root.getObjectByName('body-patch'),undefined);
  body.updateMatrix();const proxy=new T.Mesh(body.geometry,body.material);proxy.matrixWorld.copy(body.matrix);
  const positions=region.geometry.attributes.position;
  const normals=region.geometry.attributes.normal;
  assert.ok(Array.from({length:normals.count},(_,i)=>normals.getZ(i)).some(z=>z>.5));
  for(let i=0;i<positions.count;i+=17){
   const q=new T.Vector3().fromBufferAttribute(positions,i),hit=new T.Raycaster(new T.Vector3(q.x,q.y,4),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];
   assert.ok(hit);assert.ok(Math.abs(q.z-hit.point.z-.008)<.0001);
  }
  a.dispose();
 }
});
test('machine instrumentation remains integral with ornaments off and reacts without drift',()=>{
 const a=make({subject:'机器人',craft:'inlaid',accessory:false});
 assert.ok(a.root.getObjectByName('craft-core'));assert.ok(a.root.getObjectByName('body-gauge'));
 const needle=a.root.getObjectByName('needle'),pupil=a.root.getObjectByName('pupil'),initial=pupil.material.color.getHex();
 a.act(1);a.tick(.28,.28,{outcome:'lost'});assert.notEqual(needle.rotation.z,0);assert.notEqual(pupil.material.color.getHex(),initial);
 a.reset();assert.equal(pupil.material.color.getHex(),initial);assert.equal(needle.rotation.z,0);a.reset();assert.equal(needle.rotation.z,0);a.dispose();
});
test('carved body and designed fins have their own surface detail without a costume',()=>{
 const a=make({subject:'海豚',craft:'carved',accessory:false,parts:[{at:'back',kind:'fin',radius:.25,length:.6}]});
 assert.ok(a.root.getObjectByName('craft-stroke'));assert.ok(a.root.getObjectByName('surface-rib'));
 const plain=make({subject:'海豚',craft:'plain',accessory:false,parts:[{at:'back',kind:'fin',radius:.25,length:.6}]});
 assert.equal(plain.root.getObjectByName('surface-rib'),undefined);a.dispose();plain.dispose();
});
