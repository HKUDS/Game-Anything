import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {world} from '../../../integrations/skills/ga-threejs/references/world.mjs';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';

function build(setting,seed=17,light='noon'){
  const scene=new T.Scene(),kit={scene};
  const stage=world(T,kit,{space:{setting:'custom',density:0},style:{light}});
  const floor=scene.getObjectByName('world.ground'),original=[floor.material,scene.background,scene.fog];
  const habitat=dress({T,kit,stage,plan:{setting,light,seed}});
  const root=scene.getObjectByName('habitat');
  return {scene,stage,floor,original,habitat,root};
}
test('six environments keep the interaction volume and front sightlines open',()=>{
  const signatures=new Set();
  for(const kind of ['reef','grove','sky','harbor','dunes','workshop']){
    const {root,habitat,stage}=build(kind);
    assert.ok(root.children.length<=5);
    signatures.add(root.children.map(o=>o.count).join(','));
    for(const mesh of root.children.filter(o=>o.isInstancedMesh)){
      mesh.geometry.computeBoundingBox();
      for(let i=0;i<mesh.count;i++){
        const m=new T.Matrix4();mesh.getMatrixAt(i,m);
        const box=mesh.geometry.boundingBox.clone().applyMatrix4(m);
        assert.ok(box.max.z< -2.7||box.min.x>3.4||box.max.x< -3.4,kind);
      }
    }
    for(let i=-2;i<=2;i++){
      const ray=new T.Raycaster(new T.Vector3(i*1.3,-1,2).add(new T.Vector3(0,4,12)),new T.Vector3(0,-4,-12).normalize(),0,Math.hypot(4,12));
      assert.equal(ray.intersectObject(root,true).length,0);
    }
    habitat.dispose();stage.dispose();
  }
  assert.equal(signatures.size,6);
});
test('seeded geometry reproduces without consuming gameplay randomness',()=>{
  function layout(seed){
    const {root,stage,habitat}=build('reef',seed);
    const data=root.children.filter(o=>o.isInstancedMesh).flatMap(o=>Array.from(o.instanceMatrix.array));
    habitat.dispose();stage.dispose();return data;
  }
  assert.deepEqual(layout(7),layout(7));assert.notDeepEqual(layout(7),layout(8));
});
test('time uniforms animate in place and disposal restores the composing stage',()=>{
  for(const light of ['night','dusk','noon','dawn']){
    const {scene,root,floor,habitat,stage,original}=build('reef',2,light);
    const deck=floor.geometry;
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    floor.material.onBeforeCompile(shader);
    habitat.tick(2.5,.016,{});assert.equal(shader.uniforms.season.value,2.5);
    let disposed=0;floor.material.addEventListener('dispose',()=>disposed++);
    habitat.dispose();habitat.dispose();assert.equal(disposed,1);assert.equal(root.parent,null);
    assert.notEqual(floor.geometry,deck);assert.equal(floor.material,original[0]);assert.equal(scene.background,original[1]);assert.equal(scene.fog,original[2]);stage.dispose();
  }
});
test('seed variations change the silhouette and preserve the action corridor and title',()=>{
  for(const kind of ['grove','workshop','dunes','harbor','sky','reef']){
    const signatures=new Set();
    for(const seed of [1,7,17,23,54,112,905]){
      const {root,stage,habitat}=build(kind,seed);
      const batches=root.children.filter(o=>o.isInstancedMesh);
      assert.ok(batches.length<=4);
      const tall=[];
      for(const batch of batches){
        batch.geometry.computeBoundingBox();
        for(let j=0;j<batch.count;j++){
          const m=new T.Matrix4();batch.getMatrixAt(j,m);
          const b=batch.geometry.boundingBox.clone().applyMatrix4(m);
          assert.ok(b.max.z< -2.7||b.min.x>3.4||b.max.x< -3.4,kind+' seed '+seed);
          if(b.max.y>0)tall.push(Math.round(b.max.y*4));
          // Only the continuous wall may extend behind the central portrait heading.
          if(kind==='workshop'&&b.max.x> -1.8&&b.min.x<1.8&&b.max.x-b.min.x<30)
            assert.ok(b.max.y*Math.cos(.2)-b.min.z*Math.sin(.2)<3.6);
        }
      }
      signatures.add(tall.sort((a,b)=>a-b).join(','));
      habitat.dispose();stage.dispose();
    }
    assert.ok(signatures.size>=3,kind+' needs distinct profiles across seeds');
  }
});

import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
function newScene(plan,aspect=1.528){
  const scene=new T.Scene(),kit={scene};
  const stage=world(T,kit,{space:{setting:'custom',density:0},style:{light:plan.light??'noon'}});
  const original=[scene.background,scene.fog,scene.getObjectByName('world.ground').visible];
  const shot=composeShot(plan,aspect),habitat=dress({T,kit,plan,shot});
  return {scene,stage,habitat,shot,original,root:scene.getObjectByName('habitat')};
}
test('shot scenery covers all compositional families and supports elevated landings',()=>{
  const variants=[['route','rise','ridge'],['route','trail','canopy'],['timing','arc','lagoon'],['timing','duet','coast'],
    ['switch','orbit','cosmos'],['queue','bench','interior'],['route','rise','clouds'],['route','trail','dunes']];
  const counts=[];
  for(const [mode,layout,scenery] of variants)for(const aspect of [.462,1.528]){
    const {scene,root,stage,habitat,shot,original}=newScene({mode,layout,scenery,body:mode==='switch'?'none':'runner'},aspect);
    assert.equal(root.userData.scenery,scenery);
    assert.ok(root.children.length<=7);
    assert.equal(root.getObjectByName('terrain.floor').material.customProgramCacheKey(),scenery);
    if(['trail','rise'].includes(layout))assert.deepEqual(root.userData.supports,shot.slots);
    const boxes=[];
    for(const mesh of root.children.filter(o=>o.isInstancedMesh)){
      mesh.geometry.computeBoundingBox();
      for(let i=0;i<mesh.count;i++){
        const matrix=new T.Matrix4();mesh.getMatrixAt(i,matrix);
        const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
        assert.ok([...bounds.min,...bounds.max].every(Number.isFinite));boxes.push(bounds);
      }
    }
    if(['trail','rise'].includes(layout))for(const [x,y,z]of shot.slots)
      assert.ok(boxes.some(b=>Math.abs(b.max.y-y)<.01&&b.min.x<=x&&b.max.x>=x&&b.min.z<=z&&b.max.z>=z),'support top at '+[x,y,z]);
    counts.push(boxes.length);
    habitat.tick(1,.016,{});habitat.dispose();habitat.dispose();
    assert.equal(scene.background,original[0]);assert.equal(scene.fog,original[1]);assert.equal(scene.getObjectByName('world.ground').visible,original[2]);
    stage.dispose();
  }
  assert.ok(new Set(counts).size>=6);
});
test('reflow regenerates the footprint deterministically without accumulating scene roots',()=>{
  const plan={mode:'route',layout:'rise',scenery:'ridge',seed:7,body:'runner'};
  const {root,habitat,stage,shot}=newScene(plan);
  const signature=()=>root.children.filter(o=>o.isInstancedMesh).flatMap(o=>[...o.instanceMatrix.array]);
  const before=signature();
  const wide=root.children.length;
  const phone=composeShot(plan,.462);
  habitat.reflow(phone);
  assert.deepEqual(root.userData.supports,phone.slots);assert.notDeepEqual(signature(),before);
  habitat.reflow(shot);
  assert.deepEqual(signature(),before);assert.equal(root.children.length,wide);
  let disposed=0;
  const batch=root.children.find(o=>o.isInstancedMesh);
  batch.geometry.addEventListener('dispose',()=>disposed++);
  habitat.dispose();habitat.dispose();assert.equal(disposed,1);stage.dispose();
});

test('clumps and decorative furniture keep the camera rays to targets and face clear',()=>{
  const layouts=[['timing','duet'],['timing','arc'],['route','trail'],['route','rise'],['switch','orbit'],['queue','bench']];
  for(const scenery of ['canopy','ridge','lagoon','coast','interior','cosmos','clouds','dunes'])
    for(const [mode,layout] of layouts)for(const aspect of [390/844,1100/720])for(const seed of [291,7,17,23,54,112,905]){
      const {scene,root,shot,stage,habitat}=newScene({mode,layout,scenery,seed,body:'runner'},aspect);
      scene.updateMatrixWorld(true);
      const dir=new T.Vector3().setFromSphericalCoords(1,Math.PI/2-shot.elevation,shot.yaw);
      const sight=new T.Raycaster(new T.Vector3(),dir.clone().negate(),0,11.98);
      for(const [i,[x,y,z]] of [...shot.slots,shot.hero].entries()){
        const height=i===shot.slots.length?1.65*shot.scale:.28*shot.size;
        for(const dx of [-.17,0,.17]){
          sight.ray.origin.set(x+dx,y+height,z).addScaledVector(dir,12);
          const blockers=sight.intersectObject(root,true).filter(h=>h.object.isInstancedMesh);
          assert.equal(blockers.length,0,[scenery,layout,aspect,seed,i,dx].join(' '));
        }
      }
      habitat.dispose();stage.dispose();
    }
});

test('coastal land characters and instruments are supported while swimmers and submerged scenes keep open water',()=>{
  const cases=[['queue','bench','machine'],['route','trail','runner'],['route','rise','upright'],['switch','orbit','none'],['timing','duet','crawler']];
  for(const [mode,layout,body]of cases)for(const aspect of [390/844,1100/720]){
    const {root,stage,habitat,shot}=newScene({mode,layout,body,scenery:'coast',light:'dusk'},aspect);
    const decks=root.userData.decks;
    assert.ok(decks.length);
    for(const [x,y,z]of [...shot.slots,...(body==='none'?[]:[shot.hero])])
      assert.ok(decks.some(d=>Math.abs(d.center[1]-y)<.04&&Math.abs(x-d.center[0])<d.width/2&&Math.abs(z-d.center[2])<d.depth/2),[mode,aspect,x,y,z]);
    assert.equal(root.userData.lighthouses,1);
    assert.ok(root.getObjectByName('coast.sunset').intensity>0);
    habitat.reflow(composeShot({mode,layout,body,scenery:'coast'},1/aspect));
    assert.equal(root.children.filter(o=>o.name==='coast.light').length,1);
    habitat.dispose();stage.dispose();
  }
  for(const [scenery,body]of [['coast','swimmer'],['lagoon','machine'],['lagoon','none'],['lagoon','swimmer']]){
    const {root,stage,habitat}=newScene({mode:'timing',layout:'arc',scenery,body});
    assert.deepEqual(root.userData.decks,[]);
    habitat.dispose();stage.dispose();
  }
});
