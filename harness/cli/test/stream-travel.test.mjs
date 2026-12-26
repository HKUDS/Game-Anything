import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectHost} from '../lib/project/index.mjs';
import {engineInventory} from '../lib/doctor-engines.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';

import crossing from '../lib/project/production/examples/crossing.json' with {type:'json'};
import practice from '../lib/project/production/examples/gameplay.json' with {type:'json'};

const host=projectHost();
const godot=engineInventory({godotOnly:true}).godot?.bin;
const survey={start:'A',points:[[0,1,0],[96,1,0],[0,1,0]],speed:420,leadTicks:6,rise:1,drop:2,mask:1};
const sectors=[...'ABCDE'].map((id,i)=>({id,origin:[24*i,0,0],radius:17,scene:i===2?'crossing.tscn':'deck.tscn'}));
const stream=route=>host.invoke('world','stream',{sectors,preloadDistance:0,hysteresis:1,survey:route});
test('stream survey rejects unusable paths and invalid budgets',()=>{
  for(const [mod,error] of [[{start:'Void'},/Unknown starting/],[{start:'B'},/Start outside/],
    [{leadTicks:9},/leadTicks/],[{speed:0},/speed/],[{points:[[0,1,0],[0,1,0]]},/Repeated route/]]){
    assert.throws(()=>stream({...survey,...mod}),error);
  }
});

test('Godot preview retains a safe source, rejects stale floors and reports a missing crossing',{skip:!godot},t=>{
  const root=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-travel-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  else console.log(root);
  const run=(file,status=0)=>{
    const r=spawnSync(godot,['--headless','--path',root,'--fixed-fps','60','--script',file,'--quit-after','180'],{encoding:'utf8',timeout:30000});
    const log=r.stdout+r.stderr;
    assert.equal(r.status,status,log);
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return log;
  };
  fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
  const deck=path.join(root,'deck.tscn');
  fs.writeFileSync(deck,`[gd_scene format=3]
[sub_resource type="BoxShape3D" id="floor"]
size = Vector3(24,0.4,24)
[node name="Deck" type="StaticBody3D"]
[node name="Collision" type="CollisionShape3D" parent="."]
shape = SubResource("floor")
`);
  writeBundle(path.join(root,'map'),stream(survey));
  assert.match(run(fileURLToPath(new URL('production/preview_route.gd',import.meta.url))),/PREVIEW_OK/);
  const report=(code=0)=>JSON.parse(run('map/survey_stream.gd',code).match(/^STREAM_SURVEY (.+)$/m)[1]);
  const missing=report(4);
  assert.ok(missing.misses>0 && missing.gaps[0].segment===0 && missing.failed[0][0]==='C');
  assert.match(run(fileURLToPath(new URL('production/index_stream.gd',import.meta.url))),/INDEX_OK/);
  assert.match(run(fileURLToPath(new URL('production/repair_stream.gd',import.meta.url))),/REPAIR_OK/);
  const ok=report();
  assert.equal(ok.meters,192);
  assert.deepEqual(ok.gaps,[]);
  assert.ok(ok.spawn_ok && !ok.misses && ok.left>0 && ok.peak<5 && ok.entered>=8);
});

test('P05 traverses a streamed deck and detects sub-tick gaps, thin walls and low clearance',{skip:!godot},t=>{
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-footing-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  fs.writeFileSync(path.join(dir,'project.godot'),'config_version=5\n');
  writeBundle(path.join(dir,'map'),stream(survey));
  const input=JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/gameplay.json',import.meta.url)));
  writeBundle(path.join(dir,'combat'),host.invoke('gameplay','practice',input));
  const invoke=(script,status=0,folder='map',...args)=>{
    const r=spawnSync(godot,['--headless','--path',dir,'--fixed-fps','60','--script',folder+'/'+script+'.gd',
      '--quit-after','2000','--','res://combat/fighter.tscn',...args],{encoding:'utf8',timeout:20000});
    const log=r.stdout+r.stderr;
    assert.equal(r.status,status,log);
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return JSON.parse(log.match(/^STREAM_(?:WALK|SURVEY) (.+)$/m)[1]);
  };
  const walk=(status=0)=>invoke('walk_stream',status);
  const header='[gd_scene format=3]\n';
  const body='[node name="Bridge" type="Node3D"]\n';
  function bridge(boxes){
    return header+boxes.map(([id,,size])=>`[sub_resource type="BoxShape3D" id="${id}"]
size = Vector3(${size})
`).join('')+body+boxes.map(([id,pos])=>`[node name="${id}" type="StaticBody3D" parent="."]
position = Vector3(${pos})
[node name="Hull" type="CollisionShape3D" parent="${id}"]
shape = SubResource("${id}")
`).join('');
  }
  const floor=['Planks',[0,-0.2,0],[24,0.4,24]];
  const setBridge=boxes=>fs.writeFileSync(path.join(dir,'crossing.tscn'),bridge(boxes));
  fs.writeFileSync(path.join(dir,'deck.tscn'),bridge([floor]));
  setBridge([floor]);
  const first=walk();
  assert.equal(first.status,'passed');
  assert.ok(Math.abs(first.distance-192)<0.01 && first.ticks===28 && first.rays>1000 && first.waits===0);
  // World X=45 is between the conventional probe samples at 42 and 49.
  setBridge([['Left',[-7.7,-0.2,0],[8.6,0.4,24]],['Right',[4.7,-0.2,0],[14.6,0.4,24]]]);
  assert.equal(invoke('survey_stream').misses,0);
  const gap=walk(4);
  assert.equal(gap.status,'missing support');
  assert.ok(gap.position[0]<=42.01 && gap.gap[0]>44.59 && gap.gap[0]<45.41);
  for(const obstacle of [['Gate',[-3,1,0],[0.03,2,5]],['Lintel',[-3,1.7,0],[0.05,0.2,5]]]){
    setBridge([floor,obstacle]);
    assert.equal(invoke('survey_stream').misses,0);
    const review = path.join(dir,obstacle[0]);
    const stop=invoke('walk_stream',4,'map',review);
    assert.ok(stop.view.from.length===3);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(review,'walk.json'))),stop);
    assert.match(invoke('walk_stream',4,'map',review).status,/fresh absolute/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(review,'walk.json'))),stop);
    assert.equal(stop.status,'blocked');
    assert.ok(stop.blocker.endsWith('/C/'+obstacle[0]) && stop.position[0]<45,JSON.stringify(stop));
  }
  setBridge([floor,['Lintel',[-3,2.1,0],[0.05,0.2,5]]]);
  assert.equal(walk().status,'passed');
  // Keep the ray on floor layer 1. The controller also collides with
  // obstructions on layer 2, including a roof over the starting point.
  const fighter=path.join(dir,'combat/fighter.tscn');
  fs.writeFileSync(fighter,fs.readFileSync(fighter,'utf8').replace('script = ExtResource','collision_mask = 3\nscript = ExtResource'));
  fs.writeFileSync(path.join(dir,'deck.tscn'),bridge([floor,['Awning',[0,1.7,0],[2,0.2,5]]])
    .replace('position = Vector3(0,1.7,0)','collision_layer = 2\nposition = Vector3(0,1.7,0)'));
  assert.equal(walk(4).status,'spawn obstructed');

  // Five independent decks, two 4 m climbs. Match the sloped top edges
  // to the adjacent floors, allowing the physical capsule to settle.
  const heights=[0,2,4,2,0];
  const ramps=sectors.map((s,i)=>{
    const angle=[0,Math.atan(4/24),0,-Math.atan(4/24),0][i];
    const scene=s.id+'.tscn';
    fs.writeFileSync(path.join(dir,scene),header+`[sub_resource type="BoxShape3D" id="Slope"]
size = Vector3(${24/Math.cos(angle)},0.4,24)
[node name="Bridge" type="StaticBody3D"]
[node name="Surface" type="CollisionShape3D" parent="."]
position = Vector3(${0.2*Math.sin(angle)},${-0.2*Math.cos(angle)},0)
rotation = Vector3(0,0,${angle})
shape = SubResource("Slope")
`);
    return {...s,origin:[24*i,heights[i],0],scene};
  });
  const points=[[0,1,0],[12,1,0],[36,5,0],[60,5,0],[84,1,0],[96,1,0]];
  writeBundle(path.join(dir,'ramps'),host.invoke('world','stream',{sectors:ramps,preloadDistance:0,hysteresis:1,
    survey:{...survey,points:points.concat(points.slice(0,-1).reverse()),speed:10}}));
  const rampsRun=invoke('walk_stream',0,'ramps');
  assert.equal(rampsRun.segment,9);
  assert.ok(rampsRun.distance>193 && rampsRun.distance<194 && rampsRun.waits===0);
  const probe=spawnSync(godot,['--headless','--path',dir,'--script',
    fileURLToPath(new URL('production/support_plane.gd',import.meta.url)),'--quit-after','60'],
    {encoding:'utf8',timeout:15000});
  assert.equal(probe.status,0,probe.stdout+probe.stderr);
  assert.doesNotMatch(probe.stderr,/ERROR:|leaked/);
  assert.match(probe.stdout,/GROUND_PLANE/);
});

test('crossings need a unique takeoff, a reachable sector reference and a distinct goal',()=>{
  for(const [change,error] of [[{segment:3},/crossing segment/],[{segment:10},/Missing landing/],
    [{landing:'West'},/Landing outside/],[{landing:'Void'},/Unknown landing/],
    [{tolerance:4},/covers takeoff/],[{kind:'fly'},/kind/]]){
    const input=structuredClone(crossing.stream);
    Object.assign(input.survey.actions[0],change);
    assert.throws(()=>host.invoke('world','stream',input),error);
  }
});

test('P05 jumps and vaults across cold P06 sectors and stops on first incorrect contact',{skip:!godot},t=>{
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-crossing-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  for(const key of ['west','east','stream'])writeBundle(path.join(dir,key),host.invoke('world',key==='stream'?key:'layout',crossing[key]));
  writeBundle(path.join(dir,'combat'),host.invoke('gameplay','practice',practice));
  const write=(name,value)=>fs.writeFileSync(path.join(dir,name),value);
  const route=data=>write('stream/route.json',JSON.stringify({...crossing.stream.survey,...data}));
  function run(status='passed',hz=60){
    write('project.godot','config_version=5\n[physics]\ncommon/physics_ticks_per_second='+hz+'\n');
    const r=spawnSync(godot,['--headless','--path',dir,'--fixed-fps',String(hz),'--script','stream/walk_stream.gd',
      '--quit-after','800','--','res://combat/fighter.tscn'],{encoding:'utf8',timeout:15000,env:{...process.env,HOME:dir}});
    assert.equal(r.status,status==='passed'?0:4,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/SCRIPT ERROR/);
    const result=JSON.parse(r.stdout.split('STREAM_WALK ')[1].split('\n')[0]);
    assert.equal(result.status,status,JSON.stringify(result));
    return result;
  }
  for(const hz of [30,60,120]){
    const result=run('passed',hz);
    assert.equal(result.physics_hz,hz);
    assert.equal(result.peak,2);
    assert.deepEqual(result.actions.map(a=>[a.actual,a.landed]),crossing.stream.survey.actions.map(a=>[a.kind,a.landing]));
    for(const row of result.actions)assert.ok(row.status==='passed' && row.ticks>hz*0.6 && row.peak_m>1 && row.error_m<0.14);
  }
  const {actions,points}=crossing.stream.survey;
  route({actions:[]});
  run('missing support');
  route({actions:[...actions,actions[0]]});
  run('invalid crossing segment');
  route({actions:[{...actions[0],kind:'vault'}]});
  assert.equal(run('unexpected action').actions[0].actual,'jump');
  route({points:points.map((p,i)=>i===2?[5.8,0.3,0]:p)});
  assert.ok(run('missed landing').actions[0].error_m>0.5);
  route({});
  const deck=fs.readFileSync(path.join(dir,'east/district.tscn'),'utf8');
  write('east/district.tscn',deck.replace('-1.05,0.64','-1.05,1.2'));
  assert.match(run('unexpected action').blocker,/East\/Hurdle_1$/);
  write('east/district.tscn',deck.replace('0,-0.1,0','0,-4,0'));
  run('missing landing');
  fs.renameSync(path.join(dir,'east/district.tscn'),path.join(dir,'east/offline.tscn'));
  assert.equal(run('unavailable crossing sector').failed[0][0],'East');
  write('east/district.tscn',deck);
  const roof={id:'Arch',origin:[3,2.65,0],radius:1.25,scene:'arch.tscn'};
  write('arch.tscn','[gd_scene format=3]\n[sub_resource type="BoxShape3D" id="Roof"]\nsize = Vector3(1,0.1,2)\n'+
    '[node name="Arch" type="Node3D"]\n[node name="Lintel" type="StaticBody3D" parent="."]\n'+
    '[node name="Hull" type="CollisionShape3D" parent="Lintel"]\nshape = SubResource("Roof")\n');
  const catalog=()=>write('stream/sectors.json',JSON.stringify({preloadDistance:0,hysteresis:0.25,sectors:[...crossing.stream.sectors,roof]}));
  catalog();
  const hit=run('ceiling');
  assert.match(hit.blocker,/Arch\/Lintel$/);
  assert.ok(hit.normal[1]<-0.5 && hit.actions[0].waits>=1 && hit.actions[0].ticks>0);
  roof.origin[1]=3.3;
  catalog();
  const baseline=run();
  assert.equal(baseline.peak,3);
  // Exercise the bounded bucket query on the same route with remote tiles.
  const remote=Array.from({length:4093},(_,i)=>({id:'Remote'+i,scene:'west/district.tscn',
    radius:4,origin:[(i%64-32)*10,0,30+Math.floor(i/64)*10]}));
  const large=host.invoke('world','stream',{...crossing.stream,sectors:[...crossing.stream.sectors,roof,...remote]});
  writeBundle(path.join(dir,'large'),large);  fs.copyFileSync(path.join(dir,'large/sectors.json'),path.join(dir,'stream/sectors.json'));
  assert.deepEqual(run(),baseline);
});
