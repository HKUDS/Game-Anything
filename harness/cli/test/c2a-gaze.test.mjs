import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=plan=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan});
test('gaze validation accepts four independent facial structures',()=>{
 for(const gaze of ['round','almond','dot','display'])assert.equal(validateShape({gaze}).gaze,gaze);
 assert.throws(()=>validateShape({gaze:'goggles'}));
});
test('automatic anatomy chooses distinct eye structures without a gaze hint',()=>{
 for(const [subject,expected]of [['机器人','display'],['狐狸','almond'],['小熊','dot'],['小兔','round']]){
  const h=make({subject});assert.equal(h.root.userData.shape.gaze,expected);
  assert.equal(h.root.getObjectsByProperty('name','eye').length,2);h.dispose();
 }
});
for(const gaze of ['round','almond','dot','display'])test(gaze+' is shallow, expressive, blinks and resets',()=>{
 const h=make({subject:'小兔',shape:{gaze,eyes:1.3,face:'wide',expression:'gentle'}});
 const eyes=h.root.getObjectsByProperty('name','eye');
 for(const eye of eyes){
  assert.equal(eye.userData.gaze,gaze);
  const pupil=eye.getObjectByName('pupil');pupil.geometry.computeBoundingBox();
  const depth=pupil.geometry.boundingBox.getSize(new T.Vector3()).z*pupil.scale.z;
  if(gaze==='display')assert.ok(depth<.081,'display depth '+depth);
  else{
   h.root.updateMatrixWorld(true);
   const face=h.root.getObjectByName('head'),head=face.getObjectByName('face-volume');
   const proxy=new T.Mesh(head.geometry,head.material);proxy.matrixWorld.copy(head.matrix);
   const relative=face.matrixWorld.clone().invert().multiply(pupil.matrixWorld);
   const vertices=pupil.geometry.attributes.position,q=new T.Vector3();
   for(let i=0;i<vertices.count;i+=13){
    q.fromBufferAttribute(vertices,i).applyMatrix4(relative);
    const hit=new T.Raycaster(new T.Vector3(q.x,q.y,3),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];
    assert.ok(hit,'pupil remains within face projection');
    const gap=q.z-hit.point.z;assert.ok(gap>=-.01&&gap<.085,'skin gap '+gap);
   }
  }
 }
 h.tick(.3,.3,{});const lid=eyes[0].getObjectByName('eyelid'),opened=lid.scale.y;
 h.tick(3.91,.01,{});assert.ok(lid.scale.y<opened*.12);
 h.tick(4.2,.01,{outcome:'lost'});assert.ok(lid.scale.y>opened*.6);
 h.act(-1);h.tick(.25,.25,{outcome:'won'});h.reset();
 assert.equal(h.root.getObjectByName('base-mouth'),undefined);
 assert.ok(h.root.getObjectByName('expression-mouth'));h.dispose();
});
test('authored robot crown replaces built-in antennae while plain robot retains them',()=>{
 const plain=make({subject:'机器人'}),authored=make({subject:'机器人',parts:[{at:'crown',kind:'rod'}]});
 assert.equal(plain.root.getObjectsByProperty('name','feeler').length,2);
 assert.equal(authored.root.getObjectsByProperty('name','feeler').length,0);
 assert.ok(authored.root.getObjectByName('eye-display'));plain.dispose();authored.dispose();
});

test('the instrument panel sits outside a rounded head and above the muzzle',()=>{
 for(const face of ['round','wide','slender','bevel']){
   const h=make({subject:'山兽',body:'runner',shape:{face,gaze:'display'}});
   const box=n=>new T.Box3().setFromObject(h.root.getObjectByName(n),true);
   h.root.updateMatrixWorld(true);
   const screen=box('eye-display');
   assert.ok(screen.max.z>box('face-volume').max.z);
   assert.ok(screen.max.z<box('pupil').min.z);
   assert.ok(screen.min.y>box('base-mouth').max.y);
   h.dispose();
 }
});
test('long legs retain paw thickness, and a rabbit using a running skeleton has one tail',()=>{
 const height=limbs=>{
   const h=make({subject:'山兽',body:'runner',shape:{limbs}});
   const paw=h.root.getObjectByName('paw');
   const y=paw.getWorldScale(new T.Vector3()).y/h.root.scale.y;
   h.dispose();return y;
 };
 assert.ok(Math.abs(height(.75)-height(1.3))<1e-6);
 const rabbit=make({subject:'小兔',body:'runner'});
 assert.ok(rabbit.root.getObjectByName('cotton-tail'));
 assert.equal(rabbit.root.getObjectByName('tail'),undefined);
 rabbit.dispose();
});

test('a custom crest replaces generic feelers on non-mechanical skeletons',()=>{
 for(const [body,feature] of [['glider','wings'],['crawler','antennae']]){
  const plan={body,feature};
  const plain=make(plan),custom=make({...plan,parts:[{kind:'plume',at:'temple',pair:true}]});
  assert.equal(plain.root.getObjectsByProperty('name','feeler').length,2);
  assert.equal(custom.root.getObjectsByProperty('name','feeler').length,0);
  plain.dispose();custom.dispose();
 }
});
