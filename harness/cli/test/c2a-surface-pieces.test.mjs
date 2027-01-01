import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {buildBoard} from '../../../integrations/skills/ga-threejs/references/pieces.mjs';

function setup(surface,mode='timing'){
  const scene=new T.Scene(),plan={surface,mode,token:'crystal',body:'runner'},shot={layout:'arc',scenery:'canopy',slots:Array.from({length:5},(_,i)=>[i,0,0])};
  const board=buildBoard({T,kit:{scene},stage:{track(){}},plan,shot});
  return {scene,board};
}
function signature(root){
  const nodes=[];root.traverse(o=>{if(o.isMesh)nodes.push([o.geometry.type,o.geometry.attributes.position.count,o.geometry.index?.count,o.position.toArray(),o.scale.toArray()]);});return JSON.stringify(nodes);
}

test('six ground materials produce different functional surfaces and hazards inside the original contact envelope',()=>{
  const bases=new Set(),hazards=new Set();
  for(const surface of ['tile','boards','moss','sand','water','alloy']){
    const {scene,board}=setup(surface),root=board.roots[0],touch=root.getObjectByName('contact-surface'),danger=root.getObjectByName('danger');
    assert.equal(touch.userData.surface,surface);assert.equal(danger.userData.surface,surface);
    bases.add(signature(touch));hazards.add(signature(danger));
    assert.ok(touch.children.length<=4,surface+' surface draw budget');
    const bbox=new T.Box3().setFromObject(touch),dbox=new T.Box3().setFromObject(danger);
    assert.ok(bbox.max.x-bbox.min.x<.94,surface+' surface width');
    assert.ok(bbox.max.z-bbox.min.z<.94,surface+' surface depth');
    assert.ok(bbox.max.y<.15,surface+' peripheral detail height');
    assert.ok(dbox.max.x-dbox.min.x<.95,surface+' danger width');
    assert.ok(dbox.max.y<.75,surface+' danger height');
    assert.equal(root.userData.landingHeight,.07);
    let red=false,meshes=0;
    danger.traverse(o=>{if(o.isMesh){meshes++;const c=o.material.color;red||=c.r>c.g*1.8&&c.r>c.b*1.8;}});
    assert.ok(red,surface+' retains a strong danger red');assert.ok(meshes<=25,surface+' bounded danger draws');
    board.dispose();assert.equal(scene.children.length,0);
  }
  assert.equal(bases.size,6,'geometry changes, independently of palette');assert.equal(hazards.size,6);
});

test('ground-specific assemblies observe immutable states, disappear correctly and dispose resources',()=>{
  for(const surface of ['tile','boards','moss','sand','water','alloy']){
    const {scene,board}=setup(surface),slots=['goal','danger','empty','locked','switch'].map(kind=>({kind,active:kind==='goal'})),state={slots};
    const before=JSON.stringify(state);board.tick(1,.1,state);assert.equal(JSON.stringify(state),before);
    assert.equal(board.roots[1].getObjectByName('danger').visible,true);
    assert.equal(board.roots[0].getObjectByName('danger').visible,false);
    assert.equal(board.roots[0].getObjectByName('reward').visible,true);
    assert.equal(board.roots[2].getObjectByName('reward').visible,false);
    const root=board.roots[0],g=root.getObjectByName('contact-surface').children[0].geometry;let disposed=0;
    g.addEventListener('dispose',()=>disposed++);board.dispose();board.dispose();
    assert.equal(disposed,1);assert.equal(scene.children.length,0);
  }
});

test('plans without an explicit surface retain the stone landing and legacy thorns',()=>{
  const {board}=setup(undefined,'route'),root=board.roots[0];
  assert.ok(root.getObjectByName('landing'));assert.ok(root.getObjectByName('danger-bed'));
  assert.equal(root.getObjectByName('contact-surface').userData.surface,undefined);board.dispose();
});

test('habitat changes the hazard, vacant sweep trace and fire silhouette independently',()=>{
  const make=(scenery,token='mote')=>{
    const scene=new T.Scene(),plan={mode:'timing',surface:'sand',token};
    const shot={layout:'arc',scenery,slots:Array.from({length:5},(_,i)=>[i,0,0])};
    return buildBoard({T,kit:{scene},stage:{track(){}},plan,shot});
  };
  const a=make('lagoon'),b=make('dunes','flame');
  assert.notEqual(signature(a.roots[0].getObjectByName('danger')),signature(b.roots[0].getObjectByName('danger')));
  assert.equal(b.roots[0].getObjectsByProperty('name','fire-tongue').length,3);
  const trace=a.roots[0].getObjectByName('sweep-trace');
  for(const kind of ['empty','goal','danger','empty']){
    a.tick(.2,.02,{slots:a.roots.map(()=>({kind}))});
    assert.equal(trace.visible,kind==='empty');
  }
  a.dispose();b.dispose();
});
