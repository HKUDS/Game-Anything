// Run from the repository root. Keep the isolated installation evidence for inspection.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { projectHost } from '../lib/project/index.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

// Explicitly separate package parity from native acceptance. Never fall back
// to this mode just because an engine is missing.
const packagesOnly = process.argv.includes('--packages-only');
fs.mkdirSync('.ga-tmp',{recursive:true});
const base = fs.mkdtempSync(path.resolve('.ga-tmp/install-content-'));
console.log(base);
const source = path.resolve('harness/cli/lib/project/production');
const run = (cwd,cmd,...args) => execFileSync(cmd,args,{cwd,encoding:'utf8',timeout:120000}).trim();
const npm = (cwd,...args) => run(cwd,'npm',...args,'--offline','--ignore-scripts','--no-audit','--no-fund','--silent');
const host = projectHost();
const runtime = path.join(base,'runtime');
fs.mkdirSync(runtime);
fs.writeFileSync(path.join(runtime,'project.godot'),'config_version=5\n');
const cases = { gameplay:'practice', world:'layout', narrative:'quest', economy:'audit', art:'prepare' };
function install(name,src) {
  const cwd = path.join(base,name);
  fs.mkdirSync(cwd);
  fs.writeFileSync(path.join(cwd,'package.json'),'{"private":true,"type":"module"}');
  const bundled=name==='full' && process.env.GA_OFFLINE_CLI;
  const archive = bundled ? 'offline.tgz' : npm(cwd,'pack',src);
  if(bundled)fs.copyFileSync(bundled,path.join(cwd,archive));
  npm(cwd,'install','./'+archive);
  return cwd;
}
for (const [name,op] of Object.entries(cases)) {
  const stage = path.join(base,name+'-source');
  run(base,process.execPath,path.join(source,'pack.mjs'),name,stage);
  const cwd = install(name,stage), pkg = '@game-anything/'+name;
  const input = JSON.parse(fs.readFileSync(path.join(stage,'example.json')));
  const expected = host.invoke(name,op,input);
  const script = `import {invoke,writeBundle} from '${pkg}';
    import example from '${pkg}/example.json' with {type:'json'};
    import assert from 'node:assert/strict';
    assert.throws(()=>invoke('${op}',{}));
    const bundle=invoke('${op}',example);
    writeBundle('../runtime/${name}',bundle);
    console.log(bundle.buildDigest);`;
  assert.equal(run(cwd,process.execPath,'--input-type=module','-e',script),expected.buildDigest);
  if (name === 'gameplay') {
    const sdk = "import {invoke,writeBundle} from '@game-anything/gameplay'; import input from '@game-anything/gameplay/moveset.json' with {type:'json'}; const combo=invoke('moveset',input); writeBundle('../runtime/combo',combo); console.log(combo.buildDigest)";
    const recipe = JSON.parse(fs.readFileSync(path.join(stage,'moveset.json')));
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',sdk),host.invoke('gameplay','moveset',recipe).buildDigest);
    const stride = `import {invoke} from '@game-anything/gameplay';
      import settings from '@game-anything/gameplay/stride-fighter.json' with {type:'json'};
      import combatPose from '@game-anything/gameplay/combat-pose.json' with {type:'json'};
      import replay from '@game-anything/gameplay/stride-replay.json' with {type:'json'};
      const bundle=invoke('stride',{...settings,combatPose});
      console.log(JSON.stringify([bundle.buildDigest,replay,bundle.files.some(f=>f.name==='check_stride.gd')]));`;
    const example = file=>JSON.parse(fs.readFileSync(path.join(source,'examples',file+'.json')));
    const expectedStride=host.invoke('gameplay','stride',{...example('stride-fighter'),combatPose:example('combat-pose')});
    assert.deepEqual(JSON.parse(run(cwd,process.execPath,'--input-type=module','-e',stride)),
      [expectedStride.buildDigest,example('stride-replay'),true]);
  }
  if (name === 'narrative') {
    const sdk = "import {invoke} from '@game-anything/narrative'; import input from '@game-anything/narrative/campaign.json' with {type:'json'}; console.log(invoke('campaign',input).buildDigest)";
    const recipe = JSON.parse(fs.readFileSync(path.join(stage,'campaign.json')));
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',sdk),host.invoke('narrative','campaign',recipe).buildDigest);
  }
  if (name === 'economy') {
    const log = {ledger:[input.ledger[0]],combat:[],edits:[],capture:{origin:'simulation',route:'repair',revision:1,closing:[{unit:'charge',amount:10}]}};
    log.ledger[0].time = 1;
    const sdk = "import {invoke} from '@game-anything/economy'; console.log(invoke('replay',"+JSON.stringify(log)+").buildDigest)";
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',sdk),host.invoke('economy','replay',log).buildDigest);
  }
  if (name === 'art') {
    const fit = "import {inspectFit,invoke} from '@game-anything/art'; import rules from '@game-anything/art/fit.json' with {type:'json'}; console.log(invoke('fit',rules).buildDigest)";
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',fit),host.invoke('art','fit',JSON.parse(fs.readFileSync(path.join(stage,'fit.json')))).buildDigest);
    const sdk = "import {invoke,deriveBatch,retargetAsset} from '@game-anything/art'; import rules from '@game-anything/art/retarget.json' with {type:'json'}; console.log(invoke('retarget',rules).buildDigest)";
    const rules = JSON.parse(fs.readFileSync(path.join(stage,'retarget.json')));
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',sdk),host.invoke('art','retarget',rules).buildDigest);
  }
  if (name === 'world') {
    for (const operation of ['stream','coast','corridor','landscape','reef','archipelago']) {
      const input = JSON.parse(fs.readFileSync(path.join(stage,operation+'.json')));
      const check = "import {invoke} from '@game-anything/world'; import input from '@game-anything/world/"+operation+".json' with {type:'json'}; console.log(invoke('"+operation+"',input).buildDigest)";
      assert.equal(run(cwd,process.execPath,'--input-type=module','-e',check),host.invoke('world',operation,input).buildDigest);
    }
    const forest = "import {invoke,writeBundle} from '@game-anything/world'; import landscape from '@game-anything/world/landscape.json' with {type:'json'}; import stands from '@game-anything/world/stands.json' with {type:'json'}; import stacks from '@game-anything/world/stacks.json' with {type:'json'}; const bundle=invoke('woodland',{landscape:{...landscape,stacks,stackCollision:{layer:4,depth:3,freeboard:1}},...stands,treeProxy:'morph',morphRoadDistance:12}); writeBundle('../runtime/forest',bundle); console.log(bundle.buildDigest)";
    const example = key=>JSON.parse(fs.readFileSync(path.join(stage,key+'.json')));
    const street = `import {invoke} from '@game-anything/world';
      import landscape from '@game-anything/world/landscape.json' with {type:'json'};
      import frontage from '@game-anything/world/frontage.json' with {type:'json'};
      console.log(invoke('frontage',{landscape,frontage}).buildDigest)`;
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',street),
      host.invoke('world','frontage',{landscape:example('landscape'),frontage:example('frontage')}).buildDigest);
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',forest),host.invoke('world','woodland',{landscape:{...example('landscape'),stacks:example('stacks'),stackCollision:{layer:4,depth:3,freeboard:1}},...example('stands'),treeProxy:'morph',morphRoadDistance:12}).buildDigest);
    const islands = `import {invoke,writeBundle} from '@game-anything/world';
      import {benchmark} from '@game-anything/world/offscreen';
      if(typeof benchmark !== 'function') throw Error('missing offscreen runner');
      import chart from '@game-anything/world/archipelago.json' with {type:'json'};
      import harbour from '@game-anything/world/coast.json' with {type:'json'};
      const regions=chart.regions.slice(0,2);
      regions[1].scene='forest/batched_coast/district.scn';
      writeBundle('../runtime/atlas',invoke('archipelago',{...chart,regions}));
      writeBundle('../runtime/harbour',invoke('coast',{...harbour,sharedRuntime:'res://atlas'}));`;
    run(cwd,process.execPath,'--input-type=module','-e',islands);
    const cluster = {cellSize:24,scenes:[{id:'Row',scene:'row.tscn',props:['Cart']}]};
    const bake = "import {invoke} from '@game-anything/world'; console.log(invoke('cluster',"+JSON.stringify(cluster)+").buildDigest)";
    assert.equal(run(cwd,process.execPath,'--input-type=module','-e',bake),host.invoke('world','cluster',cluster).buildDigest);
  }
  npm(cwd,'uninstall',pkg);
  assert.ok(!fs.existsSync(path.join(cwd,'node_modules',pkg)));
  console.log('isolated offline',name,expected.buildDigest);
}
const full = install('full',process.cwd());
const cli = path.join(full,'node_modules/.bin/ga');
for (const [name,op] of Object.entries(cases)) {
  const input = path.join(full,'node_modules/game-anything/harness/cli/lib/project/production/examples',name+'.json');
  const result = JSON.parse(run(full,cli,'project','invoke','--tool',name,'--operation',op,'--input',input,'--out',name,'--json'));
  assert.equal(result.buildDigest,host.invoke(name,op,JSON.parse(fs.readFileSync(input))).buildDigest);
  console.log('CLI',name,result.changed);
}
if (!packagesOnly && process.env.GA_BLENDER) {
  const args = ['project','invoke','--tool','art','--operation','prepare','--input','art/rules.json','--json'];
  const first = JSON.parse(run(full,cli,...args,'--derive','--trusted-package','--out','first'));
  const second = JSON.parse(run(full,cli,...args,'--blend','first/editable.blend','--trusted-package','--out','second'));
  assert.equal(second.report.sourceDigest,first.hashes['editable.blend']);
  console.log('Installed Blender',second.report.triangles);
  const motion = path.resolve('integrations/skills/ga-animation/kit/families/Knight.glb');
  const target = path.resolve('modes/guided/starters/3d/game/vendor/kaykit/Traveler.glb');
  const rulesFile = 'node_modules/game-anything/harness/cli/lib/project/production/examples/retarget.json';
  const imported = JSON.parse(run(full,cli,'project','invoke','--tool','art','--operation','retarget',
    '--input',rulesFile,'--motion',motion,'--target',target,'--trusted-package','--out','actor','--json'));
  assert.deepEqual(imported.report.exports.model.clips.sort(),['Celebrate','Walk']);
  fs.writeFileSync(path.join(full,'queue.json'),JSON.stringify({
    assets:[{id:'fixture',source:'first/editable.blend',rules:JSON.parse(fs.readFileSync(path.join(full,'art/rules.json')))}],
    transfers:[],
  }));
  const batch = JSON.parse(run(full,cli,'project','invoke','--tool','art','--operation','batch',
    '--input','queue.json','--trusted-package','--derive','--out','batch','--json'));
  assert.equal(batch.results[0].sourceDigest,first.hashes['editable.blend']);
  console.log('Installed transfer and batch',imported.report.exports.low.clips,batch.results[0].status);
}
npm(full,'uninstall','game-anything');
assert.ok(!fs.existsSync(cli));
if (packagesOnly) {
  for (const file of ['pager.gd','archipelago.gd','survey_islands.gd']) {
    assert.deepEqual(fs.readFileSync(path.join(runtime,'atlas',file)),fs.readFileSync(path.join(source,file)));
  }
  console.log('PACKAGES_ONLY_OK (native runtime not tested)');
  process.exit(0);
}
const engine = engineInventory({godotOnly:true}).godot.bin;
const forestRun = (script,...args)=>run(runtime,engine,'--headless','--path',runtime,
  '--fixed-fps','60','--script','forest/'+script+'.gd','--quit-after','3000','--',...args);
assert.match(forestRun('bake_coast','--grid-batch','8','8'),/COAST_BAKED/);
const pair = JSON.parse(forestRun('survey_pair','batched_coast','18','1').match(/^PAIR_SURVEY (.+)$/m)[1]);
assert.ok(pair.passed && pair.released && pair.shared_ticks>0 && pair.entries>100);
const canopy = JSON.parse(fs.readFileSync(path.join(runtime,'forest/batched_coast/sectors.json'))).canopy;
assert.ok(canopy.morphed>0 && canopy.fitted>0 && canopy.morphed+canopy.fitted===509);
console.log('After uninstall forest',pair.entries,pair.meters,canopy.morphed,canopy.fitted);
const sharedRun = (file,...args)=>run(runtime,engine,'--headless','--path',runtime,
  '--fixed-fps','60','--script',file,'--quit-after','3000','--',...args);
assert.match(sharedRun('harbour/bake_coast.gd','--grid-batch','16','28'),/COAST_BAKED/);
const channel = JSON.parse(sharedRun('atlas/survey_channel.gd','Highland','32','-160','32','-124').match(/^CHANNEL_SURVEY (.+)$/m)[1]);
assert.equal(channel.clear,true);
assert.equal(channel.travel_m,36);
console.log('After uninstall channel',channel);
const sailing = JSON.parse(sharedRun('atlas/survey_ports.gd','Harbour','Highland').match(/^PORT_SURVEY (.+)$/m)[1]);
assert.ok(sailing.passed && sailing.trips.length===2 && sailing.floor_checks>0);
console.log('After uninstall mixed islands',sailing.trips,sailing.floor_checks);
const flight = JSON.parse(sharedRun('atlas/survey_flight.gd','Harbour','Highland','Harbour',
  '--speed','120').match(/^FLIGHT_SURVEY (.+)$/m)[1]);
assert.ok(flight.passed && flight.legs.length===2 && flight.floor_checks>0);
console.log('After uninstall flight',flight.distance_m,flight.floor_checks,flight.waits);
fs.writeFileSync(path.join(runtime,'check.gd'),`extends SceneTree
func _initialize():
	call_deferred("run")
func run():
	var field = load("res://forest/shore.gd").read_field("res://forest")
	assert(field.image.get_size()==Vector2i(512,512))
	var practice = load("res://gameplay/practice.tscn").instantiate()
	root.add_child(practice)
	await physics_frame
	assert(practice.get_node("Fighter").combat.health == 100)
	print("UNINSTALLED_OK")
	quit()
`);
const log = run(runtime,engine,'--headless','--path',runtime,'--script','check.gd','--quit-after','30');
assert.match(log,/UNINSTALLED_OK/);
assert.match(log,/Godot Engine/);
console.log('After uninstall',log);
