import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {edifice} from '../../../integrations/skills/ga-threejs/references/edifice.mjs';

function build(structure,seed=17,options={}) {
  let state=seed>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const root=new T.Group(),plan={structure,light:'night',...options};
  const palette={ink:0x243544,mid:0x7b8981,trim:0xc1a574,glow:0xffc26e};
  assert.equal(edifice({T,root,plan,rand,palette}),root);
  return {root,plan,palette};
}
function inspect(root) {
  root.updateMatrixWorld(true);
  let meshes=0,triangles=0;
  const materials=new Set(),geometries=new Set();
  const signature=[];
  root.traverse(o=>{
    if(!o.isMesh)return;
    meshes++;materials.add(o.material);geometries.add(o.geometry);
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    assert.equal(o.material.map,null);
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    signature.push([o.name,o.material.color.getHex(),...o.matrixWorld.elements]);
  });
  return {meshes,triangles,materials,geometries,signature,box:new T.Box3().setFromObject(root)};
}
test('architectural generators preserve local units and a bounded resource budget',()=>{
  const shapes=new Set();
  for(const kind of ['spire','dome','vault','atelier']) {
    const {root}=build(kind),data=inspect(root),size=data.box.getSize(new T.Vector3());
    assert.equal(root.userData.edifice.structure,kind);
    assert.ok(data.box.min.y>=-.002,kind+' must be grounded');
    assert.ok(size.x>=.8&&size.x<=1.1,kind+' width');
    assert.ok(size.y>=.7&&size.y<=1.3,kind+' height');
    assert.ok(size.z<=1,kind+' depth');
    assert.ok(data.meshes>45&&data.meshes<250,kind+' detail budget');
    assert.ok(data.triangles<40000,kind+' geometry budget');
    assert.ok(data.materials.size<=7,kind+' material batching');
    shapes.add(data.meshes+','+data.triangles);
    for(const g of data.geometries)g.dispose();for(const m of data.materials)m.dispose();
  }
  assert.equal(shapes.size,4);
});
test('structural decisions give reproducible geometry and seeds alter the design',()=>{
  for(const kind of ['spire','dome','vault','atelier']) {
    assert.deepEqual(inspect(build(kind,13).root).signature,inspect(build(kind,13).root).signature);
    assert.notDeepEqual(inspect(build(kind,13).root).signature,inspect(build(kind,21).root).signature);
  }
});
test('construction uses only the supplied root and leaves design decisions and palette intact',()=>{
  const {root,plan,palette}=build('vault',3,{dressing:'botanical'});
  assert.deepEqual(plan,{structure:'vault',light:'night',dressing:'botanical'});
  assert.deepEqual(palette,{ink:0x243544,mid:0x7b8981,trim:0xc1a574,glow:0xffc26e});
  assert.equal(root.parent,null);
  assert.ok(inspect(root).signature.some(row=>row[1]!==palette.ink));
  for(const kind of ['dome','vault','atelier']) {
    assert.notDeepEqual(inspect(build(kind,3,{dressing:'quiet'}).root).signature,
      inspect(build(kind,3,{dressing:'botanical'}).root).signature);
  }
});
test('unknown structure fails before producing geometry',()=>{
  const root=new T.Group();
  assert.throws(()=>edifice({T,root,plan:{structure:'ferry'}}),/structure/);
  assert.equal(root.children.length,0);
});
test('architecture meets the terrain through individual supports and avoids a common display tray',()=>{
  for(const kind of ['spire','dome','vault','atelier']) {
    const {root}=build(kind,21);root.updateMatrixWorld(true);
    let groundContacts=0;
    root.traverse(o=>{
      if(!o.isMesh)return;
      const box=new T.Box3().setFromObject(o),size=box.getSize(new T.Vector3());
      if(box.min.y<=.002)groundContacts++;
      assert.ok(!(box.max.y<.1&&size.x>.9&&size.z>.5),kind+' must not sit in a rectangular display base');
    });
    assert.ok(groundContacts>0,kind+' needs physical ground contact');
  }
});

test('the same masonry can support a passage, a causeway or an isolated ruined span',()=>{
  for(const [mode,surface,part] of [['route','sand','gate-walk'],['timing','water','causeway'],['timing','moss','keystone']]){
    for(const seed of [1,13,42,99]){
      const {root}=build('vault',seed,{mode,surface}),data=inspect(root),size=data.box.getSize(new T.Vector3());
      assert.ok(root.getObjectByName(part));
      assert.ok(data.box.min.y>=-.002&&size.x<=1.1&&size.z<=1&&size.y<=1.3);
      assert.ok(data.meshes>45&&data.meshes<250&&data.triangles<40000&&data.materials.size<=7);
      for(const g of data.geometries)g.dispose();for(const m of data.materials)m.dispose();
    }
  }
});

test('a beacon needs a lookout, while machinery has a service gantry',()=>{
  for(const equipment of ['beacon','optics','mechanics']){
    const {root}=build('spire',83,{equipment}),data=inspect(root);
    assert.equal(Boolean(root.getObjectByName('lookout-roof')),equipment!=='mechanics');
    assert.equal(Boolean(root.getObjectByName('gantry')),equipment==='mechanics');
    assert.ok(data.triangles<40000&&data.meshes<250&&data.box.max.y<1.3);
    for(const g of data.geometries)g.dispose();for(const m of data.materials)m.dispose();
  }
});
