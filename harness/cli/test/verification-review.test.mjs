import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { playableIdentity } from '../lib/blind.mjs';
import { experienceHash } from '../lib/play-experience.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { experienceGate, experienceSignals } from '../lib/experience-gate.mjs';
import { openProvisionalPreview } from '../lib/checkpoint.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const run = promisify(execFile);
const pass = (reason = 'The reviewer identified the changed object and its consequence.') => ({ status: 'PASS', reason });
const fail = (reason) => ({ status: 'FAIL', reason });
const fixture = (t, platforms = ['desktop']) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-verification-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = { id: 'review', title: 'Review fixture', genre: 'puzzle', version: '0.1.0', entry: 'game/index.html',
    claims: { agents: false, knowledge: false }, platforms, orientation: 'any' };
  const write = (file, value) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
  };
  write('ga.json', manifest);
  write(manifest.entry, '<!doctype html><html lang="en"><title>Control test</title>');
  return { root, write, manifest };
};

function reviewFixture(t) {
  const { root, write, manifest } = fixture(t);
  const buildDigest = playableIdentity(root, manifest).digest;
  const runtime = runtimeDigest(manifest);
  write('design/kickoff.json', { chosen: { primaryDevice: 'desktop' } });
  const receipt = { startedAt: new Date().toISOString(), proof: 'receipt bytes fixture' };
  write('qa/play-experience.json', receipt);
  const suites = {};
  suites.experience = { status: 'PASS', summary: 'Scene FAIL', diagnostic: true, details: {
    buildDigest, runtimeDigest: runtime, receiptDigest: experienceHash(JSON.stringify(receipt)),
    reviewerBound: true, profile: { device: 'desktop' }, version: 3, signals: [],
    verdicts: { opening: pass(), middle: pass(), ending: pass() },
    sceneVerdicts: { opening: pass(), middle: fail('The move lands on a panel.'), ending: {
      ...fail('One result depends on a meter.'), branches: { a: pass(), b: fail('The loss is only in a meter.') },
    } },
  } };
  const report = { suites };
  const gate = (options = {}) => {
    const current = JSON.parse(readFileSync(path.join(root, 'ga.json')));
    return experienceGate(report.suites.experience, { buildDigest: playableIdentity(root, current).digest,
      runtimeDigest: runtimeDigest(current), receiptDigest: experienceHash(JSON.stringify(receipt)),
      startedAt: receipt.startedAt, device: 'desktop', ...options });
  };
  return { root, write, manifest, report, gate };
}

test('explicit independent review requires successful scene evidence on both result branches', (t) => {
  const { report, gate } = reviewFixture(t);
  assert.match(gate().join(' '), /The move lands on a panel/);
  assert.equal(report.suites.experience.details.sceneVerdicts.ending.branches.b.status, 'FAIL');
  const scenes = report.suites.experience.details.sceneVerdicts;
  scenes.middle = pass();
  scenes.ending = { ...pass(), branches: { a: pass(), b: fail('no loss feedback') } };
  assert.match(gate().join(' '), /result branch failed/);
  scenes.ending.branches.b = pass();
  assert.deepEqual(gate(), []);
  delete scenes.ending.branches.b;
  assert.match(gate().join(' '), /both result routes/);
});

test('a panel-dominated interaction requires an explicit answer and causal outcomes', (t) => {
  const { report, gate } = reviewFixture(t);
  const signal = 'panel-dominated interaction in 32 sampled frames (review required)';
  report.suites.ux = { status: 'PASS', summary: 'UX passed', details: { checks: {
    U28: { summary: 'U28 0 choice menus; ' + signal, status: 'PASS' },
  } } };
  const signals = experienceSignals(report.suites);
  assert.deepEqual(signals, [signal]);
  assert.match(gate({ signals }).join(' '), /32 sampled frames.*objects or in panels/);
  const assessed = report.suites.experience;
  delete report.suites.experience;
  assert.match(gate({ signals }).join(' '), /current runtime/);
  report.suites.experience = assessed;
  assessed.details.sceneVerdicts.middle = pass();
  assessed.details.sceneVerdicts.ending = { ...pass(), branches: { a: pass(), b: pass() } };
  assessed.details.signals = [{ signal, activity: 'panels', reason: 'Fertilizing happened in controls below the crop bed.' }];
  assert.deepEqual(gate({ signals }), []);
  assessed.details.verdicts.ending = fail('Both results looked the same.');
  assert.match(gate({ signals }).join(' '), /Both results looked the same/);
  assessed.details.verdicts.ending = pass();
  delete assessed.details.sceneVerdicts.ending.branches.b;
  assert.match(gate({ signals }).join(' '), /both result routes/);
});

test('an explicit review cannot credit a different runtime, receipt or profile', (t) => {
  const { root, report, manifest, write, gate } = reviewFixture(t);
  write('ga.json', { ...manifest, title: 'Different runtime' });
  assert.match(gate().join(' '), /current runtime/);
  write('ga.json', manifest);
  const current = report.suites.experience.details.receiptDigest;
  report.suites.experience.details.receiptDigest = 'stale';
  assert.match(gate().join(' '), /current runtime/);
  report.suites.experience.details.receiptDigest = current;
  assert.match(gate({ device: 'phone' }).join(' '), /declared profile/);
});

test('a provisional link freezes the verified build and exposes only the public runtime and playable files', async (t) => {
  const { root, manifest, write } = fixture(t);
  write('design/private.json', { note: 'internal design' });
  const identity = { buildDigest: playableIdentity(root, manifest).digest, runtimeDigest: runtimeDigest(manifest) };
  const preview = await openProvisionalPreview(root, identity);
  t.after(preview.close);
  write(manifest.entry, '<title>Changed on disk</title>');
  assert.match(await (await fetch(preview.url)).text(), /Control test/);
  assert.equal((await fetch(new URL('/design/private.json', preview.url))).status, 404);
  assert.equal(runtimeDigest(await (await fetch(new URL('/ga.json', preview.url))).json()), identity.runtimeDigest);
  await assert.rejects(openProvisionalPreview(root, identity), /playable build or runtime changed/);
});

test('ga verify checks real touch controls and rejects a touch profile whose opening is keyboard-only', async (t) => {
  const { root, manifest, write } = fixture(t, ['desktop', 'phone', 'tablet']);
  cpSync(new URL('../../../modes/guided/templates/_shared/ga-kernel.js', import.meta.url), path.join(root, 'game/ga-kernel.js'));
  write(manifest.entry, `<!doctype html><html lang="en"><head><title>Control test</title></head><body>
    <h1 data-ga-copy="title">Control test</h1><button data-ga-action="move">Move</button>
    <script src="./ga-kernel.js"></script><script src="./main.js"></script></body></html>`);
  const main = `
    const { api } = GAKernel({ init: () => ({}), actions: () => [{ id: 'move' }], apply() {}, status: () => 'playing' });
    api.reset(7);
    window.__GA__ = api;
  `;
  write('game/main.js', main);
  const args = [cli, 'verify', root, '--only', 'controls', '--json'];
  const healthy = JSON.parse((await run(process.execPath, args)).stdout);
  assert.equal(healthy.status, 'PASS');
  const profiles = healthy.suites.controls.details.profiles;
  assert.deepEqual(Object.keys(profiles), ['desktop', 'phone', 'tablet', 'tablet-landscape']);
  assert.equal(profiles.tablet.details.method, 'touch');
  assert.equal(profiles.desktop.details.keyReset.state, 'ready');

  write('ga.json', { ...manifest, platforms: ['phone'] });
  write('game/main.js', main + `
    document.addEventListener('click', (event) => {
      if (event.target.closest('[data-ga-ui="start"]') && event.detail > 0) event.stopImmediatePropagation();
    }, true);
  `);
  await assert.rejects(run(process.execPath, args), ({ stdout, code }) => {
    assert.equal(code, 1);
    const broken = JSON.parse(stdout);
    assert.equal(broken.suites.controls.status, 'FAIL');
    assert.match(broken.suites.controls.summary, /phone: start left the game in ready/);
    return true;
  });
});
