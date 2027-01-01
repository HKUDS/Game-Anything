import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
test('detail density varies scenery without changing play geometry and survives two aspect reflows',()=>{
 for(const scenery of ['ridge','coast']){
  const signatures=[];
  for(const detail of ['sparse','layered','lush']){
   const plan={mode:'switch',layout:'arc',scenery,detail,body:'none',seed:7};
   const shot=composeShot(plan,1100/720),snapshot=JSON.stringify(shot),scene=new T.Scene();
   const b=dress({T,kit:{scene},plan,shot});
   const stamp=()=>b.root.children.filter(n=>n.isInstancedMesh).map(n=>[n.count,[...n.instanceMatrix.array]]);
   const before=stamp(),count=b.root.children.length;
   assert.equal(b.root.userData.detail,detail);assert.equal(JSON.stringify(shot),snapshot);
   b.reflow(composeShot(plan,390/844));assert.equal(b.root.userData.detail,detail);
   b.reflow(shot);assert.deepEqual(stamp(),before);assert.equal(b.root.children.length,count);
   signatures.push(JSON.stringify(before));b.dispose();b.dispose();assert.equal(scene.children.length,0);
  }
  assert.equal(new Set(signatures).size,3,scenery);
 }
});

test('coastal vessels occupy open water while each signal keeps its own floating support',()=>{
 for(const layout of ['arc','orbit','bench']){
  const plan={mode:'switch',layout,body:'none',scenery:'coast',seed:7},shot=composeShot(plan,1100/720),scene=new T.Scene();
  const b=dress({T,kit:{scene},plan,shot});
  const decks=b.root.userData.decks;
  for(const [x,,z]of shot.slots)assert.ok(decks.some(d=>Math.abs(x-d.center[0])<d.width/2&&Math.abs(z-d.center[2])<d.depth/2));
  const [x,,z]=shot.device;assert.ok(!decks.some(d=>Math.abs(x-d.center[0])<d.width/2&&Math.abs(z-d.center[2])<d.depth/2));
  b.dispose();
 }
});

test('mountain climate changes palette and distant landform without moving play, with semantic inference and explicit override',()=>{
 function build(climate,description='',scenery='ridge'){
  const plan={mode:'route',layout:'rise',body:'runner',seed:7,climate,description,scenery};
  const shot=composeShot(plan,1100/720),scene=new T.Scene(),before=JSON.stringify(shot);
  const b=dress({T,kit:{scene},plan,shot});
  const stamp=()=>JSON.stringify([scene.background.getHex(),...b.root.children.filter(n=>n.isInstancedMesh).map(n=>[n.count,[...n.instanceMatrix.array],[...n.instanceColor.array]])]);
  const result={signature:stamp(),climate:b.root.userData.climate};
  assert.equal(JSON.stringify(shot),before);
  b.reflow(composeShot(plan,390/844));b.reflow(shot);assert.equal(stamp(),result.signature);
  b.dispose();return result;
 }
 const frost=build('frost'),dry=build('dry'),green=build('temperate');
 assert.equal(new Set([frost.signature,dry.signature,green.signature]).size,3);
 assert.equal(build('auto','an arid sandstone canyon').signature,dry.signature);
 assert.equal(build('auto','苔绿的温带山林').signature,green.signature);
 assert.equal(build('auto','冰川雪线').signature,frost.signature);
 assert.equal(build('auto').signature,frost.signature);
 assert.equal(build('dry','冰川雪线').signature,dry.signature);
 assert.equal(build('dry','','coast').signature,build('frost','','coast').signature);
});
