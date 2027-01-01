import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {designPlan,linePrompt} from '../lib/creation/design-game.mjs';
import {gamePlan} from '../lib/creation/game-plan.mjs';
import {dress} from '../../../integrations/skills/ga-threejs/references/habitat.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
import {artDirection} from '../../../integrations/skills/ga-threejs/references/scenography.mjs';

const example={subject:'飞船',title:'越过山谷',mode:'route',layout:'rise',body:'machine',scenery:'ridge'};
test('six art decisions can change independently without changing the rules',()=>{
  const raw={...example,staging:'gallery',structure:'vault',growth:'frond',surface:'boards',air:'pollen',equipment:'dispatch'};
  const a=designPlan(raw).resolved;
  for(const [key,value] of Object.entries({staging:'enclave',structure:'none',growth:'fungus',surface:'sand',air:'flurry',equipment:'culture'})){
    assert.match(linePrompt,new RegExp(key+' = '));
    assert.throws(()=>designPlan({...raw,[key]:'unexpected'}));
    assert.throws(()=>gamePlan({...raw,[key]:'unexpected'}));
    const b=designPlan({...raw,[key]:value}).resolved;
    assert.deepEqual({...b,[key]:a[key]},a);
  }
  assert.equal(artDirection(designPlan(example).resolved).staging,'panorama');
  assert.equal(gamePlan(example).plan.staging,undefined);
});

test('a resize rebuilds the set against the new route and releases geometry',()=>{
  const scene=new T.Scene(),ground=new T.Group();ground.name='world.ground';scene.add(ground);
  const original=scene.background=new T.Color(0x446688);
  for(const [staging,structure,growth,surface] of [
    ['gallery','atelier','none','boards'],['panorama','spire','shard','alloy'],
    ['enclave','dome','bough','tile'],['gallery','vault','frond','sand'],
    ['panorama','none','fungus','moss'],['enclave','none','none','water']]){
    const plan=designPlan({...example,staging,structure,growth,surface}).resolved;
    const shot=composeShot(plan,1.52),phone=composeShot(plan,.46);
    const world=dress({T,kit:{scene},plan,shot}),{root}=world;
    assert.equal(ground.visible,false);
    assert.equal(root.userData.structure,structure);
    const sites=structuredClone(root.userData.sites);
    assert.ok(root.children.length<=6);
    assert.deepEqual(root.userData.supports,shot.slots.slice(1));
    let freed=0;
    let expected=0;
    root.traverse(obj=>{
      if(!obj.geometry)return;
      expected++;
      for(const attr of Object.values(obj.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
      obj.geometry.addEventListener('dispose',()=>freed++);
    });
    assert.ok(expected>=2);
    world.tick(.87);world.reflow(phone);
    assert.equal(freed,expected);
    assert.deepEqual(root.userData.supports,phone.slots.slice(1));
    world.reflow(shot);
    assert.deepEqual(root.userData.sites,sites);
    world.dispose();world.dispose();
    assert.equal(scene.background,original);
    assert.equal(ground.visible,true);
    assert.equal(scene.children.length,1);
  }
});

test('contact, shadow and light use the rendered field and discard a pulse on retry',()=>{
  const plan=designPlan({...example,staging:'enclave',structure:'dome',growth:'frond',surface:'boards',light:'night'}).resolved;
  const scene=new T.Scene(),shot=composeShot(plan,1.52);
  const world=dress({T,kit:{scene},plan,shot});
  const floor=world.root.getObjectByName('terrain.floor');
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
  floor.material.onBeforeCompile(shader);
  const {contactPulse,bakedField}=shader.uniforms;
  const raw=bakedField.value.image.data;
  for(let k=0;k<4;k++)assert.ok(raw.some((x,i)=>i%4===k&&x>0));
  const event={index:2,kind:'hit'};
  world.tick(4,.016,{event,outcome:'playing'});
  const [x,,z]=shot.slots[2];
  assert.equal(contactPulse.value.x,x*Math.cos(shot.yaw)-z*Math.sin(shot.yaw)-floor.position.x);
  assert.equal(contactPulse.value.z,4);
  world.tick(5,.016,{event,outcome:'playing'});
  assert.equal(contactPulse.value.z,4);
  world.tick(5.5,.016,{event:{kind:'reset'}});
  assert.equal(contactPulse.value.z,-1);
  let disposed=false;
  bakedField.value.addEventListener('dispose',()=>disposed=true);
  world.dispose();
  assert.equal(disposed,true);
});

test('a tall travelling subject leaves room for the next mobile hazard',()=>{
  for(const layout of ['rise','trail'])for(const count of [5,6,7])for(let seed=1;seed<=20;seed++){
    const plan={...example,staging:'panorama',layout,seed,count};
    const {slots}=composeShot(plan,390/844);
    for(let i=1;i<count;i++)assert.ok(Math.abs(slots[i][0]-slots[i-1][0])>=1.3);
    const authored=composeShot({...plan,contour:Array(count).fill(0)},390/844);
    assert.ok(Math.abs(authored.slots[0][0]-authored.slots[1][0])<.3);
  }
});

test('work tools and moving background stay independent of rule targets',()=>{
  const raw={...example,body:'runner',mode:'timing',layout:'duet',growth:'frond',structure:'none',air:'flurry',equipment:'optics'};
  const plan=designPlan(raw).resolved,scene=new T.Scene();
  const shot=composeShot(plan,1.5),before=structuredClone(shot);
  const world=dress({T,kit:{scene},plan,shot});
  const drift=world.root.getObjectByName('set.air');
  const tool=world.root.userData.sites.find(x=>x.kind===raw.equipment);
  assert.ok(tool&&Math.abs(tool.x-shot.hero[0])>1);
  assert.ok(drift.children.length>0);
  world.tick(5);
  assert.deepEqual(shot,before);
  assert.equal(world.root.userData.air,'flurry');
  world.dispose();
});

test('a side sweep preserves the five rule targets while changing placement and camera',async()=>{
  const {frameShot}=await import('../../../integrations/skills/ga-threejs/references/composition.mjs');
  for(const mode of ['queue','timing'])for(const side of ['left','right'])for(const spread of [.9,1.2]){
    const plan={...example,body:'glider',mode,layout:'arc',side,spread,staging:'panorama'};
    for(const [w,h] of [[390,844],[1100,720],[844,390]]){
      const aspect=w/h,shot=composeShot(plan,aspect);
      const front=composeShot({...plan,formation:'fan'},aspect);
      assert.deepEqual(shot,composeShot({...plan,formation:'bank'},aspect));
      assert.notDeepEqual(shot.slots,front.slots);
      assert.notEqual(shot.elevation,front.elevation);
      assert.equal(shot.slots.length,5);
      const {width,aim}=frameShot(shot,plan,aspect),{yaw,elevation}=shot;
      const dots=shot.slots.map(p=>{
        const [x,y,z]=p.map((n,i)=>n-aim[i]);
        return [w/2+(x*Math.cos(yaw)-z*Math.sin(yaw))*w/width,
          h/2-(y*Math.cos(elevation)-(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(elevation))*w/width];
      });
      for(const [i,[x,y]] of dots.entries()){
        assert.ok(x>16&&x<w-16&&y>70&&y<h-65,[w,h,x,y]);
        for(const [u,v] of dots.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>36);
      }
    }
  }
  assert.throws(()=>gamePlan({...example,formation:'bank'}));
  assert.equal(designPlan({...example,mode:'timing',layout:'arc',formation:'bank'}).resolved.formation,'bank');
});

test('an open horizon reserves a separate lane without requiring a camera decision',async()=>{
  const {frameShot}=await import('../../../integrations/skills/ga-threejs/references/composition.mjs');
  for(const mode of ['timing','queue'])for(const side of ['left','right']){
    const raw={...example,mode,layout:'arc',body:'runner',staging:'panorama'};
    const plan={...designPlan(raw).resolved,side};
    const override=designPlan({...raw,formation:'crossing'}).resolved;
    for(const [w,h] of [[390,844],[1100,720],[844,390],[720,720]]){
      const shot=composeShot(plan,w/h);
      assert.deepEqual(shot,composeShot({...override,side},w/h));
      assert.notDeepEqual(shot.slots,composeShot({...plan,staging:'enclave'},w/h).slots);
      const {width,aim}=frameShot(shot,plan,w/h),{yaw,elevation}=shot;
      const dots=shot.slots.map(point=>{
        const [x,y,z]=point.map((n,i)=>n-aim[i]);
        return [w/2+(x*Math.cos(yaw)-z*Math.sin(yaw))*w/width,
          h/2-(y*Math.cos(elevation)-(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(elevation))*w/width];
      });
      assert.equal(dots.length,5);
      for(const [i,[x,y]] of dots.entries()){
        assert.ok(x>16&&x<w-16&&y>70&&y<h-65,[w,h,x,y]);
        for(const [u,v] of dots.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>42);
      }
    }
  }
});
