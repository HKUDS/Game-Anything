import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { playableIdentity } from '../lib/blind.mjs';
import { createHash } from 'node:crypto';
import { experienceHash } from '../lib/play-experience.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, suiteApplicability, verificationDigest, verificationPlan, verificationStatus } from '../lib/registry.mjs';
import { flowStatus, handoverReview, verificationDisclosure, verifyProblems } from '../lib/flow.mjs';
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
  const flow = { version: 5 };
  write('design/kickoff.json', { chosen: { primaryDevice: 'desktop' } });
  const receipt = { startedAt: new Date().toISOString(), proof: 'receipt bytes fixture' };
  write('qa/play-experience.json', receipt);
  const plan = verificationPlan(manifest);
  const suites = Object.fromEntries(plan.names.map((name) => [name, suiteApplicability(manifest, name) ??
    { status: 'PASS', summary: 'Completed fixture check', details: {} }]));
  suites.experience = { status: 'PASS', summary: 'Scene FAIL', diagnostic: true, details: {
    buildDigest, runtimeDigest: runtime, receiptDigest: experienceHash(JSON.stringify(receipt)),
    reviewerBound: true, profile: { device: 'desktop' }, version: 3, signals: [],
    verdicts: { opening: pass(), middle: pass(), ending: pass() },
    sceneVerdicts: { opening: pass(), middle: fail('The move lands on a panel.'), ending: {
      ...fail('One result depends on a meter.'), branches: { a: pass(), b: fail('The loss is only in a meter.') },
    } },
  } };
  const report = { version: 1, scope: 'full', profile: 'default', game: manifest.id, gameVersion: manifest.version,
    at: new Date().toISOString(), buildDigest, runtimeDigest: runtime, digest: verificationDigest(root),
    evidenceSet: evidenceSet(plan, buildDigest), suites, status: verificationStatus(suites) };
  const save = (value = report) => write('qa/verification.json', value);
  save();
  return { root, write, manifest, flow, report, save };
}

test('a failed scene keeps delivery in preview until an independent reassessment passes', (t) => {
  const { root, flow, report, save } = reviewFixture(t);
  assert.deepEqual(verifyProblems(root, flow), []);
  const review = handoverReview(root, flow, report);
  assert.equal(review.state, 'preview');
  assert.deepEqual(review.signals, []);
  assert.equal(review.scene.middle.reason, 'The move lands on a panel.');
  assert.equal(review.scene.ending.branches.b.status, 'FAIL');

  assert.match(review.problems.join(' '), /The move lands on a panel/);
  const scenes = report.suites.experience.details.sceneVerdicts;
  scenes.middle = pass();
  scenes.ending = { ...pass(), branches: { a: pass(), b: fail('no loss feedback') } };
  assert.equal(handoverReview(root, flow, report).state, 'preview');
  scenes.ending.branches.b = pass();
  assert.equal(handoverReview(root, flow, report).state, 'reviewed');
  for (const malformed of [{ ...report, scope: 'subset' }, { ...report, suites: {} }, { ...report, runtimeDigest: 'old' }]) {
    save(malformed);
    assert.ok(verifyProblems(root, flow).length > 0);
  }
});

test('a panel-dominated interaction requires an explicit answer and both causal outcomes', (t) => {
  const { root, flow, report, write } = reviewFixture(t);
  const signal = 'panel-dominated interaction in 32 sampled frames (review required)';
  report.suites.ux = { status: 'PASS', summary: 'UX passed', details: { checks: {
    U28: { summary: 'U28 0 choice menus; ' + signal, status: 'PASS' },
  } } };
  write('qa/subsets/ux/verification.json', { ...report, scope: 'subset', at: '2020-01-01T00:00:00.000Z' });
  const renewed = handoverReview(root, { ...flow, mode: 'polish', startedAt: report.at });
  assert.deepEqual(renewed.signals, [signal]);
  assert.match(renewed.problems.join('\n'), /32 sampled frames.*objects or in panels/);
  const assessed = report.suites.experience;
  delete report.suites.experience;
  let review = handoverReview(root, flow, report);
  assert.equal(review.state, 'preview');
  assert.match(review.problems.join('\n'), /32 sampled frames.*objects or in panels/);
  report.suites.experience = assessed;
  assert.equal(handoverReview(root, flow, report).state, 'preview');
  assessed.details.sceneVerdicts.middle = pass();
  assessed.details.sceneVerdicts.ending = { ...pass(), branches: { a: pass(), b: pass() } };
  assessed.details.signals = [{ signal, activity: 'panels', reason: 'Fertilizing happened in controls below the crop bed.' }];
  assert.equal(handoverReview(root, flow, report).state, 'reviewed');
  assessed.details.verdicts.ending = fail('Both results looked the same.');
  assert.match(handoverReview(root, flow, report).problems.join('\n'), /Both results looked the same/);
  assessed.details.verdicts.ending = pass();
  delete assessed.details.sceneVerdicts.ending.branches.b;
  assert.match(handoverReview(root, flow, report).problems.join('\n'), /both result routes/);
});

test('a verification subset cannot credit a receipt or an approval from a different runtime', (t) => {
  const { root, report, flow, manifest, write } = reviewFixture(t);
  write('ga.json', { ...manifest, title: 'Different runtime' });
  assert.match(handoverReview(root, flow, report).problems.join('\n'), /current runtime/);
  assert.match(verifyProblems(root, flow).join('\n'), /older build or verification inputs/);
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

test('Native uses shared handover gates without a Guided approval trail', t => {
  const { root, report, write, save } = reviewFixture(t);
  rmSync(path.join(root, 'design/kickoff.json'));
  const request = 'Create a responsive puzzle';
  write('production/flow.json', { version: 7, request, lang: 'en', creationMode: 'native' });
  write('requirements.json', { version: 1, frozen: true, userWords: request, requirements: [
    { id: 'R1', source: 'user', text: request, quote: request, check: { kind: 'play' } },
  ] });
  const route = JSON.stringify({ version: 1, mode: 'quiet' });
  write('qa/audio-route.json', route);
  report.suites.audio = { status: 'PASS', summary: 'Fixture result', details: {
    buildDigest: report.buildDigest, routeDigest: createHash('sha256').update(route).digest('hex'),
  } };
  report.digest = verificationDigest(root);
  report.notVerified = verificationDisclosure(report.suites, name => 'ga verify . --only ' + name, 'en');
  save();
  assert.equal(flowStatus(root).current.id, 'verify');
  const experience = report.suites.experience;
  experience.details.sceneVerdicts = { opening: pass(), middle: pass(), ending: { ...pass(), branches: { a: pass(), b: pass() } } };
  experience.summary = 'Scene PASS';
  report.notVerified = verificationDisclosure(report.suites, name => 'ga verify . --only ' + name, 'en');
  save();
  const status = flowStatus(root);
  assert.equal(status.current.id, 'deliver', JSON.stringify(status.stages));
  assert.equal(status.handover.state, 'reviewed');
  write('qa/audio-route.json', route + ' ');
  assert.equal(flowStatus(root).current.id, 'verify');
});
