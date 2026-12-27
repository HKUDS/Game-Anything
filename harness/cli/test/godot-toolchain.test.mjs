import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openGodot } from '../lib/project/native/index.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';
import { prepare } from '../lib/project/native/request.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const engine = engineInventory({ godotOnly: true }).godot;
const native = { skip: !engine?.supported && 'Requires Godot 4.3+' };
const scene = '关卡/空间.tscn';
const material = { new: 'StandardMaterial3D', properties: { albedo_color: [0.2, 0.5, 0.8, 1] } };
const input = { scene, ops: [
  { op: 'set', node: 'Marker', properties: { position: [2, 3, 4] } },
  { op: 'create', parent: '.', name: 'Body', type: 'StaticBody3D' },
  { op: 'create', parent: 'Body', name: 'Visual', type: 'MeshInstance3D',
    properties: { mesh: { load: 'triangle.obj' }, material_override: material } },
  { op: 'create', parent: 'Body', name: 'Collider', type: 'CollisionShape3D',
    properties: { shape: { new: 'BoxShape3D', properties: { size: [2, 1, 3] } } } },
  { op: 'instance', parent: '.', name: 'Prop', scene: 'prop.tscn', properties: { position: [5, 0, 1] } },
  { op: 'create', parent: '.', name: 'Logic', type: 'Node', properties: { script: { load: 'logic.gd' }, count: 8 } },
  { op: 'create', parent: '.', name: 'Player', type: 'AnimationPlayer' },
  { op: 'animation', node: 'Player', name: 'lift', target: 'Body', property: 'position',
    keys: [[0, [0, 0, 0]], [1, [0, 4, 0]]] },
] };
const read = name => fs.readFileSync(name, 'utf8');
const exit = n => error => error.exit === n;

function workspace(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-native-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'Example Project');
  const dataDir = path.join(base, 'data');
  fs.mkdirSync(path.join(root, '关卡'), { recursive: true });
  const write = (name, s) => fs.writeFileSync(path.join(root, name), s);
  write('project.godot', 'config_version=5\n[application]\nconfig/name="Example"\nrun/main_scene="res://' + scene + '"\n');
  write(scene, '[gd_scene format=3]\n[node name="Root" type="Node3D"]\n[node name="Marker" type="Marker3D" parent="."]\n');
  write('prop.tscn', '[gd_scene format=3]\n[node name="Prop" type="Node3D"]\n[node name="HandPlaced" type="Node" parent="."]\n');
  write('triangle.obj', 'o Triangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
  write('logic.gd', 'extends Node\n@export var count: int = 1\nfunc _ready():\n\tcount += 1\n');
  const open = (trusted = true) => openGodot(root, { dataDir, trusted });
  const call = (code, action, ...args) => {
    const r = spawnSync(process.execPath, [cli, 'godot', action, root, '--json', ...args], {
      encoding: 'utf8', env: { ...process.env, GA_PROJECT_DATA: dataDir },
    });
    assert.equal(r.status, code, r.stderr + r.stdout);
    return JSON.parse(r.stdout);
  };
  return { open, call, root, base, write, target: path.join(root, scene) };
}

test('static inspection, trust boundary, links and invalid operations', t => {
  const { open, call, root } = workspace(t);
  const p = open(false);
  assert.equal(call(0, 'inspect').project.entry, 'res://' + scene);
  assert.throws(() => p.plan({ input }), exit(3));
  call(3, 'tree');
  assert.throws(() => prepare('test', { input: { checks: [] } }), exit(2));
  for (const bad of [{ ...input, scene: '../x.tscn' }, { scene, ops: [{ op: 'exec' }] },
    { scene, ops: [{ op: 'set', node: '../other', properties: { visible: false } }] },
    { scene, ops: [{ op: 'set', node: '.', properties: { script: { load: 'res://../x.gd' } } }] }]) {
    assert.throws(() => prepare('plan', { input: bad }), exit(2));
  }
  fs.symlinkSync('logic.gd', path.join(root, 'link.gd'));
  assert.throws(() => p.inspect(), exit(4));
});

test('import model, edit scene with resources, reload, run assertions and restore via CLI', native, t => {
  const { open, call, root, base, target } = workspace(t);
  const before = read(target);
  const parent = read(path.join(root, 'prop.tscn'));
  const p = open();
  assert.ok(p.import().imported.some(file => file.includes('triangle')));
  const plan = p.plan({ input });
  assert.deepEqual(plan.scope, [scene]);
  assert.equal(plan.diff.nodes.length, input.ops.length);
  assert.equal(read(target), before);
  assert.ok(!fs.existsSync(path.join(root, '.godot')));
  assert.throws(() => p.apply({ plan: { ...plan, scope: ['prop.tscn'] } }), exit(4));
  const file = path.join(base, 'plan.json');
  fs.writeFileSync(file, JSON.stringify(plan));
  assert.deepEqual(call(0, 'apply', '--plan', file).changed, [scene]);
  const change = plan.id;
  assert.equal(open(false).verify({ change }).buildDigest, plan.outputDigest);
  assert.equal(read(path.join(root, 'prop.tscn')), parent);
  const tree = p.tree({ change });
  assert.ok(tree.nodes.some(n => n.path === 'Prop/HandPlaced'));
  assert.ok(tree.nodes.some(n => n.path === 'Body/Collider' && n.owner === '.'));
  assert.equal(p.resource({ resource: 'triangle.obj' }).resource.class, 'ArrayMesh');
  assert.ok(p.check({ change }).dependencies['res://' + scene].includes('res://prop.tscn'));
  const checks = [{ node: 'Logic', properties: { count: 9 } }, { node: 'Body/Visual', type: 'MeshInstance3D' }];
  assert.equal(p.test({ change, input: { frames: 2, checks } }).assertions, 2);
  assert.throws(() => p.test({ input: { checks: [{ node: 'Missing' }] } }), exit(5));
  fs.appendFileSync(target, '; manual edit');
  assert.throws(() => p.run({ change }), exit(4));
  assert.throws(() => p.revert({ change }), exit(4));
  fs.writeFileSync(target, read(plan.diff.stagedScene));
  call(0, 'revert', '--change', change);
  assert.equal(read(target), before);
});

test('invalid properties, duplicate nodes, changed dependencies and compile errors fail closed', native, t => {
  const { open, target, root, write } = workspace(t);
  const p = open();
  const before = read(target);
  for (const op of [{ op: 'set', node: '.', properties: { impossible: true } },
    { op: 'create', name: 'Marker', type: 'Node', parent: '.' }]) {
    assert.throws(() => p.plan({ input: { scene, ops: [op] } }), exit(5));
  }
  const plan = p.plan({ input: { scene, ops: [input.ops[0]] } });
  fs.appendFileSync(path.join(root, 'prop.tscn'), '; changed');
  assert.throws(() => p.apply({ plan }), exit(4));
  write('logic.gd', 'extends Node\nfunc invalid(\n');
  assert.throws(() => p.check(), exit(5));
  assert.equal(read(target), before);
});

test('inherited scene keeps original UIDs, parent bytes and manual child', native, t => {
  const { open, root, write } = workspace(t);
  const base = '[gd_scene format=3 uid="uid://bdlpfxft7mkh1"]\n[node name="Base" type="Node2D"]\n' +
    '[node name="Manual" type="Marker2D" parent="."]\nposition = Vector2(13, -24)\n';
  write('base.tscn', base);
  write('child.tscn', '[gd_scene format=3 uid="uid://chlamq20w6g0f"]\n' +
    '[ext_resource type="PackedScene" uid="uid://bdlpfxft7mkh1" path="res://base.tscn" id="1"]\n' +
    '[node name="Child" instance=ExtResource("1")]\nposition = Vector2(5, 6)\n');
  const project = open();
  const plan = project.plan({ input: { scene: 'child.tscn', ops: [
    { op: 'set', node: '.', properties: { position: [8, 9] } },
  ] } });
  project.apply({ plan });
  const child = read(path.join(root, 'child.tscn'));
  assert.match(child, /uid="uid:\/\/chlamq20w6g0f"/);
  assert.match(child, /uid="uid:\/\/bdlpfxft7mkh1"/);
  assert.match(child, /instance=ExtResource/);
  assert.equal(read(path.join(root, 'base.tscn')), base);
  project.test({ change: plan.id, input: { scene: 'child.tscn', checks: [
    { node: 'Manual', properties: { position: [13, -24] } },
    { node: '.', properties: { position: [8, 9] } },
  ] } });
});
