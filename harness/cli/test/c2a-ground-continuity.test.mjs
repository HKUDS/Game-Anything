import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {designPlan} from '../lib/creation/design-game.mjs';
import {composeShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
import {scenography} from '../../../integrations/skills/ga-threejs/references/scenography.mjs';

test('set wear reaches the working area without moving targets on desktop or phone',()=>{
  for(const surface of ['tile','boards','alloy','sand','moss','water'])for(const aspect of [1.52,.46]){
    const plan=designPlan({subject:'探险者',title:'远行',mode:'timing',layout:'arc',body:'runner',
      scenery:'ridge',structure:'dome',growth:'frond',equipment:'optics',surface}).resolved;
    const shot=composeShot(plan,aspect),before=structuredClone(shot),scene=new T.Scene();
    const stage=scenography({T,kit:{scene},plan,shot});
    const ground=stage.root.getObjectByName('terrain.floor');
    const {width,height}=ground.geometry.parameters;
    const map=ground.material.userData.bakedField.image;
    const c=Math.cos(shot.yaw),s=Math.sin(shot.yaw);
    const points=shot.slots.map(([x,,z])=>[c*x-s*z,s*x+c*z]);
    const sample=(x,z)=>{
      const u=(x-ground.position.x)/width+.5,v=.5+(ground.position.z-z)/height;
      if(u<0||u>=1||v<0||v>=1)return 0;
      return map.data[4*(Math.floor(v*map.height)*map.width+Math.floor(u*map.width))+3];
    };
    let checked=0;
    for(const site of stage.root.userData.sites){
      const nearest=points.reduce((a,b)=>Math.hypot(b[0]-site.x,b[1]-site.z)<Math.hypot(a[0]-site.x,a[1]-site.z)?b:a);
      if(Math.hypot(nearest[0]-site.x,nearest[1]-site.z)<2)continue;
      assert.ok(sample((site.x+nearest[0])/2,(site.z+nearest[1])/2)>0,`${surface}: disconnected set`);
      checked++;
    }
    assert.ok(checked>0);
    assert.deepEqual(shot,before);
    assert.ok(stage.root.children.length<=6);
    stage.dispose();assert.equal(scene.children.length,0);
  }
});

test('frost overlays a land surface without leaking into warmer weather or open water',()=>{
  const keys=[];
  for(const [surface,climate] of [['moss','frost'],['moss','temperate'],['water','frost']]){
    const plan={mode:'route',body:'runner',scenery:'ridge',layout:'trail',surface,climate};
    const stage=scenography({T,kit:{scene:new T.Scene()},plan,shot:composeShot(plan)});
    const floor=stage.root.getObjectByName('terrain.floor');
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
    floor.material.onBeforeCompile(shader);
    assert.equal(shader.fragmentShader.includes('float dusting'),surface==='moss'&&climate==='frost');
    keys.push(floor.material.customProgramCacheKey());stage.dispose();
  }
  assert.equal(new Set(keys).size,3);
});
