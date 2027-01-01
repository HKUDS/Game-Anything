import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {buildBoard,chooseCargo} from '../../../integrations/skills/ga-threejs/references/pieces.mjs';
const setup=plan=>{const scene=new T.Scene(),shot={scenery:plan.scenery??'interior',layout:'bench',slots:Array.from({length:5},(_,i)=>[i,0,0])},board=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'queue',...plan},shot});return {scene,board};};
test('cargo selection follows explicit choice, token and environment independently of the actor',()=>{
 for(const cargo of ['basket','crate','machine'])assert.equal(chooseCargo({cargo,token:'gear'},{scenery:'canopy'}),cargo);
 assert.equal(chooseCargo({token:'fruit',body:'machine'},{scenery:'interior'}),'basket');
 assert.equal(chooseCargo({token:'crystal'},{scenery:'coast'}),'crate');
 assert.equal(chooseCargo({token:'gear'},{scenery:'canopy'}),'machine');
 assert.equal(chooseCargo({},{scenery:'ridge'}),'basket');assert.equal(chooseCargo({},{scenery:'interior'}),'machine');
 assert.throws(()=>chooseCargo({cargo:'unknown'}));
});
test('each cargo keeps actual release, urgency, completion and empty storage readable without mutating rules',()=>{
 for(const cargo of ['basket','crate'])for(const token of ['fruit','leaf','pearl','star','crystal','flame','gear']){
  const {scene,board}=setup({cargo,token});
  const slots=[{kind:'goal',duration:2,value:2,patience:6,deadline:6,active:true},{kind:'locked',duration:2,value:2,patience:6,deadline:6},{kind:'danger',duration:2,value:2,patience:1,deadline:6},{kind:'bonus',duration:2,value:2,done:true},{kind:'empty'}];
  const state={slots,outcome:'playing'},before=JSON.stringify(state);board.tick(1,.1,state);assert.equal(JSON.stringify(state),before);
  const payload=i=>board.roots[i].getObjectByName('cargo-contents');
  assert.equal(payload(0).visible,true);assert.equal(payload(1).visible,false);assert.equal(payload(3).visible,false);
  assert.equal(board.roots[3].getObjectByName('cargo-'+cargo).visible,true);assert.equal(board.roots[3].getObjectByName('completed').visible,true);
  assert.equal(board.roots[4].getObjectByName('vacant-station').visible,true);
  assert.equal(board.roots[0].getObjectByName('pump'),undefined);
  for(const root of board.roots){const box=new T.Box3().setFromObject(root);assert.ok(box.getSize(new T.Vector3()).x<1.5);assert.ok(box.max.y<1.25);}
  const urgent=board.roots[2].getObjectByName('queue-status');assert.equal(urgent.children.filter(n=>n.visible).length,1);
  const open=board.roots[0].getObjectByName('cargo-'+cargo);board.reflow({layout:'bench',scenery:'canopy',slots:Array.from({length:5},()=>[0,0,0])});assert.equal(board.roots[0].getObjectByName('cargo-'+cargo),open);
  board.dispose();board.dispose();assert.equal(scene.children.length,0);
 }
});
test('machine workshop keeps its pump, gauge and original delivery behaviour',()=>{
 const {scene,board}=setup({cargo:'machine',token:'gear'});assert.ok(board.roots[0].getObjectByName('pump'));
 board.tick(0,0,{slots:[{kind:'bonus',duration:2,done:true}]});assert.equal(board.roots[0].getObjectByName('workpiece').visible,false);board.dispose();assert.equal(scene.children.length,0);
});

test('successful cargo dispatch leaves the empty container immediately and animates actual cloned stock to cleanup',()=>{
 for(const cargo of ['basket','crate']){
  const {scene,board}=setup({cargo,token:'crystal'}),root=board.roots[0];root.position.set(2,1,-1);
  const ready={kind:'goal',value:2,duration:2,active:true,patience:6,deadline:6},done={...ready,kind:'bonus',done:true};
  board.tick(0,0,{slots:[ready]});const original=root.getObjectByName('cargo-contents'),geometry=original.children[0].children[0].geometry;
  const state={slots:[done],event:{id:1,kind:'hit',index:0}},before=JSON.stringify(state);board.tick(0,0,state);
  assert.equal(JSON.stringify(state),before);assert.equal(original.visible,false);assert.equal(root.getObjectByName('cargo-'+cargo).visible,true);
  const flight=scene.getObjectByName('cargo-dispatch');assert.ok(flight);assert.equal(flight.children.length,original.children.length);assert.equal(flight.children[0].children[0].geometry,geometry);
  const origin=flight.position.clone();board.tick(.2,.2,state);assert.ok(flight.position.y>origin.y+.3);
  board.tick(.4,.2,state);assert.equal(scene.getObjectsByProperty('name','cargo-dispatch').length,1,'same event never dispatches twice');
  board.tick(.8,.4,state);assert.equal(scene.getObjectByName('cargo-dispatch'),undefined);board.dispose();assert.equal(scene.children.length,0);
 }
});
test('pending and failed requests never dispatch, consecutive jobs do, and retry clears active effects',()=>{
 const {scene,board}=setup({cargo:'basket',token:'leaf'});
 const ready={kind:'goal',value:1,duration:1,active:true},done={...ready,kind:'bonus',done:true};
 board.tick(0,0,{slots:[ready,ready]});
 board.tick(0,0,{slots:[{...ready,kind:'locked'},ready],event:{id:1,kind:'move',index:0}});assert.equal(scene.getObjectByName('cargo-dispatch'),undefined);
 board.tick(0,0,{slots:[ready,ready]});board.tick(0,0,{slots:[done,ready],event:{id:2,kind:'hit',index:0}});
 board.tick(0,0,{slots:[done,done],event:{id:3,kind:'won',index:1}});assert.equal(scene.getObjectsByProperty('name','cargo-dispatch').length,2);
 board.tick(0,0,{slots:[ready,ready],event:{id:4,kind:'reset',index:0}});assert.equal(scene.getObjectByName('cargo-dispatch'),undefined);
 board.tick(0,0,{slots:[ready,ready],event:{id:5,kind:'lost',index:0}});assert.equal(scene.getObjectByName('cargo-dispatch'),undefined);board.dispose();
});
test('reduced motion keeps immediate cleared cargo and confirmation without a flight',()=>{
 const previous=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});
 try{
  const {scene,board}=setup({cargo:'crate',token:'star'}),ready={kind:'goal',value:1,duration:1,active:true};
  board.tick(0,0,{slots:[ready]});board.tick(0,0,{slots:[{...ready,kind:'bonus',done:true}],event:{id:1,kind:'won',index:0}});
  assert.equal(scene.getObjectByName('cargo-dispatch'),undefined);assert.equal(board.roots[0].getObjectByName('cargo-contents').visible,false);assert.equal(board.roots[0].getObjectByName('completed').visible,true);board.dispose();
 }finally{if(previous===undefined)delete globalThis.matchMedia;else globalThis.matchMedia=previous;}
});
test('paper objects keep one visible design in a crate and as a collectible',()=>{
 for(const token of ['letter','parcel']){
  const {board}=setup({token,cargo:'crate'});
  assert.ok(board.roots.some(node=>node.getObjectByName('paper-'+token)));
  board.dispose();
  const shot={scenery:'ridge',layout:'rise',slots:Array.from({length:5},(_,i)=>[i,0,0])};
  const route=buildBoard({T,kit:{scene:new T.Scene()},stage:{track(){}},plan:{mode:'route',token},shot});
  assert.ok(route.roots.some(node=>node.getObjectByName('paper-'+token)));
  route.dispose();
 }
});
