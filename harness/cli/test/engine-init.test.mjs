import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { toolCommand } from '../../../scripts/run-tool.mjs';
import { loadEnv } from '../lib/env.mjs';
import { adoptTarget, initGame } from '../lib/init.mjs';
import { newProject } from '../lib/flow.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const repo = fileURLToPath(new URL('../../../', import.meta.url));

test('npm package includes export templates and skill references with Blender authoring scripts', () => {
  const npm = toolCommand('npm', ['pack', '--dry-run', '--json', '--ignore-scripts']);
  const result = spawnSync(npm.file, npm.args, { cwd: repo, encoding: 'utf8', shell: npm.shell });
  assert.equal(result.status, 0, result.stderr);
  const files = new Set(JSON.parse(result.stdout)[0].files.map(({ path }) => path));
  for (const required of [
    'modes/guided/starters/starter-godot/ga.json',
    'modes/guided/starters/starter-godot/engine/export_presets.cfg',
    'modes/guided/starters/starter-godot/tools/compress-web.mjs',
    'modes/guided/starters/starter-unity/ga.json',
    'modes/guided/starters/starter-unity/engine/Assets/Plugins/WebGL/GaBridge.jslib',
    'integrations/skills/ga-engine-godot/SKILL.md',
    'integrations/skills/ga-engine-unity/SKILL.md',
    'modes/guided/starters/README.md',
    'integrations/skills/ga-game-design/references/hooks.md',
    'integrations/skills/ga-art-direction/references/code-art-recipes.md',
  ]) assert.ok(files.has(required), required);
  for (const script of ['integrations/skills/ga-assets/modeling/scripts/build_asset.py',
    'integrations/skills/ga-assets/modeling/scripts/shapes.py']) assert.ok(files.has(script), script);
  for (const file of files) {
    assert.doesNotMatch(file, /^docs\//u, file);
    assert.doesNotMatch(file, /^modes\/guided\/templates\/room-management\/design\/[^/]*-target\.md$/u, file);
    assert.doesNotMatch(file, /^harness\/cli\/test\//u, file);
    assert.doesNotMatch(file, /^modes\/guided\/templates\/[^/]+\/qa\//u, file);
  }
});

test('ga init creates Unity and Godot source packages with a runnable headless environment', async (t) => {
  const workspace = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'ga-engine-init-')));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  for (const [engine, files] of [
    ['unity', ['engine/Assets/GaSample.cs', 'engine/Assets/Plugins/WebGL/GaBridge.jslib', 'engine/Assets/WebGLTemplates/GA/index.html']],
    ['godot', ['engine/sample.gd', 'engine/project.godot', 'engine/export_presets.cfg', 'engine/shell.html']],
  ]) {
    const root = path.join(workspace, engine);
    const args = [cli, 'init', root, '--engine', engine, '--id', `sample-${engine}`, '--title', 'Starter smoke test'];
    const missing = path.join(workspace, 'missing-editor');
    const result = spawnSync(process.execPath, args, {
      encoding: 'utf8',
      env: { ...process.env, GA_GODOT: missing, GA_UNITY_EDITOR: missing },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes(`created ${root}`));
    assert.ok(result.stdout.includes(`Follow ${path.join(root, 'RUN.md')}`));
    assert.match(result.stdout, /Editor executable: not found/);
    assert.match(result.stdout, engine === 'godot' ? /Web release template: not found/ : /WebGL Build Support: not found; editor activation unverified/);
    assert.match(result.stdout, /Browser entry: game\/web\/index.html pending import and export\. Playability is unverified\./);
    assert.match(result.stdout, /After export, run ga verify <dir> --only launch,render,input,determinism,i18n,env/);
    assert.doesNotMatch(result.stdout, /Play to an ending and retry/);
    const manifest = JSON.parse(readFileSync(path.join(root, 'ga.json')));
    assert.equal(manifest.engine, engine);
    assert.equal(manifest.id, `sample-${engine}`);
    assert.equal(manifest.title, 'Starter smoke test');
    assert.equal(manifest.entry, 'game/web/index.html');
    assert.ok(!existsSync(path.join(root, manifest.entry)), 'entry should be created by the engine');
    const authoring = path.join(workspace, '.ga-tmp', 'engine-source', engine);
    assert.ok(result.stdout.includes(`engine source: ${authoring}`));
    for (const file of files) {
      assert.ok(existsSync(path.join(authoring, file)), file);
      assert.ok(!existsSync(path.join(root, file)), file);
    }
    const policy = manifest.baselines?.informed;
    if (engine === 'godot') assert.equal(policy, 'agents/sample.mjs');
    for (const file of ['game/engine-bridge.js', 'game/i18n/en.json', 'game/i18n/zh-CN.json', ...(policy ? [policy] : [])]) {
      assert.ok(existsSync(path.join(root, file)), file);
    }

    assert.ok(result.stdout.includes(`ga build "${root}"`));
    const blocked = spawnSync(process.execPath, [cli, 'build', root], {
      encoding: 'utf8', env: { ...process.env, GA_GODOT: missing, GA_UNITY_EDITOR: missing },
    });
    assert.equal(blocked.status, 2);
    assert.match(blocked.stderr, engine === 'godot' ? /GA_GODOT/ : /GA_UNITY_EDITOR/);
    assert.ok(!existsSync(path.join(root, manifest.entry)));

    const env = await loadEnv(root);
    try {
      env.reset({ seed: 400000, split: 'heldout', difficulty: 3 });
      assert.equal(env.verify(), null);
      assert.equal(env.leakCheck().pass, true);
      for (let i = 0; i < 24; i++) {
        const { capacity, size } = env.observe();
        env.step({ action: size <= capacity ? 'left' : 'right' });
      }
      const terminal = env.verify();
      assert.equal(terminal.success, true);
      assert.equal(terminal.score, 24);
    } finally {
      env.close();
    }
    assert.equal(spawnSync(process.execPath, args).status, 2, 'refuse an existing path');
    const verify = spawnSync(process.execPath,
      [cli, 'verify', root, '--only', 'launch,render,input,determinism,i18n,env'], { encoding: 'utf8' });
    assert.equal(verify.status, 2);
    assert.match(verify.stderr, /missing playable entry game\/web\/index.html/);
  }
  assert.deepEqual(readFileSync(path.join(workspace, 'unity/game/ga-kernel.js')),
    readFileSync(path.join(workspace, 'godot/game/ga-kernel.js')));
});

test('native flow adoption reports detected export prerequisites and the final scaffold paths', {
  skip: process.platform === 'win32' && 'uses a shell fixture for the version probe',
}, async (t) => {
  const workspace = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'ga-engine-adopt-')));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const editor = path.join(workspace, 'editor with spaces');
  const templates = path.join(workspace, 'templates');
  const release = path.join(templates, '4.3.stable');
  mkdirSync(release, { recursive: true });
  writeFileSync(editor, '#!/bin/sh\nprintf "%s\\n" 4.3.stable.official.1234567\n', { mode: 0o755 });
  writeFileSync(path.join(release, 'web_nothreads_release.zip'), '');
  const { GA_GODOT, GA_GODOT_TEMPLATES } = process.env;
  process.env.GA_GODOT = editor;
  process.env.GA_GODOT_TEMPLATES = templates;
  t.after(() => {
    for (const [key, value] of Object.entries({ GA_GODOT, GA_GODOT_TEMPLATES })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const root = path.join(workspace, 'adopted game');
  newProject(root, '制作一款可导出的 Godot 游戏。', { engine: 'creation', lang: 'zh-CN', mode: 'native' });
  assert.equal(JSON.parse(readFileSync(path.join(root, 'production/flow.json'))).version, 9);
  const args = { id: 'native-adopted', title: 'XXX', engine: 'godot' };
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({ id: args.id, title: args.title, version: '1.0.0' }));
  const lines = [];
  await adoptTarget(root, args, (dir, options, log) => initGame(repo, dir, options, log), (line) => lines.push(line));
  const out = lines.join('\n');
  const authoring = path.join(workspace, '.ga-tmp', 'engine-source', 'adopted game');
  assert.ok(out.includes(`Editor executable: ${editor} (4.3.stable.official.1234567)`));
  assert.ok(out.includes(`Single-thread Web release template: ${release}.`));
  assert.ok(out.includes(`engine source: ${authoring}`));
  assert.ok(out.includes(`Follow ${path.join(root, 'RUN.md')}`));
  assert.match(out, /Playability is unverified/);
  assert.match(out, /After verification passes, continue with ga next/);
  assert.doesNotMatch(out, /\.ga-adopt-/);
  assert.ok(existsSync(path.join(authoring, 'engine/project.godot')));
  assert.ok(!existsSync(path.join(root, 'game/web/index.html')));
});

test('ga init retains the existing engines and rejects unsupported names', (t) => {
  const workspace = mkdtempSync(path.join(os.tmpdir(), 'ga-engine-legacy-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  for (const engine of ['plain', 'realtime', 'scene', '3d']) {
    const result = spawnSync(process.execPath,
      [cli, 'init', path.join(workspace, engine), '--id', 'test', '--title', 'Test', '--engine', engine],
      { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
  const target = path.join(workspace, 'unknown');
  const result = spawnSync(process.execPath,
    [cli, 'init', target, '--id', 'test', '--title', 'Test', '--engine', '../unknown'],
    { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /no template for engine/);
  assert.equal(existsSync(target), false);
});

test('ga init rejects a game id that is not a lowercase slug', (t) => {
  const workspace = mkdtempSync(path.join(os.tmpdir(), 'ga-engine-id-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  for (const id of ['Bad ID', '../escape', 'trailing-']) {
    const target = path.join(workspace, 'game');
    const result = spawnSync(process.execPath, [cli, 'init', target, '--id', id, '--title', 'Test'], { encoding: 'utf8' });
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stderr, /^ga: Game id must be a lowercase slug$/m);
    assert.equal(existsSync(target), false, id);
  }
});

test('fresh engine starters and standalone Bell Relay run both default Arena policies', (t) => {
  const workspace = mkdtempSync(path.join(os.tmpdir(), 'ga-engine-arena-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  for (const engine of ['realtime', 'scene', '3d', 'unity', 'bell-relay']) {
    const root = path.join(workspace, engine);
    const args = engine === 'bell-relay'
      ? [path.join(repo, 'modes/guided/starters/realtime/feel-gallery/standalone.mjs'), root]
      : [cli, 'init', root, '--engine', engine, '--id', 'arena-starter', '--title', 'Arena starter'];
    execFileSync(process.execPath, args);
    const { table } = JSON.parse(execFileSync(process.execPath, [cli, 'arena', root, '--n', '1'], { encoding: 'utf8' }));
    assert.deepEqual(table.map(({ policy, n }) => [policy, n]), [['informed', 1], ['random', 1]], engine);
    assert.equal(table[0].wins, 1, engine);
  }
});
