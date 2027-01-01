import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
const build=(plan,aspect=1100/720)=>{const scene=new T.Scene(),shot=composeShot(plan,aspect);return {scene,shot,habitat:dress({T,kit:{scene},plan,shot})};};
test('open and gorge change landform depth without changing controls or affected-independent scenes',()=>{
 for(const scenery of ['lagoon','ridge','dunes']){
  const signatures=[];for(const relief of ['open','gorge']){
   const plan={subject:'自由空间',scenery,relief,mode:'timing',layout:'duet',seed:17},b=build(plan),before=JSON.stringify(b.shot);
   assert.equal(b.habitat.root.userData.relief,relief);assert.ok(b.habitat.root.userData.reliefLayers.length>0);signatures.push(b.habitat.root.userData.reliefLayers.length);
   b.habitat.reflow(composeShot(plan,390/844));b.habitat.reflow(b.shot);assert.equal(JSON.stringify(b.shot),before);b.habitat.dispose();assert.equal(b.scene.children.length,0);
  }assert.ok(signatures[1]>signatures[0]);
 }
 for(const scenery of ['canopy','coast','interior','clouds','cosmos']){
  const stamps=['open','gorge'].map(relief=>{const b=build({scenery,relief,mode:'timing',layout:'duet',seed:17});const stamp=b.habitat.root.children.filter(o=>o.isInstancedMesh).map(o=>[o.count,...o.instanceMatrix.array]);b.habitat.dispose();return stamp;});assert.deepEqual(...stamps);
 }
});
test('gorge geometry keeps real camera rays to objectives and face clear',()=>{
 for(const scenery of ['lagoon','ridge','dunes'])for(const [mode,layout]of [['timing','duet'],['route','rise'],['queue','bench']])for(const aspect of [390/844,1100/720]){
  const b=build({scenery,relief:'gorge',mode,layout,body:'runner',seed:23},aspect),dir=new T.Vector3().setFromSphericalCoords(1,Math.PI/2-b.shot.elevation,b.shot.yaw);
  b.scene.updateMatrixWorld(true);
  for(const [i,p]of [...b.shot.slots,b.shot.hero].entries()){
   const target=new T.Vector3(...p);target.y+=i===b.shot.slots.length?1.65*b.shot.scale:.28*b.shot.size;
   const ray=new T.Raycaster(target.clone().addScaledVector(dir,12),dir.clone().negate(),0,11.98);
   assert.equal(ray.intersectObject(b.habitat.root,true).filter(h=>h.object.isInstancedMesh).length,0,[scenery,layout,aspect,i].join(' '));
  }b.habitat.dispose();
 }
});
test('deep night uses lower blue radiance and floating motes omit only end columns',()=>{
 const day=build({scenery:'lagoon',mode:'timing',layout:'duet',light:'noon'}),night=build({scenery:'lagoon',mode:'timing',layout:'duet',light:'night'});
 assert.ok(night.scene.background.r+night.scene.background.g+night.scene.background.b<day.scene.background.r+day.scene.background.g+day.scene.background.b);
 assert.ok(night.habitat.root.getObjectByName('underwater.light').material.fragmentShader.includes('vec3(.012,.07,.14)'));day.habitat.dispose();night.habitat.dispose();
 const count=token=>{const b=build({scenery:'lagoon',mode:'timing',layout:'duet',seed:7,token});const n=b.habitat.root.children.filter(o=>o.isInstancedMesh).reduce((n,o)=>n+o.count,0);b.habitat.dispose();return n;};assert.equal(count('crystal')-count('mote'),6);
});
