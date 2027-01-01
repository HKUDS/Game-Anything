import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {spawnLoft,designLoft} from '../../../integrations/skills/ga-threejs/references/loft.mjs';

function build(loft){const config=designLoft({loft,coat:'#28676b',trim:'#d6d6b5',accent:'#dbb669'});return spawnLoft({T,kit:{scene:new T.Scene()},stage:{track(){}},plan:{loft:config}});}

test('continuous forms choose different attached fin silhouettes from proportions and pattern',()=>{
 const broad=build({width:3.6,height:.8,length:3.6,pattern:'spots'}),narrow=build({width:1.4,height:.9,length:4.4,pattern:'bands'}),deep=build({width:1.6,height:1.9,length:3.2,pattern:'dorsal'});
 assert.equal(broad.root.userData.loftDetails.form,'broad');assert.equal(narrow.root.userData.loftDetails.form,'streamlined');assert.equal(deep.root.userData.loftDetails.form,'deep');
 assert.ok(broad.root.getObjectByName('loft-cephalic-1'));assert.equal(narrow.root.getObjectByName('loft-cephalic-1'),undefined);
 assert.ok(narrow.root.getObjectByName('loft-dorsal'));assert.ok(deep.root.getObjectByName('loft-dorsal'));
 for(const h of [broad,narrow,deep]){
  const details=h.root.children.filter(o=>o.userData.surfaceDetail);assert.ok(details.length>=7);
  const triangles=details.reduce((n,m)=>n+m.geometry.index.count/3,0);assert.ok(triangles<1800);
  for(const mesh of details){assert.ok(Array.from(mesh.geometry.attributes.position.array).every(Number.isFinite));assert.ok(Array.from(mesh.geometry.attributes.normal.array).every(Number.isFinite));}
  assert.equal(h.root.getObjectsByProperty('name','loft-eye').length,2);h.dispose();
 }
});
test('fin roots sit on the true body and follow the same action deformation, reset and disposal',()=>{
 const h=build({width:3.5,height:.8,length:3.6,pattern:'bands'}),fin=h.root.getObjectByName('loft-pectoral-1'),p=fin.geometry.attributes.position,u=fin.geometry.attributes.uv;
 const saved=Array.from(p.array);let disposed=0;fin.geometry.addEventListener('dispose',()=>disposed++);
 for(let i=0;i<p.count;i+=5){const expected=h.surface(u.getX(i),.12).point;assert.ok(expected.distanceTo(new T.Vector3().fromBufferAttribute(p,i))<1e-6);}
 h.act(1);h.tick(.31,.21,{});assert.notDeepEqual(Array.from(p.array),saved);
 assert.ok(Array.from(p.array).every(Number.isFinite));h.reset();assert.deepEqual(Array.from(p.array),saved);
 h.dispose();h.dispose();assert.equal(disposed,1);
});
