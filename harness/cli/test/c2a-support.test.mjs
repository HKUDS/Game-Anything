import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
import {membraneSurface} from '../../../integrations/skills/ga-threejs/references/sculpt.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan});
test('support and appendage options validate independently',()=>{
 assert.equal(validateShape({legs:'none',arms:'none',support:'water',membrane:false}).membrane,false);
 for(const shape of [{legs:'six'},{arms:'quad'},{support:'moon'},{membrane:1}])assert.throws(()=>validateShape(shape));
});
test('aquatic mixed skeletons infer no shoes or arms while retaining connected fins',()=>{
 for(const [body,feature]of [['glider','fins'],['glider','wings'],['upright','fins'],['swimmer','fins']]){
  const h=make({subject:'自由构型',body,feature,scenery:'lagoon'});
  assert.equal(h.root.userData.shape.support,'water');assert.equal(h.root.getObjectsByProperty('name','foot').length,0);assert.equal(h.root.getObjectsByProperty('name','arm').length,0);
  assert.equal(h.root.getObjectsByProperty('name','membrane').length,2);h.act(-1);h.tick(.28,.28,{outcome:'lost'});h.reset();h.dispose();
 }
});
test('explicit ground feet, flying feathers and crawler pincers retain their structure',()=>{
 const ground=make({subject:'旅客',body:'glider',feature:'beak',shape:{legs:'talon'}});
 assert.equal(ground.root.userData.shape.support,'ground');assert.equal(ground.root.getObjectsByProperty('name','foot').length,2);assert.equal(ground.root.getObjectsByProperty('name','membrane').length,0);
 ground.root.updateMatrixWorld(true);assert.ok(Math.abs(new T.Box3().setFromObject(ground.root,true).min.y+1.64)<1e-5);ground.dispose();
 const bird=make({subject:'小鸟',scenery:'lagoon'});assert.equal(bird.root.userData.shape.support,'air');assert.equal(bird.root.getObjectsByProperty('name','foot').length,2);assert.equal(bird.root.getObjectsByProperty('name','membrane').length,0);bird.dispose();
 const crab=make({subject:'螃蟹',scenery:'lagoon'});assert.equal(crab.root.getObjectsByProperty('name','foot').length,6);assert.equal(crab.root.getObjectsByProperty('name','pincer').length,2);crab.dispose();
});
test('explicit membrane off preserves fins and explicit arms none removes chosen hands',()=>{
 const a=make({subject:'机器人',shape:{arms:'none',legs:'none',support:'air'}});assert.equal(a.root.getObjectsByProperty('name','foot').length,0);assert.equal(a.root.getObjectsByProperty('name','arm').length,0);a.dispose();
 const b=make({subject:'海豚',shape:{membrane:false}});assert.equal(b.root.getObjectsByProperty('name','membrane').length,0);assert.equal(b.root.getObjectsByProperty('name','wing').length,2);b.dispose();
});
test('stable membrane closes every edge and has no degenerate triangles',()=>{
 const {geometry:g}=membraneSurface(T),p=g.attributes.position,index=g.index.array,edges=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 assert.ok(Array.from(p.array).every(Number.isFinite));assert.ok(Array.from(g.attributes.normal.array).every(Number.isFinite));
 for(let i=0;i<index.length;i+=3){
  a.fromBufferAttribute(p,index[i]);b.fromBufferAttribute(p,index[i+1]);c.fromBufferAttribute(p,index[i+2]);assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14);
  for(const [u,v]of [[index[i],index[i+1]],[index[i+1],index[i+2]],[index[i+2],index[i]]]){const key=[u,v].sort((x,y)=>x-y).join('/');edges.set(key,(edges.get(key)??0)+1);}
 }
 assert.ok([...edges.values()].every(n=>n===2));g.dispose();
});
test('shell inlays remain anatomical and work with ornaments disabled',()=>{
 const a=make({subject:'甲虫',craft:'inlaid',accessory:false}),b=make({subject:'甲虫',craft:'plain',accessory:false});
 assert.equal(a.root.getObjectsByProperty('name','elytron-inlay').length,2);assert.equal(a.root.getObjectsByProperty('name','shell-rivet').length,20);assert.equal(b.root.getObjectsByProperty('name','shell-rivet').length,0);
 for(const rivet of a.root.getObjectsByProperty('name','shell-rivet'))assert.equal(rivet.parent.name,'elytron');a.dispose();b.dispose();
});

test('a four-legged reach lifts the existing paw and preserves three supports and a fixed shoulder',()=>{
 for(const sign of [-1,1]){
  const actor=make({subject:'林地兽',body:'runner',feature:'claws',mode:'timing',shape:{height:1.16,limbs:.9}});
  const arms=actor.root.getObjectsByProperty('name','arm'),paws=actor.root.getObjectsByProperty('name','paw-grip');
  assert.equal(arms.length,0);assert.equal(paws.length,2);
  const tip=paws.find(o=>o.userData.side===sign),leg=tip.parent.parent,v=()=>new T.Vector3();
  const before=tip.getWorldPosition(v()),shoulder=()=>leg.localToWorld(new T.Vector3(0,1,0)),origin=shoulder();
  actor.act(sign);actor.tick(.28,.28);
  assert.ok(shoulder().distanceTo(origin)<1e-6);
  assert.ok(tip.getWorldPosition(v()).y>before.y+.22);
  actor.root.updateMatrixWorld(true);
  const feet=actor.root.getObjectsByProperty('name','foot');
  assert.equal(feet.filter(o=>Math.abs(new T.Box3().setFromObject(o,true).min.y+1.64)<1e-4).length,3);
  actor.reset();assert.ok(tip.getWorldPosition(v()).distanceTo(before)<1e-6);actor.dispose();
 }
});
