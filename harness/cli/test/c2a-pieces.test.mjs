import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {buildBoard} from '../../../integrations/skills/ga-threejs/references/pieces.mjs';
test('five registered pieces respect bounds and read immutable rules',()=>{
 for(const token of ['pearl','leaf','gear','star','crystal','fruit','flame']){
 const scene=new T.Scene(),ids=[];
 const board=buildBoard({T,kit:{scene},stage:{track:id=>ids.push(id)},plan:{token}});
 assert.deepEqual(ids,['slot0','slot1','slot2','slot3','slot4']);
 const state={slots:['goal','danger','locked','switch','bonus'].map(kind=>({kind,active:true,value:1})),event:{id:1,index:0,kind:'hit'}};
 const before=JSON.stringify(state);board.tick(1,1/60,state);assert.equal(JSON.stringify(state),before);
 for(const root of board.roots){const b=new T.Box3().setFromObject(root);assert.ok(b.max.x-b.min.x<=1.06);assert.ok(b.max.y<-.55);}
 board.dispose();board.dispose();assert.equal(scene.children.length,0);
 }
});
test('non-character device opens with progress, closes on reset and disposes',()=>{
 for(const setting of ['grove','workshop','reef']){
 const scene=new T.Scene(),nodes=new Map();const board=buildBoard({T,kit:{scene},stage:{track:(id,node)=>nodes.set(id,node)},plan:{body:'none',setting,token:'crystal'}});
 assert.equal(board.roots.length,5);const device=nodes.get('device');assert.ok(device);
 const b=new T.Box3().setFromObject(device);assert.ok(b.max.x-b.min.x<=3.41);assert.ok(b.max.y-b.min.y<2.7);assert.equal(device.position.z,-.35);
 const state={slots:Array.from({length:5},()=>({kind:'switch',active:true})),outcome:'playing'};const before=JSON.stringify(state);
 board.tick(1,1,state);assert.ok(device.userData.opening>.99);assert.equal(JSON.stringify(state),before);
 board.tick(2,1,{slots:[]});assert.ok(device.userData.opening<.01);board.dispose();assert.equal(scene.children.length,0);
 }
});
test('mode-specific bases remain inside slot envelope for all states',()=>{
 for(const mode of ['route','timing','switch']){
 const scene=new T.Scene(),b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode,token:'fruit'}});
 b.tick(0,0,{slots:['empty','danger','goal','switch','bonus'].map(kind=>({kind,active:true}))});
 for(const r of b.roots){assert.ok(r.getObjectByName('base-'+mode));const box=new T.Box3().setFromObject(r);assert.ok(box.max.x-box.min.x<=1.06);assert.ok(box.max.y<-.55);}
 b.dispose();
 }
});
test('queue patience, delivery and device follow published fields without dangerous spikes',()=>{
 for(const setting of ['grove','workshop']){
 const scene=new T.Scene(),nodes=new Map();const board=buildBoard({T,kit:{scene},stage:{track:(id,n)=>nodes.set(id,n)},plan:{mode:'queue',body:'none',setting,token:'gear'}});
 const slots=[{kind:'goal',duration:2,deadline:10,release:0,patience:10,active:true},{kind:'danger',duration:2,deadline:10,release:0,patience:2,active:true},{kind:'bonus',duration:1,deadline:5,release:0,patience:1,done:true},{kind:'locked',duration:2,deadline:10,release:5,patience:10},{kind:'empty'}];
 const state={slots},before=JSON.stringify(state);board.tick(1,1,state);assert.equal(JSON.stringify(state),before);
 assert.equal(board.roots[0].getObjectByName('queue-status').userData.bars.filter(x=>x.visible).length,5);
 assert.equal(board.roots[1].getObjectByName('queue-status').userData.bars.filter(x=>x.visible).length,1);
 assert.equal(board.roots[2].getObjectByName('completed').visible,true);assert.equal(board.roots[4].getObjectByName('queue-status').visible,false);
 assert.ok(Math.abs(nodes.get('device').userData.opening-.2)<.001);board.dispose();assert.equal(scene.children.length,0);
 }
});

test('spatial targets support three to seven slots with layout-owned transforms',()=>{
 for(const count of [3,4,5,6,7])for(const layout of ['trail','rise','orbit','bench','arc','duet']){
  const scene=new T.Scene(),ids=[];
  const shot={layout,scenery:layout==='duet'?'lagoon':layout==='orbit'?'cosmos':'canopy',slots:Array.from({length:count},()=>[0,-1.64,0])};
  const b=buildBoard({T,kit:{scene},stage:{track:id=>ids.push(id)},plan:{mode:layout==='bench'?'queue':'switch',body:'none',token:'star'},shot});
  assert.equal(b.roots.length,count);
  assert.deepEqual(ids.slice(0,count),Array.from({length:count},(_,i)=>'slot'+i));
  const s={outcome:'playing',slots:Array.from({length:count},(_,i)=>({kind:['goal','danger','locked','switch','bonus','empty','goal'][i],active:i%2===0,duration:2,value:2,patience:3,deadline:5,done:i===4})),event:{id:1,index:count-1,kind:'hit'}};
  const before=JSON.stringify(s);b.tick(1,.15,s);assert.equal(JSON.stringify(s),before);
  for(const r of b.roots){
   assert.deepEqual(r.position.toArray(),[0,0,0]);assert.deepEqual(r.scale.toArray(),[1,1,1]);
   assert.equal(r.userData.landingHeight,.07);assert.ok(Number.isFinite(r.userData.labelHeight));
   const box=new T.Box3().setFromObject(r);assert.ok(box.getSize(new T.Vector3()).x<1.5);assert.ok(Number.isFinite(box.max.y));
  }
  const transforms=b.roots.map(r=>r.position.toArray());b.reflow({...shot,portrait:true});
  assert.deepEqual(b.roots.map(r=>r.position.toArray()),transforms);
  b.dispose();b.dispose();assert.equal(scene.children.length,0);
 }
});
test('spatial semantics show open gates, hazards and completed work with no shared pedestal',()=>{
 for(const mode of ['route','timing','switch','queue']){
  const scene=new T.Scene(),shot={layout:mode==='switch'?'orbit':mode==='queue'?'bench':'rise',scenery:'ridge',slots:Array.from({length:5},()=>[0,-1.64,0])};
  const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode,token:'crystal',body:'none'},shot});
  const slots=['goal','danger','locked','switch','bonus'].map((kind,i)=>({kind,value:2,duration:2,deadline:8,patience:i===1?1:6,active:true,done:mode==='queue'&&i===4}));
  b.tick(0,1,{slots});
  assert.equal(b.roots[1].getObjectByName('danger').visible,mode!=='queue');
  assert.equal(b.roots[2].getObjectByName('gate').visible,true);
  assert.equal(b.roots[3].getObjectByName('switch').visible,true);
  assert.equal(b.roots[4].getObjectByName('completed').visible,mode==='queue');
  for(const r of b.roots)assert.ok(!r.getObjectByName('base-'+mode));
  assert.ok(b.device.userData.opening>0);
  b.tick(1,1,{slots:[]});assert.ok(b.device.userData.opening<.01);
  b.dispose();
 }
});

for(const layout of ['orbit','bench','arc'])test(layout+' links follow real target transforms, rule changes and reflow',()=>{
 const scene=new T.Scene(),shot={layout,scenery:'cosmos',slots:Array.from({length:6},(_,i)=>[Math.sin(i)*2,0,Math.cos(i)*2])};
 const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'switch',body:'none',token:'star'},shot});
 b.roots.forEach((r,i)=>r.position.set(...shot.slots[i]));
 const s={slots:Array.from({length:6},()=>({kind:'goal',active:true})),links:[[0,1],[1,0],[1,3],[0,0],[0,7]]};
 const before=JSON.stringify(s);b.tick(1,.1,s);assert.equal(JSON.stringify(s),before);
 const edges=scene.getObjectByName('rule-links');assert.equal(edges.children.length,2);
 const e=edges.getObjectByName('connection-0/1');
 assert.ok(e.position.clone().sub(b.roots[0].position).length()>0);
 assert.equal(e.getObjectByName('forward').visible,true);assert.equal(e.getObjectByName('backward').visible,true);
 assert.equal(edges.getObjectByName('connection-1/3').getObjectByName('backward').visible,false);
 const pos=e.position.clone();b.roots[0].position.x+=2;b.tick(2,.1,s);assert.ok(e.position.distanceTo(pos)>.99);
 b.tick(3,.1,{...s,links:[[1,3]]});assert.equal(e.visible,false);
 b.dispose();assert.equal(scene.children.length,0);
});

test('spatial destinations, danger and work availability remain distinct across state changes',()=>{
 for(const scenery of ['ridge','canopy','coast','interior']){
  const scene=new T.Scene(),shot={layout:'rise',scenery,slots:Array.from({length:5},()=>[0,-1.64,0])};
  const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'route',token:'crystal'},shot});
  b.tick(0,.1,{slots:['goal','danger','empty','switch','locked'].map(kind=>({kind,active:kind==='goal'}))});
  const finish=b.roots[4].getObjectByName('gate');
  assert.ok(finish.getObjectByName('destination-canopy'));
  assert.ok(finish.getObjectByName('destination-banner'));
  assert.equal(finish.getObjectByName('gate-bars').visible,true);
  assert.equal(finish.getObjectByName('destination-light').visible,false);
  assert.ok(new T.Box3().setFromObject(b.roots[0].getObjectByName('reward')).getSize(new T.Vector3()).y>.75);
  assert.equal(b.roots[1].getObjectByName('danger').visible,true);
  b.tick(1,.1,{slots:Array.from({length:5},()=>({kind:'goal',active:true}))});
  assert.equal(finish.visible,true);assert.equal(finish.getObjectByName('gate-bars').visible,false);
  assert.equal(finish.getObjectByName('destination-light').visible,true);
  b.dispose();
 }
 const scene=new T.Scene(),shot={layout:'bench',scenery:'coast',slots:Array.from({length:5},()=>[0,-1.64,0])};
 const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'queue'},shot});
 const slots=['empty','locked','goal','danger','bonus'].map(kind=>({kind,active:kind==='goal',value:2,duration:2,deadline:5,patience:4,done:kind==='bonus'}));
 b.tick(1,.1,{slots});
 assert.equal(b.roots[0].getObjectByName('vacant-station').visible,true);
 assert.equal(b.roots[0].getObjectByName('station-signal').visible,false);
 assert.equal(b.roots[1].getObjectByName('waiting-guard').visible,true);
 assert.equal(b.roots[2].getObjectByName('waiting-guard').visible,false);
 const ready=b.roots[2].getObjectByName('status-bulb'),urgent=b.roots[3].getObjectByName('status-bulb');
 assert.notEqual(ready.material,urgent.material);
 assert.ok(urgent.scale.x<.061);
 assert.equal(b.roots[4].getObjectByName('completed').visible,true);
 b.dispose();assert.equal(scene.children.length,0);
});

test('mirrored routes place and unlock the destination at the reflected index',()=>{
 for(const count of [5,6,7])for(const mirror of [false,true]){
  const scene=new T.Scene(),shot={layout:'rise',scenery:'ridge',slots:Array.from({length:count},()=>[0,-1.64,0])};
  const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'route',mirror,count},shot});
  const end=mirror?0:count-1,start=mirror?count-1:0;
  const slots=Array.from({length:count},(_,i)=>({kind:i===end?'locked':'empty'}));
  b.tick(0,.1,{slots});
  assert.ok(b.roots[end].getObjectByName('destination-canopy'));
  assert.equal(b.roots[start].getObjectByName('destination-canopy'),undefined);
  assert.equal(b.roots[end].getObjectByName('gate-bars').visible,true);
  slots[end]={kind:'goal',active:true};b.tick(1,.1,{slots});
  assert.equal(b.roots[end].getObjectByName('gate-bars').visible,false);
  assert.equal(b.roots[end].getObjectByName('destination-light').visible,true);
  b.dispose();
 }
});

test('flat targets present their face through full cycles and camera changes',()=>{
 for(const token of ['star','leaf','gear']){
  const scene=new T.Scene(),camera=new T.OrthographicCamera();
  const b=buildBoard({T,kit:{scene,camera},stage:{track(){}},plan:{mode:'timing',token},shot:{layout:'arc',scenery:'ridge',slots:[0,1,2,3,4]}});
  const slots=b.roots.map(()=>({kind:'goal',active:true}));
  for(let t=0;t<24;t+=.33){
   camera.rotation.set(t<12?-.32:-.95,t<12?.14:-.36,0,'YXZ');
   b.tick(t,.033,{slots});
   for(const r of b.roots){
    const gem=r.getObjectByName('reward');
    assert.ok(gem.getWorldDirection(new T.Vector3()).dot(camera.getWorldDirection(new T.Vector3()))<-.97);
    if(token==='star')assert.ok(gem.getObjectByName('star-core').material.emissiveIntensity>.4);
   }
  }
  b.dispose();
 }
});

test('coastal signal boards drive a connected vessel to dock and restore it on retry',()=>{
 for(const layout of ['arc','orbit','bench']){
  const scene=new T.Scene(),shot={layout,scenery:'coast',slots:Array.from({length:7},()=>[0,-1.64,0])};
  const b=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'switch',body:'none'},shot});
  const ship=b.device.getObjectByName('harbor-vessel');assert.ok(ship);
  assert.ok(ship.getObjectByName('ship-hull'));assert.equal(b.device.getObjectByName('petal-hinge'),undefined);
  const before=ship.position.z;
  const state={outcome:'won',slots:Array.from({length:7},()=>({kind:'goal',active:true}))},snapshot=JSON.stringify(state);
  b.tick(1,1,state);assert.equal(JSON.stringify(state),snapshot);assert.ok(ship.position.z>before+.6);assert.equal(ship.userData.docked,true);
  b.tick(2,1,{slots:[]});assert.ok(Math.abs(ship.position.z+.5)<.01);assert.equal(ship.userData.docked,false);
  b.reflow({...shot,portrait:true});assert.equal(b.device.getObjectByName('harbor-vessel'),ship);
  b.dispose();assert.equal(scene.children.length,0);
 }
});

test('the inlaid dial at the hub follows the actual active slots, with gaps',()=>{
 const scene=new T.Scene();
 const shot={layout:'orbit',scenery:'cosmos',slots:Array.from({length:5},(_,i)=>[Math.cos(i*1.25),0,Math.sin(i*1.25)])};
 const board=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'switch',body:'none'},shot});
 const sectors=board.device.getObjectByName('status-inlay').children.filter(m=>m.geometry.type==='RingGeometry');
 for(const active of [[true,false,true,true,false],[false,false,false,false,true]]){
  board.tick(0,.1,{slots:active.map(value=>({kind:'goal',active:value}))});
  assert.deepEqual(sectors.map(m=>m.material.emissiveIntensity>.5),active);
 }
 board.dispose();assert.equal(scene.children.length,0);
});

test('switch lamps keep their housing and reflect only the current linked state',()=>{
 const scene=new T.Scene();
 const shot={layout:'orbit',scenery:'canopy',slots:Array.from({length:5},(_,i)=>[Math.cos(i*1.25),0,Math.sin(i*1.25)])};
 const board=buildBoard({T,kit:{scene},stage:{track(){}},plan:{mode:'switch',token:'flame',body:'none'},shot});
 const bulbs=board.roots.map(root=>root.getObjectByName('signal-lamp'));
 for(const on of [[1,3],[0,1,4],[]]){
  const slots=bulbs.map((_,i)=>({active:on.includes(i),kind:on.includes(i)?'goal':'switch'}));
  board.tick(1,.1,{outcome:'playing',slots});
  bulbs.forEach((b,i)=>{
   assert.equal(board.roots[i].getObjectByName('signal-lamp'),b);
   assert.equal(b.visible,true);
   assert.equal(b.getObjectByName('lamp-rays').visible,on.includes(i));
   assert.equal(b.getObjectByName('lens').material.emissiveIntensity>.5,on.includes(i));
  });
 }
 board.dispose();assert.equal(scene.children.length,0);
});
