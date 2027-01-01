import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {world} from '../../../integrations/skills/ga-threejs/references/world.mjs';
function setup(options={}) {
  const scene=new T.Scene(), light=new T.DirectionalLight(0xffffff,2);
  scene.add(light);scene.background=new T.Color('red');
  const canvas={clientWidth:1000,clientHeight:600};
  const stage=world(T,{scene,renderer:{domElement:canvas}},options);
  return {stage,scene,canvas,light};
}
function object(scene,xyz,size=[1,1,1]) {
  const o=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial());
  o.position.set(...xyz);scene.add(o);return o;
}
test('seed controls reproducible layout, styles change actual materials and illumination',()=>{
  const a=setup(),b=setup(),c=setup({seed:18,style:{light:'night',surface:'wood'},space:{setting:'wild',depth:'deep'}});
  const snapshot=s=>s.scene.getObjectByName('world.context').children.map(o=>[...o.position.toArray(),o.children.length]);
  assert.deepEqual(snapshot(a),snapshot(b));assert.notDeepEqual(snapshot(a),snapshot(c));
  assert.notEqual(a.scene.background.getHex(),c.scene.background.getHex());
  const slab=a.scene.getObjectByName('world.ground');assert.equal(slab.position.y+slab.scale.y/2,-1.64);
  for(const s of [a,b,c])s.stage.dispose();
});
test('fit contains translated tall and wide subjects at desktop and portrait aspect without changing them',()=>{
  const {scene,stage,canvas}=setup();
  const o=object(scene,[3,2,0],[7,8,3]), before=o.matrix.clone();
  for(const [w,h] of [[1000,600],[320,800]]){
    canvas.clientWidth=w;canvas.clientHeight=h;stage.fit([o]);
    const [yaw,elevation,width]=stage.camera();
    const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const direction=new T.Vector3(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
    const up=new T.Vector3().crossVectors(direction,right);
    const box=new T.Box3().setFromObject(o);
    for(let i=0;i<8;i++){
      const p=new T.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z);
      assert.ok(Math.abs(p.dot(right))<width/2);assert.ok(Math.abs(p.dot(up))<width/2*h/w);
    }
  }
  assert.deepEqual(o.position.toArray(),[3,2,0]);assert.deepEqual(o.scale.toArray(),[1,1,1]);
  assert.ok(before.isMatrix4);stage.dispose();
});
test('reports author blocker, ignores focal object own surfaces, and keeps camera stable during animation',()=>{
  const {stage,scene}=setup({lockCamera:true,yaw:0,elevation:.05});
  const focus=object(scene,[0,0,0]);stage.fit([focus],[focus]);
  assert.ok(!stage.issues.some(i=>i.code==='focus-occlusion'));
  const blocker=object(scene,[0,0,2],[5,5,1]);stage.fit([focus,blocker],[focus]);
  assert.ok(stage.issues.some(i=>i.code==='focus-occlusion'));
  const frame=stage.camera();focus.position.x=20;stage.tick(10,.016);assert.deepEqual(stage.camera(),frame);
  stage.dispose();
});
test('resize recomputes framing; empty and malformed input remain finite; disposal restores only owned state',()=>{
  const {stage,scene,light,canvas}=setup({space:{setting:'unknown'}});
  stage.fit([null]);assert.ok(stage.camera().every(Number.isFinite));
  assert.ok(stage.issues.some(i=>i.code==='invalid-option'));
  const o=object(scene,[0,5,0],[2,10,1]);stage.fit([o]);const wide=stage.camera()[2];
  canvas.clientWidth=1500;canvas.clientHeight=300;stage.tick();assert.ok(stage.camera()[2]>wide);
  let disposed=0;o.geometry.addEventListener('dispose',()=>disposed++);
  const own=scene.getObjectByName('world.ground');let groundDisposed=0;own.geometry.addEventListener('dispose',()=>groundDisposed++);
  stage.dispose();stage.dispose();assert.equal(disposed,0);assert.equal(groundDisposed,1);
  assert.equal(light.intensity,2);assert.equal(scene.background.getHex(),0xff0000);assert.ok(scene.children.includes(o));
});
test('separate focus outside subject envelope is included and extreme portrait emits conflict',()=>{
  const {stage,scene,canvas}=setup();const a=object(scene,[0,0,0]),b=object(scene,[12,0,0]);
  stage.fit([a]);const initial=stage.camera()[2];stage.fit([a],[b]);assert.ok(stage.camera()[2]>initial*2);
  canvas.clientWidth=100;canvas.clientHeight=900;stage.tick();
  assert.ok(stage.issues.some(i=>i.code==='narrow-frame'));stage.dispose();
});
test('all supported settings and lighting presets build finite grounded context',()=>{
  for(const setting of ['workshop','wild','harbor'])for(const light of ['dusk','dawn','noon','night']){
    const {scene,stage}=setup({space:{setting,depth:'deep',horizon:'low'},style:{light,surface:'soft'}});
    assert.ok(stage.camera().every(Number.isFinite));assert.deepEqual(stage.issues,[]);
    scene.getObjectByName('world.context').traverse(o=>assert.ok(o.position.toArray().every(Number.isFinite)));
    stage.dispose();
  }
});
test('portrait rearranges grounded decoration into nonoverlapping visible bands, reversibly',()=>{
  for(const setting of ['workshop','wild','harbor']) {
    const {stage,scene,canvas}=setup({space:{setting,depth:'deep'}});
    const subject=object(scene,[0,0,0],[3,3,1]);
    const check=()=>{
      stage.fit([subject],[subject]);
      const root=scene.getObjectByName('world'),{reserved,screen,placed}=root.userData.layout;
      assert.ok(placed>0,setting+' retains context');
      for(const node of scene.getObjectByName('world.context').children.filter(o=>o.visible)){
        const r=node.userData.layout;assert.ok(r);
        assert.equal(node.position.y,-1.64);
        // Independently project actual world geometry, not only layout metadata.
        const [yaw,elevation,width]=stage.camera(),actual=new T.Box3().setFromObject(node,true);
        const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
        const direction=new T.Vector3(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
        const up=new T.Vector3().crossVectors(direction,right);
        for(let i=0;i<8;i++){
          const corner=new T.Vector3(i&1?actual.max.x:actual.min.x,i&2?actual.max.y:actual.min.y,i&4?actual.max.z:actual.min.z);
          assert.ok(Math.abs(corner.dot(right))<width/2);
          assert.ok(Math.abs(corner.dot(up))<width/2*canvas.clientHeight/canvas.clientWidth);
        }
        assert.ok(r.left>=screen.left-1e-8&&r.right<=screen.right+1e-8&&r.bottom>=screen.bottom-1e-8&&r.top<=screen.top+1e-8);
        assert.ok(r.right<=reserved.left||r.left>=reserved.right||r.top<=reserved.bottom||r.bottom>=reserved.top);
        if(setting==='harbor')assert.ok(node.position.z>=-5.4);
      }
      return root.getObjectByName('world.context').children.map(o=>[o.visible,...o.position.toArray(),...o.scale.toArray()]);
    };
    canvas.clientWidth=390;canvas.clientHeight=844;const first=check();
    canvas.clientWidth=1100;canvas.clientHeight=720;check();
    subject.scale.setScalar(1.8);check();subject.scale.setScalar(1);
    canvas.clientWidth=390;canvas.clientHeight=844;assert.deepEqual(check(),first);
    stage.dispose();
  }
});
test('density, independent layer composition and palette work without changing author materials',()=>{
  const meshCount=scene=>{let n=0;scene.traverse(o=>{if(o.isMesh)n++;});return n;};
  const empty=setup({space:{setting:'wild',density:0}});
  assert.equal(empty.scene.getObjectByName('world.context').children.length,0);
  assert.equal(meshCount(empty.scene),1);empty.stage.dispose();
  const sparse=setup({space:{setting:'wild',density:.4}}),dense=setup({space:{setting:'wild',density:1.5}});
  assert.ok(meshCount(dense.scene)>meshCount(sparse.scene));sparse.stage.dispose();dense.stage.dispose();
  const {stage,scene}=setup({space:{setting:'harbor',layers:{wild:.6,harbor:1},density:.7},
    style:{palette:{sky:'#d9c7d8',water:'#778db8',ground:'#d7b4aa',foliage:'#5b627c'}}});
  assert.equal(scene.background.getHexString(),'d9c7d8');
  assert.equal(scene.getObjectByName('world.water').material.color.getHexString(),'778db8');
  assert.equal(scene.getObjectByName('world.ground').material.color.getHexString(),'d7b4aa');
  const kinds=new Set(scene.getObjectByName('world.context').children.map(o=>o.userData.layer));
  assert.ok(kinds.has('wild')&&kinds.has('harbor'));assert.ok(!kinds.has('workshop'));
  const subject=object(scene,[0,0,0]),color=subject.material.color.clone();stage.fit([subject]);assert.ok(subject.material.color.equals(color));stage.dispose();
});
test('declared action bounds reserve movement space, while idle ticks do not repeat layout',()=>{
  const {stage,scene,canvas}=setup({space:{setting:'wild',actionBounds:{min:[-4,-1.64,-1],max:[4,3,1]}}});
  const subject=object(scene,[0,0,0]);canvas.clientWidth=320;canvas.clientHeight=800;stage.fit([subject]);
  const root=scene.getObjectByName('world'),layout=root.userData.layout,frame=stage.camera();
  for(let i=0;i<100;i++)stage.tick(i/60,.016);
  assert.equal(root.userData.layout,layout);assert.deepEqual(stage.camera(),frame);
  assert.ok(layout.reserved.right-layout.reserved.left>7);
  canvas.clientWidth=800;stage.tick();assert.notEqual(root.userData.layout,layout);stage.dispose();
});
test('custom procedural props reflow without any preset, using full dimensions',()=>{
  const {stage,scene,canvas}=setup({space:{setting:'custom',props:[{name:'survey-marker',x:4,z:0,parts:[
    {shape:'cylinder',at:[0,.5,0],size:[.16,1,.16],color:'#526581'},
    {shape:'sphere',at:[0,1.08,0],size:[.3,.3,.3],color:'#dfaa71'}
  ]}]}});
  const prop=scene.getObjectByName('survey-marker');assert.ok(prop);
  assert.equal(prop.children[0].scale.x,.08);assert.equal(prop.children[1].scale.y,.15);
  assert.deepEqual(stage.issues,[]);assert.equal(scene.getObjectByName('world.distance').children.length,0);
  canvas.clientWidth=390;canvas.clientHeight=844;stage.fit([object(scene,[0,0,0],[2,2,1])]);
  assert.equal(prop.visible,true);assert.ok(prop.userData.layout);assert.equal(prop.position.y,-1.64);stage.dispose();
});
test('malformed motion reservations and custom parts report actionable input conflicts',()=>{
  const {stage}=setup({space:{actionBounds:{min:[2,0,0],max:[-2,1,1]},props:[{parts:[{shape:'unknown'}]}]}});
  assert.ok(stage.issues.some(i=>i.code==='invalid-action-bounds'));
  assert.ok(stage.issues.some(i=>i.code==='invalid-prop-part'));
  assert.ok(stage.camera().every(Number.isFinite));stage.dispose();
});
test('fitted portrait floor stays in front of the near plane for broad subjects',()=>{
  for(const width of [6,9,13])for(const viewport of [[390,844],[240,800]]){
    const {stage,scene,canvas}=setup({space:{setting:'harbor'},lockCamera:true,yaw:0});
    canvas.clientWidth=viewport[0];canvas.clientHeight=viewport[1];
    const subject=object(scene,[0,-.3,0],[width,2.68,2]);stage.fit([subject]);
    const [yaw,elevation,frameWidth]=stage.camera(),half=frameWidth/2,halfHeight=half*viewport[1]/viewport[0];
    const camera=new T.OrthographicCamera(-half,half,halfHeight,-halfHeight,.06,42);
    camera.position.setFromSphericalCoords(15,Math.PI/2-elevation,yaw);camera.lookAt(0,0,0);camera.updateMatrixWorld();
    assert.ok(new T.Vector3(0,-1,-1).unproject(camera).y>=-1.64,'bottom ray starts above ground');
    assert.ok(!stage.issues.some(i=>i.code==='ground-clipping'));stage.dispose();
  }
  const locked=setup({elevation:.05});locked.canvas.clientWidth=240;locked.canvas.clientHeight=800;
  locked.stage.fit([object(locked.scene,[0,0,0],[10,2,1])]);
  assert.ok(locked.stage.issues.some(i=>i.code==='ground-clipping'));assert.equal(locked.stage.camera()[1],.05);locked.stage.dispose();
});
test('scenery frames the sides with an open foreground instead of packing a repeated bottom row',()=>{
  const {scene,stage,canvas}=setup({space:{setting:'wild',depth:'deep'},seed:23});
  canvas.clientWidth=390;canvas.clientHeight=844;stage.fit([object(scene,[0,0,0],[2.5,3,1])]);
  const {emptyFront}=scene.getObjectByName('world').userData.layout;
  const visible=scene.getObjectByName('world.context').children.filter(n=>n.visible);
  assert.ok(visible.length>=2&&visible.length<=6);
  assert.ok(visible.filter(n=>n.userData.family==='nursery').length<=1);
  for(const node of visible){const r=node.userData.layout;
    assert.ok(r.right<=emptyFront.left||r.left>=emptyFront.right||r.top<=emptyFront.bottom||r.bottom>=emptyFront.top);
  }
  stage.dispose();
});
test('lighting separates key and fill without modifying author colors or old studio lights',()=>{
  const {stage,scene,light}=setup();const objectMaterial=object(scene,[0,0,0]).material,original=objectMaterial.color.clone();
  const lights=scene.getObjectByName('world').children.filter(n=>n.isLight);
  assert.ok(lights.find(n=>n.castShadow).intensity>2*lights.find(n=>n.isHemisphereLight).intensity);
  stage.fit(scene.children.filter(n=>n.isMesh));assert.ok(objectMaterial.color.equals(original));
  stage.dispose();assert.equal(light.intensity,2);
});

test('candidate camera can project a nested glow sprite without treating it as solid',()=>{
  const {stage,scene}=setup();
  const focus=object(scene,[0,0,0]);
  const halo=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));
  const holder=new T.Group();
  scene.add(holder);holder.add(halo);halo.position.z=1;
  const shot=stage.fit([holder,focus],[focus]);
  assert.ok(shot.every(Number.isFinite));
  assert.ok(!stage.issues.some(i=>i.code==='focus-occlusion'));
  stage.dispose();
});
