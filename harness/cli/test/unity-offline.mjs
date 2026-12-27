// Optional integration check for the macOS Unity 6.3 editor layout. No project execution.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openUnity } from '../lib/project/index.mjs';

const editor = fs.realpathSync(process.env.GA_UNITY_EDITOR);
const version = execFileSync(editor, ['-version'], { encoding: 'utf8', timeout: 10000 }).trim();
assert.match(version, /^6000\.3\.\d+f\d+$/);
const resources = path.resolve(path.dirname(editor), '../Resources');
const scripting = path.join(resources, 'Scripting');
const modules = path.join(scripting, 'Managed/UnityEngine');
const mono = path.join(scripting, 'MonoBleedingEdge/lib/mono/4.5');
const refs = fs.readdirSync(modules).filter(n => n.endsWith('.dll')).map(n => path.join(modules, n));
for (const name of ['mscorlib.dll','System.dll','System.Core.dll','Facades/netstandard.dll']) refs.push(path.join(mono, name));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-unity-offline-'));
const local = name => fileURLToPath(new URL(name, import.meta.url));
const src = '../lib/project/unity/';
try {
  const cache=path.join(resources,'PackageManager/ProjectTemplates/libcache');
  const input=fs.existsSync(cache) && fs.readdirSync(cache).map(n=>path.join(cache,n,'ScriptAssemblies/Unity.InputSystem.dll')).find(n=>fs.existsSync(n));
  for (const [name, ...sources] of [
    ['Editor', local(src + 'GaBridge.cs'), local('fixtures/unity/GaFixture.cs')],
    ['Runtime',local('../lib/runtime/GaRuntime.cs')],
    ...(input ? [['Keyboard','-define:ENABLE_INPUT_SYSTEM','-r:'+input,local('../lib/runtime/GaRuntime.cs')]] : []),
    ['Run', local(src + 'GaFrame.cs')],
    ['Capture', '-define:GA_CAPTURE', local(src + 'GaFrame.cs')],
  ]) {
    const runtime = path.join(scripting, 'NetCoreRuntime');
    execFileSync(path.join(runtime, 'dotnet'), [path.join(scripting, 'DotNetSdkRoslyn/csc.dll'),
      '-nologo', '-nostdlib', '-target:library', '-nowarn:0649', '-out:' + name + '.dll',
      ...refs.map(f => '-r:' + f), ...sources], { cwd: work, stdio: 'inherit',
      env: { ...process.env, DOTNET_ROOT: runtime, DOTNET_CLI_HOME: work, DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
    assert.ok(fs.statSync(path.join(work, name + '.dll')).size);
    console.log(version, name, 'compiled');
  }
  const templates = path.join(resources, 'PackageManager/ProjectTemplates');
  const packages = fs.readdirSync(templates).filter(n => n.endsWith('.tgz'));
  assert.ok(packages.length);
  for (const name of packages) {
    const folder = fs.mkdtempSync(path.join(work, 'template-'));
    execFileSync('tar', ['-xzf', path.join(templates, name), '-C', folder, 'package/ProjectData~']);
    const root = path.join(folder, 'package/ProjectData~');
    const pin = path.join(root, 'ProjectSettings/ProjectVersion.txt');
    if (!fs.existsSync(pin)) fs.writeFileSync(pin, 'm_EditorVersion: ' + version + '\n');
    const sdk = openUnity(root, { dataDir: path.join(work, 'journal') });
    const { scenes, buildScenes } = sdk.inspect();
    assert.ok(scenes.length && buildScenes.length);
    const counts = scenes.map(asset => sdk.records({ asset }).objects.length);
    const edges = sdk.deps().edges.length;
    const settings = path.join(root, 'ProjectSettings/EditorBuildSettings.asset');
    const bytes = fs.readFileSync(settings);
    const { path: scene, enabled } = buildScenes[0];
    const plan = sdk.settings({ input: { scene, enabled: !enabled } });
    sdk.apply({ plan });
    assert.equal(sdk.inspect().buildScenes[0].enabled, !enabled);
    sdk.verify({ change: plan.id });
    sdk.revert({ change: plan.id });
    assert.deepEqual(fs.readFileSync(settings), bytes);
    console.log(JSON.stringify({ name, counts, edges, restored: true }));
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
