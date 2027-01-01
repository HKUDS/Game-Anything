import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {creationTools} from '../../../scripts/creation-tools.mjs';
import {designReading} from '../lib/creation/design-reading.mjs';
import {createPlayObserver} from '../lib/creation/play-host.mjs';

test('fit a translated solid once, rotate about its centre and reach both local axle sockets',()=>{
  const {finish,casing,link,solid,joint}=workshop(T),root=new T.Group(),metal=finish(0xffcc33,.25,.45);
  const extent=m=>new T.Box3().setFromObject(m,true);
  for(const g of [new T.BoxGeometry(4,2,3),new T.CapsuleGeometry(.6,3),new T.SphereGeometry(),casing(2,4,1,.1)]){
    const mesh=solid(root,g.translate(4,0,2),metal,[3,4,5],[2,4,1],[Math.PI/2,0,0]);
    const b=extent(mesh);
    assert.ok(b.getSize(new T.Vector3()).distanceTo(new T.Vector3(2,1,4))<1e-5);
    assert.ok(b.getCenter(new T.Vector3()).distanceTo(new T.Vector3(3,4,5))<1e-5);
  }
  const pivot=joint(root,[2,1,1]);
  const ends=[[1,0,2],[1,2,3]],m=link(pivot,metal,...ends,.2);
  pivot.rotation.y=.7;
  for(const [i,v] of ends.entries()){
    const actual=m.localToWorld(new T.Vector3(0,(i-.5)*m.geometry.parameters.height,0));
    assert.ok(actual.distanceTo(pivot.localToWorld(new T.Vector3(...v)))<1e-5);
  }
  assert.throws(()=>link(root,metal,ends[0],ends[0],.22));
  assert.throws(()=>solid(root,new T.BoxGeometry(),metal,[0,0,0],[1,2]));
  assert.throws(()=>solid(root,new T.BoxGeometry(),{rotation:1},[0,0,0],[1,2,1]));
});
test('the installed author can start from a tiny working study, inspect occlusion and keep edits',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-sculpt-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const art=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text).art;
  const call=()=>host.call(art.tool,art.args);
  const receipt=await call();
  assert.ok(!receipt.isError,receipt.content[0].text);
  const result=JSON.parse(receipt.content[0].text);
  assert.equal(result.localImports,undefined);
  assert.equal(receipt.content.length,1);
  const entry='game/index.html';
  assert.equal(existsSync(join(ws,entry)),false);
  const inspect=`
    const cover=solid(scene,new T.BoxGeometry(),ink,[0,.6,1],[3,1,.2]);
    cover.name='screen';
    function inspect(){
      view(0,0); const front=sight(ball);
      view(1.4,.1); const sideView=sight(ball);
      view();window.gameState={front,sideView,side};
    }
    canvas.addEventListener('pointerdown',inspect);inspect();
  `;
  writeFileSync(join(ws,entry),result.study.html.replace('</script>',inspect+'</script>'));
  const {observations:o}=await obs.observe(ws,{entry,steps:[{point:[540,380]}]});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  const states=o.states.map(s=>JSON.parse(s.state));
  assert.deepEqual(states.map(s=>s.side),[1,-1]);
  assert.ok(states.every(s=>s.front==='check screen'&&s.sideView==='clear'),JSON.stringify(states));
  const helper=join(ws,result.study.helper);
  writeFileSync(helper,'// author edit');
  assert.equal((await call()).isError,true);
  assert.equal(readFileSync(helper,'utf8'),'// author edit');
});

test('static grouping preserves rotated local transforms while retaining named interactive geometry outside',()=>{
  const {joint,finish,panel,batch,oval,seam}=workshop(T);
  const root=new T.Group(),bed=joint(root,[1,2,3]),base=finish(0x006a55);
  root.rotation.y=.19;bed.rotation.z=.21;
  const handle=oval(root,base,[0,.2,.4],[.9,.3,.3]);
  const parts=[0,1,2].map(i=>{
    const p=joint(bed,[i,0,0]);p.rotation.y=.7*i;
    return panel(p,base,[1,1,1],[1,2,3],.2);
  });
  root.updateMatrixWorld(true);
  const before=parts.map(m=>m.matrixWorld.clone());
  assert.equal(batch(bed),2);
  assert.equal(handle.parent,root);
  const group=bed.children.find(m=>m.isInstancedMesh);
  root.updateMatrixWorld(true);
  for(const [i,m] of before.entries()){
    const copy=new T.Matrix4();
    group.getMatrixAt(i,copy);
    copy.premultiply(group.matrixWorld);
    assert.ok(m.elements.every((x,j)=>Math.abs(x-copy.elements[j])<1e-5));
  }
  assert.throws(()=>seam(root,base,[[0,0,0],[0,0,0],[0,0,0]],.1));
});

test('the joint example runs on the local renderer and its side view preserves input',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-joints-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const first=await host.call('use_part',{id:'three',sculpt:true});
  assert.ok(!first.isError,first.content[0].text);
  assert.ok(!(await host.call('use_part',{id:'three',sculpt:true})).isError);
  const {art}=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text);
  assert.equal(art.joints,'.agents/skills/ga-threejs/references/first-contact.mjs');
  const sketch=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/first-contact.mjs',import.meta.url),'utf8');
  const result=await host.call(art.tool,{...art.args,sketch});
  assert.ok(!result.isError,result.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html?sculpt=left',steps:[{key:'ArrowLeft'},1200,{key:'Enter'}]});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  const states=o.states.map(row=>JSON.parse(row.state));
  assert.equal(states[1].moves,1);
  assert.equal(states[2].settledActionId,states[1].actionId);
  assert.equal(states[2].outcome,'won');
  assert.equal(states[3].outcome,'playing');
  assert.equal(states[3].level,2);
});

test('one artist call writes an original browser-only action and never replaces an entry',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-sketch-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const art=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text).art;
  const call=opts=>host.call(art.tool,{...art.args,...opts});
  for(const opts of [{sketch:22},{sketch:'   '},{sketch:'x'.repeat(32769)},{sculpt:false,sketch:art.example}]){
    assert.ok((await call(opts)).isError);
  }
  const balance=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/balance.mjs',import.meta.url),'utf8');
  // A complete authored exercise is already longer than 8 KiB. Keep a
  // realistic local function in the sketch while testing the size boundary.
  const drawing=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/direction.mjs',import.meta.url),'utf8');
  const sketch=drawing.replace('export function direct(', 'function drawStudy(')+'\n'+balance+"\nfunction frame(t){state.t=t}\n// </script> $&";
  assert.ok(sketch.length>8192);
  const reply=await call({sketch});
  assert.ok(!reply.isError,reply.content[0].text);
  const {study}=JSON.parse(reply.content[0].text);
  assert.equal(study.entry,'game/index.html');
  assert.equal(study.html,undefined);
  const code=join(ws,'game/sketch.mjs');
  assert.ok(readFileSync(code,'utf8').includes(sketch));
  assert.ok(!readFileSync(join(ws,study.entry),'utf8').includes(sketch));
  const {observations:o}=await obs.observe(ws,{entry:study.entry,steps:[{point:[160,320]},100,{key:'ArrowRight'}]});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  const states=o.states.map(s=>JSON.parse(s.state));
  assert.deepEqual(states.map(s=>s.outcome),['playing','lost','lost','won']);
  assert.ok(states.at(-1).t>0);
  const entry=join(ws,study.entry);
  writeFileSync(entry,'keep entry');
  assert.ok((await call({sketch})).isError);
  assert.equal(readFileSync(entry,'utf8'),'keep entry');
  rmSync(entry);
  writeFileSync(code,'keep sketch');
  assert.ok((await call({sketch})).isError);
  assert.equal(existsSync(entry),false);
  assert.equal(readFileSync(code,'utf8'),'keep sketch');
});

test('directed sketches preserve author code and render an action, failure and recovery',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-directed-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const {art}=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text);
  const call=()=>host.call(art.tool,{...art.args,sketch:art.example});
  const first=await host.call(art.tool,art.args);
  assert.ok(!first.isError);
  const module=join(ws,'game/direction.mjs');
  writeFileSync(module,'// user file');
  assert.equal((await call()).isError,true);
  assert.equal(readFileSync(module,'utf8'),'// user file');
  assert.equal(existsSync(join(ws,'game/sketch.mjs')),false);
  rmSync(module);
  const res=await call();
  assert.ok(!res.isError,res.content[0].text);
  assert.match(readFileSync(module,'utf8'),/Permission is hereby granted/);
  const left={key:'ArrowLeft'},right={key:'ArrowRight'};
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',steps:[left,right,right,100]});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  assert.deepEqual(o.states.map(s=>JSON.parse(s.state).outcome),['playing','lost','playing','won','won']);
  assert.ok(!o.assets.some(url=>/\.(png|jpg|webp|glb|gltf)$/i.test(String(url))));
});

test('a local label function and clock cannot collide with the injected browser loop',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-scope-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const call=sketch=>host.call('use_part',{id:'three',sculpt:true,sketch});
  assert.ok((await call('function press(')).isError);
  assert.ok(!existsSync(join(ws,'game/index.html')));
  const sketch=`
let elapsed=0;
const marker=bud(scene,finish(0xff6633),[0,0,0],[.8,.9,.7]);
function say(text){state.label=text}
function press(){burst(marker.getWorldPosition(new THREE.Vector3()));say('ok');state.outcome='won'}
function frame(){elapsed++;state.ticks=elapsed}
say('start');
`;
  const reply=await call(sketch);
  assert.ok(!reply.isError,reply.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',steps:[{key:'Space'},100]});
  assert.deepEqual(o.errors,[]);
  const states=o.states.map(s=>JSON.parse(s.state));
  assert.equal(states[0].label,'start');
  assert.equal(states.at(-1).label,'ok');
  assert.ok(states.at(-1).ticks>states[0].ticks);
});

test('portrait framing keeps an off-centre actor in view without zooming as it moves',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-framing-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const sketch=`
const subject=art.actor({at:[-2.5,-1.64,0],size:1.03});
function press(){subject.root.position.x=0}
function frame(){
  state.width=camera.right-camera.left;
  state.x=subject.left.getWorldPosition(new T.Vector3()).project(camera).x;
}`;
  const r=await host.call('use_part',{id:'three',sculpt:true,sketch});
  assert.ok(!r.isError,r.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',device:'phone',steps:[350,{key:'Space'},350]});
  assert.deepEqual(o.errors,[]);
  const [,start,,end]=o.states.map(row=>JSON.parse(row.state));
  assert.ok(start.x>-.98&&start.x<-.65,JSON.stringify(start));
  assert.ok(end.x>-.5);
  assert.equal(start.width,end.width);
});

test('panel chooses a small edge from full size only when omitted, preserving invalid-input guards',()=>{
  const {finish,panel}=workshop(T),scene=new T.Scene(),material=finish(0x22aa88);
  const body=panel(scene,material,[1,0,0],[2,.07,.5]);
  const box=new T.Box3().setFromObject(body,true);
  assert.ok(box.getSize(new T.Vector3()).distanceTo(new T.Vector3(2,.07,.5))<1e-5);
  for(const edge of [0,-1,NaN,null,String(.07*.12)])assert.throws(()=>panel(scene,material,[0,0,0],[2,.07,.5],edge));
  assert.throws(()=>panel(scene,material,[0,0,0],[2,.07]));
});

test('a composed creature shares its actual transforms and repairs only an authorized foreground obstruction',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-focus-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const sketch=`
const stage=art.compose({space:{setting:'wild'},focus:['scout'],yaw:0,elevation:.15,lockCamera:true});
const animal=stage.creature('scout',{build:'crawler',size:.67});
const other=stage.actor('friend',{size:.38,at:[-2,-1.64,0]});
state.shared=[animal,other].every(h=>h.group===h.root&&h.position===h.root.position&&h.scale===h.root.scale);
const cover=panel(scene,finish(0x385542),[0,0,2.4],[4.2,5,.1]);
cover.name='curtain';
stage.decorate('front',cover,{allowHide:true});
let edit;
function press(){
 if(!edit){edit=stage.repair('ready');state.repaired=edit.ok;state.reason=edit.reason}
 else state.restored=edit.undo().ok;
 state.hidden=!cover.visible;
}`;
  const result=await host.call('use_part',{id:'three',sculpt:true,sketch});
  assert.ok(!result.isError,result.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',profile:true,steps:[{key:'Space'},{key:'Space'}]});
  assert.deepEqual(o.errors,[]);
  const [a,b,c]=o.states.map(x=>JSON.parse(x.state));
  assert.ok(a.shared);
  assert.ok(b.repaired&&b.hidden,JSON.stringify(b));
  assert.ok(c.restored&&!c.hidden);
  assert.ok(o.states[0].art.issues.some(r=>r.code==='occluded'));
  assert.ok(!o.states[1].art.issues.some(r=>r.code==='occluded'));
});

test('pointer picking maps positive down to the nearest supplied visible group, with camera clipping',async()=>{
  const {direct}=await import('../../../integrations/skills/ga-threejs/references/direction.mjs');
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.05,10);
  camera.position.z=5;
  const art=direct(T,{scene,camera});
  const parent=new T.Group(),target=new T.Group();
  scene.add(parent);parent.add(target);
  const shape=()=>new T.Mesh(new T.BoxGeometry(.4,.4,.4),new T.MeshBasicMaterial());
  target.add(shape());parent.position.set(1,-1,0);
  const wall=shape();scene.add(wall);wall.position.set(1,-1,2);
  assert.equal(art.pick(.5,-.5,[wall,target]),null);
  assert.equal(art.pick(.5,.5,[target,wall]),wall);
  wall.visible=false;
  assert.equal(art.pick(.5,.5,[wall,target]),target);
  parent.visible=false;
  assert.equal(art.pick(.5,.5,target),null);
  parent.visible=true;target.position.z=-8;
  assert.equal(art.pick(.5,.5,target),null);
  assert.throws(()=>art.pick(.5,.5,{root:parent}),/root/);
});

test('composed framing, safe caption text and repeat registration work on the installed author path',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-legend-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const sketch=`
const stage=art.compose({title:'<b>Lantern</b>',controls:'Tap',style:{light:'night'},space:{setting:'custom'}});
const bell=stage.form('bell',{profile:'round',size:[.5,.5,.5]});
state.reaffirmed=stage.track('bell',bell)===bell;
try{stage.track('bell',new T.Group())}catch(e){state.conflict=e.message.includes('unique')}
state.width=stage.fit()[2];
state.literal=document.querySelector('[data-legend] strong').textContent;
state.nested=!!document.querySelector('strong b');
function press(x,y){state.pressed=true;state.actual=camera.right-camera.left}
`;
  const result=await host.call('use_part',{id:'three',sculpt:true,sketch});
  assert.ok(!result.isError,result.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',steps:[{point:[550,330]}]});
  assert.deepEqual(o.errors,[]);
  const end=JSON.parse(o.states.at(-1).state);
  assert.ok(end.reaffirmed&&end.conflict&&end.pressed);
  assert.equal(end.literal,'<b>Lantern</b>');
  assert.equal(end.nested,false);
  assert.equal(end.actual,end.width);
});

test('the link defaults to a proportional radius but still rejects nonphysical dimensions',()=>{
  const {link,finish}=workshop(T),root=new T.Group(),paint=finish(0x664333);
  const strut=r=>link(root,paint,[0,0,0],[0,3,4],r);
  assert.equal(strut().geometry.parameters.radiusTop,.4);
  for(const bad of [0,NaN,null,'3',-1,Infinity])assert.throws(()=>strut(bad));
  assert.throws(()=>link(root,paint,[1,0,0],[1,0,0]));
});

test('implicit camera preview surfaces missing names and keeps explicit binding and repair strict',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-auto-fit-'))),host=creationTools(ws),obs=createPlayObserver();
  t.after(async()=>{await obs.close();rmSync(ws,{recursive:true,force:true})});
  const sketch=`
const stage=art.compose({focus:['post']});
const {THREE,scene}=stage;
say=text=>{state.narration=text};say('custom');
const prop=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),finish(0xff8866));
scene.add(prop);
function press(){
  state.errors=0;
  for(const f of [stage.fit,stage.repair,()=>stage.point('post')]){
    try{f()}catch(error){if(error.message.includes('Unknown point'))state.errors++}
  }
  stage.track('post',prop);
  stage.fit();
  state.resolved=stage.point('post').length()===0;
}`;
  const result=await host.call('use_part',{id:'three',sculpt:true,sketch});
  assert.ok(!result.isError,result.content[0].text);
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',profile:true,steps:[{key:'Space'}]});
  assert.deepEqual(o.errors,[]);
  assert.ok(o.states[0].art.issues.some(i=>i.code==='missing-focus'&&i.object==='post'));
  assert.ok(!o.states[1].art.issues.some(i=>i.code==='missing-focus'));
  const end=JSON.parse(o.states[1].state);
  assert.equal(end.narration,'custom');
  assert.equal(end.errors,3);assert.equal(end.resolved,true);
});

test('forms inherit the resolved world surface and keep explicit material checks',async()=>{
  const {composer}=await import('../../../integrations/skills/ga-threejs/references/compose.mjs');
  for(const surface of ['unknown','soft','wood']){
    const canvas={clientWidth:500,clientHeight:500};
    const stage=composer(T,{scene:new T.Scene(),camera:new T.OrthographicCamera(),renderer:{domElement:canvas}},
      {stopBurst(){}},canvas).compose({style:{surface}});
    const node=stage.form('body');
    assert.equal(node.userData.rig.surface,surface==='unknown'?'painted-metal':surface);
    assert.equal(stage.issues.some(i=>i.path==='style.surface'),surface==='unknown');
    assert.throws(()=>stage.form('other',{surface:'unknown'}),/Unknown surface/);
    stage.dispose();
  }
});
