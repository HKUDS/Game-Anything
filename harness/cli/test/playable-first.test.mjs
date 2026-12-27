import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { firstPlayableProblems, greyboxReviewProblems, QUICK_CHECK, deferredQualityProblems } from '../lib/flow.mjs';
import { captureArtPlay, firstPlayHandoffProblems, openCheckpoint, recordCheckpoint } from '../lib/checkpoint.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, suiteApplicability, verificationPlan } from '../lib/registry.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const shotsFolder = 'qa/shots/00000000-0000-0000-0000-000000000000';
const read = (root, file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const write = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
};
const physical = (id, selector, key, value) => ({ id,
  events: [{ kind: 'click', target: selector }], expect: { source: 'state', path: [key], equals: value } });
const firstMove = physical('advance-once', '#advance', 'moves', 1);
const success = physical('dispatch', '#win', 'phase', 'won');
const failure = physical('flood', '#lose', 'phase', 'lost');

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-first-play-v8-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = { id: 'checkpoint-probe', title: 'First play checkpoint test fixture', version: '0.1.0',
    genre: 'input probe', entry: 'game/index.html', platforms: ['desktop'],
    viewport: { width: 800, height: 600 }, i18n: { locales: ['en'], default: 'en' },
    claims: { agents: false, knowledge: false, audio: false } };
  const flow = { version: 9, creationMode: 'guided', lang: 'en', request: 'Checkpoint test fixture' };
  write(root, 'ga.json', manifest);
  write(root, 'production/flow.json', flow);
  write(root, 'requirements.json', { version: 1, frozen: true, userWords: 'Checkpoint test fixture', requirements: [] });
  write(root, 'design/kickoff.json', { chosen: { primaryDevice: 'desktop', deliveryMode: 'self' } });
  write(root, 'design/art-play.json', { version: 1, seed: 17, firstMove: { desktop: firstMove },
    outcomes: { platform: 'desktop', locale: 'en', success, failure } });
  write(root, manifest.entry, `<!doctype html><html lang="en"><meta charset="utf-8"><link rel="icon" href="data:,">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Checkpoint probe</title>
    <style>body{font:24px system-ui;background:#f6efe1;color:#332e24;margin:32px}button{font:inherit;padding:14px;margin:8px}
    #world{background:#d8c4a0;padding:40px;border:6px solid #785b38}.won #world{background:#80bc98}.lost #world{background:#dd8875}</style>
    <main><h1>Checkpoint input probe</h1><div id="world" data-ga-world-surface>Waiting at the gate</div>
    <button id="advance">Move one carriage</button><button id="win">Dispatch the carriage</button>
    <button id="lose">Open the flood gate</button><button id="retry" data-ga-ui="retry" hidden>Retry</button></main>
    <script>
    let moves=0,phase='playing';
    function paint(){document.body.className=phase;document.querySelector('#world').textContent=phase==='won'?'Carriage dispatched':phase==='lost'?'Channel flooded':'Carriages moved: '+moves;document.querySelector('#retry').hidden=phase==='playing';}
    function reset(){moves=0;phase='playing';paint();}
    document.querySelector('#advance').onclick=event=>{if(!event.isTrusted)throw Error('untrusted input');moves++;paint();};
    document.querySelector('#win').onclick=event=>{if(!event.isTrusted)throw Error('untrusted input');phase='won';paint();};
    document.querySelector('#lose').onclick=event=>{if(!event.isTrusted)throw Error('untrusted input');phase='lost';paint();};
    document.querySelector('#retry').onclick=event=>{if(!event.isTrusted)throw Error('untrusted input');reset();};
    window.__GA__={version:1,state:()=>({moves,phase}),status:()=>phase,reset};paint();
    </script></html>`);
  const shots = ['path-000.png', 'path-001.png', 'path-002.png'].map((name) => `${shotsFolder}/${name}`);
  // Deliberately synthetic protocol fixtures isolate flow guards. Their PASS
  // values are not claimed as measurements of the quick suites or a real game.
  for (const [i, file] of shots.entries()) write(root, file, `synthetic unit frame ${i}`);
  const refresh = () => {
    const { digest } = playableIdentity(root, read(root, 'ga.json'));
    const current = read(root, 'ga.json');
    write(root, `${shotsFolder}/path.json`, { buildDigest: digest, runtimeDigest: runtimeDigest(current), status: 'won',
      frames: Object.fromEntries(shots.map((file) => [file, sha(readFileSync(path.join(root, file)))])) });
    const suites = Object.fromEntries(QUICK_CHECK.map((id) => [id, suiteApplicability(current, id, { root }) ?? {
      status: 'PASS', summary: 'Synthetic protocol fixture: not a measured suite result', details:
        id === 'input' ? { target: 'advance' } : id === 'controls' ? { profiles: { desktop: { status: 'PASS' } } } : {},
    }]));
    write(root, 'qa/subsets/quick/verification.json', { version: 1, scope: 'subset', profile: 'default',
      game: current.id, gameVersion: current.version, at: '2026-12-17T08:00:00Z', buildDigest: digest,
      runtimeDigest: runtimeDigest(current), evidenceSet: evidenceSet(verificationPlan(current), digest), suites });
  };
  refresh();
  return { root, manifest, flow, shots, refresh };
}

test('guided can invite first play without deferred evidence; all quality remains pending before delivery', (t) => {
  const { root, flow } = fixture(t);
  for (const file of ['qa/environment.json', 'design/slice-scores.json', 'qa/play-experience.json', 'design/animation.md']) {
    assert.equal(existsSync(path.join(root, file)), false);
  }
  assert.deepEqual(firstPlayableProblems(root), []);
  assert.deepEqual(greyboxReviewProblems(root, flow), []);
  assert.match(deferredQualityProblems(root, flow).join('\n'), /slice-scores\.json/);
});

test('quick failures, stale frames and missing required devices still prevent a guided invitation', (t) => {
  const { root, flow, manifest, shots, refresh } = fixture(t);
  const report = read(root, 'qa/subsets/quick/verification.json');
  write(root, 'qa/subsets/quick/verification.json', { ...report, suites: { ...report.suites,
    launch: { status: 'FAIL', summary: 'Explicit unit launch failure', details: { readinessError: 'test startup exception' } } } });
  assert.match(greyboxReviewProblems(root, flow).join('\n'), /test startup exception/);
  write(root, 'qa/subsets/quick/verification.json', report);
  write(root, shots[1], 'changed unit frame');
  assert.match(firstPlayableProblems(root).join('\n'), /capture opening, mid-play and result/);
  refresh();
  write(root, manifest.entry, readFileSync(path.join(root, manifest.entry), 'utf8') + '\n<!-- changed build -->');
  assert.match(firstPlayableProblems(root).join('\n'), /current build/);
  refresh();
  write(root, 'requirements.json', { version: 1, requirements: [{ text: 'Must work on a phone', quote: 'phone' }] });
  assert.match(firstPlayableProblems(root).join('\n'), /platforms leaves out "phone"/);
  write(root, 'requirements.json', { version: 1, requirements: [{ text: 'Must work on an iPad', quote: 'iPad' }] });
  assert.match(firstPlayableProblems(root).join('\n'), /platforms leaves out "tablet"/);
});

test('deferred scoring, animation and independent experience retain their final-build protections', (t) => {
  const { root, flow, manifest, shots, refresh } = fixture(t);
  manifest.anim = { cases: [{ id: 'advance', seed: 17, prefix: [], action: 'advance' }] };
  write(root, 'ga.json', manifest);
  refresh();
  const scoring = { scores: [2, 2, 2, 2, 2, 2, 2, 2], reviewer: 'Synthetic separate test observer',
    evidence: [
      'The carriage counter and visible gate make the dispatch target apparent.',
      'Moving the carriage changes the available dispatch state in this fixture.',
      'The player can choose between carriage movement and the flood route.',
      'The fixture routes each physical input through one consistent rule.',
      'A counter changes on the exact control action in the first move.',
      'The carriage counter sits inside a painted gate scene with nearby controls.',
      'The dispatch and flooded states produce different painted outcomes.',
      'Retry returns from the terminal view to the opening carriage state.',
    ], shots, buildDigest: playableIdentity(root, manifest).digest, runtimeDigest: runtimeDigest(manifest) };
  const mutations = [
    ['insufficient score', { ...scoring, scores: [1, 1, 2, 1, 1, 1, 1, 1] }, /must reach 13/],
    ['zero dimension', { ...scoring, scores: [0, 2, 2, 2, 2, 2, 2, 2] }, /no zero/],
    ['decision quality', { ...scoring, scores: [2, 2, 1, 2, 2, 2, 2, 2] }, /real decisions/],
    ['self scoring', { ...scoring, reviewer: 'self' }, /separate reviewer/],
    ['stale build', { ...scoring, buildDigest: 'sha256:old' }, /current build/],
    ['stale runtime', { ...scoring, runtimeDigest: 'sha256:old' }, /current runtime/],
  ];
  for (const [name, record, expected] of mutations) {
    write(root, 'design/slice-scores.json', record);
    assert.match(deferredQualityProblems(root, flow).join('\n'), expected, name);
  }
  write(root, 'design/slice-scores.json', scoring);
  const withoutAnimation = { ...manifest };
  delete withoutAnimation.anim;
  write(root, 'ga.json', withoutAnimation);
  refresh();
  write(root, 'design/slice-scores.json', { ...scoring, runtimeDigest: runtimeDigest(withoutAnimation) });
  assert.match(deferredQualityProblems(root, flow).join('\n'), /animation preflight/);
  write(root, 'ga.json', manifest);
  refresh();
  write(root, 'design/slice-scores.json', scoring);
  assert.match(deferredQualityProblems(root, flow).join('\n'), /experience|ticket|independent/i);
});

test('an opted-in environment remains mandatory for full quality review', (t) => {
  const { root, flow, manifest, refresh } = fixture(t);
  manifest.claims.agents = true;
  manifest.env = { capabilities: [{ id: 'dispatch-test-capability' }] };
  write(root, 'ga.json', manifest);
  refresh();
  assert.deepEqual(greyboxReviewProblems(root, flow), []);
  assert.match(greyboxReviewProblems(root, flow, { quality: true }).join('\n'), /qa\/environment\.json/);
});

test('a real frozen guided checkpoint measures physical first move, result and Retry before deferred review', { timeout: 90000 }, async (t) => {
  const { root, flow } = fixture(t);
  const preview = await openCheckpoint(root, 'greybox');
  t.after(preview.close);
  assert.equal((await fetch(preview.url)).status, 200);
  assert.ok(preview.handoffCapture);
  assert.equal(preview.motionCapture, undefined);
  const measured = read(root, preview.handoffCapture);
  assert.equal(measured.views[0].input, 'click');
  assert.equal(measured.views[0].before, 0);
  assert.equal(measured.views[0].after, 1);
  assert.equal(measured.result.status, 'won');
  assert.equal(measured.retry.status, 'playing');
  assert.notEqual(measured.result.sha256, measured.retry.sha256);
  const frame = path.join(path.dirname(preview.handoffCapture), measured.result.frame);
  const bytes = readFileSync(path.join(root, frame));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  // This records an explicitly named test-owner observation of the measured
  // frozen fixture; it supplies no approval for a user game or A0 experiment.
  await assert.rejects(recordCheckpoint(root, 'greybox', { revision: preview.revision, verdict: 'approve',
    note: 'Synthetic test owner note; not a user game approval.' }), /stopping point/);
  const approved = await recordCheckpoint(root, 'greybox', { revision: preview.revision, verdict: 'approve',
    note: 'Synthetic test owner reached the fixture result.', 'owner-play': 'result' });
  assert.equal(approved.decision.purpose, 'first-play');
  assert.equal(approved.decision.participation.kind, 'owner-played');
  assert.deepEqual(firstPlayHandoffProblems(root, approved.decision), []);
  assert.match(deferredQualityProblems(root, flow).join('\n'), /slice-scores\.json/);
  const receiptBytes = readFileSync(path.join(root, preview.handoffCapture));
  for (const [relative, original] of [[preview.handoffCapture, receiptBytes], [frame, bytes]]) {
    rmSync(path.join(root, relative));
    assert.notDeepEqual(firstPlayHandoffProblems(root, approved.decision), [], `deleted ${relative} cannot preserve first-play approval`);
    write(root, relative, original);
    assert.deepEqual(firstPlayHandoffProblems(root, approved.decision), [], `restored ${relative}`);
    write(root, relative, Buffer.concat([original, Buffer.from('changed evidence')]));
    assert.notDeepEqual(firstPlayHandoffProblems(root, approved.decision), [], `changed ${relative} cannot preserve first-play approval`);
    write(root, relative, original);
    assert.deepEqual(firstPlayHandoffProblems(root, approved.decision), [], `restored ${relative}`);
  }
  write(root, frame, 'tampered frozen frame');
  await assert.rejects(recordCheckpoint(root, 'greybox', { revision: preview.revision, verdict: 'approve',
    note: 'Synthetic test owner note.', 'owner-play': 'result' }), /handoff frame/);
});

test('guided first-play delegation requires all scope and an exact recorded reply; actual play remains valid without delegation', { timeout: 90000 }, async (t) => {
  const { root } = fixture(t);
  const preview = await openCheckpoint(root, 'greybox');
  t.after(preview.close);
  const kickoff = read(root, 'design/kickoff.json');
  const requirements = read(root, 'requirements.json');
  const answer = 'Synthetic fixture owner delegates style and first-play decisions.';
  const delegated = () => recordCheckpoint(root, 'greybox', { revision: preview.revision,
    verdict: 'approve', note: '你定' });
  const setScope = (delegation, delegationAnswer = answer, userWords = `${requirements.userWords}\n${answer}`) => {
    write(root, 'design/kickoff.json', { ...kickoff, delegation, delegationAnswer });
    write(root, 'requirements.json', { ...requirements, userWords });
  };
  for (const scope of [undefined, 'none', 'style']) {
    setScope(scope);
    await assert.rejects(delegated(), /not explicitly delegated at kickoff/, `scope ${scope}`);
  }
  write(root, 'design/kickoff.json', { ...kickoff, delegation: 'all' });
  await assert.rejects(delegated(), /not explicitly delegated at kickoff/);
  setScope('all', answer, requirements.userWords);
  await assert.rejects(delegated(), /not explicitly delegated at kickoff/);
  setScope('all', 'you decide', 'The synthetic fixture owner did not say you decide for later reviews.');
  await assert.rejects(delegated(), /not explicitly delegated at kickoff/, 'a substring is not an exact reply entry');
  setScope('all', answer, `${requirements.userWords}\r\n${answer}\r\nAnother fixture reply.`);
  const consent = await delegated();
  assert.equal(consent.decision.participation.kind, 'owner-delegated');
  assert.equal(consent.decision.purpose, 'first-play');
  setScope('none', answer, requirements.userWords);
  const actual = await recordCheckpoint(root, 'greybox', { revision: preview.revision, verdict: 'approve',
    note: 'Synthetic fixture owner actually reached the result.', 'owner-play': 'result' });
  assert.equal(actual.decision.participation.kind, 'owner-played');
});

test('style delegation accepts style or all with an exact recorded reply', { timeout: 90000 }, async (t) => {
  const { root, flow } = fixture(t);
  const browser = await openBrowser();
  const server = await serve(root);
  try { await captureArtPlay({ pkg: loadPackage(root), browser, base: server.base }); }
  finally { await Promise.all([browser.close(), server.close()]); }
  const still = 'production/evidence/target.png';
  write(root, still, await sharp({ create: { width: 100, height: 80, channels: 3, background: 'navy' } })
    .composite([{ input: Buffer.from('<svg width="22" height="16"><rect width="22" height="16" fill="wheat"/></svg>'), gravity: 'centre' }])
    .png().toBuffer());
  const preview = await openCheckpoint(root, 'target', { still });
  t.after(preview.close);
  const kickoff = read(root, 'design/kickoff.json');
  const requirements = read(root, 'requirements.json');
  const answer = 'Synthetic fixture owner delegates later style decisions.';
  const delegated = () => recordCheckpoint(root, 'target', { still, revision: preview.revision,
    verdict: 'approve', note: 'you decide' });
  write(root, 'requirements.json', { ...requirements, userWords: `${requirements.userWords}\n${answer}` });
  write(root, 'design/kickoff.json', { ...kickoff, delegation: 'none', delegationAnswer: answer });
  await assert.rejects(delegated(), /not explicitly delegated at kickoff/);
  write(root, 'design/kickoff.json', { ...kickoff, delegation: 'style', delegationAnswer: 'style decisions' });
  await assert.rejects(delegated(), /not explicitly delegated at kickoff/, 'a quoted fragment is not the complete reply');
  for (const scope of ['style', 'all']) {
    write(root, 'design/kickoff.json', { ...kickoff, delegation: scope, delegationAnswer: answer });
    const recorded = await delegated();
    assert.equal(recorded.decision.participation.kind, 'owner-delegated', scope);
  }
});

test('quality capture retains the motion and independent-review prerequisites and cannot record owner approval', { timeout: 90000 }, async (t) => {
  const { root } = fixture(t);
  const browser = await openBrowser();
  const server = await serve(root);
  let art;
  try {
    const [capture] = await captureArtPlay({ pkg: loadPackage(root), browser, base: server.base });
    art = { capture, ...read(root, capture) };
  } finally { await Promise.all([browser.close(), server.close()]); }
  write(root, 'design/slice-scores.json', { reviewer: 'Synthetic separate test reviewer', artReview: { capture: art.capture,
    object: { shot: art.firstMove[0].contact, what: 'The carriage counter changed' },
    success: { shot: art.results.success.shot, because: 'The carriage was dispatched' },
    failure: { shot: art.results.failure.shot, because: 'The gate flooded the channel' } } });
  await assert.rejects(openCheckpoint(root, 'greybox', { quality: true }), /design\/animation\.md/);
  await assert.rejects(recordCheckpoint(root, 'greybox', { quality: true, revision: 'a'.repeat(64),
    verdict: 'approve', note: 'Synthetic test note' }), /cannot record an owner verdict/);
  assert.equal(existsSync(path.join(root, 'qa/quality-review.json')), false);
});
