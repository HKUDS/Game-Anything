import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {buildBoard,chooseCargo} from '../../../integrations/skills/ga-threejs/references/pieces.mjs';
function make(scenery,light='dawn',mode='timing'){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();camera.position.set(0,2,6);
 const shot={layout:'arc',scenery,slots:Array.from({length:5},()=>[0,0,0])},plan={mode,token:'mote',light};
 return {scene,board:buildBoard({T,kit:{scene,camera},stage:{track(){}},plan,shot})};
}
test('organic rewards have scene-appropriate movable appendages, no target machinery and immutable capture state',()=>{
 for(const scenery of ['lagoon','coast','canopy','clouds']){
  const {scene,board}=make(scenery),water=['lagoon','coast'].includes(scenery);
  const root=board.roots[0],gem=root.getObjectByName('reward'),creature=gem.getObjectByName('organic-mote');
  assert.equal(creature.getObjectsByProperty('name','mote-tendril').length,water?6:0);
  assert.equal(creature.getObjectsByProperty('name','mote-wing').length,water?0:2);
  assert.doesNotThrow(()=>gem.clone(true),'capture can clone the organic reward without serializing its animation controller');
  assert.equal(root.getObjectByName('contact-surface').visible,false);assert.ok(root.userData.contact[1]>.6);
  const state={slots:Array.from({length:5},()=>({kind:'goal',active:true}))},copy=JSON.stringify(state);
  board.tick(0,.016,state);const before=gem.position.clone(),wing=creature.getObjectByName(water?'mote-tendril':'mote-wing'),rotation=wing.rotation.z;
  board.tick(.6,.016,state);assert.equal(JSON.stringify(state),copy);assert.ok(gem.position.distanceTo(before)>.01);assert.notEqual(wing.rotation.z,rotation);
  board.tick(.8,.2,{slots:Array.from({length:5},()=>({kind:'empty',active:false}))});assert.equal(gem.visible,false);
  board.tick(1,.2,state);assert.equal(gem.visible,true);
  board.dispose();board.dispose();assert.equal(scene.children.length,0);
 }
});
test('night visibility uses a stronger bounded aura, without allocating point lights',()=>{
 const day=make('lagoon'),night=make('lagoon','night');
 const aura=b=>b.roots[0].getObjectByName('mote-aura').material;
 assert.ok(aura(night.board).uniforms.strength.value>aura(day.board).uniforms.strength.value);
 assert.equal(aura(night.board).depthWrite,false);assert.equal(night.scene.getObjectsByProperty('isPointLight',true).length,0);
 day.board.dispose();night.board.dispose();
});
test('queued living cargo uses the same basket lifecycle and empty contents after delivery',()=>{
 assert.equal(chooseCargo({token:'mote'},{scenery:'interior'}),'basket');
 const {board,scene}=make('clouds','noon','queue');
 board.tick(1,.1,{slots:[{kind:'goal',active:true,value:1,duration:1,deadline:5,patience:4}]});
 const payload=board.roots[0].getObjectByName('cargo-contents');assert.equal(payload.visible,true);assert.equal(payload.getObjectsByProperty('name','organic-mote').length,4);
 board.tick(2,.1,{slots:[{kind:'bonus',active:true,value:1,duration:1,done:true}]});assert.equal(payload.visible,false);
 board.dispose();assert.equal(scene.children.length,0);
});
