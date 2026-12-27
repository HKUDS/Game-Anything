import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync as spawn} from 'node:child_process';
import {metalLauncher} from '../lib/project/production/offscreen.mjs';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';
import {engineInventory} from '../lib/doctor-engines.mjs';

const host = projectHost();
const sample = name => JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
const coast = input => host.invoke('world','coast',input);
const godot = engineInventory({godotOnly:true}).godot?.bin;
let embedded;
function spawnSync(bin,args,options){
  if(process.platform!=='darwin' || bin!==godot || args.includes('--headless'))return spawn(bin,args,options);
  embedded ??= metalLauncher();
  return spawn(embedded.bin,[...embedded.flags,...args],{...options,env:embedded.env});
}

test('coast rejects unanchored landmarks, shortcut across inlet and name conflicts',()=>{
  const route = sample('corridor');
  route.zones[1].from -= 2;
  assert.throws(()=>host.invoke('world','corridor',route),/Overlapping biomes/);
  const recipe = sample('coast');
  assert.equal(coast(recipe).buildDigest,coast(sample('coast')).buildDigest);
  assert.throws(()=>coast({...recipe,boats:[[0,-39,0]]}),/Boat on land/);
  assert.throws(()=>coast({...recipe,road:[[6,34],[20,-39]]}),/crosses water/);
  assert.throws(()=>coast({...recipe,piers:[{id:'dock',at:[85,0],length:10}]}),/Unanchored/);
  assert.throws(()=>coast({...recipe,houses:recipe.houses.concat(recipe.houses[0])}),/Duplicate/);
  assert.throws(()=>host.invoke('world','cluster',{scenes:[{id:'A',scene:'a.tscn',props:['A','A']}],cellSize:24}),/Duplicate/);
});

test('coast in two Godot projects, walking, dock collisions, scenery and static bake guards',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'coast-review-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  for (const integrated of [true,false]) {
    const recipe = sample('coast');
    const root = path.join(base,integrated?'port':'alternate');
    if(!integrated) {
      recipe.daylight = sample('archipelago').daylight;
      recipe.seed++;
      recipe.houses.splice(3,4);
      recipe.trees = 50;
      recipe.road[4][0] += 0.8;
    }
    writeBundle(root,coast(recipe));
    fs.writeFileSync(path.join(root,'project.godot'),`config_version=5
[application]
config/name="Tide Glass"
run/main_scene="res://coast.tscn"
[rendering]
anti_aliasing/quality/msaa_3d=2
renderer/rendering_method="mobile"
`);
    if(integrated) {
      writeBundle(path.join(root,'combat'),host.invoke('gameplay','practice',sample('gameplay')));
      const starter = new URL('../../../modes/guided/starters/3d/game/',import.meta.url);
      fs.copyFileSync(new URL('vendor/kaykit/Traveler.glb',starter),path.join(root,'traveler.glb'));
      fs.copyFileSync(new URL('THIRD-PARTY-NOTICES.md',starter),path.join(root,'THIRD-PARTY-NOTICES.md'));
    }
    function run(status,...args) {
      const r = spawnSync(godot,['--headless','--path',root,...args],{encoding:'utf8',timeout:45000});
      const log = r.stdout+r.stderr;
      assert.equal(r.status,status,log.slice(0,1200));
      assert.doesNotMatch(log,/ERROR:|instances were leaked/);
      return log;
    }
    run(0,'--import');
    const probe = path.join(base,'probe.gd');
    fs.copyFileSync(new URL('production/coast_probe.gd',import.meta.url),probe);
    const before = fs.readFileSync(path.join(root,'coast.tscn'));
    assert.match(run(0,'--script','bake_coast.gd','--quit-after','30'),/COAST_BAKED/);
    assert.match(run(4,'--script','bake_coast.gd'),/fresh destination/);
    assert.deepEqual(fs.readFileSync(path.join(root,'coast.tscn')),before);
    for (const file of ['coast.tscn','baked_coast/district.scn']) {
      const log = run(0,'--fixed-fps','60','--script',probe,'--quit-after','4000','--','res://'+file);
      console.log(log);
      assert.match(log,/ARRIVED .*\nDOCK FishWharf\nDOCK NorthWharf\nCOAST_OK/);
    }
    assert.match(run(0,'--script','bake_coast.gd','--','--stream','16','28'),/COAST_BANDS 8/);
    const streamed = run(0,'--fixed-fps','60','--script',probe,'--quit-after','4000','--','res://streamed_coast/district.scn');
    assert.match(streamed,/OBSERVER_OK\nCOAST_OK/);
    assert.match(run(0,'--script','bake_coast.gd','--','--grid','16','28'),/COAST_GRID/);
    const grid = run(0,'--fixed-fps','60','--script',probe,'--quit-after','4000','--','res://grid_coast/district.scn');
    assert.match(grid,/OBSERVER_OK\nCOAST_OK/);
    if (!integrated) {
      writeBundle(path.join(root,'unsafe'),host.invoke('world','cluster',{cellSize:10,
        scenes:[{id:'bad',scene:'coast.tscn',props:['Terrain']}]}));
      assert.match(run(5,'--script','unsafe/cluster.gd'),/expected a static/);
      assert.match(run(4,'--script','unsafe/cluster.gd'),/fresh destination/);
      assert.ok(!fs.existsSync(path.join(root,'unsafe/baked/mapping.json')));
    }
  }
});

test('walk both ways through streamed biomes and recover a missing collision band',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'corridor-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const root = path.join(base,'highlands');
  writeBundle(root,host.invoke('world','corridor',sample('corridor')));
  fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n[application]\nrun/main_scene="res://coast.tscn"\n');
  writeBundle(path.join(root,'combat'),host.invoke('gameplay','practice',sample('gameplay')));
  function run(status,...args){
    const r = spawnSync(godot,['--headless','--path',root,...args],{encoding:'utf8',timeout:90000});
    const log = r.stdout+r.stderr;
    assert.equal(r.status,status,log.slice(0,1500));
    assert.doesNotMatch(log,/ERROR:|instances were leaked|inconsistent/);
    return log;
  }
  run(0,'--import');
  assert.match(run(4,'--script','bake_coast.gd','--','--stream','0','52'),/expected --stream/);
  assert.match(run(0,'--script','bake_coast.gd','--','--stream','24','52'),/COAST_BANDS 14 trees 565/);
  const probe = path.join(base,'corridor.gd');
  fs.copyFileSync(new URL('production/corridor.gd',import.meta.url),probe);
  const file = path.join(root,'streamed_coast/Band_009.scn');
  for(const fault of ['healthy','missing','swapped']){
    const missing = fault!=='healthy';
    if(missing) fs.renameSync(file,file+'.disabled');
    if(fault==='swapped') fs.copyFileSync(file.replace('009','008'),file);
    const log = run(0,'--fixed-fps','60','--script',probe,'--quit-after','13500','--',missing?'missing':'normal');
    assert.ok(fs.existsSync(file));
    assert.equal(log.includes('MISSING_STOP'),missing);
    const report = JSON.parse(log.match(/^ROUNDTRIP (.+)$/m)?.[1]||'null');
    assert.ok(report && report.airborne===0 && report.meters>535 && report.crossings===20,log.slice(-1000));
    if (!missing) assert.equal(report.waiting_after_start,0);
    console.log('corridor',fault,report.ticks,report.meters,report.peak);
  }
});

test('landform sections follow bends once, reject a water crossing and preserve cut and fill',()=>{
  const source={...sample('landscape'),relief:[],landforms:sample('landforms')};
  const generate=landforms=>host.invoke('world','landscape',{...source,landforms});
  const ridge=source.landforms[0];
  assert.throws(()=>generate([{...ridge,path:[[-53,12],[-53,12]]}]),/Duplicate landform point/);
  assert.throws(()=>generate([{...ridge,path:[[13,-37],[8,45]]}]),/crosses water/);
  assert.throws(()=>generate([{...ridge,section:[[0,4],[5,6]]}]),/end at lift 0/);
  assert.throws(()=>generate([{...ridge,section:[[0,4],[7,6],[6,0]]}]),/Increase section/);
  assert.throws(()=>generate([{...ridge,id:source.clearings[0].id}]),/Duplicate/);
  const read=(b,n)=>JSON.parse(b.files.find(f=>f.name===n).content);
  const forward=generate([ridge]);
  const back=generate([{...ridge,path:[...ridge.path,...ridge.path.slice(0,-1).reverse()]}]);
  assert.deepEqual(read(forward,'coast.json').heights,read(back,'coast.json').heights);
  const ravine={id:'Cut',path:[[-29,40],[-23,57],[-33,78]],section:[[0,-15],[5,-14],[11,7],[18,8],[28,0]]};
  const mixed=generate([ridge,ravine]);
  const report=read(mixed,'grading.json');
  assert.equal(report.landforms.length,2);
  for(const key of ['maxCut','maxFill']){
    const gated=limit=>host.invoke('world','landscape',{...source,landforms:[ridge,ravine],grading:{...source.grading,[key]:limit}});
    assert.throws(()=>gated(report[key]-0.01),new RegExp('exceeds grading.'+key+' near'));
    assert.doesNotThrow(()=>gated(report[key]));
  }
  assert.ok(report.landforms[1].stations.some(s=>s.gradedY>s.rawY+1));
  assert.ok(report.landforms[0].stations.some(s=>s.rawY>s.gradedY+1));
  const forest=host.invoke('world','woodland',{landscape:{...source,landforms:[ridge,ravine]},...sample('stands')});
  assert.deepEqual(read(forest,'coast.json').heights,read(mixed,'coast.json').heights);
});

test('capsule crosses a graded mountain spine in both directions',{skip:!godot},t=>{
  const base=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-spine-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'ridge');
  const input={...sample('landscape'),relief:[],spawn:[-24,88],trees:545,landforms:sample('landforms'),headlands:sample('headlands')};
  const bundle=host.invoke('world','landscape',input);
  assert.deepEqual(bundle.warnings,[]);
  writeBundle(root,bundle);
  fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
  function run(script,...args){
    const r=spawnSync(godot,['--headless','--path',root,'--fixed-fps','60','--script',script,'--quit-after','10000','--',...args],{encoding:'utf8',timeout:90000});
    const log=r.stdout+r.stderr;
    assert.equal(r.status,0,log.slice(-1000));
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return log;
  }
  assert.match(run('bake_coast.gd','--grid-batch','16','28'),/COAST_GRID/);
  assert.match(run(fileURLToPath(new URL('production/terrain_overlay.gd',import.meta.url))),/OVERLAY_OK/);
  function lod(code,...flags){
    const r=spawnSync(godot,['--headless','--path',root,'--script','survey_lod.gd','--quit-after','120','--','batched_coast',...flags],{encoding:'utf8',timeout:30000});
    const output=r.stdout+r.stderr;
    assert.equal(r.status,code,output.slice(-1024));
    assert.doesNotMatch(output,/ERROR:|leaked/);
    return JSON.parse(output.match(/^LOD_SURVEY (.+)$/m)[1]);
  }
  const audit=lod(0,'--max-far-triangles','73000');
  assert.ok(audit.passed && audit.near===84188 && audit.far<73000);
  assert.equal(audit.near-audit.far,2*audit.centres);
  assert.ok(audit.crossings>audit.centres && audit.max_error_m>0.03 && audit.max_error_m<=0.06);
  assert.deepEqual(lod(5,'--max-error-mm','30','--max-far-triangles',String(audit.far-1)).violations,
    ['vertical_error','far_triangles']);
  assert.match(lod(4,'--max-error-mm','61').failure,/0..60/);
  const sector=path.join(root,'batched_coast',audit.worst.tile+'.scn');
  fs.renameSync(sector,sector+'.held');
  try{
    assert.equal(lod(4).tile,audit.worst.tile);
  }finally{
    fs.renameSync(sector+'.held',sector);
  }
  const log=run('survey_road.gd','batched_coast','12','0.5','0','--round-trip');
  const r=JSON.parse(log.match(/^ROAD_SURVEY (.+)$/m)[1]);
  assert.deepEqual(r.legs.map(v=>v.endpoint),[0,input.road.length-1,0]);
  assert.ok(r.legs.slice(1).every(leg=>leg.meters>360 && leg.ticks>0 && leg.closest_m<=3.1));
  assert.ok(r.passed && r.meters>930 && r.crossings>=60);
  assert.equal(r.unready+r.airborne+r.waiting,0);
});

test('landscape grades a mountain detour and recovers a stale corner tile',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'landscape-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const recipe = sample('landscape');
  const generate = input => host.invoke('world','landscape',input);
  assert.throws(()=>generate({...recipe,grading:{slope:56,shoulder:8}}),/slope/);
  assert.throws(()=>generate({...recipe,relief:[...recipe.relief,recipe.relief[0]]}),/Duplicate/);
  assert.throws(()=>generate({...recipe,west:[[-72,-51],[245,31]]}),/Intersecting shorelines/);
  assert.throws(()=>generate({...recipe,alpine:{treeline:52,snowline:30}}),/Treeline/);
  const current = path.join(base,'mountain');
  const prior = path.join(base,'prior');
  const bundle = generate(recipe);
  assert.deepEqual(bundle.warnings,[]);
  assert.equal(bundle.buildDigest,generate(sample('landscape')).buildDigest);
  writeBundle(current,bundle);
  const elevation = JSON.parse(fs.readFileSync(path.join(current,'coast.json')));
  assert.ok(elevation.maxCut>0 && elevation.maxFill>0 && elevation.heights.length===318);
  const {attempts,segments} = JSON.parse(fs.readFileSync(path.join(current,'grading.json')));
  assert.ok(attempts[0].peakDegrees>recipe.grading.slope && attempts.at(-1).peakDegrees<=recipe.grading.slope);
  assert.ok(segments.some(s=>s.rawPeakGrade>45));
  recipe.relief.push({id:'OldMine',at:[-36,90],radii:[12,10],lift:-6});
  writeBundle(prior,generate(recipe));
  function run(root,...args){
    const r = spawnSync(godot,['--headless','--path',root,...args],{encoding:'utf8',timeout:90000});
    const log = r.stdout+r.stderr;
    assert.equal(r.status,0,log.slice(-800));
    assert.doesNotMatch(log,/ERROR:|instances were leaked|inconsistent/);
    return log;
  }
  for(const root of [current,prior]){
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n[application]\nrun/main_scene="res://coast.tscn"\n');
    assert.match(run(root,'--script','bake_coast.gd','--quit-after','60','--','--grid','16','28'),/COAST_GRID 118/);
  }
  assert.match(run(current,'--script','bake_coast.gd','--quit-after','60'),/COAST_BAKED/);
  const inspect = path.join(base,'inspect_grid.gd');
  fs.copyFileSync(new URL('production/inspect_grid.gd',import.meta.url),inspect);
  const verified = run(current,'--script',inspect,'--quit-after','120');
  assert.match(verified,/LOD_CHECK/);
  const gridAudit=run(current,'--script','survey_lod.gd','--','grid_coast');
  const stats=JSON.parse(gridAudit.match(/^LOD_SURVEY (.+)$/m)[1]);
  assert.ok(stats.passed && stats.max_error_m<=0.06 && stats.centres>0 && stats.crossings>0);
  assert.match(verified,/PHYSICS_GRADE .* rays 874/);
  assert.match(verified,/VERIFIED_GRID 81018/);
  const probe = path.join(base,'walk.gd');
  fs.copyFileSync(new URL('production/corridor.gd',import.meta.url),probe);
  const tile = 'grid_coast/Tile_-3_10.scn';
  const file = path.join(current,tile);
  const saved = fs.readFileSync(file);
  fs.renameSync(file,file+'.disabled');
  fs.copyFileSync(path.join(prior,tile),file);
  const rapid=['--fixed-fps','30','--script','survey_road.gd','--quit-after','3000','--','grid_coast','60','0.5','0'];
  const bad=spawnSync(godot,['--headless','--path',current,...rapid],{encoding:'utf8',timeout:20000});
  assert.equal(bad.status,4,bad.stdout+bad.stderr);
  assert.doesNotMatch(bad.stderr,/ERROR:|instances were leaked/);
  const blocked=JSON.parse(bad.stdout.match(/^ROAD_SURVEY (.+)$/m)?.[1]||'null');
  assert.deepEqual(blocked.unavailable,['Tile_-3_10']);
  assert.equal(blocked.unready,0);
  const log = run(current,'--fixed-fps','60','--script',probe,'--quit-after','21500','--','grid','missing');
  assert.match(log,/MISSING_STOP/);
  assert.deepEqual(fs.readFileSync(file),saved);
  const report = JSON.parse(log.match(/^ROUNDTRIP (.+)$/m)?.[1]||'null');
  assert.ok(report && report.airborne===0 && report.meters>750 && report.crossings>50,log.slice(-800));
  const fast=JSON.parse(run(current,...rapid).match(/^ROAD_SURVEY (.+)$/m)?.[1]||'null');
  assert.ok(fast.passed && fast.main_thread && fast.controller==='capsule');
  assert.ok(fast.meters>750 && fast.meters<770 && fast.crossings>=50 && fast.ticks<900);
  assert.equal(fast.airborne+fast.unready+fast.waiting,0);
  assert.ok(fast.primed_extra>0 && fast.primed_extra<=2 && fast.startup_us>=fast.route_start_us);
  assert.ok(fast.frame_p95_us>0 && fast.frames>=370 && fast.resident_peak<30);
  console.log('terrain recovered',report.meters,report.crossings,report.waiting_after_start);
});

test('woodland masks preserve independent stands and explicit trees',()=>{
  const input = {landscape:sample('landscape'),...sample('stands')};
  const generate = recipe=>host.invoke('world','woodland',recipe);
  const read = bundle=>JSON.parse(bundle.files.find(f=>f.name==='forest.json').content);
  const base = generate(input);
  assert.deepEqual(base.warnings,[]);
  assert.equal(generate(input).buildDigest,base.buildDigest);
  const report = read(base);
  assert.equal(report.trees.length,510);
  assert.deepEqual(report.canopy,{branches:7,droop:0.35,irregularity:0.7});
  const lite=generate({...input,canopy:{...report.canopy,branches:0}});
  assert.deepEqual(read(lite).trees,report.trees);
  assert.notEqual(lite.buildDigest,base.buildDigest);
  const config=bundle=>JSON.parse(bundle.files.find(f=>f.name==='coast.json').content);
  assert.deepEqual(config(lite).canopy,read(lite).canopy);
  assert.deepEqual(config(base).canopy,report.canopy);
  assert.equal(config(base).treeProxy,'fitted');
  assert.equal(config(base).treeTransition,5);
  assert.equal(config(generate({...input,treeTransition:0})).treeTransition,0);
  for(const treeTransition of [-1,33])assert.throws(()=>generate({...input,treeTransition}),/treeTransition/);
  const simple=generate({...input,treeProxy:'simple'});
  assert.deepEqual(read(simple),report);
  assert.equal(config(simple).treeProxy,'simple');
  assert.throws(()=>generate({...input,treeProxy:'reduced'}),/treeProxy/);
  assert.throws(()=>generate({...input,morphRoadDistance:8}),/requires treeProxy morph/);
  assert.throws(()=>generate({...input,treeProxy:'morph',morphRoadDistance:-1}),/morphRoadDistance/);
  assert.throws(()=>generate({...input,proxyBudget:-1}),/proxyBudget/);
  for(const bad of [{branches:11},{branches:3.5},{droop:1.1},{irregularity:-0.2}]){
    assert.throws(()=>generate({...input,canopy:{...report.canopy,...bad}}),/branches|droop|irregularity/);
  }
  assert.equal(new Set(report.trees.map(t=>t.key)).size,510);
  for(const [i,t] of report.trees.entries()){
    if(t.pinned) continue;
    const area = input.stands.find(s=>s.id===t.stand);
    assert.ok(t.slope<=area.slope && t.y>=area.elevations[0] && t.y<=area.elevations[1]);
    for(const c of input.landscape.clearings) assert.ok(Math.hypot(t.at[0]-c.at[0],t.at[1]-c.at[1])>=c.radius);
    for(const u of report.trees.slice(0,i)) assert.ok(Math.hypot(t.at[0]-u.at[0],t.at[1]-u.at[1])>=Math.max(t.spacing,u.spacing));
  }
  const edit = structuredClone(input);
  edit.stands[0].perHectare = 0;
  const stable = data=>data.trees.filter(t=>t.pinned||t.stand==='Cape');
  assert.deepEqual(stable(read(generate(edit))),stable(report));
  const blocked = structuredClone(input);
  blocked.stands[1].elevations = [90,120];
  const barren = generate(blocked);
  assert.match(barren.warnings.join(' '),/Ridge placed 0/);
  assert.ok(read(barren).stands[1].rejected.elevation>0);
  const invalid = structuredClone(input);
  invalid.stands[0].polygon = [[0,0],[2,2],[0,2],[2,0]];
  assert.throws(()=>generate(invalid),/Crossing polygon/);
  assert.throws(()=>generate({...input,pinned:[{...input.pinned[0],at:input.landscape.spawn}]}),/conflicts with road/);
  assert.throws(()=>generate({...input,landscape:{...input.landscape,trees:200}}),/above budget/);
});

test('Godot reloads forest stems on the grade and keeps the pinned oak outside paging',{skip:!godot},t=>{
  const dir = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-forest-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root = path.join(dir,'valley');
  writeBundle(root,host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands')}));
  fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
  function run(...args){
    const r = spawnSync(godot,['--headless','--path',root,...args],{encoding:'utf8',timeout:60000});
    const log = r.stdout+r.stderr;
    assert.equal(r.status,0,log.slice(-1200));
    assert.doesNotMatch(log,/ERROR:|instances were leaked/);
    return log;
  }
  assert.match(run('--script','bake_coast.gd','--quit-after','60','--','--grid','16','28'),/COAST_GRID 118 trees 509/);
  const verge=fileURLToPath(new URL('production/verge.gd',import.meta.url));
  assert.match(run('--script',verge,'--quit-after','60'),/VERGE_OK/);
  const payload=fileURLToPath(new URL('production/tile_payload.gd',import.meta.url));
  assert.match(run('--script',payload,'--quit-after','60'),/TILE_PAYLOAD_OK/);
  const split=fileURLToPath(new URL('production/split_view.gd',import.meta.url));
  assert.match(run('--script',split,'--quit-after','60'),/SPLIT_OK/);
  const output=path.join(dir,'headless');
  const blocked=spawnSync(godot,['--headless','--path',root,'--script','survey_pair.gd','--quit-after','30',
    '--','grid_coast','18','1','--views','2',output],{encoding:'utf8',timeout:15000});
  assert.equal(blocked.status,4,blocked.stdout+blocked.stderr);
  assert.match(blocked.stdout,/graphical RenderingDevice/);
  assert.ok(!fs.existsSync(output));
  const pair=JSON.parse(run('--fixed-fps','60','--script','survey_pair.gd','--quit-after','3000',
    '--','grid_coast','16').match(/^PAIR_SURVEY (.+)$/m)[1]);
  assert.ok(pair.passed && pair.released && pair.shared_ticks>0 && pair.main_thread);
  assert.ok(pair.mesh_preparation.loader.count>0 && !pair.mesh_preparation.worker);
  assert.equal(pair.rays,pair.ticks*2);
  assert.equal(pair.entries-pair.exits,pair.final_count);
  assert.ok(pair.peak<60 && pair.peak>pair.final_count && pair.meters.every(n=>n>400 && n<425));
  assert.deepEqual(pair.waits,[0,0]);
  assert.match(run('--script','bake_coast.gd','--quit-after','60','--','--grid-batch','8','8'),/COAST_GRID/);
  const seam=fileURLToPath(new URL('production/terrain_seam.gd',import.meta.url));
  assert.match(run('--script',seam,'--quit-after','60','--','batched_coast'),/SEAM_OK/);
  const stress=lead=>JSON.parse(run('--fixed-fps','10','--script','survey_pair.gd','--quit-after','1500',
    '--','batched_coast','18',String(lead)).match(/^PAIR_SURVEY (.+)$/m)[1]);
  const cold=stress(0), predicted=stress(1);
  for(const trial of [cold,predicted]){
    assert.ok(trial.passed && trial.released && trial.shared_ticks>0 && trial.peak<40);
    assert.equal(trial.rays,trial.ticks*2);
    assert.ok(trial.meters.every(n=>n>400 && n<425));
  }
  assert.ok(predicted.waits.every((count,i)=>count<cold.waits[i]),JSON.stringify({cold,predicted}));
  const metrics=JSON.parse(fs.readFileSync(path.join(root,'grid_coast/sectors.json'))).canopy;
  assert.equal(metrics.fitted,509);
  assert.ok(metrics.proxyTriangles<=509*50);
  assert.ok(metrics.nearTriangles>metrics.proxyTriangles && metrics.peakTriangles>1);
  const review=spawnSync(godot,['--headless','--path',root,'--script','review_canopy.gd','--',path.join(dir,'review')],{encoding:'utf8',timeout:15000});
  assert.equal(review.status,4);
  assert.match(review.stdout,/graphical run/);
  assert.doesNotMatch(review.stderr,/ERROR:|leaked/);
  assert.ok(!fs.existsSync(path.join(dir,'review')));
  const verify = new URL('production/inspect_woodland.gd',import.meta.url);
  assert.match(run('--script',fileURLToPath(verify),'--quit-after','120'),/MEADOW_OK \d+\nFOREST_OK 509 Grove_Pinned_OldOak/);
  const transition=fileURLToPath(new URL('production/tree_transition.gd',import.meta.url));
  assert.match(run('--script',transition,'--quit-after','60','--','grid_coast'),/TREE_TRANSITION_OK grid_coast/);
  for(const budget of [metrics.peakTriangles-1,metrics.peakTriangles]){
    const fresh=path.join(dir,'budget-'+budget);
    writeBundle(fresh,host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands'),treeBudget:budget}));
    fs.writeFileSync(path.join(fresh,'project.godot'),'config_version=5\n');
    const r=spawnSync(godot,['--headless','--path',fresh,'--script','bake_coast.gd','--quit-after','60',
      '--','--grid-batch','16','28'],{encoding:'utf8',timeout:60000});
    const ok=budget===metrics.peakTriangles;
    assert.equal(r.status,ok?0:8,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    const out=path.join(fresh,'batched_coast');
    if(!ok){
      assert.ok(r.stdout.includes('TREE_BUDGET_EXCEEDED '+metrics.peakSector+' '+metrics.peakTriangles+' > '+budget));
      assert.deepEqual(fs.readdirSync(out),[]);
    }else{
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'sectors.json'))).canopy,{...metrics,treeBudget:budget});
      assert.ok(fs.existsSync(path.join(out,'district.scn')));
      const test=spawnSync(godot,['--headless','--path',fresh,'--script',transition,'--quit-after','60','--','batched_coast'],{encoding:'utf8',timeout:15000});
      assert.equal(test.status,0,test.stderr);
      assert.doesNotMatch(test.stderr,/ERROR:|leaked/);
      assert.match(test.stdout,/TREE_TRANSITION_OK batched_coast/);
    }
  }
});

test('road canopy enforces aggregate proxy limits and preserves both LOD endpoints',{skip:!godot},t=>{
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-stems-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  const verify=fileURLToPath(new URL('production/morph_trees.gd',import.meta.url));
  let total;
  for(const mode of ['measure','reject','exact']){
    const root=path.join(dir,mode);
    const proxyBudget=mode==='measure'?0:mode==='reject'?total-1:total;
    const bundle=host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands'),
      treeProxy:'morph',morphRoadDistance:10,proxyBudget});
    writeBundle(root,bundle);
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
    const run=(script,code,...args)=>{
      const r=spawnSync(godot,['--headless','--path',root,'--script',script,'--quit-after','90','--',...args],
        {encoding:'utf8',timeout:60000});
      assert.equal(r.status,code,r.stdout+r.stderr);
      assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
      return r.stdout;
    };
    const log=run('bake_coast.gd',mode==='reject'?8:0,'--grid-batch','8','8');
    const out=path.join(root,'batched_coast');
    if(mode==='reject'){
      assert.ok(log.includes('PROXY_BUDGET_EXCEEDED '+total+' > '+proxyBudget));
      assert.deepEqual(fs.readdirSync(out),[]);
      continue;
    }
    const m=JSON.parse(fs.readFileSync(path.join(out,'sectors.json'))).canopy;
    assert.equal(m.fitted+m.morphed,509);
    assert.ok(m.proxyTriangles<m.nearTriangles);
    if(mode==='measure')total=m.proxyTriangles;
    else {
      assert.equal(m.proxyBudget,total);
      assert.equal(m.proxyTriangles,total);
      assert.match(run(verify,0),/MORPH_OK/);
    }
  }
});

if(process.env.GA_CANOPY_REVIEW==='1')test('woodland proxy review holds the near views fixed and detects changed references',t=>{
  assert.ok(godot,'A graphical Godot installation is required');
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-canopy-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  const run=(mode,code,...args)=>{
    const r=spawnSync(godot,['--path',path.join(dir,mode),'--quit-after','1800',...args],{encoding:'utf8',timeout:90000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    return r.stdout;
  };
  const shots=mode=>path.join(dir,mode+'-shots');
  const reports={};
  for(const treeProxy of ['simple','fitted','morph']){
    const root=path.join(dir,treeProxy);
    writeBundle(root,host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands'),treeProxy}));
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
    run(treeProxy,0,'--headless','--script','bake_coast.gd','--','--grid','16','28');
    const cmd=['--audio-driver','Dummy','--resolution','320x240','--fixed-fps','60','--script','review_canopy.gd','--',shots(treeProxy)];
    assert.match(run(treeProxy,0,...cmd),/CANOPY_REVIEW/);
    assert.match(run(treeProxy,4,...cmd),/fresh report/);
    const report=JSON.parse(fs.readFileSync(path.join(shots(treeProxy),'canopy.json')));
    assert.equal(report.views.length,210);
    assert.equal(report.canopy.fitted,treeProxy==='fitted'?509:0);
    reports[treeProxy]=report;
  }
  assert.ok(reports.fitted.median_iou>reports.simple.median_iou);
  const compare=code=>run('fitted',code,'--headless','--script','review_canopy.gd','--','compare',shots('simple'),shots('fitted'));
  const data=JSON.parse(compare(0).match(/^CANOPY_COMPARE (.+)$/m)[1]);
  assert.ok(data.iou_improved>data.views/2 && data.color_improved>data.views/2);
  assert.equal(reports.morph.canopy.morphed,509);
  assert.ok(reports.morph.median_iou>0.95 && reports.morph.median_iou>reports.fitted.median_iou);
  const log=run('morph',0,'--headless','--script','review_canopy.gd','--','compare',shots('fitted'),shots('morph'));
  const fine=JSON.parse(log.match(/^CANOPY_COMPARE (.+)$/m)[1]);
  assert.ok(fine.iou_improved>0.95*fine.views && fine.color_improved>0.95*fine.views);
  const near=path.join(shots('simple'),'Tile_0_2_000_near.png');
  fs.renameSync(near,near+'.original');
  assert.match(compare(4),/same files/);
  fs.renameSync(near+'.original',path.join(dir,'preserved.png'));
  fs.copyFileSync(path.join(shots('simple'),'Tile_0_2_060_near.png'),near);
  assert.match(compare(4),/Different near reference/);
});

if(process.env.GA_CANOPY_TRAVEL==='1')test('a moving observer crosses both forest boundaries without a whole-cell jump',t=>{
  assert.ok(godot,'A graphical Godot installation is required');
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-tree-motion-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  const baseline=new Map();
  for(const treeTransition of [0,5]){
    const root=path.join(dir,'width-'+treeTransition);
    writeBundle(root,host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands'),treeTransition}));
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
    function run(code,...args){
      const r=spawnSync(godot,['--path',root,...args],{encoding:'utf8',timeout:90000});
      assert.equal(r.status,code,r.stdout+r.stderr);
      assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
      return r.stdout;
    }
    run(0,'--headless','--script','bake_coast.gd','--','--grid','16','28');
    const cmd=['--audio-driver','Dummy','--resolution','320x240','--fixed-fps','60','--quit-after','1000','--script','travel_canopy.gd','--'];
    for(const key of ['Tile_0_12','Tile_0_8','Tile_-1_7','Tile_0_2']){
      const output=path.join(dir,key+'-'+treeTransition);
      assert.match(run(0,...cmd,key,output),/CANOPY_TRAVEL /);
      const r=JSON.parse(fs.readFileSync(path.join(output,'travel.json')));
      assert.equal(r.width_m,treeTransition);
      assert.ok(r.frames.length>200 && r.peak===Math.max(...r.frames));
      for(const file of ['before.png','after.png'])assert.ok(fs.statSync(path.join(output,file)).size>500);
      if(!treeTransition)baseline.set(key,r);
      else{
        const old=baseline.get(key);
        assert.deepEqual(r.events,old.events);
        assert.ok(r.peak<old.peak && r.admission<old.admission && r.release<old.release,key);
      }
    }
    assert.match(run(4,...cmd,'Tile_0_12',path.join(dir,'Tile_0_12-'+treeTransition)),/fresh report/);
  }
});

test('archipelago streams three districts, verifies shared batches and recovers a missing region',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-atlas-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const chart = sample('archipelago');
  const generate = data=>host.invoke('world','archipelago',data);
  assert.throws(()=>generate({...chart,backgroundCutManifest:'true'}),/backgroundCutManifest/);
  assert.throws(()=>generate({...chart,flightLeadSeconds:2.01}),/flightLeadSeconds/);
  assert.doesNotThrow(()=>generate({...chart,flightLeadSeconds:0}));
  for(const districtReleaseUs of [-1,0.5,8001])
    assert.throws(()=>generate({...chart,districtReleaseUs}),/districtReleaseUs/);
  assert.throws(()=>generate({...chart,flightPlan:['Unknown']}),/Unknown flight stop/);
  assert.throws(()=>generate({...chart,flightPlan:['Harbour','Harbour']}),/Repeated adjacent/);
  assert.throws(()=>generate({...chart,daylight:{...chart.daylight,fogRange:0}}),/fogRange/);
  assert.throws(()=>generate({...chart,daylight:{...chart.daylight,sunColor:'broken'}}),/sunColor/);
  assert.throws(()=>generate({...chart,daylight:{...chart.daylight,shadowMode:'bad'}}),/shadowMode/);
  const invalid = structuredClone(chart);
  invalid.regions[0].scene = '../harbour/grid_coast/district.scn';
  assert.throws(()=>generate(invalid),/scene/);
  assert.throws(()=>generate({...chart,regions:[chart.regions[0],chart.regions[0]]}),/Duplicate region/);
  fs.writeFileSync(path.join(base,'project.godot'),'config_version=5\n');
  writeBundle(path.join(base,'atlas'),generate({...chart,flightPlan:['Highland','Orchard','Highland','Harbour']}));
  writeBundle(path.join(base,'combat'),host.invoke('gameplay','practice',sample('gameplay')));
  const highland = sample('landscape');
  assert.throws(()=>host.invoke('world','landscape',{...highland,directRuntime:true}),/requires sharedRuntime/);
  highland.sharedRuntime='res://atlas';
  for(const sharedRuntime of ['../atlas','res://atlas/../bad','res://','res://x"','res://atlas/']){
    assert.throws(()=>host.invoke('world','landscape',{...highland,sharedRuntime}),/sharedRuntime/);
  }
  highland.headlands = sample('headlands');
  const directCliffs=host.invoke('world','landscape',{...highland,directRuntime:true});
  assert.ok(directCliffs.files.find(f=>f.name==='survey_cliffs.gd').content.includes('preload("res://atlas/coast.gd")'));
  highland.stacks = sample('stacks');
  highland.stackCollision = {layer:4,depth:3,freeboard:1};
  assert.throws(()=>host.invoke('world','landscape',{...highland,stacks:[]}),/Supply sea stacks/);
  assert.throws(()=>host.invoke('world','landscape',{...highland,stackCollision:{...highland.stackCollision,layer:33}}),/layer/);
  highland.rock = {weathering:0.65,bedHeight:2.25,moss:0};
  assert.throws(()=>host.invoke('world','landscape',{...highland,rock:{...highland.rock,bedHeight:0}}),/bedHeight/);
  const recipes = {harbour:coast(sample('coast')),highland:host.invoke('world','landscape',highland),
    orchard:host.invoke('world','woodland',{landscape:{...sample('landscape'),sharedRuntime:'res://atlas',directRuntime:true},...sample('stands')})};
  assert.ok(recipes.harbour.files.some(f=>f.name==='pager.gd'));
  for(const bundle of [recipes.highland,recipes.orchard]){
    assert.ok(!bundle.files.some(f=>f.name==='pager.gd'));
  }
  assert.match(recipes.highland.files.find(f=>f.name==='coast.gd').content,/extends "res:\/\/atlas\/coast.gd"/);
  assert.ok(!recipes.orchard.files.some(f=>f.name==='coast.gd'));
  assert.ok(recipes.orchard.files.find(f=>f.name==='coast.tscn').content.includes('path="res://atlas/coast.gd"'));
  function run(file,...args){
    const r = spawnSync(godot,['--headless','--path',base,'--fixed-fps','60','--script',file,'--quit-after','7500','--',...args],{encoding:'utf8',timeout:60000});
    const log = r.stdout+r.stderr;
    assert.equal(r.status,0,log.slice(-1200));
    assert.doesNotMatch(log,/ERROR:|leaked|crash/);
    return log;
  }
  for(const [folder,bundle] of Object.entries(recipes)){
    writeBundle(path.join(base,folder),bundle);
    assert.match(run(folder+'/bake_coast.gd','--grid-batch','16','28'),/COAST_GRID/);
  }
  assert.match(run('orchard/bake_coast.gd'),/COAST_BAKED/);
  assert.match(run(fileURLToPath(new URL('production/release_districts.gd',import.meta.url))),/RELEASE_DISTRICTS_OK/);
  function fly(code,...args){
    const r=spawnSync(godot,['--headless','--path',base,'--fixed-fps','15','--script',
      'atlas/survey_flight.gd','--quit-after','3000','--',...args],{encoding:'utf8',timeout:30000});
    const log=r.stdout+r.stderr;
    assert.equal(r.status,code,log.slice(-1400));
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return JSON.parse(log.match(/^FLIGHT_SURVEY (.+)$/m)[1]);
  }
  const itinerary=['Harbour','Highland','Orchard','Highland','Harbour','--speed','300'];
  const flight=fly(0,...itinerary);
  assert.deepEqual(fly(0,'--speed','300').legs,flight.legs);
  assert.equal(flight.legs.length,4);
  assert.ok(flight.passed && flight.floor_checks>50 && flight.distance_m>2500);
  assert.equal(flight.waits,flight.legs.reduce((sum,v)=>sum+v.waits,0));
  assert.match(fly(4,'Harbour','Absent').failure,/Unknown/);
  assert.match(fly(4,'Harbour','Highland','--speed','NaN').failure,/finite/);
  assert.match(fly(4,'Harbour','Harbour').failure,/repeated/);
  const unqueued=fly(0,...itinerary,'--single-leg');
  assert.ok(unqueued.single_leg && unqueued.floor_checks===flight.floor_checks);
  assert.ok(flight.occluders>0 && flight.waits<unqueued.waits);
  assert.match(fly(5,...itinerary,'--max-waits','0').failure,/wait budget/);
  assert.match(fly(4,...itinerary,'--lead-seconds','0').failure,/Unloaded floor/);
  const landingTile=path.join(base,'highland/batched_coast/Tile_-1_5.scn');
  fs.renameSync(landingTile,landingTile+'.missing');
  try {
    const retryScript=fileURLToPath(new URL('production/flight_retry.gd',import.meta.url));
    assert.match(run(retryScript),/FLIGHT_RETRY_OK/);
  } finally {
    if(fs.existsSync(landingTile+'.missing'))fs.renameSync(landingTile+'.missing',landingTile);
  }
  if(process.env.GA_VIEW_BUDGET==='1'){
    function surveyIslands(code,...args){
      const r=spawnSync(godot,['--path',base,'--fixed-fps','60','--resolution','960x540','--script',
        'atlas/survey_islands.gd','--quit-after','900','--',...args],{encoding:'utf8',timeout:30000});
      const log=r.stdout+r.stderr;
      assert.equal(r.status,code,log);
      assert.doesNotMatch(log,/ERROR:|leaked/);
      return JSON.parse(log.match(/^ISLAND_SURVEY (.+)$/m)[1]);
    }
    const cancel=fileURLToPath(new URL('production/landing_requests.gd',import.meta.url));
    const file=path.join(base,'harbour/batched_coast/sectors.json');
    const originalManifest=fs.readFileSync(file);
    const orchardManifest=path.join(base,'orchard/batched_coast/sectors.json');
    const orchardBytes=fs.readFileSync(orchardManifest);
    try{
      const pending=spawnSync(godot,['--path',base,'--resolution','640x360','--script',cancel,'--quit-after','1500'],
        {encoding:'utf8',timeout:30000});
      assert.equal(pending.status,0,pending.stdout+pending.stderr);
      assert.doesNotMatch(pending.stderr,/ERROR:|leaked/);
      assert.match(pending.stdout,/LANDING_REQUESTS_OK/);
      assert.deepEqual(fs.readFileSync(file),originalManifest);
    }finally{
      fs.writeFileSync(file,originalManifest);
      fs.writeFileSync(orchardManifest,orchardBytes);
    }
    const stopped=spawnSync(godot,['--path',base,'--fixed-fps','60','--resolution','640x360',
      '--script','atlas/survey_islands.gd','--quit-after','2','--','--orbit-draws','120'],
      {encoding:'utf8',timeout:30000});
    assert.equal(stopped.status,4,stopped.stdout+stopped.stderr);
    const partial=JSON.parse(stopped.stdout.match(/^ISLAND_SURVEY (.+)$/m)[1]);
    assert.equal(partial.passed,false);
    assert.ok(partial.interrupted.frame_samples<120);
    assert.match(partial.failure,/Incomplete island survey/);
    const timings=surveyIslands(0);
    assert.equal(timings.shadow_cascades,4);
    assert.equal(timings.jump_mode,'direct');
    const regionFile=path.join(base,'atlas/regions.json');
    const originalChart=fs.readFileSync(regionFile);
    const stagedChart=generate({...chart,backgroundCutManifest:true,districtReleaseUs:600,daylight:{...chart.daylight,shadowMode:'split2'}});
    fs.writeFileSync(regionFile,stagedChart.files.find(f=>f.name==='regions.json').content);
    const staged=surveyIslands(0,'--jump-mode','staged','--trace-frames','512');
    assert.equal(timings.trace,undefined);
    assert.equal(staged.trace.omitted,0);
    assert.equal(staged.trace.rows.length,staged.draws);
    assert.equal(staged.trace.stats.wall_us.p99,staged.frame_p99_us);
    assert.ok(staged.cut_manifest_hits<=2);
    const early=surveyIslands(0,'--jump-mode','staged','--orbit-draws','8','--cut-lookahead-draws','4');
    assert.equal(early.prefetch_accepted,2);
    assert.equal(early.cut_manifest_hits,2);
    assert.equal(early.index_reuses,2);
    assert.ok(early.visits.every(v=>v.orbit_ground_checks===8));
    assert.match(surveyIslands(4,'--cut-lookahead-draws','1').failure,/staged/);
    assert.match(surveyIslands(4,'--jump-mode','staged','--orbit-draws','4','--cut-lookahead-draws','5').failure,/enough orbit/);
    const slow=staged.pager_slowest;
    assert.equal(slow.step_us,staged.pager_peak_us);
    assert.equal(Object.values(slow.phases_us).reduce((a,b)=>a+b,0),slow.step_us);
    for(const [key,value] of Object.entries(slow.phases_us)){
      assert.ok(value>=0);
      assert.equal(staged.trace.rows[slow.draw-1][staged.trace.columns.indexOf(key)],value);
    }
    for(const [key,stats] of Object.entries(staged.trace.stats)){
      const samples=staged.trace.rows.slice(1).map(row=>row[staged.trace.columns.indexOf(key)]).filter(v=>v!==null).sort((a,b)=>a-b);
      assert.equal(stats.samples,samples.length);
      for(const pct of [50,95,99])assert.equal(stats['p'+pct],samples[Math.ceil(samples.length*pct/100)-1]);
    }
    assert.match(surveyIslands(4,'--trace-frames','32769').failure,/trace-frames/);
    fs.writeFileSync(regionFile,originalChart);
    assert.equal(staged.jump_mode,'staged');
    assert.equal(staged.shadow_cascades,2);
    assert.equal(timings.release.budget_us,0);
    assert.equal(staged.release.budget_us,600);
    assert.ok(staged.release.detached>0 && staged.release.peak_pending<=2);
    assert.equal(staged.release.detached,staged.release.pending+staged.release.completed);
    assert.ok(staged.release.process_p99_us>=staged.release.process_median_us && staged.release.frames>0);
    assert.ok(staged.visits.slice(1).every(v=>v.held_draws>0 && v.draws===v.held_draws+1));
    assert.ok(staged.visits.every(v=>v.landing_us===v.ground_us+v.contact_to_draw_us));
    assert.match(surveyIslands(4,'--jump-mode','bad').failure,/jump-mode/);
    assert.ok(timings.landing_adopted>0 && timings.landing_adopted<=chart.regions.length*4);
    assert.equal(timings.landing_pairs,timings.visits.reduce((n,m)=>n+m.landing_pairs,0));
    assert.ok(timings.landing_pairs*2<=timings.landing_adopted);
    assert.deepEqual(timings.visits.map(m=>m.id),chart.regions.map(r=>r.id));
    assert.ok(timings.setup_us>=timings.scene_us && timings.tile_pager_peak_us>0 && timings.pager_peak_us>0);
    assert.ok(timings.visits.every(m=>m.draws>0 && m.landing_us>=m.ground_us && m.ground_us>=m.region_us));
    assert.equal(timings.frame_samples,timings.draws-1);
    assert.equal(timings.header_sources,3);
    assert.equal(timings.manifest_reuses,3);
    assert.equal(timings.manifest_changes,0);
    assert.equal(timings.tile_slowest.step_us,timings.tile_pager_peak_us);
    assert.ok(timings.tile_mount_count>0 && timings.tile_mount_p99_us>0);
    assert.ok(timings.ground_checks.upload>0);
    assert.ok(Object.values(timings.tile_preparation).reduce((a,b)=>a+b,0)>0);
    assert.ok(timings.first_landing_us>=timings.setup_us+timings.visits[0].landing_us);
    assert.equal(timings.first_draw.draw,1);
    assert.ok(timings.first_draw.before_draw_us>=timings.setup_us);
    assert.equal(timings.slowest_frames.length,Math.min(10,timings.frame_samples));
    assert.equal(timings.slowest_frames[0].elapsed_us,timings.frame_peak_us);
    for(const row of [timings.first_draw,...timings.slowest_frames]){
      assert.ok(chart.regions.some(r=>r.id===row.id));
      assert.ok(['waiting','district','contact'].includes(row.stage));
      assert.equal(row.before_draw_us+row.draw_us,row.elapsed_us);
      assert.ok(row.before_draw_us>=row.paging_us && row.paging_us>=0 && row.draw_us>=0);
    }
    assert.ok(timings.slowest_frames.every((m,i,a)=>m.draw>1 && (!i || m.elapsed_us<=a[i-1].elapsed_us)));
    assert.ok(timings.frame_p99_us>0 && timings.frame_p99_us<=timings.frame_peak_us);
    assert.equal(timings.landing_p95_us,timings.landing_peak_us);
    assert.deepEqual(timings.late_ports,[]);
    assert.equal(timings.jump_p99_us,timings.frame_p99_us);
    assert.equal(timings.orbit_samples,0);
    const orbit=surveyIslands(5,'--trace-frames','1','--orbit-draws','8','--max-draw-calls','1','--max-primitives','1');
    assert.equal(orbit.trace.omitted,orbit.draws-1);
    assert.equal(orbit.trace.stats.wall_us.samples,0);
    assert.deepEqual(orbit.violations,['--max-draw-calls','--max-primitives']);
    assert.equal(orbit.jump_samples+orbit.orbit_samples,orbit.frame_samples);
    assert.equal(orbit.orbit_samples,orbit.visits.reduce((sum,v)=>sum+v.orbit_frames,0));
    assert.ok(orbit.visits.every(v=>v.orbit_ground_checks===8 && v.orbit_frames>=8 && v.orbit_tile_peak>0));
    assert.ok(orbit.jump_p99_us>0 && orbit.orbit_p99_us>0);
    for(const key of ['draw_calls','primitives'])
      assert.equal(orbit.peak[key],Math.max(...orbit.visits.map(v=>v.peak[key])));
    assert.match(surveyIslands(4,'--orbit-draws','3').failure,/orbit-draws/);
    assert.match(surveyIslands(4,'--max-primitives','1.5').failure,/positive integer/);
    const over=surveyIslands(5,'--first-draw-ms','0.001','--first-landing-ms','0.001','--landing-ms','0.001','--frame-p99-ms','0.001');
    assert.deepEqual(over.violations,['--first-draw-ms','--first-landing-ms','--landing-ms','--frame-p99-ms']);
    assert.deepEqual(over.late_ports,chart.regions.map(r=>r.id));
    assert.match(surveyIslands(4,'--pager-ms','0').failure,/positive finite/);
    const field=path.join(base,'harbour/shore.json');
    const bytes=fs.readFileSync(field);
    fs.writeFileSync(field,'{}');
    const verify=fileURLToPath(new URL('production/shore_atlas.gd',import.meta.url));
    function render(...args){
      const result=spawnSync(godot,['--path',base,'--resolution','512x512','--script',verify,'--quit-after','90','--',...args],
        {encoding:'utf8',timeout:30000});
      const log=result.stdout+result.stderr;
      assert.equal(result.status,0,log);
      assert.doesNotMatch(log,/ERROR:|leaked/);
      assert.match(log,/SHORE_ATLAS_OK/);
      return log;
    }
    assert.match(render(),/Stale or invalid shore.json/);
    fs.writeFileSync(field,bytes);
    const config=path.join(base,'atlas/regions.json');
    const saved=fs.readFileSync(config);
    const regions=Array.from({length:32},(_,i)=>({id:'Island'+i,scene:chart.regions[1].scene,
      origin:[(i%8)*900-3600,Math.floor(i/8)*900-1800]}));
    fs.writeFileSync(config,generate({...chart,regions}).files.find(f=>f.name==='regions.json').content);
    assert.doesNotMatch(render('shared'),/Stale or invalid/);
    function surveyWater(code,...args){
      const r=spawnSync(godot,['--path',base,'--resolution','640x360','--script',
        'atlas/survey_water.gd','--quit-after','180','--','Island31',...args],{encoding:'utf8',timeout:30000});
      const log=r.stdout+r.stderr;
      assert.equal(r.status,code,log);
      assert.doesNotMatch(log,/ERROR:|leaked/);
      return JSON.parse(log.match(/^WATER_SURVEY (.+)$/m)[1]);
    }
    const water=surveyWater(0);
    assert.ok(water.passed && water.identical && water.regions===32);
    for(const mode of [water.full_scan,water.indexed]){
      assert.equal(mode.samples,36);
      assert.ok(mode.p95_us>=mode.median_us && mode.median_us>0);
    }
    assert.equal(surveyWater(5,'--p95-ms','0.001').identical,true);
    assert.match(surveyWater(4,'--p95-ms','0').error,/positive_limit/);
    const shader=path.join(base,'atlas/tide.gdshader');
    const original=fs.readFileSync(shader,'utf8');
    try{
      fs.writeFileSync(shader,original.replace('stop = entry;', 'stop = 0;'));
      assert.equal(surveyWater(5).identical,false);
    }finally{
      fs.writeFileSync(shader,original);
    }
    fs.writeFileSync(config,saved);
  }
  const probe = fileURLToPath(new URL('production/atlas_probe.gd',import.meta.url));
  const trip = fileURLToPath(new URL('production/archipelago.gd',import.meta.url));
  const district = path.join(base,chart.regions[1].scene);
  fs.renameSync(district,district+'.missing');
  assert.match(run(trip,'missing'),/ARCHIPELAGO_OK .* peak 2 failed \["Highland"\]/);
  assert.match(run(probe),/ATLAS_EXTERNAL_OK/);
  const header=path.join(base,'highland/coast_header.json');
  const older=path.join(base,'orchard/coast_header.json');
  const headerBytes=fs.readFileSync(header);
  const edited=JSON.parse(headerBytes);
  edited.payload=JSON.stringify({...JSON.parse(edited.payload),start:[9000,0,0]});
  fs.renameSync(older,older+'.held');
  try{
    fs.writeFileSync(header,JSON.stringify(edited));
    assert.match(run(probe,'fallback'),/ATLAS_EXTERNAL_OK/);
  }finally{
    fs.writeFileSync(header,headerBytes);
    fs.renameSync(older+'.held',older);
  }
  function passage(code,...args){
    const r=spawnSync(godot,['--headless','--path',base,'--script','atlas/survey_channel.gd','--quit-after','400',
      '--',...args.map(String)],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    return JSON.parse(r.stdout.match(/^CHANNEL_SURVEY (.+)$/m)[1]);
  }
  assert.ok(passage(0,'Highland',32,-160,32,-124).clear);
  const hit=passage(5,'Highland',38,-160,38,-95);
  assert.equal(hit.blocker,'Stack_Skerry');
  assert.ok(Math.abs(hit.travel_m-35.04)<0.05);
  assert.ok(passage(5,'Highland',38,-114,38,-95).overlap);
  assert.ok(passage(0,'Highland',28.26,-134,28.26,-95).clear);
  assert.equal(passage(5,'Highland',28.31,-134,28.31,-95).blocker,'Stack_Skerry');
  assert.match(passage(4,'Harbour',32,-160,32,-124).error,/stackCollision/);
  assert.match(passage(4,'Highland',32,-160,32,-160).error,/distinct/);
  assert.match(passage(4,'Highland','NaN',-160,32,-124).error,/finite/);
  const custom=['--hull','res://barge.tres'];
  fs.writeFileSync(path.join(base,'barge.tres'),`[gd_resource type="ConvexPolygonShape3D" format=3]
[resource]
points = PackedVector3Array(-2,0.35,1.8, 2,0.35,1.8, 0,0.54,-3.1, 0,-0.28,0)
`);
  assert.equal(passage(5,'Highland',28.26,-134,28.26,-95,...custom).blocker,'Stack_Skerry');
  fs.writeFileSync(path.join(base,'barge.tres'),`[gd_resource type="ConvexPolygonShape3D" format=3]
[resource]
points = PackedVector3Array(0,0,0, 1,0,0, 2,0,0, 3,0,0)
`);
  assert.match(passage(4,'Highland',32,-160,32,-124,...custom).error,/solid/);
  const survey='atlas/survey_ports.gd';
  const check=()=>JSON.parse(run(survey,'Harbour','Highland','Orchard').match(/^PORT_SURVEY (.+)$/m)[1]);
  const tile=path.join(base,'highland/batched_coast/Tile_-1_5.scn');
  fs.renameSync(tile,tile+'.held');
  const missing=spawnSync(godot,['--headless','--path',base,'--fixed-fps','60','--script',survey,
    '--quit-after','2000','--','Harbour','Highland','Orchard'],{encoding:'utf8',timeout:30000});
  assert.equal(missing.status,4,missing.stdout+missing.stderr);
  assert.doesNotMatch(missing.stderr,/ERROR:|leaked/);
  const rejected=JSON.parse(missing.stdout.match(/^PORT_SURVEY (.+)$/m)[1]);
  assert.match(rejected.failure,/Unavailable tile Highland\/Tile_-1_5/);
  assert.deepEqual(rejected.trips,[]);
  assert.match(run(fileURLToPath(new URL('production/camera_cut.gd',import.meta.url))),/CAMERA_CUT_OK/);
  assert.match(run(fileURLToPath(new URL('production/port_retry.gd',import.meta.url))),/PORT_RETRY_OK/);
  assert.ok(fs.existsSync(tile));
  if(process.env.GA_VIEW_BUDGET==='1'){
    fs.renameSync(tile,tile+'.held');
    const retry=fileURLToPath(new URL('production/port_retry.gd',import.meta.url));
    const live=spawnSync(godot,['--path',base,'--fixed-fps','60','--resolution','640x360','--script',retry,'--quit-after','1500'],
      {encoding:'utf8',timeout:30000});
    assert.equal(live.status,0,live.stdout+live.stderr);
    assert.doesNotMatch(live.stderr,/ERROR:|leaked/);
    assert.match(live.stdout,/PORT_RETRY_OK/);
    assert.ok(fs.existsSync(tile));
  }
  const report=check();
  assert.ok(report.passed && report.floor_checks>=150 && report.region_peak===3);
  assert.deepEqual(report.trips.map(t=>t.to),['Highland','Harbour']);
  assert.deepEqual(report.final_regions,['Orchard']);
  const coastFile = path.join(base,'highland/coast.json');
  const saved = fs.readFileSync(coastFile);
  const other=path.join(base,'orchard/coast.json');
  const orchard=fs.readFileSync(other);
  fs.writeFileSync(coastFile,'{}');
  fs.writeFileSync(other,'{}');
  assert.match(run(probe,'broken'),/REJECTED_PROFILE/);
  fs.writeFileSync(other,orchard);
  fs.writeFileSync(coastFile,saved);
  fs.appendFileSync(coastFile,'\n');
  assert.match(run(probe,'stale'),/REJECTED_STALE/);
  fs.writeFileSync(coastFile,saved);
  const original = path.join(base,'atlas/regions.json');
  const restore = fs.readFileSync(original);
  chart.regions[1].origin = [3,5];
  fs.writeFileSync(original,JSON.stringify(chart));
  assert.match(run(probe,'overlap'),/REJECTED_OVERLAP/);
  fs.writeFileSync(original,restore);
});

test('headland profiles respect grading, approach channels and regional edits',()=>{
  const recipe = sample('landscape');
  const generate = headlands=>host.invoke('world','landscape',{...recipe,headlands});
  const read = (bundle,name='coast.json')=>JSON.parse(bundle.files.find(f=>f.name===name).content);
  const spans = sample('headlands');
  assert.throws(()=>generate([{...spans[0],to:50},spans[1]]),/Overlapping/);
  assert.throws(()=>generate([{...spans[0],from:-80}]),/outside headland/);
  assert.throws(()=>generate([{...spans[0],terrace:1.2}]),/terrace/);
  assert.throws(()=>generate([spans[0],{...spans[1],id:spans[0].id}]),/Duplicate headland/);
  const bundle = generate(spans);
  const old = host.invoke('world','landscape',recipe);
  const data = read(bundle);
  assert.deepEqual(data.heights,read(old).heights);
  assert.deepEqual(read(bundle,'grading.json'),read(old,'grading.json'));
  const revised = read(generate([{...spans[0],reach:1},...spans.slice(1)]));
  assert.notDeepEqual(data.waterline,revised.waterline);
  assert.equal(data.waterline.length,data.heights.length);
  for(const [i,[z,x]] of data.waterline.entries()){
    if(z>=spans[0].to){
      assert.deepEqual(data.waterline[i],revised.waterline[i]);
      assert.deepEqual(data.ledges[i],revised.ledges[i]);
    }
    const j = data.shore.findIndex((k,n)=>n>0 && k[0]>=z);
    const [a,l] = data.shore[j-1], [b,r] = data.shore[j];
    const top = l+(r-l)*(z-a)/(b-a);
    const width = x-top;
    assert.ok(width>=0 && width<=spans.find(s=>s.to>=z).reach);
    if(data.boats.some(q=>Math.abs(z-q[1])<=4)||data.piers.some(q=>Math.abs(z-q.at[1])<=3)) assert.equal(width,0);
    let lastX=top,lastY=data.heights[i][0];
    for(const [u,h] of data.ledges[i]){
      assert.ok(u>=lastX && u<=x && h<lastY && h>0);
      lastX=u;
      lastY=h;
    }
  }
});

test('reopened headlands match actual water, collision and grid LOD boundaries',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-headlands-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const dir = path.join(base,'island');
  writeBundle(dir,host.invoke('world','landscape',{...sample('landscape'),headlands:sample('headlands')}));
  fs.writeFileSync(path.join(dir,'project.godot'),'config_version=5\n');
  const run = (script,...args)=>{
    const res = spawnSync(godot,['--headless','--path',dir,'--script',script,'--quit-after','180','--',...args],{encoding:'utf8',timeout:60000});
    const log = res.stdout+res.stderr;
    assert.equal(res.status,0,log);
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return log;
  };
  assert.match(run('bake_coast.gd'),/COAST_BAKED/);
  assert.match(run('bake_coast.gd','--grid','16','28'),/COAST_GRID/);
  const survey = ()=>JSON.parse(run('survey_cliffs.gd','grid_coast').match(/^CLIFF_SURVEY (.+)$/m)[1]);
  const report = survey();
  assert.ok(report.tiles>=118 && report.shelves>100 && report.rays>2000 && report.max_error_m<0.001);
  const rejected = reason=>{
    const r = spawnSync(godot,['--headless','--path',dir,'--script','survey_cliffs.gd','--quit-after','90','--','grid_coast'],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,4,r.stdout+r.stderr);
    assert.match(r.stdout,reason);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
  };
  const cfg = path.join(dir,'coast.json');
  const original = fs.readFileSync(cfg);
  fs.appendFileSync(cfg,'\n');
  rejected(/Stale or invalid grid/);
  fs.writeFileSync(cfg,original);
  const tile = path.join(dir,'grid_coast/Tile_-3_10.scn');
  fs.renameSync(tile,tile+'.disabled');
  rejected(/Restore missing tile.*Tile_-3_10/);
  fs.copyFileSync(path.join(dir,'grid_coast/Tile_-3_9.scn'),tile);
  rejected(/Tile collision differs.*Tile_-3_10/);
  fs.renameSync(tile+'.disabled',tile);
  assert.deepEqual(survey(),report);
  assert.match(run(fileURLToPath(new URL('production/inspect_grid.gd',import.meta.url))),/VERIFIED_GRID 84188/);
});

if(process.env.GA_VIEW_BUDGET==='1')test('shared road cameras enforce peak draw and device budgets and preserve their evidence',t=>{
  assert.ok(godot,'A graphical Godot installation is required');
  const dir=fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-view-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  else console.log(dir);
  const game=path.join(dir,'game');
  writeBundle(game,host.invoke('world','woodland',{landscape:sample('landscape'),...sample('stands')}));
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n');
  function run(code,...args){
    const r=spawnSync(godot,['--path',game,'--resolution','960x540','--fixed-fps','10','--quit-after','1000',...args],
      {encoding:'utf8',timeout:90000});
    assert.equal(r.status,code,r.stdout+r.stderr);
    assert.doesNotMatch(r.stderr,/ERROR:|leaked/);
    return r.stdout;
  }
  run(0,'--headless','--script','bake_coast.gd','--','--grid','8','8');
  const args=['--script','survey_pair.gd','--','grid_coast','18','1','--views'];
  const out=path.join(dir,'capture');
  assert.match(run(4,...args,'2',out,'--scale','0'),/3D scale/);
  assert.match(run(4,...args,'2',out,'--max-pager-ms','0'),/positive finite/);
  assert.match(run(4,...args,'2',out,'--screenshots','2'),/screenshots/);
  assert.match(run(4,...args,'2',out,'--native-loop','2'),/native-loop/);
  assert.match(run(4,...args,'2',out,'--max-prime-ms','10'),/prime-views/);
  assert.ok(!fs.existsSync(out));
  for(const count of [2,1]){
    const folder=count===2?out:path.join(dir,'solo');
    const flags=count===2?['--max-draws','1','--max-video-mib','1',
      '--prime-views','1','--max-prime-ms','0.001','--max-pager-ms','0.001','--p99-frame-ms','0.001','--max-frame-ms','0.001']:
      ['--shadow-distance','36','--scale','0.75','--screenshots','0','--readback','1'];
    const log=run(count===2?5:0,...args,String(count),folder,...flags);
    const {route,samples,intervals}=JSON.parse(fs.readFileSync(path.join(folder,'views.json')));
    assert.deepEqual(route,JSON.parse(log.match(/^PAIR_SURVEY (.+)$/m)[1]));
    assert.equal(route.passed,count===1);
    assert.deepEqual(route.render.violations,count===2?['prime_us','draws','video_bytes','frame_us','frame_p99_us','pager_us']:[]);
    assert.equal(samples.length,route.render.frames);
    assert.ok(samples.length>200 && route.render.start_tick<route.render.crossing_tick);
    for(const row of samples){
      assert.equal(row.passes.length,count);
      assert.equal(row.draws,row.passes.flat().reduce((a,b)=>a+b,0));
      assert.ok(row.video_bytes>0 && row.passes.every(([v,s])=>v>0 && s>=0));
    }
    for(const key of ['draws','video_bytes']){
      const values=samples.map(s=>s[key]).sort((a,b)=>a-b);
      assert.equal(route.render[key].peak,values.at(-1));
      assert.equal(route.render[key].p95,values[Math.ceil(values.length*.95)-1]);
    }
    assert.equal(intervals.length,samples.length-1);
    assert.equal(intervals.length,route.render.intervals);
    assert.ok(intervals.some(r=>r.mounted.length) && intervals.some(r=>r.retired.length));
    for(const [i,r] of intervals.entries()){
      assert.equal(r.tick,samples[i].tick);
      assert.equal(r.next_tick,samples[i+1].tick);
      assert.equal(r.positions.length,2);
      assert.ok(r.other_us>=0);
      let mountTime=0;
      for(const m of r.mounted){
        assert.match(m.id,/^Tile_/);
        mountTime+=m.instantiate_us+m.admit_us+m.attach_us+m.listeners_us;
      }
      assert.ok(mountTime<=r.pager_us);
      assert.equal(r.frame_us,r.setup_us+r.draw_us+r.capture_us+r.pager_us+r.other_us);
    }
    for(const metric of ['frame_us','pager_us','draw_us','capture_us','other_us']){
      const values=intervals.map(r=>r[metric]).sort((a,b)=>a-b);
      const stats=route.render[metric];
      assert.equal(stats.peak,values.at(-1));
      assert.equal(intervals[stats.index][metric],stats.peak);
      assert.equal(stats.p99,values[Math.ceil(values.length*.99)-1]);
    }
    if(count===2){
      const prime=route.render.prime;
      assert.equal(prime.total_us,prime.draw_us+prime.readback_us);
      assert.equal(prime.visible_draws.length,2);
      assert.ok(prime.visible_draws.every(n=>n>0));
    }else assert.ok(!route.render.prime);
    assert.ok(route.mesh_preparation.worker.count>100);
    assert.ok(route.mesh_preparation.worker.total_us>=route.mesh_preparation.worker.peak_us);
    assert.equal(route.render.native_loop,false);
    assert.equal(route.render.elapsed_us,intervals.reduce((total,i)=>total+i.frame_us,0));
    assert.equal(route.render.force_readback,count===1);
    assert.ok(route.ground_checks[count===1?'readback':'upload']>100);
    assert.equal(route.ground_checks[count===1?'upload':'readback'],0);
    assert.equal(route.render.screenshots,count===2);
    assert.equal(intervals.filter(r=>r.capture_us>0).length,count===2?2:0);
    for(const file of ['start.png','crossing.png']){
      if(count===2)assert.ok(fs.statSync(path.join(folder,file)).size>1000);
      else assert.ok(!fs.existsSync(path.join(folder,file)));
    }
  }
  assert.match(run(4,...args,'2',out),/fresh absolute/);
  const live=path.join(dir,'native');
  assert.match(run(0,...args,'2',live,'--native-loop','1'),/PAIR_SURVEY/);
  const {route,samples,intervals}=JSON.parse(fs.readFileSync(path.join(live,'views.json')));
  assert.ok(route.passed && route.render.native_loop && route.render.draw_rate_hz>0);
  assert.equal(samples.length,intervals.length+1);
  assert.equal(route.render.elapsed_us,intervals.reduce((sum,r)=>sum+r.frame_us,0));
  assert.ok(samples.every(s=>s.draws>0 && s.draw_us>0 && s.tiles>0));
  assert.ok(intervals.every(r=>r.other_us>=0 && r.frame_us===r.setup_us+r.draw_us+r.capture_us+r.pager_us+r.other_us));
  assert.equal(intervals.filter(r=>r.capture_us>0).length,2);
  for(const file of ['start.png','crossing.png'])assert.ok(fs.statSync(path.join(live,file)).size>1000);
});
