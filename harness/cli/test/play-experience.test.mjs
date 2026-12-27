import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assessPlayExperience, handoffExperienceProblems, playExperienceSuite } from '../lib/play-experience.mjs';
import { loadPackage } from '../../core/runtime.mjs';
import { makeBlindPack } from '../lib/blind.mjs';
import { finishExperienceSession, finishPreparedSession, prepareExperienceSession, prepareSession } from '../lib/session.mjs';
import { startExperienceBrowser } from '../lib/session-browser.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

function board({ prose = false, compound = false, setupOnly = false, mutation } = {}) {
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
<style>
  #courier { width: 36px; height: 36px; position: absolute; top: 90px; background: #e93; }
  #stage { min-height: 160px; }
  #end { position: absolute; z-index: 1; inset: 20px auto auto 20px; padding: 10px; background: white; }
</style>
<body><main id="stage"${prose ? '' : ' data-ga-world'}></main><script>
let step = 0, position = 'gate', result = 'playing';
const stage = document.querySelector('#stage');
function button(id, label, action) {
  const control = document.createElement('button');
  if (!${prose}) control.setAttribute('data-ga-world-object', id);
  control.id = id;
  if (${setupOnly} && id === 'gate') control.dataset.gaUi = 'start';
  control.textContent = label;
  control.onclick = () => { action(); render(); };
  const row = stage.querySelector('[role="row"]');
  if (row) {
    const cell = document.createElement('div');
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('data-ga-world-object', id);
    cell.append(control);
    row.append(cell);
  } else stage.append(control);
}
function render() {
  if (result !== 'playing') {
    const summary = ${mutation === 'generic'} ? 'Round complete' :
      result === 'won' ? 'Crossed the dry bridge' : 'The current swept away the raft';
    stage.innerHTML = '<section id="end"><p>' + summary + '</p><button data-ga-ui="restart">Again</button></section>';
    stage.querySelector('[data-ga-ui="restart"]').onclick = () => { step = 0; position = 'gate'; result = 'playing'; render(); };
    return drawCourier(result === 'won' ? 235 : 280);
  }
  stage.innerHTML = '${prose ? '<p>The river rushes beneath the two crossings.</p>' : '<p>Courier at the river gate</p><div role="grid" aria-label="Crossings"><div role="row"></div></div>'}';
  if (step === 0) button('gate', 'Open the river gate', () => { position = 'bank'; step++; });
  if (step === 1 && ${compound}) button('pick', 'Pick up the courier', () => { step = 1.5; });
  if (step === (${compound} ? 1.5 : 1)) {
    button('bridge', 'Cross the bridge', () => { position = ${mutation === 'cosmetic'} ? 'bank' : 'bridge'; step = 2; });
    if (!${mutation === 'forced'}) button('raft', 'Board the raft', () => { position = ${mutation === 'cosmetic'} ? 'bank' : 'raft'; step = 2; });
  }
  if (step === 2) {
    const cue = document.createElement('p');
    cue.textContent = 'Courier at ' + position;
    stage.append(cue);
    button('go', 'Go across', () => { result = position === 'raft' ? 'lost' : 'won'; });
  }
  drawCourier({gate:10, bank:50, bridge:105, raft:165}[position]);
}
function drawCourier(x) {
  if (${prose}) return;
  const piece = document.createElement('div');
  piece.id = 'courier';
  piece.style.left = x + 'px';
  stage.append(piece);
}
${prose ? '' : "window.__GA__ = { version: 1, state: () => ({ step, position, result }), status: () => result };"}
render();
</script></body>`;
}

async function setup(t, settings) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-experience-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'game'));
  await writeFile(path.join(root, 'game/index.html'), board(settings));
  await writeFile(path.join(root, 'ga.json'), JSON.stringify({
    id: 'crossings', entry: 'game/index.html', genre: 'puzzle', title: 'XXX', version: '1',
    platforms: ['desktop', 'phone'], claims: { knowledge: false },
  }));
  const pkg = loadPackage(root);
  const evidence = path.join(root, 'capture');
  const ticketFile = prepareExperienceSession(pkg, repo, evidence, { device: settings?.prose ? 'phone' : 'desktop', builder: 'builder' });
  const ticket = JSON.parse(await readFile(ticketFile));
  const capture = await startExperienceBrowser(ticketFile);
  t.after(() => capture.close());
  const receipt = () => readFile(capture.start.receipt, 'utf8').then(JSON.parse);
  return { pkg, evidence, ticket, capture, receipt };
}

async function play(capture, mutation, statePath, compound = false) {
  const send = (op, args = {}) => capture.run({ op, ...args });
  const tap = (target, route) => send('input', { route, input: { kind: 'tap', target } });
  await send('opening', { actionable: 'The river gate', intent: 'Open the gate to find a crossing' });
  await tap('#gate');
  await send('fork', { options: mutation === 'forced' ? [] : [
    { option: 'Cross the bridge', prediction: 'The courier stays dry' },
    { option: 'Board the raft', prediction: 'The current could take the courier' },
  ] });
  if (compound) await tap('#pick');
  await tap('#bridge');
  await send('effect');
  if (compound) assert.equal((await send('end')).pending, 'the game is still playing');
  await tap('#go');
  await send('end');
  const { frames: endingFrames } = await send('scene', { step: compound ? 3 : 2 });
  assert.ok(endingFrames.resultHidden);
  assert.notDeepEqual(await readFile(endingFrames.after), await readFile(endingFrames.resultHidden));
  if (mutation !== 'forced') {
    await send('alternate');
    if (compound) await tap('#pick', 'b');
    await tap('#raft', 'b');
    await send('effect', { route: 'b' });
    await tap('#go', 'b');
    await send('end', { route: 'b' });
  }
  await send('retry', { input: { kind: 'tap', target: '[data-ga-ui="restart"]' } });
  const claim = (step, answer, route = 'a') => ({ route, step,
    landing: { kind: 'object', answer }, change: { kind: 'object', object: 'courier', answer: 'The courier moved.' },
    outcome: { readable: true, answer: 'I can see where the courier stopped.' } });
  await send('finish', { review: {
    reviewer: 'independent fixture reviewer', source: 'agent', blind: true,
    opening: { move: 0, purposeful: true, readable: true, reason: 'The gate opened to reveal the crossings.' },
    middle: { twoOptions: mutation !== 'forced', consequential: true, readable: true,
      unguided: { route: 'b', option: 'Board the raft', observation: 'I chose the raft after looking at both crossings.' },
      affected: 'Courier position', observed: 'Choosing a crossing changes where the courier stands.', paths: [statePath],
      reason: mutation === 'forced' ? 'Only the highlighted bridge can be selected.' : 'The two crossings change the courier position.' },
    ending: { causesReadable: mutation !== 'generic', payoff: mutation !== 'generic', meaningfullyDifferent: true,
      reason: mutation === 'generic' ? 'Both results display the same generic message.' : 'Both routes reveal the result of the crossing.',
      a: { outcome: 'won', cause: 'The bridge held', cue: 'Crossed the dry bridge' },
      b: { outcome: 'lost', cause: 'The current swept the raft', cue: 'The current swept away the raft' } },
    scene: { opening: claim(0, 'I opened the gate.'), middle: claim(compound ? 2 : 1, 'I used the crossing.'),
      ending: claim(compound ? 3 : 2, 'I took the courier across.'),
      ...(mutation !== 'forced' && { endingAlternate: claim(compound ? 3 : 2, 'I took the raft across.', 'b') }) },
    activity: 'I crossed the river on the main route and stopped at the result.',
    retry: { answer: 'yes', reason: 'I want to test the other crossing', approach: 'Try the raft first' },
  } });
}

test('play experience checks real browser play on both sides', async (t) => {
  await t.test('valid DOM grid and reachable branches survive import and verify', async (t) => {
    const { pkg, evidence, ticket, capture, receipt } = await setup(t);
    await play(capture, undefined, '/position');
    const recorded = await receipt();
    assert.match(recorded.opening.frame.file, /^frames\//);
    assert.deepEqual(recorded.samples.map(({ targetMs, ending, inputCount }) => [targetMs, ending, inputCount]),
      [[60000, true, 3], [300000, true, 3]]);
    assert.equal((await assessPlayExperience(recorded, evidence, ticket)).status, 'PASS');
    const withRoot = (evidenceRoot) => Object.assign(Object.create(Object.getPrototypeOf(pkg)), pkg, { evidenceRoot });
    const blocked = path.join(evidence, '..', 'evidence-file');
    await writeFile(blocked, 'not a folder');
    await assert.rejects(finishExperienceSession(withRoot(blocked), evidence), /experience evidence directory/);
    const fresh = path.join(evidence, '..', 'fresh', 'nested', 'evidence');
    assert.equal((await finishExperienceSession(withRoot(fresh), evidence)).status, 'PASS');
    assert.ok((await readFile(path.join(fresh, 'qa/play-experience.json'))).length);
    assert.equal((await finishExperienceSession(pkg, evidence)).status, 'PASS');
    assert.equal((await playExperienceSuite({ pkg, experienceProfile: { device: 'desktop' } })).status, 'PASS');
    const saved = path.join(pkg.root, 'qa/play-experience.json');
    const valid = JSON.parse(await readFile(saved));
    const handoff = () => handoffExperienceProblems(pkg.root, pkg.manifest, valid.buildDigest, 'desktop');
    assert.deepEqual(handoff(), []);
    for (const [transform, problem] of [
      [(data) => { data.version = 1; }, /current v3/],
      [(data) => { data.version = 2; }, /current v3/],
      [(data) => { delete data.routes.a.retry; }, /physical Retry/],
      [(data) => { data.routes.b.inputs[1].input = data.routes.a.inputs[1].input; }, /distinct live inputs/],
      [(data) => { data.routes.b.effect.view.state.position = 'bridge'; }, /cited consequence does not differ/],
      [(data) => { data.review.middle.unguided.route = 'a'; }, /option you chose/],
      [(data) => { data.routes.b.end.view.status = 'playing'; }, /both reachable endings/],
      [(data) => { data.runtimeDigest = 'stale'; }, /older build or runtime/],
      [(data) => { [data.profile.width, data.profile.height] = [data.profile.height, data.profile.width]; }, /viewport and orientation/],
    ]) {
      const mutation = structuredClone(valid);
      transform(mutation);
      await writeFile(saved, JSON.stringify(mutation));
      assert.match(handoff()[0], problem);
    }
    await writeFile(saved, JSON.stringify(valid));
    const manifestFile = path.join(pkg.root, 'ga.json');
    await writeFile(manifestFile, JSON.stringify({ ...pkg.manifest, title: 'Different runtime projection' }));
    assert.equal((await playExperienceSuite({ pkg })).status, 'NOT_RUN');
  });

  await t.test('text-led touch play can be causally legible and still fail scene', async (t) => {
    const { evidence, ticket, capture, receipt } = await setup(t, { prose: true });
    await play(capture, undefined, '/visible');
    const recorded = await receipt();
    assert.equal(recorded.profile.touch, true);
    const result = await assessPlayExperience(recorded, evidence, ticket);
    assert.equal(result.details.verdicts.opening.status, 'PASS');
    assert.equal(result.details.sceneVerdicts.opening.status, 'FAIL');
    assert.equal(result.status, 'FAIL');
  });

  await t.test('shared pick-up before the decision preserves a real compound fork', async (t) => {
    const { evidence, ticket, capture, receipt } = await setup(t, { compound: true });
    await play(capture, undefined, '/position', true);
    assert.equal((await assessPlayExperience(await receipt(), evidence, ticket)).status, 'PASS');
  });

  for (const [mutation, moment] of [['forced', 'middle'], ['cosmetic', 'middle'], ['generic', 'ending']]) {
    await t.test(`live ${mutation} mutation fails ${moment} independently`, async (t) => {
      const { evidence, ticket, capture, receipt } = await setup(t, { mutation });
      await play(capture, mutation, '/position');
      const result = await assessPlayExperience(await receipt(), evidence, ticket);
      assert.equal(result.status, 'FAIL');
      assert.equal(result.details.verdicts[moment].status, 'FAIL');
      assert.equal(result.details.verdicts.opening.status, 'PASS');
    });
  }

  await t.test('an observable Start does not count as the opening move', async (t) => {
    const { evidence, ticket, capture, receipt } = await setup(t, { setupOnly: true });
    await capture.run({ op: 'opening', actionable: 'Gate', intent: 'Open the entry' });
    await capture.run({ op: 'input', input: { kind: 'tap', target: '#gate' } });
    await capture.run({ op: 'finish', review: { reviewer: 'fixture', source: 'agent', blind: true,
      opening: { move: 0, purposeful: true, readable: true, reason: 'The opening screen advanced.' } } });
    const recorded = await receipt();
    assert.equal(recorded.routes.a.inputs[0].control, 'start');
    assert.equal((await assessPlayExperience(recorded, evidence, ticket)).details.verdicts.opening.status, 'NOT_RUN');
  });

  await t.test('two same-class results need a distinct terminal-state genre', async (t) => {
    const { evidence, ticket, capture, receipt } = await setup(t);
    await play(capture, undefined, '/position');
    const recorded = await receipt();
    recorded.routes.a.end.view.status = 'lost';
    recorded.review.ending.a.outcome = 'lost';
    recorded.review.ending.terminalDifference = 'The two results show the different sides of the river.';
    assert.equal((await assessPlayExperience(recorded, evidence, ticket)).details.verdicts.ending.status, 'NOT_RUN');
    assert.equal((await assessPlayExperience(recorded, evidence, { ...ticket, endingMode: 'single' })).details.verdicts.ending.status, 'PASS');
    const unwitnessed = structuredClone(recorded);
    unwitnessed.review.ending.meaningfullyDifferent = false;
    assert.equal((await assessPlayExperience(unwitnessed, evidence, ticket)).details.verdicts.ending.status, 'NOT_RUN');
    recorded.routes.a.end.view.status = 'won';
    recorded.review.ending.a.outcome = 'won';
    recorded.routes.b.end.view.status = 'draw';
    recorded.review.ending.b.outcome = 'draw';
    const paired = await assessPlayExperience(recorded, evidence, ticket);
    assert.match(paired.details.verdicts.ending.reason, /success and an intended failure/);
  });

  await t.test('opened-only, stale, reordered and replaced footage cannot pass', async (t) => {
    const { evidence, ticket, capture, receipt } = await setup(t);
    assert.equal((await assessPlayExperience(await receipt(), evidence, ticket)).status, 'NOT_RUN');
    await play(capture, undefined, '/position');
    const recorded = await receipt();
    assert.equal((await assessPlayExperience(recorded, evidence, { ...ticket, buildDigest: 'other' })).status, 'NOT_RUN');
    const prematureEnd = structuredClone(recorded);
    prematureEnd.routes.a.end.view.status = 'playing';
    prematureEnd.review.ending.causesReadable = false;
    assert.equal((await assessPlayExperience(prematureEnd, evidence, ticket)).details.verdicts.ending.status, 'NOT_RUN');
    const delayed = structuredClone(recorded);
    delayed.samples[0].atMs += 35_000;
    assert.equal((await assessPlayExperience(delayed, evidence, ticket)).details.timing, false);
    const late = structuredClone(recorded);
    late.fork.atMs = late.routes.a.inputs[late.fork.prefix].completedAtMs + 1;
    assert.equal((await assessPlayExperience(late, evidence, ticket)).details.verdicts.middle.status, 'NOT_RUN');
    await writeFile(path.join(evidence, recorded.routes.a.start.file), 'replaced screenshot');
    assert.equal((await assessPlayExperience(recorded, evidence, ticket)).details.verdicts.opening.status, 'NOT_RUN');
  });
});

test('manual blind session retains its play report and imports the staged experience', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-blind-experience-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'game'));
  await writeFile(path.join(root, 'game/index.html'), board());
  await writeFile(path.join(root, 'ga.json'), JSON.stringify({
    id: 'crossings', entry: 'game/index.html', genre: 'puzzle', title: 'XXX', version: '1',
    claims: { knowledge: false },
  }));
  const pkg = loadPackage(root);
  const pack = makeBlindPack(pkg, repo, path.join(root, 'pack'));
  const session = prepareSession('blind', { pkg, pack, repo, builder: 'builder' }, 'manual');
  const evidence = path.join(path.dirname(session.ticket), 'experience');
  const capture = await startExperienceBrowser(path.join(evidence, 'experience-ticket.json'));
  try { await play(capture, undefined, '/position'); } finally { await capture.close(); }
  const { packId } = JSON.parse(await readFile(path.join(pack, '.ga-blind.json')));
  const receipt = JSON.parse(await readFile(capture.start.receipt));
  await mkdir(path.join(pack, 'shots'));
  await writeFile(path.join(pack, 'shots/start.png'), await readFile(capture.start.file));
  await writeFile(path.join(pack, 'shots/end.png'), await readFile(path.join(evidence, receipt.routes.a.end.file)));
  await writeFile(session.out, JSON.stringify({
    packId, session: session.identity, player: receipt.review.reviewer, source: 'agent',
    reachedEnding: true, issues: [], firstPlay: { goal: 'Cross', firstAction: 'Open the gate', result: 'Reached the other bank',
      startShot: 'shots/start.png', resultShot: 'shots/end.png' },
  }));
  const result = await finishPreparedSession('blind', pkg, session.ticket);
  assert.equal(result.status, 'PASS');
  assert.equal(result.experience.status, 'PASS');
  assert.equal((await playExperienceSuite({ pkg })).status, 'PASS');
});
