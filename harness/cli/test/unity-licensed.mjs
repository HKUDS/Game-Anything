// Explicit opt-in acceptance. Never run a licensed editor during normal unit tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { engineInventory } from '../lib/doctor-engines.mjs';
import { openUnity } from '../lib/project/index.mjs';

const { editor } = engineInventory().unity;
assert.ok(editor?.supported, 'Set GA_UNITY_EDITOR to an activated Unity 6 editor');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-unity-'));
console.log('Acceptance project and evidence', base);
const root = path.join(base, 'Project');
function write(name, text) {
  fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  fs.writeFileSync(path.join(root, name), text);
}
write('ProjectSettings/ProjectVersion.txt', 'm_EditorVersion: ' + editor.version + '\n');
write('Packages/manifest.json', JSON.stringify({ dependencies: {
  'com.unity.modules.jsonserialize': '1.0.0', 'com.unity.modules.imageconversion': '1.0.0',
  'com.unity.test-framework': process.env.GA_UNITY_TEST_FRAMEWORK ?? '1.4.5',
} }));
write('Assets/Editor/GaFixture.cs', fs.readFileSync(new URL('fixtures/unity/GaFixture.cs', import.meta.url)));
for (const mode of ['EditMode', 'PlayMode']) {
  write('Assets/' + mode + '/' + mode + '.asmdef', JSON.stringify({
    name: 'Ga' + mode, optionalUnityReferences: ['TestAssemblies'], includePlatforms: mode === 'EditMode' ? ['Editor'] : [],
  }));
  const check = mode === 'EditMode'
    ? 'Assert.IsNotNull(UnityEditor.AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Base.prefab"));'
    : 'Assert.IsTrue(Application.isPlaying); var obj = new GameObject("Probe"); obj.SetActive(false); Assert.IsFalse(obj.activeInHierarchy); Object.Destroy(obj);';
  write('Assets/' + mode + '/Check.cs', 'using NUnit.Framework; using UnityEngine; public class ' + mode +
    'Check { [Test] public void ValidateProject() { ' + check + ' } }');
}
execFileSync(editor.bin, ['-batchmode', '-nographics', '-quit', '-projectPath', root, '-executeMethod',
  'GaFixture.Create', '-logFile', path.join(base, 'fixture.log')], { timeout: 600000 });
const sdk = openUnity(root, { trusted: true, dataDir: path.join(base, 'evidence') });
const scene = 'Assets/Example.unity';
const prefab = 'Assets/Base.prefab';
const variant = 'Assets/Variant.prefab';
const read = name => fs.readFileSync(path.join(root, name));
const original = read(prefab);
const source = read(scene);
const before = read(variant);
const tree = asset => sdk.tree({ asset }).result.items;
function active(items, name) {
  return items.find(i => i.path === name && i.type === 'UnityEngine.GameObject').fields.find(f => f.property === 'm_IsActive').value;
}
assert.ok(sdk.import().result.assets.includes(prefab));
assert.ok(sdk.resource({ asset: variant }).result.assets.includes(prefab));
for (const [asset, node] of [[variant, 'Variant'], [scene, 'Left']]) {
  const input = { asset, ops: [{ path: node, component: 'GameObject', property: 'm_IsActive', value: 'false' }] };
  if (asset === scene) input.ops.push({ path: node, name: 'Child', instance: prefab });
  const plan = sdk.plan({ input });
  assert.deepEqual(plan.scope, [asset]);
  assert.deepEqual(plan, JSON.parse(JSON.stringify(plan)), "SDK preview must match its persisted form");
  sdk.apply({ plan });
  const change = plan.id;
  sdk.verify({ change });
  const items = tree(asset);
  assert.equal(active(items, node), 'false');
  if (asset === scene) {
    assert.equal(plan.diff.protectedInstances, 1);
    assert.equal(active(items, 'Right'), 'true');
    assert.ok(items.some(i => i.path === 'Left/Child' && i.source === prefab));
  }
  assert.deepEqual(read(prefab), original);
  sdk.check({ change });
  if (asset === scene) {
    for (const platform of ['EditMode','PlayMode']) assert.ok(sdk.test({ platform, change }).result.passed > 0);
    assert.ok(sdk.build({ change }).result.binaryDigest);
    assert.equal(sdk.run({ change, frames: 5 }).result.initialScene, scene);
    const capture = sdk.capture({ change, scene, frames: 5 });
    assert.equal(capture.result.activeScene, scene);
    assert.ok(capture.artifacts.some(f => f.endsWith('.png') && fs.statSync(f).size > 0));
  }
  sdk.revert({ change });
  assert.deepEqual(read(scene), source);
  assert.deepEqual(read(variant), before);
}
if (process.env.GA_UNITY_RUNTIME_TEST === "1") {
  const {verifyPlayer} = await import("./fixtures/unity/runtime.mjs");
  await verifyPlayer(root, base);
}
console.log('Unity acceptance passed', base);
