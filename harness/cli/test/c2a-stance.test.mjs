import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan});
test('leg topology accepts independent explicit choices and rejects unsupported skeletons',()=>{
 for(const legs of ['pair','quad','talon'])assert.equal(validateShape({legs}).legs,legs);
 assert.throws(()=>validateShape({legs:'six'}));
 for(const body of ['machine','swimmer','crawler','none'])assert.throws(()=>make({subject:'奇兽',body,shape:{legs:'pair'}}),new RegExp('not '+body));
});
test('runner beak defaults to grounded avian anatomy independent of subject words',()=>{
 for(const subject of ['火山信使','浮岛守卫','雾原旅客']){
  const h=make({subject,body:'runner',feature:'beak'});
  assert.equal(h.root.userData.shape.legs,'talon');
  assert.equal(h.root.getObjectsByProperty('name','foot').length,2);
  assert.equal(h.root.getObjectsByProperty('name','toe').length,8);
  assert.equal(h.root.getObjectsByProperty('name','wing').length,2);
  assert.ok(h.root.getObjectByName('neck'));
  h.root.updateMatrixWorld(true);
  assert.ok(Math.abs(new T.Box3().setFromObject(h.root,true).min.y+1.64)<.00001);
  h.act(-1);h.tick(.27,.27,{outcome:'won'});h.reset();h.dispose();
 }
});
test('quad beaked chimera is retained only when chosen',()=>{
 const h=make({subject:'浮岛守卫',body:'runner',feature:'beak',shape:{legs:'quad'}});
 assert.equal(h.root.getObjectsByProperty('name','foot').length,4);
 assert.equal(h.root.getObjectByName('neck'),undefined);h.dispose();
});
test('explicit legs work across supported skeletons and leave flying default unchanged',()=>{
 for(const body of ['runner','upright','glider'])for(const legs of ['pair','quad','talon']){
  const h=make({subject:'星际旅客',body,feature:'none',shape:{legs,width:.82,height:1.2,limbs:1.22}});
  assert.equal(h.root.getObjectsByProperty('name','foot').length,legs==='quad'?4:2);
  assert.equal(h.root.getObjectsByProperty('name','toe').length,legs==='talon'?8:0);
  h.root.updateMatrixWorld(true);assert.ok(Math.abs(new T.Box3().setFromObject(h.root,true).min.y+1.64)<.00001);
  const size=new T.Box3().setFromObject(h.root,true).getSize(new T.Vector3());
  assert.ok(size.toArray().every(Number.isFinite));assert.ok(size.x<=4.08&&size.y<=2.85);
  h.act(1);h.tick(.25,.25,{outcome:'lost'});h.reset();h.dispose();
 }
 const swift=make({subject:'燕子'});assert.equal(swift.root.getObjectsByProperty('name','foot').length,0);swift.dispose();
});

test('walking bird wings replace hands and their tail root remains inside the shorter torso',()=>{
 for(const body of ['runner','upright']){
  const h=make({subject:'冰原守卫',body,feature:'beak',shape:{legs:'talon'}});
  assert.equal(h.root.getObjectsByProperty('name','arm').length,0);
  assert.equal(h.root.getObjectsByProperty('name','wing').length,2);
  const tail=h.root.getObjectByName('tail');assert.ok(tail);assert.equal(tail.position.z,-.73);
  assert.equal(tail.children.length,3);h.dispose();
 }
 const robot=make({subject:'机器人'});assert.equal(robot.root.userData.shape.legs,undefined);robot.dispose();
});
