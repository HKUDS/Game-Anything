import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openUnity, projectHost } from '../lib/project/index.mjs';
import { prepare, settings } from '../lib/project/unity/request.mjs';
import { testResult } from '../lib/project/unity/engine.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const scene = 'Assets/Level 甲.unity';
const prefab = 'Assets/Base.prefab';
const guid = '1'.repeat(32);
const ref = '2'.repeat(32);
const input = { scene, enabled: true };
const exit = n => e => e.exit === n;
const original = '\ufeff%YAML 1.1\r\nEditorBuildSettings:\r\n  m_Scenes:\r\n  - enabled: 0\r\n    path: ' +
  scene + '\r\n    guid: ' + guid + '\r\n  m_configObjects: {}\r\n';

function fixture(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ga unity-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'Project');
  const dataDir = path.join(base, 'evidence');
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  function write(name, text) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  write('ProjectSettings/ProjectVersion.txt', 'm_EditorVersion: 6000.3.31f1\n');
  write('Packages/manifest.json', '{"dependencies":{"com.unity.test-framework":"1.4.5"}}');
  write(scene, '%YAML 1.1\n  m_SourcePrefab: {fileID: 100100000, guid: ' + ref + ', type: 3}\n');
  write(scene + '.meta', 'guid: ' + guid);
  write(prefab, '%YAML 1.1\n  m_Name: Manual\n');
  write(prefab + '.meta', 'guid: ' + ref);
  write(settings, original);
  write('Library/ignored', 'cache');
  function run(action, flags = [], status = 0) {
    const r = spawnSync(process.execPath, [cli, 'unity', action, root, ...flags, '--json'], {
      env: { ...process.env, GA_PROJECT_DATA: dataDir, GA_UNITY_EDITOR: path.join(base, 'missing') }, encoding: 'utf8' });
    assert.equal(r.status, status, r.stderr + r.stdout);
    return JSON.parse(r.stdout);
  }
  return { root, base, dataDir, write, read, run, sdk: openUnity(root, { dataDir }) };
}

test('Unity adapter discovery, CLI and SDK static dependency graph', t => {
  const { root, sdk, run, write, dataDir } = fixture(t);
  assert.equal(projectHost().open(root).inspect().project.adapter, 'unity');
  assert.deepEqual(run('inspect'), sdk.inspect());
  assert.deepEqual(sdk.inspect().buildScenes, [{ path: scene, enabled: false }]);
  assert.ok(!sdk.inspect().files.includes('Library/ignored'));
  assert.deepEqual(run('deps', ['--asset', scene]).edges, [{ source: scene, target: prefab, guid: ref }]);
  write('Assets/Other.meta', 'guid: ' + ref);
  assert.deepEqual(sdk.deps().duplicates, [ref]);
  assert.equal(sdk.deps().unresolved.length, 1);
  assert.throws(() => sdk.import(), exit(3));
  assert.ok(!fs.existsSync(dataDir));
  assert.equal(run('import', ['--trusted-package'], 3).exit, 3);
});

test('offline CLI settings preview, exact bytes, SDK apply and CLI recovery', t => {
  const { sdk, base, read, run } = fixture(t);
  const request = path.join(base, 'input.json'), output = path.join(base, 'plan.json');
  fs.writeFileSync(request, JSON.stringify(input));
  const plan = run('settings', ['--input', request, '--out', output]);
  assert.deepEqual(plan.scope, [settings]);
  assert.equal(read(settings), original);
  assert.equal(sdk.apply({ plan }).status, 'applied');
  assert.equal(read(settings), original.replace('enabled: 0', 'enabled: 1'));
  assert.equal(run('verify', ['--change', plan.id]).status, 'verified');
  assert.equal(run('revert', ['--change', plan.id]).status, 'reverted');
  assert.equal(read(settings), original);
});

test('tampering, changed files, live editor and later hand edits stop writes', t => {
  const { sdk, read, write, root } = fixture(t);
  const plan = sdk.settings({ input });
  assert.throws(() => sdk.apply({ plan: { ...plan, scope: [scene] } }), exit(4));
  write('Temp/UnityLockfile', '');
  assert.throws(() => sdk.apply({ plan }), exit(4));
  fs.unlinkSync(path.join(root, 'Temp/UnityLockfile'));
  write('Assets/new.txt', 'manual');
  assert.throws(() => sdk.apply({ plan }), exit(4));
  fs.unlinkSync(path.join(root, 'Assets/new.txt'));
  write(prefab, 'manual');
  assert.throws(() => sdk.apply({ plan }), exit(4));
  const fresh = sdk.settings({ input });
  sdk.apply({ plan: fresh });
  write(settings, 'manual');
  assert.throws(() => sdk.revert({ change: fresh.id }), exit(4));
  assert.equal(read(settings), 'manual');
  assert.equal(read(prefab), 'manual');
});

test('reject duplicate, unsafe or ambiguous requests and broken GUIDs', t => {
  const { sdk, write, root } = fixture(t);
  const files = sdk.inspect().files;
  const op = { path: 'Root/Child', component: 'Transform', property: 'm_LocalPosition.x', value: '3.5' };
  const edit = ops => prepare('plan', { input: { asset: prefab, ops } }, files);
  assert.equal(edit([op]).ops[0].property, op.property);
  for (const ops of [[op, op], [{ ...op, property: 'm_Script' }], [{ ...op, value: 1 }], []])
    assert.throws(() => edit(ops), exit(2));
  assert.throws(() => prepare('tree', { asset: '../Bad.unity' }, files), exit(2));
  write(scene + '.meta', 'guid: ' + ref);
  assert.throws(() => sdk.settings({ input }), exit(4));
  fs.symlinkSync(path.join(root, settings), path.join(root, 'Assets', 'External'));
  assert.throws(() => sdk.inspect(), exit(4));
});

test('Unity Test Framework needs nonempty, complete passing results', () => {
  const good = '<test-run passed="1" failed="0" result="Passed"><test-case result="Passed"/></test-run>';
  assert.equal(testResult(good).passed, 1);
  for (const xml of [good.replace('1','0'), good.replace('0','1'), '', good.slice(0,-5), good.replace('test-case','test-suite')])
    assert.throws(() => testResult(xml), exit(5));
});

test('offline text records preserve signed file IDs and avoid exposing package locations', t => {
  const { sdk, write, run } = fixture(t);
  write('Packages/packages-lock.json', JSON.stringify({ dependencies: {
    external: { source: 'git', version: 'https://private.example/repo', depth: 0 },
    installed: { source: 'registry', version: '1.2.3', depth: 0 },
  } }));
  const { packageLock } = sdk.inspect();
  assert.equal(packageLock[0].version, null);
  assert.equal(packageLock[1].version, '1.2.3');
  const id = '-8000111222333444555';
  write(scene, '%YAML 1.1\n--- !u!1001 &' + id + '\nPrefabInstance:\n  m_SourcePrefab: {fileID: 100100000, guid: ' +
    ref + ', type: 3}\n--- !u!4 &155 stripped\nTransform:\n  m_PrefabInstance: {fileID: ' + id + '}\n');
  const { objects } = run('records', ['--asset', scene]);
  assert.equal(objects[0].source, ref);
  assert.equal(objects[0].id, id);
  assert.equal(objects[1].instance, id);
  assert.equal(objects[1].stripped, true);
  write(scene, 'binary');
  assert.throws(() => sdk.records({ asset: scene }), exit(3));
});

test('instantiate operation binds a saved prefab, metadata must be complete and unique', async t => {
  const { validateMetadata } = await import('../lib/project/unity/engine.mjs');
  const { sdk, root, write } = fixture(t);
  const files = sdk.inspect().files;
  const hashes = Object.fromEntries(files.map(f => [f, true]));
  const op = { path: 'Root/Parent', name: 'Child', instance: prefab };
  const plan = (ops, asset = scene) => prepare('plan', { input: { asset, ops } }, files);
  assert.equal(plan([op]).ops[0].name, 'Child');
  assert.throws(() => plan([op], prefab), exit(2));
  assert.throws(() => plan([op, op]), exit(2));
  assert.throws(() => plan([{ ...op, name: '../unsafe' }]), exit(2));
  assert.equal(validateMetadata(root, hashes).get(ref), prefab);
  assert.throws(() => validateMetadata(root, { ...hashes, 'Assets/Other.cs': true }), exit(4));
  write(prefab + '.meta', 'guid: ' + guid);
  assert.throws(() => validateMetadata(root, hashes), exit(4));
});

test('damaged staged bytes cannot be applied, unrelated manual changes survive rollback', t => {
  const { read, write, sdk } = fixture(t);
  const plan = sdk.settings({ input });
  fs.writeFileSync(plan.diff.stagedFile, 'broken');
  assert.throws(() => sdk.apply({ plan }));
  assert.equal(read(settings), original);
  const next = sdk.settings({ input });
  sdk.apply({ plan: next });
  write(scene, 'new independent work');
  assert.throws(() => sdk.verify({ change: next.id }), exit(4));
  sdk.revert({ change: next.id });
  assert.equal(read(settings), original);
  assert.equal(read(scene), 'new independent work');
});

test('reload verifies edit identities and unselected instance state', async () => {
  const { verifyReload } = await import('../lib/project/unity/engine.mjs');
  const op = { path: 'Left', component: 'GameObject', property: 'm_IsActive', value: 'false' };
  const req = { ops: [op, { path: 'Left', name: 'Child', instance: prefab }] };
  const result = { guid, protectedInstances: [ref], edits: [
    { ...op, after: 'false' }, { path: 'Left/Child', component: '', property: 'instance', after: ref + ':1' },
  ] };
  verifyReload(req, result, structuredClone(result));
  for (const mutate of [
    r => r.protectedInstances.pop(), r => r.protectedInstances[0] = guid, r => r.guid = ref,
    r => r.edits[0].path = 'Right', r => r.edits[1].after = guid + ':1', r => r.edits.reverse(),
  ]) {
    const reopened = structuredClone(result);
    mutate(reopened);
    assert.throws(() => verifyReload(req, result, reopened), exit(5));
  }
});

test('player receipts require the expected initial scene and enough actual frames', async () => {
  const { verifyFrame } = await import('../lib/project/unity/engine.mjs');
  const receipt = { initialScene: scene, activeScene: 'Assets/Next.unity', frames: 20 };
  verifyFrame(receipt, scene, 20);
  for (const invalid of [{ frames: Infinity }, { frames: 19 }, { initialScene: 'Assets/Other.unity' }, { activeScene: null }])
    assert.throws(() => verifyFrame({ ...receipt, ...invalid }, scene, 20), exit(5));
});
