import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=shape=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan:{subject:'自拟角色',body:'glider',feature:'wings',shape}});
function clearance(h,name){
 h.root.updateMatrixWorld(true);
 const face=h.root.getObjectByName('head'),head=face.getObjectByName('face-volume');
 head.updateMatrix();const proxy=new T.Mesh(head.geometry,head.material);proxy.matrixWorld.copy(head.matrix);
 const inverse=face.matrixWorld.clone().invert(),gaps=[];
 for(const mesh of h.root.getObjectsByProperty('name',name)){
  const relative=inverse.clone().multiply(mesh.matrixWorld),p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i+=17){
   const q=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(relative);
   const hit=new T.Raycaster(new T.Vector3(q.x,q.y,3),new T.Vector3(0,0,-1)).intersectObject(proxy,false)[0];
   assert.ok(hit,'features stay within the head silhouette');gaps.push(q.z-hit.point.z);
  }
 }
 return gaps;
}
test('eye whites and pupils retain separate shallow surface layers through blinks and expressions',()=>{
 for(const gaze of ['round','almond','dot'])for(const face of ['round','wide','bevel']){
  const h=make({gaze,face,eyes:1.3,expression:'gentle'});
  for(const [t,state]of [[0,{}],[3.90,{}],[3.91,{}],[4.2,{outcome:'lost'}],[.3,{pressure:'urgent'}],[.6,{outcome:'won'}]]){
   h.tick(t,.016,state);
   for(const name of ['eye-white','pupil'])for(const gap of clearance(h,name)){
    assert.ok(gap>.005&&gap<.085,`${gaze}/${face}/${t}/${name} gap ${gap}`);
   }
  }
  h.reset();h.dispose();
 }
});
test('resting mouths stay restrained and tongue follows real win feedback and reset',()=>{
 const h=make({expression:'gentle'}),tongue=h.root.getObjectByName('mouth-tongue'),cavity=h.root.getObjectByName('mouth-cavity');
 assert.ok(tongue);assert.equal(tongue.visible,false);
 const p=cavity.geometry.attributes.position,ys=[];for(let i=0;i<p.count;i++)ys.push(p.getY(i));
 assert.ok(Math.max(...ys)-Math.min(...ys)<.04);
 h.tick(.3,.3,{outcome:'won'});assert.equal(tongue.visible,true);
 h.reset();assert.equal(tongue.visible,false);h.dispose();
});
