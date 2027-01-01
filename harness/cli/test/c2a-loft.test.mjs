import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {spawnLoft,loftGeometry,validateLoft,designLoft} from '../../../integrations/skills/ga-threejs/references/loft.mjs';
import {gamePlan} from '../lib/creation/game-plan.mjs';
const forms=[{width:4,height:.75,tail:.81},{width:2.1,height:2.1,peak:.42},{width:1.36,length:4,bend:-.63}]
 .map((loft,i)=>({loft:designLoft({loft,shape:{support:i===1?'ground':'water'}})}));
test('three independent cross-section bodies close all edges and remain finite',()=>{
 const signatures=[];
 for(const form of forms){
  const {geometry:g,point}=loftGeometry(T,form.loft),p=g.attributes.position,index=g.index.array,edges=new Map();
  assert.ok(Array.from(p.array).every(Number.isFinite));assert.ok(Array.from(g.attributes.normal.array).every(Number.isFinite));
  for(let i=0;i<index.length;i+=3)for(const [a,b]of [[index[i],index[i+1]],[index[i+1],index[i+2]],[index[i+2],index[i]]]){const k=[a,b].sort((x,y)=>x-y).join('/');edges.set(k,(edges.get(k)??0)+1);}
  assert.ok([...edges.values()].every(n=>n===2));assert.ok(point(.5,0).x>point(.5,Math.PI).x);
  signatures.push(g.boundingBox.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(3)));g.dispose();
 }
 assert.notDeepEqual(signatures[0],signatures[1]);assert.notDeepEqual(signatures[1],signatures[2]);
});
test('spawn interface has one continuous body, attached surface eyes, action reset and disposal',()=>{
 for(const form of forms){
  const scene=new T.Scene(),tracks=[],h=spawnLoft({T,kit:{scene},stage:{track(...args){tracks.push(args)}},plan:{loft:form.loft},shot:{yaw:.2}});
  assert.equal(h.root.getObjectByName('head'),undefined);assert.equal(h.root.getObjectsByProperty('name','loft-body').length,1);assert.equal(h.root.getObjectsByProperty('name','loft-eye').length,2);assert.deepEqual(tracks,[['hero',h.root]]);
  const body=h.root.getObjectByName('loft-body'),initial=body.geometry.attributes.position.array.slice();
  const bounds=new T.Box3().setFromObject(h.root,true),size=bounds.getSize(new T.Vector3());assert.ok(size.x<=4.08&&size.y<=2.85&&size.z<=4.01);
  h.root.position.x=2;h.act(-1);h.face(1,.4);h.tick(.25,.25,{outcome:'lost'});assert.notDeepEqual(Array.from(initial),Array.from(body.geometry.attributes.position.array));
  h.reset();assert.deepEqual(Array.from(initial),Array.from(body.geometry.attributes.position.array));assert.equal(h.root.position.x,2);
  h.reflow({yaw:-.3});h.tick(.5,.2,{});assert.ok(Number.isFinite(h.root.rotation.y));h.dispose();h.dispose();assert.equal(scene.children.length,0);
 }
});
test('sections reject reversal, nonfinite dimensions and collapsed interior rings',()=>{
 for(const patch of [{length:0},{sections:[]},{sections:forms[0].loft.sections.map((s,i)=>i===2?{...s,at:.01}:s)},{sections:forms[0].loft.sections.map((s,i)=>i===2?{...s,height:0}:s)}])assert.throws(()=>validateLoft({...forms[0].loft,...patch}));
});
test('parallel section planes stay strictly ordered through large centreline arcs',()=>{
 for(const form of forms){const {geometry:g}=loftGeometry(T,form.loft),p=g.attributes.position;let previous=-Infinity;for(let i=0;i<64;i++){const z=p.getZ(i===0?0:1+(i-1)*48);assert.ok(z>previous);previous=z;}g.dispose();}
});
test('grounded loft support, independent surface anchors and eye ranges are checked',()=>{
 const scene=new T.Scene(),h=spawnLoft({T,kit:{scene},stage:{track(){}},plan:{loft:forms[1].loft}});h.root.updateMatrixWorld(true);assert.ok(Math.abs(new T.Box3().setFromObject(h.root,true).min.y+1.64)<1e-5);const surface=h.surface(.8,.7);assert.ok(surface.point.toArray().every(Number.isFinite));assert.ok(Math.abs(surface.normal.length()-1)<1e-6);h.dispose();assert.throws(()=>validateLoft({...forms[0].loft,eyes:{at:1.5}}));
});

test('the author can describe a continuous form without computing stations',()=>{
 const request={subject:'kite',mode:'timing',loft:{width:3.5,height:.9,pattern:'bands'}};
 assert.deepEqual(gamePlan(request).plan.loft,request.loft);
 for(const loft of [{bend:1.1},{height:0},{sections:[]},{pattern:'bad'}])assert.throws(()=>gamePlan({...request,loft}));
 assert.throws(()=>gamePlan({...request,body:'none'}));
 assert.throws(()=>gamePlan({...request,cargo:'crate'}));
});

test('a single rejected edit gives the ranges of all the bad dimensions',()=>{
 const request={subject:'kite',mode:'timing',shape:{width:2,length:.5},parts:[{at:'hip',kind:'plume',length:2}],loft:{height:.1}};
 assert.throws(()=>gamePlan(request),error=>{
   for(const name of ['shape.width','shape.length','parts[0].length','loft.height'])
     assert.ok(error.message.includes('Check game.'+name));
   return true;
 });
 assert.equal(request.shape.width,2);
});

test('luminous rims follow the selected material and can be disabled without losing spots',()=>{
 for(const glow of [undefined,0,.6]){
  const {plan}=gamePlan({subject:'glider',mode:'timing',light:'night',loft:{pattern:'spots',...(glow===undefined?{}:{glow})}});
  const h=spawnLoft({T,kit:{scene:new T.Scene()},stage:{track(){}},plan});
  const m=h.root.getObjectByName('loft-body').material;
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <emissivemap_fragment>',uniforms:{}};
  m.onBeforeCompile(shader);
  assert.equal(!!shader.uniforms.edgeTint,glow!==0);
  assert.ok(shader.uniforms.spotTint);
  h.dispose();
 }
 assert.throws(()=>gamePlan({subject:'glider',mode:'timing',loft:{glow:2}}),/glow/);
});
