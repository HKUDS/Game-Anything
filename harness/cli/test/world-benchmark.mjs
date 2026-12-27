// From repository root. Use a saved pager for A/B, or the installed one alone.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { projectHost } from '../lib/project/index.mjs';
import { digest, writeBundle } from '../lib/project/production/common.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

const godot = engineInventory({godotOnly:true}).godot.bin;
const host = projectHost();
const baseline = process.argv[2] && fs.readFileSync(process.argv[2],'utf8');
fs.mkdirSync('.ga-tmp',{recursive:true});
const base = fs.mkdtempSync(path.resolve('.ga-tmp/world-'));
console.log(base);
const root = path.join(base,'harbor');
fs.cpSync(new URL('../lib/project/harbor/',import.meta.url),root,{recursive:true});
fs.copyFileSync(new URL('production/traverse.gd',import.meta.url),path.join(root,'traverse.gd'));
const sectors = Array.from({length:4096},(_,i) => {
  const x = i % 64, z = Math.floor(i/64)-32;
  return {id:'Tile_'+x+'_'+z,scene:'block'+(i%8)+'.tscn',origin:[x*24,0,z*24],radius:17};
});
const bundle = host.invoke('world','stream',{sectors,preloadDistance:48,hysteresis:12});
writeBundle(path.join(root,'regions'),bundle);
fs.cpSync('games/traffic/game/assets/style-low-poly-diorama/Textures',path.join(root,'Textures'),{recursive:true});
const props = ['cart','hedge','lantern','tree-crooked','tree-high-round'];
for (const prop of props) fs.copyFileSync('games/traffic/game/assets/style-low-poly-diorama/'+prop+'.glb',path.join(root,prop+'.glb'));
for (let i=0;i<8;i++) {
  const lines = ['[gd_scene format=3]',...props.map((p,k) => '[ext_resource type="PackedScene" path="res://'+p+'.glb" id="'+k+'"]'),
    '[ext_resource type="PackedScene" path="res://pier.tscn" id="pier"]',
    '[node name="Block" type="Node3D"]','[node name="Deck" parent="." instance=ExtResource("pier")]'];
  for (let j=0;j<32;j++) {
    lines.push('[node name="Prop'+j+'" parent="." instance=ExtResource("'+((i+j)%5)+'")]',
      'position = Vector3('+(j%8*3-10)+',0,'+(Math.floor(j/8)*5-9)+')');
  }
  fs.writeFileSync(path.join(root,'block'+i+'.tscn'),lines.join('\n')+'\n');
}
function run(name,...args) {
  const r = spawnSync(godot,['--headless','--path',root,...args],{encoding:'utf8',timeout:120000});
  const log = r.stdout + r.stderr;
  fs.writeFileSync(path.join(base,name+'.log'),log);
  assert.equal(r.status,0,log.slice(0,1400));
  assert.doesNotMatch(log,/ERROR:|SCRIPT ERROR|instances were leaked/);
  return log;
}
run('import','--import');
const file = path.join(root,'regions/pager.gd');
const current = fs.readFileSync(file,'utf8');
const results = [];
let referenceTrace, referenceSegments;
const measureSegments=process.env.GA_SEGMENTS==='1';
if(measureSegments)fs.copyFileSync(new URL('production/stream_segments.gd',import.meta.url),path.join(root,'stream_segments.gd'));
for (let i=0;i<Number(process.env.GA_PAIRS || 1);i++) {
  const order = baseline ? [['before',baseline],['after',current]] : [['current',current]];
  for (const [variant,code] of i%2 ? order.reverse() : order) {
    fs.writeFileSync(file,code);
    const output = run(variant+i,'--fixed-fps','60','--script','traverse.gd','--quit-after','800');
    const report = JSON.parse(output.match(/^TRAVERSE (.+)$/m)[1]);
    const trace = JSON.parse(output.match(/^TRACE (.+)$/m)[1]);
    referenceTrace ??= trace;
    assert.deepEqual(trace,referenceTrace,'Sector lifecycle or timing changed');
    if(measureSegments){
      const log=run(variant+i+'-segments','--fixed-fps','60','--script','stream_segments.gd','--quit-after','60');
      const segments=JSON.parse(log.match(/^TRACE (.+)$/m)[1]);
      referenceSegments ??= segments;
      assert.deepEqual(segments,referenceSegments,'Crossing sector order changed');
      report.segments=JSON.parse(log.match(/^ROUTES (.+)$/m)[1]);
      assert.equal(segments.length,100);
      assert.equal(report.segments.total,12881);
    }
    results.push({variant,i,trace:digest(JSON.stringify(trace)),pager:digest(code),input:bundle.inputDigest,...report});
    console.log(variant,i,JSON.stringify(report));
    fs.writeFileSync(path.join(base,'results.json'),JSON.stringify(results,null,2));
  }
}
fs.writeFileSync(file,current);

if (process.env.GA_FOUR_ROUTES === '1') {
  fs.copyFileSync(new URL('production/four_routes.gd',import.meta.url),path.join(root,'four_routes.gd'));
  const out=run('four','--fixed-fps','60','--script','four_routes.gd','--quit-after','2000');
  const report=JSON.parse(out.match(/^FOUR_ROUTES (.+)$/m)[1]);
  assert.equal(report.checks,6912);
  assert.deepEqual(report.first,[1,2,3,4]);
  assert.ok(report.entered>1000 && report.left>1000);
  console.log('four',JSON.stringify(report));
}

if (process.env.GA_RENDER_WORLD === '1') {
  const scenes = Array.from({length:8},(_,i)=>({id:'block'+i,scene:'block'+i+'.tscn',
    props:Array.from({length:32},(_,j)=>'Prop'+j)}));
  const cluster = host.invoke('world','cluster',{cellSize:24,scenes});
  writeBundle(path.join(root,'merged'),cluster);
  assert.match(run('bake','--script','merged/cluster.gd','--quit-after','30'),/GA_CLUSTER_OK 8/);
  const mapping = JSON.parse(fs.readFileSync(path.join(root,'merged/baked/mapping.json')));
  for (const item of mapping) {
    assert.deepEqual(item.kept,['Deck']);
    assert.deepEqual([...new Set(Object.values(item.batches).flat())].sort(),[...scenes[0].props].sort());
  }
  fs.copyFileSync(new URL('production/render_route.gd',import.meta.url),path.join(root,'render_route.gd'));
  const manifest = path.join(root,'regions/sectors.json');
  const original = fs.readFileSync(manifest,'utf8');
  const merged = JSON.parse(original);
  for (const sector of merged.sectors) sector.scene = 'merged/baked/'+sector.scene;
  try {
    for (let i=0;i<Number(process.env.GA_PAIRS || 1);i++) {
      for (const mode of (i%2 ? ['merged','source'] : ['source','merged'])) {
        fs.writeFileSync(manifest,mode==='source'?original:JSON.stringify(merged));
        const out = path.join(base,mode+i);
        const r = spawnSync(godot,['--path',root,'--resolution','64x64','--rendering-method','mobile',
          '--disable-vsync','--fixed-fps','60','--script','render_route.gd','--quit-after','800','--',out],
          {encoding:'utf8',timeout:120000});
        fs.writeFileSync(out+'.log',r.stdout+r.stderr);
        assert.equal(r.status,0,(r.stdout+r.stderr).slice(0,1300));
        assert.doesNotMatch(r.stdout+r.stderr,/ERROR:|instances were leaked/);
        assert.ok(fs.statSync(out+'.png').size>1000);
        const {summary} = JSON.parse(fs.readFileSync(out+'.json'));
        console.log(mode,i,JSON.stringify(summary));
      }
    }
  } finally { fs.writeFileSync(manifest,original); }
}

// Load independent resources with a continuous floor. Each block still uses
// the project's imported props. Finite route, no warm-up before the first ray.
if (process.env.GA_TRAVEL==='1') {
  fs.mkdirSync(path.join(root,'tiles'));
  const blocks=sectors.map(item=>{
    const scene='tiles/'+item.id+'.tscn';
    fs.writeFileSync(path.join(root,scene),`[gd_scene format=3]
[ext_resource type="PackedScene" path="res://${item.scene}" id="base"]
[sub_resource type="BoxShape3D" id="shape"]
size = Vector3(24,0.3,24)
[sub_resource type="BoxMesh" id="land"]
size = Vector3(24,0.3,24)
[node name="Tile" type="Node3D"]
[node name="Decor" parent="." instance=ExtResource("base")]
[node name="Land" type="StaticBody3D" parent="."]
position = Vector3(0,-0.15,0)
[node name="Hull" type="CollisionShape3D" parent="Land"]
shape = SubResource("shape")
[node name="Surface" type="MeshInstance3D" parent="Land"]
mesh = SubResource("land")
`);
    return {...item,scene};
  });
  for(const leadTicks of [0,6]){
    const survey={start:'Tile_0_-32',points:[[0,1,-768],[1512,1,744],[0,1,744],[1512,1,-768],[0,1,-768]],
      speed:420,leadTicks,rise:1,drop:2,mask:1};
    const input={sectors:blocks,preloadDistance:8,hysteresis:10,survey};
    writeBundle(path.join(root,'track'+leadTicks),host.invoke('world','stream',input));
  }
  const graphics=process.env.GA_TRAVEL_RENDER==='1';
  const options=graphics?['--audio-driver','Dummy','--resolution','960x540']:['--headless'];
  const travel=[];
  for(let pair=0;pair<Number(process.env.GA_PAIRS||1);pair++){
    for(const lead of pair%2?[6,0]:[0,6]){
      const r=spawnSync(godot,[...options,'--path',root,'--fixed-fps','60','--script','track'+lead+'/survey_stream.gd','--quit-after','2000'],
        {encoding:'utf8',timeout:120000});
      const log=r.stdout+r.stderr;
      fs.writeFileSync(path.join(base,'travel-'+pair+'-'+lead+'.log'),log);
      assert.doesNotMatch(log,/ERROR:|leaked/);
      const report=JSON.parse(log.match(/^STREAM_SURVEY (.+)$/m)?.[1]||'null');
      assert.ok(report && report.spawn_ok && report.meters>7300 && report.ticks===1044 && !report.failed.length,log.slice(-800));
      assert.equal(r.status,report.misses?4:0);
      travel.push({pair,...report});
      fs.writeFileSync(path.join(base,'travel.json'),JSON.stringify(travel,null,2));
      console.log('travel',pair,lead,report.misses,report.peak,report.pager_us);
    }
  }
  for(const r of travel.filter(r=>r.lead_ticks)) assert.ok(!r.misses && r.peak<=10,JSON.stringify(r));
  if(process.env.GA_WALK==='1'){
    const move=JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/gameplay.json',import.meta.url)));
    writeBundle(path.join(root,'combat'),host.invoke('gameplay','practice',move));
    const walk=mode=>{
      const r=spawnSync(godot,[...options,'--path',root,'--fixed-fps','60','--script','track6/walk_stream.gd',
        '--quit-after','2300','--','res://combat/fighter.tscn'],{encoding:'utf8',timeout:120000});
      const log=r.stdout+r.stderr;
      fs.writeFileSync(path.join(base,mode+'.log'),log);
      assert.doesNotMatch(log,/ERROR:|leaked/);
      const report=JSON.parse(log.match(/^STREAM_WALK (.+)$/m)?.[1]||'null');
      assert.ok(report,log.slice(-1200));
      assert.equal(r.status,mode==='raised'?4:0,log);
      console.log(mode,report.status,report.distance,report.ticks,report.waits,report.peak);
      return report;
    };
    // The stock pier top is 20 cm above the floor. A ray sees both decks,
    // but the controller loses floor contact on its very first step.
    const raised=walk('raised');
    assert.equal(raised.status,'airborne');
    assert.equal(raised.ticks,1);
    for(let i=0;i<8;i++){
      const file=path.join(root,'block'+i+'.tscn');
      const marker='[node name="Deck" parent="." instance=ExtResource("pier")]';
      fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(marker,marker+'\nposition = Vector3(0,-0.2,0)'));
    }
    const level=walk('level');
    assert.equal(level.status,'passed');
    assert.ok(level.distance>7300 && level.ticks===1044 && level.rays>42000 && level.waits===0 && level.peak<=10);
  }
}
