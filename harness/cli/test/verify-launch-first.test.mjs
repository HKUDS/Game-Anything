import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage } from '../../core/runtime.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { runVerificationSubset } from '../lib/verify.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const toy = fileURLToPath(new URL('./fixtures/toy', import.meta.url));
const write = (file, value) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
};
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-launch-first-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(toy, root, { recursive: true });
  // Tests must not inherit verification reports generated in the source fixture.
  rmSync(path.join(root, 'qa'), { recursive: true, force: true });
  return loadPackage(root);
}
const identity = (pkg) => ({ buildDigest: playableIdentity(pkg.root, pkg.manifest).digest,
  runtimeDigest: runtimeDigest(pkg.manifest) });
function report(pkg, extra = {}) {
  return { version: 1, game: pkg.manifest.id, gameVersion: pkg.manifest.version,
    at: '2026-12-17T00:00:00.000Z', scope: 'subset', profile: 'default', ...identity(pkg),
    suites: { launch: { status: 'PASS', summary: 'loads', details: {} } }, ...extra };
}
function runner(calls, launch = 'PASS') {
  return async (pkg, names, options) => {
    calls.push({ names, options });
    return { ctx: { guided: false }, suites: Object.fromEntries(names.map((name) =>
      [name, { status: name === 'launch' ? launch : 'PASS', summary: name, details: {} }])) };
  };
}
const run = (pkg, only, env = {}) => spawnSync(process.execPath,
  [cli, 'verify', pkg.root, '--only', only, '--json'], { encoding: 'utf8', timeout: 60000,
    env: { ...process.env, ...env } });

test('runtime subsets first run launch and stop on either failure or missing startup evidence', async (t) => {
  const pkg = fixture(t);
  for (const status of ['PASS', 'FAIL', 'NOT_RUN']) {
    const calls = [];
    const result = await runVerificationSubset(pkg, ['env'], { pathShots: true }, identity(pkg), runner(calls, status));
    assert.deepEqual(calls.map(({ names }) => names), status === 'PASS' ? [['launch'], ['env']] : [['launch']]);
    assert.equal(calls[0].options.pathShots, false);
    assert.equal(result.suites.launch.status, status);
    assert.equal(result.suites.env?.status, status === 'PASS' ? 'PASS' : undefined);
    if (status === 'PASS') assert.equal(calls[1].options.pathShots, true);
  }
});

test('explicit launch, static diagnostics, opted-out suites and native games keep their existing semantics', async (t) => {
  const pkg = fixture(t);
  for (const names of [['launch', 'render'], ['packageSafety', 'production'], ['assets', 'spec'],
    ['blind', 'mastery', 'coverage', 'audio', 'experience']]) {
    const calls = [];
    await runVerificationSubset(pkg, names, {}, identity(pkg), runner(calls));
    assert.deepEqual(calls.map(({ names: called }) => called), [names]);
  }
  pkg.manifest.claims = { agents: false, harness: true };
  const optedOut = [];
  await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(optedOut));
  assert.deepEqual(optedOut.map(({ names }) => names), [['env']]);
  pkg.manifest.play = {};
  const native = [];
  await runVerificationSubset(pkg, ['render'], {}, identity(pkg), runner(native));
  assert.deepEqual(native.map(({ names }) => names), [['render']]);
});

test('the latest launch PASS can be reused from a subset or a full report with unrelated failures', async (t) => {
  const pkg = fixture(t);
  for (const relative of ['qa/subsets/launch/verification.json', 'qa/verification.json']) {
    const evidence = report(pkg, { scope: relative.includes('subsets') ? 'subset' : 'full', status: 'FAIL' });
    evidence.suites.launch.details.packageLayout = { status: 'WARNING', processPaths: ['old.txt'] };
    write(pkg.path(relative), evidence);
    const calls = [];
    const result = await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(calls));
    assert.deepEqual(calls.map(({ names }) => names), [['env']]);
    assert.equal(result.suites.launch.status, 'PASS');
    assert.equal(result.suites.launch.details.cachedFrom.at, evidence.at);
    assert.equal(result.suites.launch.details.packageLayout, undefined);
    // Reusing a result remains explicit and can survive replacement of its subset report.
    write(pkg.path(relative), { ...evidence, suites: result.suites });
  }
});

test('a later launch failure invalidates an earlier PASS on the same build', async (t) => {
  const pkg = fixture(t);
  write(pkg.path('qa/verification.json'), report(pkg));
  write(pkg.path('qa/subsets/render/verification.json'), report(pkg, { at: '2026-12-17T00:01:00.000Z',
    suites: { launch: { status: 'FAIL' } } }));
  const calls = [];
  await runVerificationSubset(pkg, ['render'], {}, identity(pkg), runner(calls));
  assert.deepEqual(calls.map(({ names }) => names), [['launch'], ['render']]);
});

test('stale build, runtime, identity and invalid reports never supply a cached PASS', async (t) => {
  const pkg = fixture(t);
  const original = report(pkg);
  for (const invalid of [
    { buildDigest: 'sha256:old' }, { runtimeDigest: 'old' }, { game: 'other' }, { gameVersion: '0.0.0' },
    { version: 2 }, { scope: 'other' }, { at: 'invalid' }, { infrastructureError: 'build changed during verification' },
  ]) {
    write(pkg.path('qa/verification.json'), { ...original, ...invalid });
    const calls = [];
    await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(calls));
    assert.deepEqual(calls.map(({ names }) => names), [['launch'], ['env']], JSON.stringify(invalid));
  }
  write(pkg.path('qa/verification.json'), original);
  writeFileSync(pkg.path('game/index.html'), readFileSync(pkg.path('game/index.html'), 'utf8') + '\n<!-- new build -->');
  const changed = [];
  await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(changed));
  assert.deepEqual(changed.map(({ names }) => names), [['launch'], ['env']]);
});

test('malformed and linked reports are ignored; detached evidence can prove startup', async (t) => {
  const pkg = fixture(t);
  mkdirSync(pkg.path('qa'), { recursive: true });
  writeFileSync(pkg.path('qa/verification.json'), '{');
  const malformed = [];
  await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(malformed));
  assert.equal(malformed[0].names[0], 'launch');
  const external = mkdtempSync(path.join(os.tmpdir(), 'ga-launch-evidence-'));
  t.after(() => rmSync(external, { recursive: true, force: true }));
  write(path.join(external, 'qa/verification.json'), report(pkg));
  rmSync(pkg.path('qa/verification.json'));
  symlinkSync(path.join(external, 'qa/verification.json'), pkg.path('qa/verification.json'));
  const linked = [];
  await runVerificationSubset(pkg, ['env'], {}, identity(pkg), runner(linked));
  assert.equal(linked[0].names[0], 'launch');
  const detached = loadPackage(pkg.root, { evidenceDir: external });
  const calls = [];
  await runVerificationSubset(detached, ['env'], {}, identity(detached), runner(calls));
  assert.deepEqual(calls.map(({ names }) => names), [['env']]);
});

test('static and native package safety diagnostics work without an available browser', (t) => {
  const pkg = fixture(t);
  for (const native of [false, true]) {
    if (native) write(pkg.path('ga.json'), { ...pkg.manifest, play: {} });
    const result = run(pkg, 'packageSafety', { GA_BROWSER_ENGINE: 'unavailable-test-browser' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(Object.keys(JSON.parse(result.stdout).suites), ['packageSafety']);
    assert.doesNotMatch(result.stderr, /launch started/);
  }
});

test('asset ledger failures remain visible when a browser is unavailable', (t) => {
  const pkg = fixture(t);
  mkdirSync(pkg.path('game/assets'), { recursive: true });
  writeFileSync(pkg.path('game/assets/orphan.txt'), 'Unrecorded asset');
  const result = run(pkg, 'assets', { GA_BROWSER_ENGINE: 'unavailable-test-browser' });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const evidence = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(evidence.suites), ['assets']);
  assert.equal(evidence.suites.assets.status, 'FAIL');
  assert.match(evidence.suites.assets.summary, /manifest.json is missing/);
  assert.doesNotMatch(result.stderr, /launch started/);
});

test('a browser-side TypeError is reported before env is attempted, while a healthy game reaches render', (t) => {
  const healthy = fixture(t);
  const first = run(healthy, 'render');
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.deepEqual(Object.keys(JSON.parse(first.stdout).suites), ['launch', 'render']);
  assert.match(first.stderr, /launch started/);
  const second = run(healthy, 'render');
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.doesNotMatch(second.stderr, /launch started/);
  assert.ok(JSON.parse(second.stdout).suites.launch.details.cachedFrom);

  writeFileSync(healthy.path('game/index.html'), readFileSync(healthy.path('game/index.html'), 'utf8')
    .replace('</script>', "throw new TypeError('f is not a function');</script>"));
  const broken = run(healthy, 'env');
  assert.equal(broken.status, 1, broken.stdout + broken.stderr);
  const evidence = JSON.parse(broken.stdout);
  assert.deepEqual(Object.keys(evidence.suites), ['launch']);
  assert.equal(evidence.suites.launch.status, 'FAIL');
  assert.match(evidence.suites.launch.details.errors.join(' '), /f is not a function/);
  assert.doesNotMatch(broken.stderr, /env started/);
});
