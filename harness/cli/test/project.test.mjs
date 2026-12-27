import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectHost } from '../lib/project/index.mjs';
import { createHost, digest, objectSchema, slots } from '../lib/project/core/index.mjs';
import { createGodot, godot } from '../lib/project/godot.mjs';
import { world } from '../lib/project/world.mjs';
import { engineInventory } from '../lib/doctor-engines.mjs';

const source = fileURLToPath(new URL('../lib/project/', import.meta.url));
const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const input = JSON.parse(fs.readFileSync(path.join(source, 'bridge.json')));
const read = file => fs.readFileSync(file, 'utf8');
const exit = code => error => error.exit === code;

function fixture(t, plugins) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-project-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'harbor');
  fs.cpSync(path.join(source, 'harbor'), root, { recursive: true });
  const dataDir = path.join(base, 'data');
  const host = projectHost({ dataDir, ...(plugins && { plugins }) });
  const project = host.open(root);
  const plan = () => project.plan('world', 'pier', input);
  return { base, root, dataDir, host, project, plan, pier: path.join(root, 'pier.tscn'), port: path.join(root, 'port.tscn') };
}

test('each slot accepts an independent operation without loading other plugins', () => {
  assert.equal(slots.length, 16);
  const schema = objectSchema({ label: { type: 'string' } });
  for (const slot of slots) {
    const plugin = { manifest: { schema: 'ga.plugin/1', id: 'demo', slot, version: '1.0.0' },
      operations: { echo: { input: schema, output: schema, handle: input => input } } };
    const host = createHost({ plugins: [plugin] });
    assert.ok(host.discover().modules.find(m => m.slot === slot).plugins.some(p => p.id === 'demo'));
    assert.deepEqual(host.invoke('demo', 'echo', { label: slot }), { label: slot });
    assert.throws(() => createHost({ plugins: [plugin, plugin] }), exit(2));
    assert.throws(() => createHost().invoke('demo', 'echo', {}), exit(3));
  }
  assert.throws(() => createHost({ plugins: [{ ...world, manifest: { ...world.manifest, id: undefined } }] }), exit(2));
  assert.throws(() => createHost({ plugins: [{ ...world, manifest: { ...world.manifest, schema: 'ga.plugin/2' } }] }), exit(2));
  assert.throws(() => createHost({ plugins: [{ ...godot, adapter: { ...godot.adapter, shell() {} } }] }), exit(2));
  assert.equal(createHost({ plugins: [world] }).invoke('world', 'pier', input).widthM, 3);
});

test('closed inputs, missing capability, local preview binding and paths', t => {
  const { root, project, plan, pier, dataDir } = fixture(t);
  for (const extra of [{ widthM: -1 }, { widthM: Infinity }, { widthM: NaN }, { anchors: [] },
    { widthM: undefined }, { protected: [] }, { path: '../pier.tscn' }, { shell: 'x' }]) {
    assert.throws(() => project.plan('world', 'pier', { ...input, ...extra }), exit(2));
  }
  assert.throws(() => createHost().open(root), exit(3));
  assert.throws(() => project.run('cross-pier'), exit(3));
  assert.throws(() => project.revert('../writer'), exit(2));
  assert.throws(() => projectHost({ dataDir: root }).open(root).plan('world', 'pier', input), exit(2));
  const p = plan();
  for (const extra of [{ scope: ['../x'] }, { operations: [] }, { outputDigest: 'x' }, { inputs: {} }]) {
    assert.throws(() => project.apply({ ...p, ...extra }), exit(4));
  }
  const other = fixture(t);
  assert.throws(() => projectHost({ dataDir }).open(other.root).apply(p), exit(4));
  fs.renameSync(pier, pier + '.old');
  fs.symlinkSync(pier + '.old', pier);
  assert.throws(() => project.apply(p), exit(4));
  fs.unlinkSync(pier);
  fs.renameSync(pier + '.old', path.join(root, 'Pier.tscn'));
  assert.throws(plan, exit(4));
});

test('manual edits, repeatable apply, no-op, lock contention and byte recovery', t => {
  const { project, plan, root, pier, port, dataDir } = fixture(t);
  fs.writeFileSync(port, read(port).replace('5, 2, -1', '6, 3, -2'));
  const dirty = path.join(root, 'draft.txt');
  fs.writeFileSync(dirty, 'unfinished');
  const before = read(pier), parent = read(port);
  const p = plan();
  assert.equal(read(pier), before);
  assert.deepEqual(p.scope, ['pier.tscn']);
  assert.equal(p.diff.modified.length, 2);
  const lock = path.join(dataDir, digest(fs.realpathSync(root)), 'writer');
  fs.writeFileSync(lock, 'other');
  assert.throws(() => project.apply(p), exit(4));
  fs.unlinkSync(lock);
  const applied = project.apply(p);
  assert.deepEqual(project.apply(p), applied);
  assert.equal(project.verify(p.id).status, 'verified');
  assert.equal(read(port), parent);
  assert.deepEqual(project.apply(plan()).changed, []);
  const undo = project.revert(p.id);
  assert.deepEqual(project.revert(p.id), undo);
  assert.throws(() => project.apply(p), exit(4));
  assert.equal(read(pier), before);
  assert.equal(read(port), parent);
  assert.equal(read(dirty), 'unfinished');
});

test('conflicts before apply, during verification and after edits never overwrite work', t => {
  const { project, plan, pier, port } = fixture(t);
  for (const file of [pier, port]) {
    const p = plan(), before = read(file);
    fs.appendFileSync(file, '; hand edit');
    assert.throws(() => project.apply(p), exit(4));
    assert.equal(read(file), before + '; hand edit');
    fs.writeFileSync(file, before);
  }
  const p = plan();
  project.apply(p);
  fs.appendFileSync(pier, '; hand edit');
  assert.throws(() => project.verify(p.id), exit(4));
  assert.throws(() => project.revert(p.id), exit(4));
  assert.throws(plan, exit(4));
  assert.match(read(pier), /hand edit$/);
});

test('a failed reload after replacement leaves a recoverable journal', t => {
  let count = 0;
  const adapter = { ...godot.adapter, saveReload: () => ++count !== 3 };
  const { project, plan, pier, host, root } = fixture(t, [world, { ...godot, adapter }]);
  const original = read(pier), p = plan();
  assert.throws(() => project.apply(p), exit(6));
  assert.notEqual(read(pier), original);
  host.open(root).revert(p.id);
  assert.equal(read(pier), original);
});

test('CLI round trip uses SDK preview and separates missing native capability', t => {
  const { root, dataDir, base, project } = fixture(t);
  function call(code, ...args) {
    const result = spawnSync(process.execPath, [cli, ...args, '--json'], {
      env: { ...process.env, GA_PROJECT_DATA: dataDir, GA_GODOT: path.join(base, 'absent') }, encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr + result.stdout);
    return JSON.parse(result.stdout);
  }
  assert.deepEqual(call(0, 'project', 'capabilities'), projectHost().discover());
  assert.deepEqual(call(0, 'project', 'inspect', root), project.inspect());
  const file = path.join(source, 'bridge.json'), out = path.join(base, 'plan.json');
  call(2, 'world', 'plan', root, '--input', file, '--out', path.join(root, 'bad.json'));
  const p = call(0, 'world', 'plan', root, '--input', file, '--out', out);
  const generic = call(0, 'project', 'plan', root, '--tool', 'world', '--operation', 'pier', '--input', file);
  assert.deepEqual({ ...generic, id: p.id }, p);
  assert.deepEqual(p.operations[0], call(0, 'project', 'invoke', '--tool', 'world', '--operation', 'pier', '--input', file));
  assert.equal(call(0, 'project', 'apply', root, '--plan', out).status, 'applied');
  assert.equal(call(0, 'project', 'verify', root, '--change', p.id).status, 'verified');
  call(3, 'project', 'run', root, '--case', 'cross-pier', '--trusted-package');
  assert.equal(call(0, 'project', 'revert', root, '--change', p.id).status, 'reverted');
});

test('native Godot crosses before, after and after undo, rejects a broken collision', t => {
  if (!engineInventory({ godotOnly: true }).godot?.supported) return t.skip('Godot unavailable');
  const { project, plan, port, pier } = fixture(t);
  fs.writeFileSync(port, read(port).replace('5, 2, -1', '6, 3, -2'));
  const run = () => project.run('cross-pier', { trusted: true });
  const initial = run(), p = plan();
  project.apply(p);
  const pinned = () => project.run('cross-pier', { trusted: true, change: p.id });
  const after = pinned();
  assert.equal(after.change, p.id);
  assert.equal(after.event.width, 3);
  assert.equal(after.event.lamp, initial.event.lamp);
  assert.equal(after.files['pier.tscn'], p.outputDigest);
  const saved = read(port);
  fs.appendFileSync(port, '; post-apply edit');
  assert.throws(pinned, exit(4));
  fs.writeFileSync(port, saved);
  project.revert(p.id);
  assert.throws(pinned, exit(4));
  assert.equal(run().buildDigest, initial.buildDigest);
  fs.writeFileSync(pier, read(pier).replace('shape = SubResource("Floor")', 'disabled = true'));
  assert.throws(run, exit(5));
});

// An independent integration using two native resources. No Harbor registrations.
function shapes(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-shapes-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'shapes'), dataDir = path.join(base, 'journal');
  fs.mkdirSync(root);
  const targets = ['visual.tres', 'collision.tres'];
  const dependencies = ['project.godot', 'check.gd'];
  const write = (file, data) => fs.writeFileSync(path.join(root, file), data);
  write('project.godot', 'config_version=5\n[application]\nconfig/name="Crate"\n');
  write('check.gd', `extends SceneTree
func _initialize():
    var visual = load("res://visual.tres")
    var collision = load("res://collision.tres")
    if visual.size == collision.size:
        print("CRATE ", visual.size.x)
    quit()
`);
  const render = (file, x) => '[gd_resource type="' + (file === targets[0] ? 'BoxMesh' : 'BoxShape3D')
    + '" format=3]\n\n[resource]\nsize = Vector3(' + x + ', 1, 1)\n';
  for (const file of targets) write(file, render(file, 1));
  const schema = objectSchema({ x: { type: 'number', minimum: 1, maximum: 5 } });
  const tool = { manifest: { schema: 'ga.plugin/1', slot: 'art', id: 'crate', version: '1.0.0' },
    operations: { resize: { input: schema, output: schema, handle: input => input } } };
  const matches = ({ names }) => targets.every(file => names.includes(file));
  const edit = {
    matches, preview: ({ x }) => ({ targets, dependencies, diff: { x }, checks: ['size'] }),
    apply: (bytes, { x }, file) => Buffer.from(render(file, x)),
    saveReload: (bytes, { x }, file) => bytes.toString() === render(file, x),
  };
  const check = { matches, files: [...targets, ...dependencies], args: ['--script', 'res://check.gd', '--quit-after', '30'],
    verify: stdout => stdout.includes('CRATE 3') && { x: 3 } };
  function open() {
    const engine = createGodot({ edits: { 'crate.resize': edit }, cases: { dimensions: check } });
    return createHost({ plugins: [tool, engine], dataDir }).open(root);
  }
  const values = () => targets.map(file => read(path.join(root, file)));
  const before = values(), after = targets.map(file => render(file, 3));
  return { open, root, dataDir, values, before, after, edit, write, targets };
}

test('project discovery excludes unmatched edits and cases, undo survives plugin removal', t => {
  const { root, dataDir, open, before, after, values } = shapes(t);
  const plain = projectHost({ dataDir }).open(root);
  assert.deepEqual(plain.inspect().supported, ['discover']);
  assert.throws(() => plain.plan('world', 'pier', input), exit(3));
  assert.throws(() => plain.run('cross-pier', { trusted: true }), exit(3));
  const project = open();
  assert.deepEqual(project.inspect().edits, ['crate.resize']);
  assert.deepEqual(project.inspect().cases, ['dimensions']);
  const p = project.plan('crate', 'resize', { x: 3 });
  assert.equal(p.schema, 'ga.operation/2');
  assert.deepEqual(values(), before);
  assert.deepEqual(project.apply(p).changed, p.scope);
  assert.deepEqual(values(), after);
  assert.equal(open().verify(p.id).buildDigest, p.outputDigest);
  assert.throws(() => plain.verify(p.id), exit(3));
  plain.revert(p.id);
  assert.deepEqual(values(), before);
});

test('multi-file preflight, partial replacement, resume and selective recovery', t => {
  const { open, before, after, values, edit, write, targets } = shapes(t);
  const project = open();
  const p = project.plan('crate', 'resize', { x: 3 });
  write(targets[1], 'manual');
  assert.throws(() => project.apply(p), exit(4));
  assert.deepEqual(values(), [before[0], 'manual']);
  write(targets[1], before[1]);
  const reload = edit.saveReload;
  let fail = true;
  edit.saveReload = (...args) => {
    if (fail && values()[0] === after[0]) { fail = false; return false; }
    return reload(...args);
  };
  assert.throws(() => project.apply(p), exit(6));
  assert.deepEqual(values(), [after[0], before[1]]);
  open().apply(p);
  assert.deepEqual(values(), after);
  write(targets[0], 'keep this');
  assert.throws(() => open().revert(p.id), exit(6));
  assert.deepEqual(values(), ['keep this', before[1]]);
  write(targets[0], after[0]);
  open().revert(p.id);
  assert.deepEqual(values(), before);
});

test('second project loads both changed resources through Godot', t => {
  if (!engineInventory({ godotOnly: true }).godot?.supported) return t.skip('Godot unavailable');
  const { open } = shapes(t);
  const project = open();
  const p = project.plan('crate', 'resize', { x: 3 });
  project.apply(p);
  const result = open().run('dimensions', { trusted: true, change: p.id });
  assert.equal(result.event.x, 3);
  for (const out of p.outputs) assert.equal(result.files[out.path], out.digest);
});
