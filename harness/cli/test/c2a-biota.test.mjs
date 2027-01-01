import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {biota} from '../../../integrations/skills/ga-threejs/references/biota.mjs';

function make(kind,plan={},seed=28){
  const root=new T.Group();
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  biota({T,root,kind,plan,rand,palette:{ink:0x234b4e,mid:0x639972,trim:0xc5d99c,glow:0xf7d5a0}});
  root.updateMatrixWorld(true);return root;
}
function inspect(root){
  let triangles=0,meshes=0;const paints=new Set(),resources=new Set(),stamp=[];
  root.traverse(o=>{
    assert.ok(!o.isLight&&!o.isSprite);
    if(!o.isMesh)return;
    meshes++;const g=o.geometry,p=g.attributes.position;
    assert.ok(p&&p.count>0&&[...p.array].every(Number.isFinite),o.name);
    assert.ok([...g.attributes.normal.array].every(Number.isFinite),o.name);
    if(g.index)for(const n of g.index.array)assert.ok(n<p.count,o.name);
    triangles+=(g.index?.count??p.count)/3;
    for(const m of [o.material].flat()){
      paints.add(m);assert.equal(m.map,null);assert.equal(m.normalMap??null,null);
    }
    resources.add(g);stamp.push([o.name,[...p.array],o.position.toArray(),o.scale.toArray()]);
  });
  const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3());
  return {triangles,meshes,paints,resources,stamp:JSON.stringify(stamp),box,size};
}

test('four biological constructions have grounded, distinct geometry and bounded local complexity',()=>{
  const stamps=[];
  for(const kind of ['bough','frond','shard','fungus']){
    const root=make(kind),a=inspect(root);stamps.push(a.stamp);
    assert.ok(a.meshes>12&&a.meshes<160,kind+' meshes '+a.meshes);
    assert.ok(a.triangles<22000,kind+' triangles '+a.triangles);
    assert.ok(a.paints.size<=12,kind+' paints '+a.paints.size);
    assert.ok(a.box.min.y>-.06,kind+' grounded '+a.box.min.y);
    assert.ok(a.size.y>.65&&a.size.y<1.5,kind+' height '+a.size.y);
    assert.ok(a.size.x<1.6&&a.size.z<1.6,kind+' width');
    assert.equal(a.stamp,inspect(make(kind)).stamp,kind+' repeatable seeded geometry');
    assert.notEqual(a.stamp,inspect(make(kind,{},93)).stamp,kind+' varying geometry');
  }
  assert.equal(new Set(stamps).size,4);
});

test('wet fronds use branched kelp and night minerals add local light surfaces',()=>{
  const leaf=make('frond'),kelp=make('frond',{scenery:'lagoon'}),day=make('shard'),night=make('shard',{light:'night'});
  assert.ok(leaf.getObjectByName('biota.broad-leaf'));
  assert.equal(leaf.getObjectByName('biota.kelp-blade'),undefined);
  assert.ok(kelp.getObjectByName('biota.kelp-blade'));
  assert.equal(kelp.getObjectByName('biota.broad-leaf'),undefined);
  assert.equal(day.getObjectByName('biota.crystal-band'),undefined);
  assert.ok(night.getObjectByName('biota.crystal-band').material.isMeshBasicMaterial);
  assert.ok(inspect(kelp).triangles<22000);
  assert.throws(()=>make('unknown'),/Choose bough/);
});

test('separate instances own their resources and preserve caller transforms',()=>{
  const a=make('fungus'),b=make('fungus');
  a.position.set(5,3,-2);a.rotation.y=.4;a.scale.setScalar(2);
  const before=[a.position.toArray(),a.rotation.toArray(),a.scale.toArray()];
  biota({T,root:a,kind:'shard',rand:()=>.5});
  assert.deepEqual([a.position.toArray(),a.rotation.toArray(),a.scale.toArray()],before);
  const r=inspect(a),s=inspect(b);
  for(const g of r.resources)assert.ok(!s.resources.has(g));
  for(const m of r.paints)assert.ok(!s.paints.has(m));
});

test('fungus joins caps and ground, leaves articulate tree edges and minerals expose bright facets',()=>{
  const root=make('fungus'),stems=[],caps=[];
  root.traverse(o=>{if(o.name==='biota.mushroom-stem')stems.push(o);if(o.name==='biota.mushroom-cap')caps.push(o);});
  assert.equal(stems.length,caps.length);
  for(let i=0;i<stems.length;i++){
    const stem=new T.Box3().setFromObject(stems[i]),cap=new T.Box3().setFromObject(caps[i]);
    assert.ok(stem.min.y<0,'stem reaches into ground');
    assert.ok(stem.max.y>cap.min.y,'cap and stem share a vertical interval');
    assert.ok(stem.max.x>=cap.min.x&&stem.min.x<=cap.max.x,'cap and stem overlap horizontally');
  }
  assert.ok(root.getObjectByName('biota.mycelium-bed'));
  assert.ok(root.getObjectByName('biota.mushroom-gills').material.isMeshBasicMaterial);
  const tree=make('bough');let leaves=0;tree.traverse(o=>{if(o.name==='biota.canopy-leaf')leaves++;});
  assert.ok(leaves>=64,'leaf sprays articulate the perimeter');
  const crystal=make('shard');
  assert.ok(crystal.getObjectByName('biota.crystal-edge').material.isMeshBasicMaterial);
  assert.ok(crystal.getObjectByName('biota.crystal-glint').material.isMeshBasicMaterial);
});
