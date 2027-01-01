import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan,shot:{yaw:.2,elevation:.4}});
test('explicit tail choices replace inference for supported skeletons',()=>{
 for(const tail of ['short','tuft','fan','brush','ringed','fork'])for(const body of ['runner','upright']){
  assert.equal(validateShape({tail}).tail,tail);const a=make({subject:'使者',body,feature:'ears',shape:{tail}});assert.equal(a.root.getObjectByName('tail').userData.form,tail);a.dispose();
 }
 assert.throws(()=>validateShape({tail:'spiral'}));assert.throws(()=>make({subject:'甲虫',shape:{tail:'brush'}}),/runner and upright/);
 const rabbit=make({subject:'兔子',shape:{tail:'brush'}});assert.equal(rabbit.root.getObjectByName('cotton-tail'),undefined);rabbit.dispose();
});
test('brush tail has connected root, distinct body arcs, contrasting tip and reversible action',()=>{
 const shapes=[];
 for(const [subject,body]of [['狐狸','runner'],['松鼠','upright']]){
  const a=make({subject,body,shape:{tail:'brush'}}),tail=a.root.getObjectByName('tail'),brush=tail.getObjectByName('tail-brush'),p=brush.geometry.attributes.position;
  assert.ok(tail.getObjectByName('tail-root'));assert.ok(Array.from(p.array).every(Number.isFinite));
  const colors=brush.geometry.attributes.color;assert.notDeepEqual([colors.getX(0),colors.getY(0),colors.getZ(0)],[colors.getX(colors.count-1),colors.getY(colors.count-1),colors.getZ(colors.count-1)]);
  const box=new T.Box3().setFromBufferAttribute(p);assert.ok(box.max.z<.4);shapes.push(box.getSize(new T.Vector3()).toArray());
  a.root.updateMatrixWorld(true);assert.ok(Math.abs(new T.Box3().setFromObject(a.root,true).min.y+1.64)<1e-5);
  a.act(1);a.tick(.28,.28,{outcome:'won'});const changed=tail.rotation.y;a.reset();assert.notEqual(changed,tail.rotation.y);assert.ok(Math.abs(tail.rotation.x)<1e-8);a.dispose();
 }
 assert.notDeepEqual(shapes[0],shapes[1]);
});
