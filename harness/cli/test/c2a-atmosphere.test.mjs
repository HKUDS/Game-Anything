import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {finishScene} from '../../../integrations/skills/ga-threejs/references/finish.mjs';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';

test('night fill travels with the subject while respecting the two lamp budget and disposal',()=>{
 const scene=new T.Scene(),root=new T.Group();root.scale.setScalar(.7);scene.add(root);
 const material=new T.MeshStandardMaterial({color:0xdd6d3c,roughness:.55});root.add(new T.Mesh(new T.SphereGeometry(.5),material));
 for(let i=0;i<3;i++)scene.add(new T.Mesh(new T.SphereGeometry(.1),new T.MeshStandardMaterial({emissive:0xffdd88,emissiveIntensity:1})));
 const finish=finishScene({T,kit:{scene},hero:{root},plan:{light:'night'}}),fill=root.getObjectByName('surface-subject');
 assert.ok(fill?.isPointLight);assert.equal(finish.lamps,2);
 const before=fill.getWorldPosition(new T.Vector3());root.position.x=4;assert.ok(Math.abs(fill.getWorldPosition(new T.Vector3()).x-before.x-4)<1e-7);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/inverseTransformDirection\(transformedNormal,viewMatrix\)/);
 finish.dispose();assert.equal(root.getObjectByName('surface-subject'),undefined);assert.equal(scene.children.filter(n=>n.isLight).length,0);
});

test('continuous sky masses and new interior details stay deterministic through portrait reflow',()=>{
 for(const scenery of ['clouds','interior','cosmos']){
 const plan={mode:'queue',layout:'bench',scenery,body:'machine',detail:'lush',light:'dawn',seed:7};
 const scene=new T.Scene(),shot=composeShot(plan,1100/720),snapshot=JSON.stringify(shot),habitat=dress({T,kit:{scene},plan,shot});
 const stamp=()=>habitat.root.children.filter(n=>n.isInstancedMesh).map(n=>[n.name,n.count,[...n.instanceMatrix.array]]);
 if(scenery==='clouds'){
  const clouds=habitat.root.getObjectByName('terrain.6');assert.ok(clouds?.isInstancedMesh);
  assert.ok([...clouds.geometry.attributes.position.array,...clouds.geometry.attributes.normal.array].every(Number.isFinite));
 }
 const before=stamp();assert.equal(JSON.stringify(shot),snapshot);habitat.reflow(composeShot(plan,390/844));habitat.reflow(shot);assert.deepEqual(stamp(),before);
 habitat.dispose();assert.equal(scene.children.length,0);
 }
});

test('glancing light belongs to dark subject surfaces and retains the eye shader',()=>{
 const scene=new T.Scene(),root=new T.Group();scene.add(root);
 const material=roughness=>new T.MeshStandardMaterial({color:0x142852,roughness});
 const coat=material(.52),eye=material(.13),floor=material(.52);
 for(const m of [coat,eye,floor])(m===floor?scene:root).add(new T.Mesh(new T.BoxGeometry(),m));
 const f=finishScene({T,kit:{scene},hero:{root},plan:{light:'night'}});
 for(const m of [coat,eye,floor]){
  const shader={...T.ShaderLib.standard};m.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.includes('float grazing'),m===coat);
 }
 assert.notEqual(coat.customProgramCacheKey(),floor.customProgramCacheKey());
 f.dispose();
});
