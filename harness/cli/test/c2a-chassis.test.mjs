import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {makeChassis} from '../../../integrations/skills/ga-threejs/references/chassis.mjs';
test('vehicle drives have grounded continuous support, forward lamps, and no face',()=>{
 for(const drive of ['wheels','tracks','hover'])for(const width of [.7,1.4])for(const height of [.7,1.4]){
  const plan={shape:{drive,width,height,profile:'pear'},coat:0x827acf,trim:0xe8e6bf,accent:0x42bbcd};
  const before=JSON.stringify(plan),model=makeChassis({T,plan}),bound=new T.Box3().setFromObject(model.root,true);
  assert.ok(bound.min.y>=-.001&&bound.min.y<.08,drive+' support '+bound.min.y);
  assert.ok(bound.max.y<2.55&&bound.max.y>1.3,drive+' height '+bound.max.y);
  assert.ok(bound.max.z>1&&bound.min.z< -1,drive+' length');
  assert.equal(model.root.getObjectsByProperty('name','headlamp').length,2);
  assert.equal(model.root.getObjectByName('face'),undefined);
  assert.equal(model.root.getObjectByName('windshield').material.color.getHex(),0x203f4c);
  assert.equal(model.root.getObjectByName('cab-shell').material.color.getHex(),0x827acf);
  assert.equal(JSON.stringify(plan),before);
  for(const t of [0,.2,1,4]){model.update(t,.8,.6,.2);model.root.traverse(o=>{assert.ok([...o.position,...o.scale].every(Number.isFinite));if(o.geometry)assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));});}
  model.dispose();model.dispose();
 }
});
test('axles, track links and thrusters respond to driving, resources dispose once',()=>{
 for(const drive of ['wheels','tracks','hover']){
  const m=makeChassis({T,plan:{shape:{drive}}}),target=m.root.getObjectByName(drive==='wheels'?'wheel':drive==='tracks'?'track-link':'plume');
  const snapshot=()=>target.isInstancedMesh?[...target.instanceMatrix.array]:[...target.position,...target.rotation.toArray().slice(0,3),...target.scale];
  const before=snapshot();
  m.update(1,.9,0,0);
  assert.notDeepEqual(snapshot(),before);
  if(drive!=='hover'){const stopped=snapshot();m.update(1.1,0,0,0);assert.deepEqual(snapshot(),stopped);}
  const scene=new T.Scene();scene.add(m.root);const unique=new Set();m.root.traverse(o=>{if(o.geometry)unique.add(o.geometry);if(o.material)unique.add(o.material);});
  let n=0;for(const r of unique)r.addEventListener('dispose',()=>n++);
  m.dispose();assert.equal(n,unique.size);assert.equal(scene.children.length,0);m.dispose();assert.equal(n,unique.size);
 }
 assert.throws(()=>makeChassis({T,plan:{shape:{drive:'sled'}}}),/Unknown drive/);
});
