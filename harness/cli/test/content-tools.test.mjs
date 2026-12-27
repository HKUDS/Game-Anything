import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { deriveAsset } from '../lib/project/production/blender.mjs';
import { projectHost, openGodot } from '../lib/project/index.mjs';
import { writeBundle, digest } from '../lib/project/production/common.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

const host = projectHost();
const sample = name => JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
const operations = { gameplay:'practice', world:'layout', narrative:'quest', economy:'audit', art:'prepare' };
const generate = (name, input = sample(name)) => host.invoke(name,operations[name],input);
const data = (result,name) => JSON.parse(result.files.find(f => f.name === name).content);
const godot = engineInventory({godotOnly:true}).godot?.bin;
const blender = process.env.GA_BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';
function workspace(t) {
  const base = fs.mkdtempSync(path.join(process.env.GA_TEST_DIR || os.tmpdir(),'ga-content-'));
  if (!process.env.GA_TEST_DIR) t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  return base;
}
function exec(bin,args,expected=0) {
  const r = spawnSync(bin,args,{encoding:'utf8',timeout:60000});
  const log = r.stdout + r.stderr;
  assert.equal(r.status,expected,log);
  if (!expected) assert.doesNotMatch(log,/ERROR:|Error:/);
  return log;
}
function run(root,script,token,rate=60) {
  fs.copyFileSync(new URL('./production/'+script+'.gd',import.meta.url), path.join(root,'probe.gd'));
  const log = exec(godot,['--headless','--path',root,'--fixed-fps',String(rate),'--quit-after','2400','--script','probe.gd']);
  assert.doesNotMatch(log,/instances were leaked/);
  assert.ok(log.includes(token),log);
  console.log(rate,log);
}

test('strict inputs, event validation and deterministic bundles', t => {
  for (const name in operations) {
    assert.deepEqual(generate(name), generate(name));
    assert.throws(() => generate(name,{...sample(name),x:1}),/Unknown field/);
  }
  const move = sample('gameplay');
  assert.equal(host.invoke('gameplay','move',move).files.length,2);
  assert.throws(() => generate('gameplay',{...move,cancel:[3,2]}),/Cancel/);
  assert.throws(() => deriveAsset(sample('art'),'unused'),/trusted-package/);
  const locked = sample('narrative');
  locked.nodes[1].requires = ['battery'];
  assert.throws(() => generate('narrative',locked),/Unreachable prerequisites/);
  const story = sample('narrative');
  assert.throws(() => generate('narrative',{...story,en:story.en.slice(1)}),/Missing en bell/);
  story.sounds[0].material = 'wood';
  assert.throws(() => generate('narrative',story),/Wrong material bell/);
  const orphan = sample('narrative');
  orphan.nodes[0].next = ['rescue'];
  assert.throws(() => generate('narrative',orphan),/Orphan node pursue/);
  const loop = sample('narrative');
  loop.nodes[1].next = ['dock'];
  assert.throws(() => generate('narrative',loop),/Loop/);
  loop.nodes[0].exit = 'pursue';
  generate('narrative',loop);
  const stream = sample('stream');
  stream.sectors[0].scene = '../danger.tscn';
  assert.throws(() => host.invoke('world','stream',stream),/scene/);
  const zone = sample('world');
  zone.obstacles.push({id:'crate',center:[0,1,-6],size:[1,2,2]});
  assert.deepEqual(generate('world',zone).warnings,['Blocked Pier_1 by crate','Occluded exit by crate']);
  zone.routes[0].width = 6;
  assert.throws(() => generate('world',zone),/Protected lamp/);
  const output = path.join(workspace(t),'bundle');
  writeBundle(output,generate('world'));
  assert.throws(() => writeBundle(output,generate('art')),/already exists/);
});

test('ledger prefixes, edits, duplicate rewards and exact units', () => {
  const input = sample('economy');
  const result = data(generate('economy'), 'audit.json');
  assert.equal(result.before.firstShortages[0].cell,'/ledger/2/amount');
  assert.equal(result.before.closing['repair/charge'],-1);
  assert.equal(result.after.closing['repair/charge'],0);
  assert.equal(result.after.closing['detour/charge'],6);
  assert.deepEqual(result.differences[0].after.affordable,['slash']);
  input.ledger[0].amount = 0;
  assert.equal(data(generate('economy',input),'audit.json').before.firstShortages[0].shortage,7);
  input.ledger[1].key = 'initial';
  assert.throws(() => generate('economy',input),/Duplicate award/);
  input.ledger[0].amount = 0.005;
  assert.throws(() => generate('economy',input),/integer/);
  delete input.ledger[0].amount;
  assert.throws(() => generate('economy',input),/Missing amount/);
});

test('Godot practice, both routes, saved branches and scoped resize in two projects',{skip:!godot}, t => {
  const base = workspace(t);
  for (const name of ['Harbor','Mountain']) {
    const root = path.join(base,name);
    if (name === 'Harbor') fs.cpSync(new URL('../lib/project/harbor',import.meta.url),root,{recursive:true});
    else {
      fs.mkdirSync(root);
      fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n[application]\nconfig/name="Mountain"\nrun/main_scene="res://combat/practice.tscn"\n');
    }
    for (const [tool,dir] of Object.entries({gameplay:'combat',world:'zone',economy:'balance',narrative:'story'})) {
      writeBundle(path.join(root,dir),generate(tool));
    }
    writeBundle(path.join(root,'regions'),host.invoke('world','stream',sample('stream')));
    const clips = path.join(root,'story/sounds.json');
    const sounds = JSON.parse(fs.readFileSync(clips));
    sounds[2].clip = 'missing.wav';
    fs.writeFileSync(clips,JSON.stringify(sounds));
    const file = path.join(root,'zone/district.tscn');
    fs.appendFileSync(file,'[node name="Lamp" type="Marker3D" parent="."]\nposition = Vector3(-3,1,-6)\n');
    const original = fs.readFileSync(file);
    run(root,'probe','PRODUCTION_OK',30);
    const zone = sample('world');
    zone.previous = data(generate('world',zone),'layout.json').segments;
    assert.equal(generate('world',zone).files.some(f => f.name === 'resize.json'),false);
    zone.routes[0].width = name === 'Harbor' ? 3 : 4;
    const input = data(generate('world',zone),'resize.json');
    assert.equal(input.ops.length,2);
    input.scene = 'zone/district.tscn';
    const project = openGodot(root,{trusted:true,dataDir:path.join(base,'data')});
    const plan = project.plan({input});
    project.apply({plan});
    project.verify({change:plan.id});
    for (const fps of [60,120]) run(root,'probe','PRODUCTION_OK',fps);
    project.revert({change:plan.id});
    assert.deepEqual(fs.readFileSync(file),original);
  }
});

test('Blender source, reimport, overrides, broken rig and texture',{skip:!godot || !fs.existsSync(blender)}, t => {
  const base = workspace(t);
  const args = ['-b','--factory-startup','--disable-autoexec','--python-exit-code','5'];
  function derive(name,source,rules=sample('art'),error) {
    const dir = path.join(base,name);
    writeBundle(dir,generate('art',rules));
    const log = exec(blender,[...args,'--python',path.join(dir,'derive.py'),'--',...(source?[source]:[])],error?5:0);
    if (error) {
      assert.match(log,error);
      assert.ok(!fs.existsSync(path.join(dir,'model.glb')));
    } else {
      assert.match(log,/GA_DERIVED/);
      const counts = JSON.parse(fs.readFileSync(path.join(dir,'budget.json'))).triangles;
      assert.ok(counts.model > counts.low && counts.low > 0);
    }
    return dir;
  }
  const generated = derive('generated');
  const source = path.join(generated,'editable.blend'), hash = digest(fs.readFileSync(source));
  derive('broken',source,{...sample('art'),bones:['Root','Elbow']},/Missing bones: Elbow/);
  const bad = path.join(base,'broken.blend');
  exec(blender,[...args,source,'--python-expr', 'import bpy; i=bpy.data.images.new("Absent",width=1,height=1); i.use_fake_user=True; i.source="FILE"; i.filepath="//absent.png"; bpy.ops.wm.save_as_mainfile(filepath='+JSON.stringify(bad)+')']);
  derive('texture',bad,sample('art'),/Missing texture Absent/);
  const renamed = derive('renamed',source,{...sample('art'),bones:['Root','Lens'],remap:[{source:'Beacon',target:'Lens'}]});
  assert.ok(fs.readFileSync(path.join(renamed,'model.glb')).includes(Buffer.from('"Lens"')));
  const edited = path.join(base,'artist.blend');
  exec(blender,[...args,source,'--python-expr','import bpy; mesh=bpy.data.objects["BeaconShell"].data; [setattr(v.co,"x",v.co.x*2) for v in mesh.vertices]; bpy.ops.wm.save_as_mainfile(filepath='+JSON.stringify(edited)+')']);
  const editedHash = digest(fs.readFileSync(edited));
  const imported = derive('reimport',edited);
  assert.equal(digest(fs.readFileSync(edited)),editedHash);
  assert.notEqual(digest(fs.readFileSync(path.join(imported,'model.glb'))),digest(fs.readFileSync(path.join(generated,'model.glb'))));
  assert.equal(digest(fs.readFileSync(source)),hash);
  for (const name of ['Port','Mine']) {
    const root = path.join(base,name), dest = path.join(root,'art');
    fs.mkdirSync(dest,{recursive:true});
    fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
    for (const file of ['asset.gd','pulse.gdshader','asset.tscn']) fs.copyFileSync(path.join(generated,file),path.join(dest,file));
    const scene = path.join(dest,'asset.tscn');
    fs.writeFileSync(scene,fs.readFileSync(scene,'utf8').replace('[node name="Asset"','[sub_resource type="StandardMaterial3D" id="red"]\nalbedo_color = Color(1,0,0,1)\n[node name="Asset"').replace('script = ExtResource("1")','script = ExtResource("1")\npaint = SubResource("red")'));
    for (const dir of [generated,imported]) {
      for (const file of ['model.glb','low.glb']) fs.copyFileSync(path.join(dir,file),path.join(dest,file));
      fs.writeFileSync(path.join(root,'width.txt'),dir === generated ? '0.6' : '1.2');
      exec(godot,['--headless','--path',root,'--import']);
      run(root,'art','ART_OK');
    }
  }
});
