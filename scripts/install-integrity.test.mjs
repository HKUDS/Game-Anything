import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inspectInstallIntegrity, recordInstallIntegrity } from '../harness/cli/lib/install-integrity.mjs';
import { playableIdentity } from '../harness/cli/lib/blind.mjs';
import { requirementPins } from '../harness/evaluation/review-binding.mjs';
import { installPackage } from './game-anything.mjs';
import { runTool } from './run-tool.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const put = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};
const scratch = (t) => {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'ga-install-integrity-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};
const minimalPackage = (root) => {
  put(root, 'package.json', { name: 'game-anything', version: '1.0.0', type: 'module', files: ['harness', 'scripts'] });
  put(root, 'harness/core/runtime.mjs', 'export const runtime = "original";\n');
  put(root, 'harness/cli/lib/flow.mjs', 'export const flow = "original";\n');
  put(root, 'harness/py/ga_harness/check.py', 'original = True\n');
  put(root, 'scripts/entry.mjs', 'console.log("fixture");\n');
};

test('real source and npm-cache installations record archive-backed external baselines and preserve workspace files', (t) => {
  const root = scratch(t);
  for (const relative of ['source checkout', 'npm-cache/node_modules/game-anything']) {
    const sourceRoot = path.join(root, relative);
    minimalPackage(sourceRoot);
    const workspace = path.join(root, relative.startsWith('source') ? 'source workspace' : 'npm workspace');
    put(workspace, 'package.json', { name: 'my-workspace', private: true, scripts: { start: 'keep-my-command' } });
    put(workspace, '.codex/config.toml', 'model = "keep-existing-auth-settings"\n');
    put(workspace, 'existing-game/game.js', 'keep-existing-work\n');
    const packageRoot = path.join(workspace, 'node_modules/game-anything');
    const report = installPackage(workspace, packageRoot, { sourceRoot });
    assert.equal(report.status, 'intact');
    assert.deepEqual(report.changed, []);
    assert.ok(report.archiveSha256);
    assert.ok(!report.baseline.startsWith(packageRoot + path.sep));
    assert.equal(readFileSync(path.join(workspace, '.codex/config.toml'), 'utf8'), 'model = "keep-existing-auth-settings"\n');
    assert.equal(readFileSync(path.join(workspace, 'existing-game/game.js'), 'utf8'), 'keep-existing-work\n');
    assert.equal(JSON.parse(readFileSync(path.join(workspace, 'package.json'))).scripts.start, 'keep-my-command');
    assert.equal(inspectInstallIntegrity(packageRoot).status, 'intact');
    // Python editable-install caches are generated after package installation.
    put(packageRoot, 'harness/py/ga_harness/__pycache__/check.cpython-312.pyc', 'generated');
    put(packageRoot, 'harness/py/ga_harness.egg-info/PKG-INFO', 'generated');
    assert.equal(inspectInstallIntegrity(packageRoot).status, 'intact');
  }
});

test('actual added, edited and deleted files are reported without replacing the original baseline', (t) => {
  const root = scratch(t);
  const sourceRoot = path.join(root, 'source');
  minimalPackage(sourceRoot);
  const workspace = path.join(root, 'workspace');
  mkdirSync(workspace);
  const packageRoot = path.join(workspace, 'node_modules/game-anything');
  const installed = installPackage(workspace, packageRoot, { sourceRoot });
  const baseline = readFileSync(installed.baseline);
  put(packageRoot, 'harness/core/runtime.mjs', 'export const runtime = "changed";\n');
  put(packageRoot, 'harness/cli/lib/extra.mjs', 'export const added = true;\n');
  rmSync(path.join(packageRoot, 'harness/cli/lib/flow.mjs'));
  const expected = [
    { path: 'harness/cli/lib/extra.mjs', kind: 'added' },
    { path: 'harness/cli/lib/flow.mjs', kind: 'missing' },
    { path: 'harness/core/runtime.mjs', kind: 'modified' },
  ];
  assert.deepEqual(inspectInstallIntegrity(packageRoot).changed, expected);
  assert.equal(inspectInstallIntegrity(packageRoot).status, 'modified');
  const archive = JSON.parse(readFileSync(installed.baseline)).archiveSha256 + '.tgz';
  const attempted = recordInstallIntegrity(packageRoot, { archive: path.join(workspace, '.ga-tmp/install', archive) });
  assert.equal(attempted.status, 'modified');
  assert.deepEqual(attempted.changed, expected);
  assert.deepEqual(readFileSync(installed.baseline), baseline);
  // Re-entering setup from this installed package takes its real skip path.
  assert.deepEqual(installPackage(workspace, packageRoot, { sourceRoot: packageRoot }).changed, expected);
  assert.deepEqual(readFileSync(installed.baseline), baseline);
});

test('old, linked and source checkouts remain untracked without manufacturing a snapshot', (t) => {
  const root = scratch(t);
  const packageRoot = path.join(root, 'workspace/node_modules/game-anything');
  minimalPackage(packageRoot);
  assert.equal(inspectInstallIntegrity(packageRoot).status, 'untracked');
  assert.equal(installPackage(path.resolve(packageRoot, '../..'), packageRoot, { sourceRoot: packageRoot }).status, 'untracked');
  assert.equal(existsSync(path.join(root, 'workspace/.ga-tmp/install/game-anything-integrity.json')), false);
  assert.equal(inspectInstallIntegrity(repo).status, 'untracked');
  const linked = path.join(root, 'linked/node_modules/game-anything');
  mkdirSync(path.dirname(linked), { recursive: true });
  symlinkSync(packageRoot, linked, 'dir');
  assert.equal(inspectInstallIntegrity(linked).status, 'untracked');
});

test('the public installer still runs through a symlinked npm bin entry', (t) => {
  const root = scratch(t);
  const entry = path.join(root, 'game-anything');
  symlinkSync(path.join(repo, 'scripts/game-anything.mjs'), entry);
  const result = spawnSync(process.execPath, [entry, '--help'], { cwd: root, encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /game-anything init/);
  assert.match(result.stdout, /game-anything setup/);
});

test('a real packed doctor reports installation changes and never accepts them as a new baseline', { timeout: 60_000 }, (t) => {
  const root = scratch(t);
  const workspace = path.join(root, 'workspace');
  const packageRoot = path.join(workspace, 'node_modules/game-anything');
  mkdirSync(packageRoot, { recursive: true });
  const archiveName = runTool('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', root],
    { cwd: repo, encoding: 'utf8' }).trim();
  const archive = path.join(root, archiveName);
  runTool('tar', ['-xzf', archive, '-C', packageRoot, '--strip-components=1']);
  // Dependencies are outside the package and are deliberately outside the snapshot.
  symlinkSync(realpathSync(path.join(repo, 'node_modules')), path.join(packageRoot, 'node_modules'), 'dir');
  const installed = recordInstallIntegrity(packageRoot, { archive });
  assert.equal(installed.status, 'intact');
  const baseline = readFileSync(installed.baseline);
  const cli = path.join(packageRoot, 'harness/cli/ga.mjs');
  const env = { PATH: path.dirname(process.execPath),
    GA_WORKBUDDY_BIN: '/ga-test-host-missing', GA_CURSOR_BIN: '/ga-test-host-missing',
    GA_CHROMIUM_CHANNEL: 'ga-test-channel-does-not-exist' };
  const doctor = (json = true) => spawnSync(process.execPath, [cli, 'doctor', ...(json ? ['--json'] : [])],
    { cwd: workspace, env, encoding: 'utf8', timeout: 20_000 });
  const healthy = doctor();
  assert.equal(healthy.status, 0, healthy.stderr);
  assert.equal(JSON.parse(healthy.stdout).installIntegrity.status, 'intact');
  const game = path.join(workspace, 'inspection-game');
  const manifest = { id: 'inspection', title: 'Inspection', version: '1.0.0', genre: 'investigation',
    entry: 'game/index.html', claims: { agents: false, knowledge: false } };
  const requirements = { version: 1, frozen: true, userWords: 'an inspection game', requirements: [
    { id: 'R1', text: 'Show the inspection desk.', source: 'user', quote: 'an inspection game', check: { kind: 'visual' } },
  ] };
  put(game, 'ga.json', manifest);
  put(game, 'requirements.json', requirements);
  put(game, manifest.entry, '<!doctype html><title>Inspection desk</title><main>The inspection desk is visible.</main>');
  const evidence = 'Local test fixture: the static inspection desk appears in the authored entry.\n';
  put(game, 'qa/visual-review.txt', evidence);
  put(game, 'qa/review.json', { reviewer: 'fixture reviewer', builder: 'fixture builder',
    session: { buildDigest: playableIdentity(game, manifest).digest, requirements: requirementPins(requirements) },
    verdicts: [{ id: 'R1', status: 'built', evidence: 'qa/visual-review.txt',
      evidenceDigest: createHash('sha256').update(evidence).digest('hex') }] });
  const verify = (only) => spawnSync(process.execPath, [cli, 'verify', game, '--only', only, '--json'],
    { cwd: workspace, env, encoding: 'utf8', timeout: 15_000 });
  const healthySpec = verify('spec');
  assert.equal(healthySpec.status, 0, healthySpec.stdout + healthySpec.stderr);
  assert.equal(JSON.parse(healthySpec.stdout).suites.spec.status, 'PASS');
  put(packageRoot, 'harness/cli/lib/capabilities.mjs', readFileSync(path.join(packageRoot, 'harness/cli/lib/capabilities.mjs'), 'utf8') + '\n// actual changed fixture\n');
  put(packageRoot, 'harness/core/added-probe.mjs', 'export const probe = true;\n');
  rmSync(path.join(packageRoot, 'harness/agent-api/baselines/greedy.py'));
  const changed = doctor();
  assert.equal(changed.status, 1, changed.stderr);
  const report = JSON.parse(changed.stdout).installIntegrity;
  assert.equal(report.status, 'modified');
  assert.deepEqual(report.changed, [
    { path: 'harness/agent-api/baselines/greedy.py', kind: 'missing' },
    { path: 'harness/cli/lib/capabilities.mjs', kind: 'modified' },
    { path: 'harness/core/added-probe.mjs', kind: 'added' },
  ]);
  assert.deepEqual(readFileSync(installed.baseline), baseline);
  const blocked = verify('launch');
  assert.equal(blocked.status, 2, blocked.stdout + blocked.stderr);
  assert.match(blocked.stderr, /Installed package differs from the setup archive/);
  for (const { path: file, kind } of report.changed) assert.ok(blocked.stderr.includes(`${kind}: ${file}`), blocked.stderr);
  assert.doesNotMatch(blocked.stderr, /\[ga\] launch started|\[ga\] browser started|browserType\.launch|Unsupported chromium channel/);
  assert.deepEqual(readFileSync(installed.baseline), baseline);
  const text = doctor(false);
  assert.equal(text.status, 1, text.stderr);
  assert.match(text.stdout, /Installation integrity: MODIFIED/);
  assert.match(text.stdout, /modified: harness\/cli\/lib\/capabilities.mjs/);
  // The trusted community image runs a source-layout CLI and omits scripts/.
  // Exercise ga verify's real dynamic inspector import in that layout too.
  const ciContext = path.join(root, 'ci-context');
  renameSync(packageRoot, ciContext);
  rmSync(path.join(ciContext, 'scripts'), { recursive: true });
  const ciVerify = spawnSync(process.execPath, [path.join(ciContext, 'harness/cli/ga.mjs'),
    'verify', game, '--only', 'spec', '--json'], { cwd: workspace, env, encoding: 'utf8', timeout: 15_000 });
  assert.equal(ciVerify.status, 0, ciVerify.stdout + ciVerify.stderr);
  assert.equal(JSON.parse(ciVerify.stdout).suites.spec.status, 'PASS');
  assert.doesNotMatch(ciVerify.stderr, /ERR_MODULE_NOT_FOUND|Cannot find.*scripts/);
});
