import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

test('real browser: multi-surface depth, frame, DOM input and reversible decoration repair',async()=>{
  const browser=await chromium.launch({args:['--use-mock-keychain']});
  try {
    const page=await browser.newPage({viewport:{width:640,height:480}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    // Serve only the four local modules under test, without a listening socket.
    const engine='../../../modes/guided/starters/3d/game/assets/three/';
    const art='../../../integrations/skills/ga-threejs/references/';
    const modules=new Map([['/three.module.js',engine],['/three.core.js',engine],
      ['/visibility.mjs',art],['/details.mjs',art]]);
    await page.route('**/*',route=>{
      const {pathname}=new URL(route.request().url());
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}canvas{width:640px;height:480px;display:block}</style><canvas id="game"></canvas>'});
      const dir=modules.get(pathname);
      if(!dir)return route.abort();
      return route.fulfill({contentType:'text/javascript',path:fileURLToPath(new URL(dir+pathname.slice(1),import.meta.url))});
    });
    await page.goto('http://localhost/');
    await page.evaluate(async()=>{
      const T=await import('/three.module.js');
      const {visibility}=await import('/visibility.mjs');
      const canvas=document.querySelector('canvas'), renderer=new T.WebGLRenderer({canvas});renderer.setSize(640,480,false);
      const scene=new T.Scene(); scene.background=new T.Color('#ddd4c4');
      const camera=new T.PerspectiveCamera(45,640/480,.1,100);camera.position.z=8;camera.lookAt(0,0,0);
      const target=new T.Group();target.name='target';scene.add(target);
      const mesh=new T.Mesh(new T.BoxGeometry(2,2,1),new T.MeshBasicMaterial({color:0x227799}));target.add(mesh);
      const blocker=new T.Mesh(new T.BoxGeometry(3,3,.2),new T.MeshBasicMaterial({color:0xaa5533}));blocker.name='screen';blocker.position.z=2;scene.add(blocker);blocker.visible=false;
      const api=visibility(T,{scene,camera,renderer});
      const inspect=()=>{renderer.render(scene,camera);return api.inspect([{id:'goal',object:target}],{phase:'contact',input:3,frame:7,seed:17});};
      Object.assign(window,{T,scene,camera,renderer,target,mesh,blocker,api,inspect});
      window.canvasClicks=0;canvas.addEventListener('pointerdown',()=>window.canvasClicks++);
    });
    const evidence={};
    evidence.healthy=await page.evaluate(()=>inspect());
    assert.equal(evidence.healthy.issues.length,0);
    assert.equal(evidence.healthy.observations.find(o=>o.code==='surface-samples').evidence.total,25);
    evidence.blocked=await page.evaluate(()=>{blocker.visible=true;return inspect();});
    assert.equal(evidence.blocked.issues.find(o=>o.code==='occluded').occluder,'screen');
    assert.equal(evidence.blocked.issues[0].phase,'contact');
    assert.equal(evidence.blocked.issues[0].input,3);
    evidence.partial=await page.evaluate(()=>{blocker.position.x=1.8;return inspect();});
    const partial=evidence.partial.issues.find(o=>o.code==='occluded');
    assert.ok(partial.evidence.ratio>0 && partial.evidence.ratio<1);
    evidence.behind=await page.evaluate(()=>{blocker.position.set(0,0,-2);return inspect();});
    assert.equal(evidence.behind.issues.length,0);
    evidence.transparent=await page.evaluate(()=>{blocker.position.z=2;blocker.material.transparent=true;blocker.material.opacity=.25;return inspect();});
    assert.equal(evidence.transparent.issues.length,0);
    assert.ok(evidence.transparent.observations.some(o=>o.code==='occlusion-review'));
    evidence.intentional=await page.evaluate(()=>{blocker.material.opacity=1;blocker.userData.visibility={intentional:true};return inspect();});
    assert.equal(evidence.intentional.issues.length,0);
    const repair=await page.evaluate(()=>{
      blocker.userData.visibility={decoration:true,allowHide:true};
      const denied=api.repair(blocker).ok;
      blocker.userData.visibility.locked=true;
      const locked=api.repair(blocker,{allow:[blocker]}).ok;
      delete blocker.userData.visibility.locked;
      const change=api.repair(blocker,{allow:[blocker]});const clear=inspect();
      const undo=change.undo();const restored=inspect();
      return {denied,locked,change:change.change,clear,undo,restored};
    });
    assert.equal(repair.denied,false);assert.equal(repair.locked,false);
    assert.equal(repair.clear.issues.length,0);assert.equal(repair.undo.ok,true);
    assert.ok(repair.restored.issues.some(o=>o.code==='occluded')); evidence.repair=repair;
    evidence.proposeHealthy=await page.evaluate(()=>{
      blocker.visible=true;blocker.position.z=-2;
      const result=api.propose([{id:'goal',object:target}],{phase:'idle',input:0},{allow:[blocker]});
      return {ok:result.ok,changes:result.changes,visible:blocker.visible,clicks:canvasClicks};
    });
    assert.deepEqual(evidence.proposeHealthy,{ok:true,changes:[],visible:true,clicks:0});
    await page.evaluate(()=>{
      blocker.visible=true;blocker.position.z=2;blocker.material.transparent=false;
      window.second=blocker.clone();second.position.z=1;second.name=blocker.name;scene.add(second);
      second.userData.visibility={decoration:true,allowHide:true};
      window.focus=[{id:'goal',object:target}];
      renderer.render(scene,camera);
    });
    evidence.proposeMulti=await page.evaluate(()=>{
      window.proposal=api.propose(focus,{phase:'contact',input:3},{allow:[blocker,second]});
      renderer.render(scene,camera);
      return {ok:proposal.ok,changes:proposal.changes,report:inspect(),clicks:canvasClicks};
    });
    assert.equal(evidence.proposeMulti.ok,true);
    assert.equal(evidence.proposeMulti.changes.length,2); // duplicate names must not merge identity
    assert.equal(evidence.proposeMulti.report.issues.length,0);
    assert.equal(evidence.proposeMulti.clicks,0);
    evidence.proposeUndo=await page.evaluate(()=>({undo:proposal.undo(),again:proposal.undo(),report:inspect(),visible:[blocker.visible,second.visible]}));
    assert.equal(evidence.proposeUndo.undo.ok,true);assert.equal(evidence.proposeUndo.again.ok,false);
    assert.deepEqual(evidence.proposeUndo.visible,[true,true]);
    assert.equal(evidence.proposeUndo.report.issues.filter(i=>i.code==='occluded').length,2);
    evidence.proposeUnsolved=await page.evaluate(()=>{
      const result=api.propose(focus,{}, {allow:[blocker]});
      return {ok:result.ok,changes:result.changes,visible:[blocker.visible,second.visible],reason:result.reason};
    });
    assert.equal(evidence.proposeUnsolved.ok,false);assert.deepEqual(evidence.proposeUnsolved.changes,[]);
    assert.deepEqual(evidence.proposeUnsolved.visible,[true,true]);
    evidence.proposeLocked=await page.evaluate(()=>{
      second.userData.visibility.locked=true;
      const result=api.propose(focus,{}, {allow:[blocker,second]});
      delete second.userData.visibility.locked;
      return {ok:result.ok,visible:[blocker.visible,second.visible]};
    });
    assert.equal(evidence.proposeLocked.ok,false);assert.deepEqual(evidence.proposeLocked.visible,[true,true]);
    evidence.proposeSubtree=await page.evaluate(()=>{
      second.visible=false;
      const child=new T.Object3D();blocker.add(child);
      const unauthorized=api.propose(focus,{}, {allow:[blocker]});
      const missingPolicy=api.propose(focus,{}, {allow:[blocker,child]});
      child.userData.visibility={decoration:true,allowHide:true,locked:true};
      const locked=api.propose(focus,{}, {allow:[blocker,child]});
      delete child.userData.visibility.locked;
      child.userData.visibility.rule=true;
      const rule=api.propose(focus,{}, {allow:[blocker,child]});
      delete child.userData.visibility.rule;
      const approved=api.propose(focus,{}, {allow:[blocker,child]});
      const undo=approved.undo();blocker.remove(child);
      return {unauthorized:unauthorized.ok,missingPolicy:missingPolicy.ok,locked:locked.ok,rule:rule.ok,approved:approved.ok,undo:undo.ok};
    });
    assert.deepEqual(evidence.proposeSubtree,{unauthorized:false,missingPolicy:false,locked:false,rule:false,approved:true,undo:true});
    evidence.proposeFocus=await page.evaluate(()=>{
      blocker.userData.visibility={decoration:true,allowHide:true};
      const result=api.propose([...focus,{id:'protected-focus',object:blocker}],{}, {allow:[blocker]});
      return {ok:result.ok,visible:blocker.visible};
    });
    assert.deepEqual(evidence.proposeFocus,{ok:false,visible:true});
    evidence.proposeConflict=await page.evaluate(()=>{
      second.visible=true;
      const result=api.propose(focus,{}, {allow:[blocker,second]});
      second.position.x=.25;
      const conflict=result.undo();const afterConflict=[blocker.visible,second.visible,second.position.x];
      second.position.x=0;const recovered=result.undo();
      return {ok:result.ok,conflict,afterConflict,recovered,restored:[blocker.visible,second.visible]};
    });
    assert.equal(evidence.proposeConflict.ok,true);assert.equal(evidence.proposeConflict.conflict.ok,false);
    assert.deepEqual(evidence.proposeConflict.afterConflict,[false,false,.25]);
    assert.equal(evidence.proposeConflict.recovered.ok,true);assert.deepEqual(evidence.proposeConflict.restored,[true,true]);
    evidence.proposeManual=await page.evaluate(()=>{
      const result=api.propose(focus,{}, {allow:[blocker,second]});
      second.visible=true;
      const conflict=result.undo();const afterConflict=[blocker.visible,second.visible];
      second.visible=false;
      second.userData.visibility.locked=true;
      const locked=result.undo();delete second.userData.visibility.locked;
      const restored=result.undo();
      return {conflict,afterConflict,locked,restored};
    });
    assert.equal(evidence.proposeManual.conflict.ok,false);
    assert.deepEqual(evidence.proposeManual.afterConflict,[false,true]);
    assert.equal(evidence.proposeManual.locked.ok,false);assert.equal(evidence.proposeManual.restored.ok,true);
    evidence.proposeNewHarm=await page.evaluate(()=>{
      second.visible=false;
      // A custom surface whose raycast disappears when the decoration is hidden:
      // the second inspection must detect missing samples and roll the edit back.
      const original=mesh.raycast;
      mesh.raycast=function(...args){if(blocker.visible) return original.apply(this,args);};
      const result=api.propose(focus,{}, {allow:[blocker]});
      mesh.raycast=original;
      return {ok:result.ok,visible:blocker.visible,reason:result.reason};
    });
    assert.equal(evidence.proposeNewHarm.ok,false);assert.equal(evidence.proposeNewHarm.visible,true);
    evidence.proposeDOM=await page.evaluate(()=>{
      const overlay=document.createElement('div');overlay.id='proposal-dom';
      Object.assign(overlay.style,{position:'fixed',inset:0,opacity:'0'});document.body.append(overlay);
      const result=api.propose(focus,{}, {allow:[blocker]});
      const state={ok:result.ok,visible:blocker.visible,domRetained:overlay.isConnected,clicks:canvasClicks};
      overlay.remove();scene.remove(second);return state;
    });
    assert.deepEqual(evidence.proposeDOM,{ok:false,visible:true,domRetained:true,clicks:0});
    evidence.offscreen=await page.evaluate(()=>{blocker.visible=false;target.position.x=100;return inspect();});
    assert.ok(evidence.offscreen.issues.some(o=>o.code==='outside-frame'));
    evidence.clipped=await page.evaluate(()=>{target.position.x=3.5;return inspect();});
    assert.ok(evidence.clipped.observations.some(o=>o.code==='frame-clipped'));
    await page.evaluate(()=>{target.position.x=0;const layer=document.createElement('div');layer.id='overlay';Object.assign(layer.style,{position:'fixed',inset:0,opacity:'0',background:'black'});document.body.append(layer);});
    evidence.dom=await page.evaluate(()=>inspect());
    assert.ok(evidence.dom.issues.some(o=>o.code==='dom-input-blocked' && o.occluder==='#overlay'));
    await page.mouse.click(320,240); assert.equal(await page.evaluate(()=>canvasClicks),0);
    evidence.menu=await page.evaluate(()=>{document.querySelector('#overlay').dataset.gaVisibility='intentional';return inspect();});
    assert.equal(evidence.menu.issues.length,0);
    assert.ok(evidence.menu.observations.some(o=>o.code==='dom-input-blocked'));
    evidence.pointerPass=await page.evaluate(()=>{document.querySelector('#overlay').style.pointerEvents='none';return inspect();});
    assert.equal(evidence.pointerPass.issues.length,0);
    await page.mouse.click(320,240); assert.equal(await page.evaluate(()=>canvasClicks),1);
    evidence.paintedPassThrough=await page.evaluate(()=>{document.querySelector('#overlay').style.opacity='1';return inspect();});
    assert.ok(evidence.paintedPassThrough.observations.some(o=>o.code==='dom-visual-cover-review'));
    await page.evaluate(()=>document.querySelector('#overlay').remove());
    await page.setViewportSize({width:160,height:640});
    evidence.narrow=await page.evaluate(()=>{const c=renderer.domElement;c.style.width='160px';c.style.height='640px';renderer.setSize(160,640,false);camera.aspect=.25;camera.updateProjectionMatrix();return inspect();});
    assert.ok(evidence.narrow.observations.some(o=>o.code==='frame-clipped'));
    await page.setViewportSize({width:640,height:480});
    evidence.studio=await page.evaluate(async()=>{
      const {studio}=await import('/details.mjs');
      const {visibility}=await import('/visibility.mjs');
      const canvas=document.createElement('canvas');document.body.replaceChildren(canvas);
      const kit=studio(T,canvas,{span:6});
      const focus=new T.Mesh(new T.BoxGeometry(2,2,1),new T.MeshBasicMaterial({color:0x227799}));
      const obstruction=new T.Mesh(new T.BoxGeometry(3,3,.2),new T.MeshBasicMaterial({color:0xaa5533}));
      obstruction.position.z=2;obstruction.name='studio-obstruction';kit.scene.add(focus,obstruction);
      obstruction.visible=false;kit.view(0,0);const diag=visibility(T,kit);
      const healthy=diag.inspect([{id:'studio-focus',object:focus}]);
      obstruction.visible=true;kit.view(0,0);const broken=diag.inspect([{id:'studio-focus',object:focus}]);
      kit.dispose();return {healthy,broken};
    });
    assert.equal(evidence.studio.healthy.issues.length,0);
    assert.ok(evidence.studio.broken.issues.some(o=>o.occluder==='studio-obstruction'));
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
