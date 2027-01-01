import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan});
test('flight surfaces and ear outlines compose independently, stay finite through motion, and release resources',()=>{
 const signatures=new Set();
 for(const wing of ['membrane','feather','petal'])for(const ear of ['point','round','long']){
  const h=make({subject:'原创角色',body:'glider',feature:'wings',shape:{wing,ear,legs:'none'}});
  assert.equal(h.root.getObjectsByProperty('name','ear').length,2);
  assert.equal(h.root.getObjectsByProperty('name','feeler').length,0);
  assert.equal(h.root.getObjectsByProperty('name','wing-'+wing).length,2);
  for(const w of h.root.getObjectsByProperty('name','wing')){
   w.updateWorldMatrix(true,true);const b=new T.Box3().setFromObject(w);
   assert.ok(b.getSize(new T.Vector3()).x>.7,'noncollapsed flight surface');
  }
  for(const state of [{},{outcome:'lost'},{outcome:'won'},{pressure:'urgent'}]){
   h.act(-1);h.tick(.23,.23,state);h.root.updateMatrixWorld(true);
   h.root.traverse(o=>{if(o.isMesh)assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite));});
  }
  signatures.add(JSON.stringify(h.root.getObjectsByProperty('name','wing-'+wing).map(o=>o.children.map(m=>m.geometry.attributes.position.count))));
  let released=0;h.root.traverse(o=>{if(o.isMesh)o.geometry.addEventListener('dispose',()=>released++)});h.dispose();assert.ok(released>10);
 }
 assert.equal(signatures.size,3);
});
test('ear choices also work on land without changing unspecified defaults',()=>{
 for(const body of ['runner','upright'])for(const ear of ['point','round','long']){
  const h=make({body,feature:'ears',shape:{ear}});assert.equal(h.root.getObjectsByProperty('name','ear-outline').length,2);h.dispose();
 }
 const legacy=make({body:'glider',feature:'wings'});assert.equal(legacy.root.getObjectsByProperty('name','ear-outline').length,0);assert.equal(legacy.root.getObjectsByProperty('name','wing-membrane').length,0);legacy.dispose();
 assert.throws(()=>validateShape({wing:'online'}));assert.throws(()=>validateShape({ear:'antler'}));assert.throws(()=>validateShape({drive:'legs'}));
 assert.equal(validateShape({drive:'tracks'}).drive,'tracks');
 assert.throws(()=>make({body:'machine',shape:{ear:'round'}}));assert.throws(()=>make({body:'upright',shape:{wing:'petal'}}));
});
