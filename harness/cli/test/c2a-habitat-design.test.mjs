import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
function build(plan,aspect=1100/720){const scene=new T.Scene(),shot=composeShot(plan,aspect),habitat=dress({T,kit:{scene},plan,shot});return {scene,shot,habitat,root:habitat.root};}
test('dressing changes indoor and outdoor structures with deterministic portrait reflow',()=>{
 for(const scenery of ['interior','canopy']){
  const signatures=[];
  for(const dressing of ['botanical','industrial','festive','quiet']){
   const plan={mode:'timing',layout:'duet',scenery,dressing,light:'dawn',body:'runner',seed:7},snapshot=JSON.stringify(plan);
   const {scene,shot,habitat,root}=build(plan);
   const stamp=()=>root.children.filter(m=>m.isInstancedMesh).map(m=>[m.count,[...m.instanceMatrix.array]]);
   const before=stamp();signatures.push(JSON.stringify(before));assert.equal(root.userData.dressing,dressing);assert.equal(JSON.stringify(plan),snapshot);
   habitat.reflow(composeShot(plan,390/844));habitat.reflow(shot);assert.deepEqual(stamp(),before);habitat.dispose();assert.equal(scene.children.length,0);
  }
  assert.equal(new Set(signatures).size,4,scenery);
 }
});
test('local narrative furniture preserves the actual target and face sightlines at day and night',()=>{
 for(const scenery of ['interior','canopy'])for(const dressing of ['botanical','industrial','festive','quiet'])for(const light of ['dawn','night'])for(const aspect of [1100/720,390/844])for(const [mode,layout]of [['timing','duet'],['queue','bench']]){
  const {scene,shot,habitat,root}=build({mode,layout,scenery,dressing,light,body:'runner',seed:7},aspect);scene.updateMatrixWorld(true);
  const direction=new T.Vector3().setFromSphericalCoords(1,Math.PI/2-shot.elevation,shot.yaw),ray=new T.Raycaster(new T.Vector3(),direction.clone().negate(),0,11.98);
  for(const [i,[x,y,z]]of [...shot.slots,shot.hero].entries()){
   const height=i===shot.slots.length?1.52*shot.scale:.28*shot.size;
   ray.ray.origin.set(x,y+height,z).addScaledVector(direction,12);
   assert.equal(ray.intersectObject(root,true).filter(h=>h.object.isInstancedMesh).length,0,[scenery,dressing,light,aspect,layout,i].join(' '));
  }
  habitat.dispose();
 }
});

test('night lantern material survives responsive rebuilds and is disposed exactly once',()=>{
 const plan={scenery:'canopy',dressing:'festive',light:'night',body:'runner',mode:'timing',layout:'duet',seed:7};
 const {shot,habitat,root}=build(plan);
 const paint=root.getObjectByName('dressing-lanterns').material;
 let disposed=0;paint.addEventListener('dispose',()=>disposed++);
 for(let i=0;i<12;i++){
  habitat.reflow(i%2?shot:composeShot(plan,390/844));
  assert.equal(root.getObjectByName('dressing-lanterns').material,paint);
  assert.equal(disposed,0);
 }
 habitat.dispose();habitat.dispose();assert.equal(disposed,1);
});

test('the merged canopy batch releases rebuilt geometries and keeps draw count bounded',()=>{
 const plan={scenery:'canopy',mode:'route',layout:'trail',body:'runner',seed:7};
 const {shot,habitat,root}=build(plan);
 assert.ok(root.children.length<=7);
 const before=root.getObjectByName('terrain.6'),geometry=before.geometry,paint=before.material;
 let released=0,paintReleased=0;
 geometry.addEventListener('dispose',()=>released++);paint.addEventListener('dispose',()=>paintReleased++);
 habitat.reflow(composeShot(plan,390/844));
 assert.equal(released,1);assert.equal(paintReleased,0);
 assert.equal(root.getObjectByName('terrain.6').material,paint);
 assert.notEqual(root.getObjectByName('terrain.6').geometry,geometry);
 habitat.reflow(shot);assert.ok(root.children.length<=7);
 habitat.dispose();habitat.dispose();assert.equal(released,1);assert.equal(paintReleased,1);
});
