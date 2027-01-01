import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {instruments} from '../../../integrations/skills/ga-threejs/references/instruments.mjs';
const kinds=['mechanics','optics','culture','dispatch','beacon'];
function build(kind,seed=17,plan={}){
 let value=seed>>>0;const rand=()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296);
 const root=new T.Group();assert.equal(instruments({T,root,kind,plan,rand}),root);root.updateMatrixWorld(true);return root;
}
function inspect(root){
 let meshes=0,triangles=0,ground=0;const signature=[],materials=new Set();
 root.traverse(o=>{
  if(!o.isMesh)return;meshes++;materials.add(o.material);
  assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));assert.equal(o.material.map,null);
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  const box=new T.Box3().setFromObject(o);if(box.min.y<=.002)ground++;
  signature.push([o.name,o.material.color.getHex(),...o.matrixWorld.elements]);
 });
 return {meshes,triangles,ground,materials,signature,bounds:new T.Box3().setFromObject(root)};
}
test('five functional assemblies are bounded, supported and within the drawing budget',()=>{
 const signatures=new Set();
 for(const kind of kinds){
  const root=build(kind),d=inspect(root),size=d.bounds.getSize(new T.Vector3());
  assert.equal(root.userData.instruments.kind,kind);
  assert.ok(d.meshes<200,kind+' mesh count '+d.meshes);assert.ok(d.triangles<22000,kind+' triangles '+d.triangles);
  assert.ok(d.ground>0,kind+' ground contact');assert.ok(d.bounds.min.y>=-.003,kind+' underground');
  assert.ok(size.x>.65&&size.x<1.1,kind+' width '+size.x);assert.ok(size.y>.65&&size.y<1.05,kind+' height '+size.y);
  assert.ok(size.z<.72,kind+' depth '+size.z);assert.ok(d.materials.size<=8);
  signatures.add(d.meshes+'/'+d.triangles);
 }
 assert.equal(signatures.size,5);
});
test('seeded construction reproduces, varies and leaves the provided settings intact',()=>{
 for(const kind of kinds){
  assert.deepEqual(inspect(build(kind,6)).signature,inspect(build(kind,6)).signature);
  assert.notDeepEqual(inspect(build(kind,6)).signature,inspect(build(kind,20)).signature);
 }
 const root=new T.Group(),plan={dressing:'botanical',light:'night'},palette={ink:0x123456};
 instruments({T,root,plan,palette,kind:'culture'});
 assert.deepEqual(plan,{dressing:'botanical',light:'night'});assert.deepEqual(palette,{ink:0x123456});assert.equal(root.parent,null);
});
test('mechanical interfaces include real bearings, a pointer and gear openings',()=>{
 const root=build('mechanics'),gears=root.getObjectsByProperty('name','meshing-gear');
 assert.equal(gears.length,2);assert.ok(gears.every(g=>g.geometry.parameters.shapes.holes.length===1));
 assert.ok(root.getObjectByName('needle'));assert.equal(root.getObjectsByProperty('name','gear-axle').length,2);
});
test('plant bells remain visually open after material batching and nightly fixtures change',()=>{
 const root=build('culture');assert.ok(root.getObjectsByProperty('name','glass-bell-rib').length>=6);
 assert.ok(root.getObjectsByProperty('name','leaf').length>12);
 for(const kind of kinds)assert.notDeepEqual(inspect(build(kind,3,{light:'noon'})).signature,inspect(build(kind,3,{light:'night'})).signature);
});
test('unsupported instruments fail before adding any object',()=>{
 const root=new T.Group();assert.throws(()=>instruments({T,root,kind:'unknown'}),/Unknown/);assert.equal(root.children.length,0);
});
