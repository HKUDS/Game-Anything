import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,chooseBody} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
import {limbSurface} from '../../../integrations/skills/ga-threejs/references/sculpt.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan});
test('unknown explicit glider keeps flight morphology without assuming a bill',()=>{
 assert.equal(chooseBody({subject:'弧影',body:'glider'}).feature,'wings');
 assert.equal(chooseBody({subject:'小鸟',body:'glider'}).feature,'beak');
 assert.equal(chooseBody({subject:'弧影',body:'glider',feature:'beak'}).feature,'beak');
});
test('structural mouths do not receive a second expression mouth',()=>{
 for(const feature of ['beak','trunk'])for(const expression of ['bright','sleepy','fierce','gentle']){
  const h=make({subject:'开发造型',body:feature==='beak'?'glider':'runner',feature,shape:{expression}});
  assert.equal(h.root.getObjectByName('expression-mouth'),undefined);
  if(feature==='beak')assert.ok(h.root.getObjectByName('grip-tip'));
  h.act(1);h.tick(.3,.3,{outcome:'lost'});h.reset();h.dispose();
 }
});
test('organic continuous arms and mechanical articulated hands retain grounded motion',()=>{
 for(const body of ['upright','machine'])for(const limbs of [.75,1,1.3]){
  const h=make({subject:'开发造型',body,feature:body==='machine'?'visor':'ears',accessory:false,shape:{limbs,expression:'bright'}});
  const arms=h.root.getObjectsByProperty('name','arm');assert.equal(arms.length,2);
  for(const arm of arms){
   assert.ok(arm.getObjectByName(body==='machine'?'hand-casing':'arm-surface'));
   if(body==='machine')assert.equal(arm.getObjectsByProperty('name','finger').length,2);
  }
  const feet=h.root.getObjectsByProperty('name','foot');assert.equal(feet.length,2);
  h.root.updateMatrixWorld(true);const floor=Math.min(...feet.map(f=>new T.Box3().setFromObject(f,true).min.y));
  assert.ok(Math.abs(floor+1.64)<.025,`${body} ${limbs} floor=${floor}`);
  h.act(-1);h.tick(.2,.2,{pressure:'urgent'});h.reset();
  h.root.traverse(o=>{if(o.isMesh)assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite));});
  assert.equal(h.root.getObjectByName('accessory'),undefined);h.dispose();
 }
});
test('continuous limb surface is finite, tapered and closed',()=>{
 const g=limbSurface(T,[[0,0,0],[.3,.1,0],[.7,.2,.2],[1,.2,.2]],[.2,.14,.23,.004]);
 assert.ok(Array.from(g.attributes.position.array).every(Number.isFinite));
 assert.ok(g.index.count>g.attributes.position.count);g.dispose();
 assert.throws(()=>limbSurface(T,[[0,0,0],[0,0,0],[0,0,0]],[.2,.2,.1]));
});
