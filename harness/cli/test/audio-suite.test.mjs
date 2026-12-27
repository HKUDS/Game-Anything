import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { verificationDisclosure } from '../lib/flow.mjs';

const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const step = (event, cue = event) => ({
  event, cue, role: event, selector: `#${event}`, impact: `#witness-${event}`,
});
const routeFor = mode => ({
  version: 1, mode,
  scenes: ['win', 'loss'].map((ending, index) => ({ seed: index + 1, steps: [
    step('start'), ...(mode === 'opt-in' ? [step('enable')] : []),
    step('success'), step('costly'),
    ...(mode === 'on-start' ? [{ ...step(ending), deferred: true }, { selector: '#settle' }] : [step(ending)]),
    step('retry'),
  ] })),
});

function packageFor(t, mode, broken = false) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-audio-suite-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'game'));
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({
    id: 'sound-fixture', title: 'XXX', genre: 'puzzle', entry: 'game/index.html', version: '1.0.0',
    claims: { knowledge: false, agents: false },
  }));
  const roles = ['start', 'enable', 'success', 'costly', 'win', 'loss', 'retry'];
  const controls = roles.map(role => `<button id="${role}">${role}</button><p id="witness-${role}"></p>`);
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><title>XXX</title>
<style>button { width: 4rem; height: 2rem; } p { height: 1rem; }</style>
${controls.join('\n')}<button id="settle">Settle</button><button data-ga-audio="mute" id="mute">Mute</button>
<script>
const config = ${JSON.stringify({ mode, broken })};
const seed = +new URL(location).searchParams.get('seed');
let status = 'ready', enabled = false, audio, settlement;
window.__GA__ = { version: 1, status: () => status };
const mute = document.querySelector('#mute');
if (config.mode === 'quiet') mute.hidden = true;
if (config.mode === 'quiet' && config.broken) {
  // Record the attempt even though Chromium blocks audible autoplay.
  document.createElement('audio').play().catch(() => {});
}
mute.addEventListener('click', () => { if (!config.broken) enabled = !enabled; });
document.getElementById('settle').addEventListener('click', () => { status = settlement; });
const frequencies = { start: 220, enable: 440, success: 880, costly: 180, win: 660, loss: 110, retry: 330 };
function play(id, occurrence, delay) {
  const cue = audio.createGain();
  cue.connect(audio.destination);
  const oscillator = audio.createOscillator();
  oscillator.frequency.value = frequencies[id];
  oscillator.connect(cue);
  const when = audio.currentTime + delay, end = when + .15;
  cue.gain.value = config.broken && id === 'win' ? 1.2 : config.broken && id === 'costly' ? 0 : .14;
  window.__GA_AUDIO_PROBE__.observeStinger(config.broken && id === 'success' ? 'different' : id,
    cue, when, end, { role: id, occurrence });
  oscillator.start(when);
  oscillator.stop(end);
}
for (const id of Object.keys(frequencies)) {
  document.getElementById(id).addEventListener('click', async () => {
    if (id === 'enable' || (id === 'start' && config.mode === 'on-start')) {
      audio = config.mode === 'on-start' ? new AudioContext() : new AudioContext({ sampleRate: 48000 });
      await audio.resume();
      enabled = true;
      if (config.broken) {
        const bed = audio.createOscillator(), volume = audio.createGain();
        volume.gain.value = .04;
        bed.connect(volume);
        volume.connect(audio.destination);
        bed.start();
      }
    }
    settlement = id === 'win' || (id === 'loss' && config.broken) ? 'won' : id === 'loss' ? 'lost' : 'playing';
    status = config.mode === 'on-start' ? 'playing' : settlement;
    const occurrence = 'move/' + (config.broken && seed === 2 && id === 'loss' ? 'costly' : id);
    const witness = document.getElementById('witness-' + id);
    function reveal() {
      witness.dataset.gaAudioOccurrence = occurrence;
      witness.textContent = id;
    }
    if (config.broken && id === 'win') setTimeout(reveal, 260);
    else reveal();
    if (enabled) play(id, occurrence, .022);
  });
}
</script>`;
  writeFileSync(path.join(root, 'game/index.html'), page);
  return root;
}

function writeRoute(root, mode, overrides = {}) {
  mkdirSync(path.join(root, 'qa'), { recursive: true });
  const source = JSON.stringify({ ...routeFor(mode), ...overrides });
  writeFileSync(path.join(root, 'qa/audio-route.json'), source);
  return createHash('sha256').update(source).digest('hex');
}

function verify(root, { flags = [], ...options } = {}) {
  const run = spawnSync(process.execPath, [ga, 'verify', root, '--only', 'audio', '--json', ...flags], {
    encoding: 'utf8', timeout: 160000, ...options,
  });
  if (run.error) throw run.error;
  assert.notEqual(run.status, 2, run.stderr);
  const report = JSON.parse(run.stdout);
  const audio = report.suites.audio;
  return { run, report, audio };
}

test('audio-only verify discloses a missing author route without launching Chromium', (t) => {
  const root = packageFor(t, 'quiet');
  const { run, report, audio } = verify(root, { env: { ...process.env, GA_BROWSER_ENGINE: 'missing-for-test' } });
  assert.equal(run.status, 1);
  assert.equal(audio.status, 'NOT_RUN');
  assert.match(report.notVerified, /Audio skipped: provide qa\/audio-route.json/);
  assert.equal(audio.details.buildDigest, report.buildDigest);
});

test('the full handover includes skipped pieces of an otherwise passing audio route', () => {
  const disclosure = verificationDisclosure({ audio: { status: 'PASS', details: {
    skipped: { music: 'A9 requires a score sheet.' },
  } } }, suite => `ga verify . --only ${suite}`, 'en');
  assert.match(disclosure, /audio\.music \(NOT_RUN\).*A9 requires a score sheet.\n  Run: ga verify \. --only audio/);
});

for (const mode of ['quiet', 'opt-in', 'on-start']) {
  test(`audio-only verify passes a live ${mode} route and binds it to the playable build`, (t) => {
    const root = packageFor(t, mode);
    const digest = writeRoute(root, mode);
    const { run, report, audio } = verify(root);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(audio.status, 'PASS', audio.summary);
    assert.equal(audio.details.buildDigest, report.buildDigest);
    assert.equal(audio.details.routeDigest, digest);
    assert.match(report.notVerified, /audio\.music \(NOT_RUN\)/);
    const scenes = audio.details.scenes;
    assert.equal(scenes.length, mode === 'quiet' ? 2 : 4);
    assert.ok(scenes.flatMap(scene => scene.events).every(row => row.clickMs >= 0 && (!row.event || row.reveal?.id)));
    assert.deepEqual(scenes.filter(scene => !scene.muted).map(({ statusBeforeRetry }) => statusBeforeRetry), ['won', 'lost']);
    if (mode !== 'quiet') {
      assert.ok(scenes.filter(scene => scene.muted).every(scene =>
        scene.events.slice(mode === 'opt-in' ? 2 : 1).every(row => row.masterPeakDBFS <= -60)));
      for (const scene of scenes.filter(scene => !scene.muted)) {
        assert.deepEqual(scene.capturedSampleRates, [48000]);
        assert.ok(scene.mix.dBTP <= -1);
      }
    }
    const saved = JSON.parse(readFileSync(path.join(root, report.reportFile), 'utf8'));
    assert.equal(saved.suites.audio.details.buildDigest, report.buildDigest);
  });
}

test('the live suite rejects silent cue replacement, wrong cue, stale occurrence, moved impact, clipping and ineffective mute', (t) => {
  const root = packageFor(t, 'opt-in', true);
  writeRoute(root, 'opt-in');
  const { run, audio } = verify(root);
  assert.equal(run.status, 1, run.stderr);
  assert.equal(audio.status, 'FAIL', audio.summary);
  const scenes = audio.details.scenes;
  const [win, mutedWin, loss] = scenes;
  const row = (scene, role) => scene.events.find(event => event.event === role);
  assert.ok(row(win, 'success').failures.includes('wrong-cue'));
  assert.ok(row(win, 'costly').failures.includes('silent-cue'));
  assert.ok(row(win, 'costly').masterPeakDBFS > -50, 'the unrelated bed is audible');
  assert.ok(row(win, 'win').failures.includes('cue-out-of-sync'));
  assert.ok(win.failures.includes('clipping'));
  assert.ok(row(loss, 'loss').failures.includes('stale-occurrence'));
  assert.ok(loss.failures.includes('unexpected-status-before-retry'));
  assert.ok(row(mutedWin, 'success').failures.includes('audible-while-quiet'));
});

test('a media play attempt before a trusted gesture fails even when autoplay is blocked', (t) => {
  const root = packageFor(t, 'quiet', true);
  writeRoute(root, 'quiet');
  const { run, audio } = verify(root);
  assert.equal(run.status, 1, run.stderr);
  assert.match(audio.summary, /autoplay-before-gesture/);
});

test('audio-only verify rejects an authored route missing a costly action without launching Chromium', (t) => {
  const root = packageFor(t, 'on-start');
  const route = routeFor('on-start');
  for (const scene of route.scenes) scene.steps = scene.steps.filter(({ event }) => event !== 'costly');
  writeRoute(root, 'on-start', route);
  const { run, audio } = verify(root, { env: { ...process.env, GA_BROWSER_ENGINE: 'missing-for-test' } });
  assert.equal(run.status, 1);
  assert.equal(audio.status, 'FAIL');
  assert.match(audio.summary, /cover a success, a costly move, a win, and a loss/);
});

test('detached audio evidence supplies the route and receives the report outside the package', (t) => {
  const root = packageFor(t, 'on-start');
  const evidence = mkdtempSync(path.join(os.tmpdir(), 'ga-audio-evidence-'));
  t.after(() => rmSync(evidence, { recursive: true, force: true }));
  const digest = writeRoute(evidence, 'on-start', { version: 99 });
  const { run, audio, report } = verify(root, { flags: ['--evidence-dir', evidence] });
  assert.equal(run.status, 1);
  assert.match(audio.summary, /expected version 1/);
  assert.equal(audio.details.routeDigest, digest);
  assert.deepEqual(JSON.parse(readFileSync(path.join(evidence, report.reportFile), 'utf8')), report);
});

test('music claims cannot skip the representative mix or use a quiet route', t => {
  const root = packageFor(t, 'quiet');
  const file = path.join(root, 'ga.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file)), audio: { music: true } }));
  writeRoute(root, 'quiet');
  const { audio } = verify(root, { env: { ...process.env, GA_BROWSER_ENGINE: 'missing-for-test' } });
  assert.equal(audio.status, 'FAIL');
  assert.match(audio.summary, /Declared music/);
});
