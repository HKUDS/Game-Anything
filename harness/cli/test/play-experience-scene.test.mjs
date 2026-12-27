import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { assessPlayExperience, experienceDelta, experienceHash, PLAY_EXPERIENCE_VERSION } from '../lib/play-experience.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-scene-receipt-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'frames'));
  const profile = { width: 16, height: 16, device: 'desktop', touch: false, locale: 'en', dpr: 1 };
  const expected = { sessionId: 'fixture-session', buildDigest: 'sha256:' + 'a'.repeat(64),
    runtimeDigest: 'b'.repeat(64), profile, entry: 'game/index.html' };
  let next = 0;
  async function frame(atMs, view, lightObject, lightHud = false) {
    const pixels = Buffer.alloc(16 * 16 * 3);
    for (let row = 0; row < 16; row++) {
      const start = row * 16 * 3;
      if (lightObject) pixels.fill(200, start, start + 8 * 3);
      if (lightHud) pixels.fill(200, start + 8 * 3, start + 16 * 3);
    }
    const png = await sharp(pixels, { raw: { width: 16, height: 16, channels: 3 } }).png().toBuffer();
    const file = `frames/${++next}.png`;
    await writeFile(path.join(root, file), png);
    return { file, sha256: experienceHash(png), atMs, ...(view && { view }) };
  }
  const observe = (position, status = 'playing') => ({ source: 'game', status, state: { position } });
  const origin = observe('gate'), bank = observe('bank'), bridge = observe('bridge'), raft = observe('raft');
  const won = observe('other bank', 'won'), lost = observe('downstream', 'lost');
  const layout = { world: [{ x: 0, y: 0, width: 16, height: 16 }],
    hud: [{ x: 8, y: 0, width: 8, height: 16 }], panels: [], panelDominated: false, wordedMenu: false };
  async function move(atMs, x, before, after) {
    return { input: { kind: 'tap', x, y: 5 }, atMs, completedAtMs: atMs + 2, before, after,
      delta: experienceDelta(before.state, after.state),
      scene: { hit: 'object', layoutBefore: layout, layoutAfter: layout,
        before: await frame(atMs - 2, null, false), beforeHidden: await frame(atMs - 1, null, false),
        after: await frame(atMs + 3, null, true), afterHidden: await frame(atMs + 4, null, true) } };
  }
  const a = { start: await frame(0, origin), inputs: [await move(6, 3, origin, bank),
    await move(14, 4, bank, bridge), await move(23, 5, bridge, won)],
    effect: { ...await frame(20, bridge), inputs: 2 },
    end: { ...await frame(29, won), inputs: 3, sceneHidden: await frame(30, null, true) },
    firstEndingAtMs: 25 };
  const b = { start: await frame(30, origin), fork: await frame(44, bank),
    inputs: [await move(36, 3, origin, bank), await move(49, 6, bank, raft), await move(60, 5, raft, lost)],
    effect: { ...await frame(55, raft), inputs: 2 },
    end: { ...await frame(66, lost), inputs: 3, sceneHidden: await frame(67, null, false) } };
  const claim = (step) => ({ route: 'a', step, landing: { kind: 'object', answer: 'I acted on the courier.' },
    change: { kind: 'object', object: 'courier', answer: 'The courier moved forward.' },
    outcome: { readable: true, answer: 'I could tell where the courier arrived.' } });
  const receipt = {
    version: PLAY_EXPERIENCE_VERSION, ...expected, entryURL: 'http://127.0.0.1/game/index.html?lang=en',
    startedAt: new Date().toISOString(), routes: { a, b },
    opening: { actionable: 'Courier at the gate', intent: 'Go to the river', atMs: 1, frame: await frame(1, origin) },
    fork: { prefix: 1, atMs: 12, frame: await frame(11, bank),
      options: [{ option: 'Cross bridge', prediction: 'Arrive safely' }, { option: 'Ride raft', prediction: 'Drift downstream' }] },
    samples: [60_000, 300_000].map((targetMs) => ({ targetMs, atMs: 25, inputCount: 3, ending: true, state: won })),
    review: { reviewer: 'fixture player', source: 'agent', blind: true, activity: 'Crossed the river.',
      retry: { answer: 'yes', reason: 'Try a different crossing', approach: 'Take the raft' },
      opening: { move: 0, purposeful: true, readable: true, reason: 'I went to the bank.' },
      middle: { twoOptions: true, consequential: true, readable: true, reason: 'Different crossings.',
        affected: 'Courier', observed: 'The courier moved to the chosen crossing.', paths: ['/position'] },
      ending: { causesReadable: true, payoff: true, meaningfullyDifferent: true, reason: 'The destinations differed.',
        a: { outcome: 'won', cause: 'The bridge held.', cue: 'Courier on other bank.' },
        b: { outcome: 'lost', cause: 'The raft drifted.', cue: 'Courier downstream.' } },
      scene: { opening: claim(0), middle: claim(1), ending: claim(2), endingAlternate: { ...claim(2), route: 'b' } },
    },
  };
  return { receipt, score: (value = receipt, options = {}) => assessPlayExperience(value, root, { ...expected, ...options }), frame };
}

test('input-linked scene receipt passes with object movement and a HUD-hidden outcome', async (t) => {
  const { score } = await fixture(t);
  const result = await score();
  assert.equal(result.status, 'PASS');
  assert.equal(result.details.sceneStatus, 'PASS');
  assert.equal(result.details.sceneVerdicts.ending.branches.b.status, 'PASS');
  assert.deepEqual(result.details.sceneVerdicts.opening.evidence.hudShare, [0.5, 0.5]);
  assert.equal(result.details.sceneVerdicts.opening.evidence.changed, 128);
});

test('an object-change claim fails when the only changed pixels are in the HUD', async (t) => {
  const { receipt, score, frame } = await fixture(t);
  const event = receipt.routes.a.inputs[0];
  event.scene.after = await frame(event.completedAtMs + 1, null, false, true);
  event.scene.afterHidden = await frame(event.completedAtMs + 2, null, false);
  const result = await score();
  assert.equal(result.status, 'FAIL');
  assert.equal(result.details.verdicts.opening.status, 'PASS');
  assert.equal(result.details.sceneVerdicts.opening.status, 'FAIL');
  assert.match(result.details.sceneVerdicts.opening.reason, /invalid scene change claim/);
  assert.equal(result.details.sceneVerdicts.opening.evidence.changed, 0);
});

test('a measured panel hit fails even with world movement, including at the ending', async (t) => {
  const { receipt, score } = await fixture(t);
  receipt.routes.a.inputs[2].scene.hit = 'panel';
  const result = await score();
  assert.equal(result.status, 'FAIL');
  assert.equal(result.details.sceneVerdicts.opening.status, 'PASS');
  assert.equal(result.details.sceneVerdicts.ending.status, 'FAIL');
  assert.match(result.details.sceneVerdicts.ending.reason, /panel/);
});

test('a readout-only middle is recorded independently of the opening and ending scene gate', async (t) => {
  const { receipt, score } = await fixture(t);
  receipt.review.scene.middle.change = { kind: 'readouts', answer: 'Only the crossing counter incremented.' };
  const result = await score();
  assert.equal(result.status, 'PASS');
  assert.equal(result.details.sceneVerdicts.middle.status, 'FAIL');
  assert.match(result.summary, /middle scene failed/);
});

test('the ending cannot pass from one route or two wins, and a failed loss scene blocks', async (t) => {
  const { receipt, score } = await fixture(t);
  const missingHidden = structuredClone(receipt);
  delete missingHidden.routes.b.end.sceneHidden;
  assert.equal((await score(missingHidden)).details.sceneVerdicts.ending.status, 'NOT_RUN');
  delete receipt.review.scene.endingAlternate;
  assert.equal((await score()).details.sceneVerdicts.ending.status, 'NOT_RUN');
  receipt.review.scene.endingAlternate = { ...structuredClone(receipt.review.scene.ending), route: 'b' };
  receipt.routes.b.end.view.status = 'won';
  const twoWins = await score();
  assert.equal(twoWins.details.sceneVerdicts.ending.status, 'NOT_RUN');
  assert.match(twoWins.details.sceneVerdicts.ending.reason, /win and the loss/);
  receipt.routes.b.end.view.status = 'lost';
  const duplicate = structuredClone(receipt);
  duplicate.routes.b.end.sceneHidden = { ...duplicate.routes.a.end.sceneHidden, atMs: 67 };
  assert.match((await score(duplicate)).details.sceneVerdicts.ending.reason, /same HUD-hidden scene/);
  receipt.review.scene.endingAlternate.outcome = { readable: false, answer: 'I needed the meter to see the loss.' };
  const loss = await score();
  assert.equal(loss.details.sceneVerdicts.ending.status, 'FAIL');
  assert.equal(loss.details.sceneVerdicts.ending.branches.a.status, 'PASS');
  assert.equal(loss.details.sceneVerdicts.ending.branches.b.status, 'FAIL');
  assert.equal(loss.status, 'FAIL');
});

test('receipt rejects malformed answers, unrelated steps and replaced frames', async (t) => {
  const { receipt, score } = await fixture(t);
  for (const corrupt of [
    (copy) => { delete copy.review.scene.opening.change.object; },
    (copy) => { copy.review.scene.opening.outcome.readable = 'yes'; },
    (copy) => { copy.review.scene.opening.step = 1; },
    (copy) => { copy.routes.a.inputs[0].scene.beforeHidden.sha256 = '0'.repeat(64); },
    (copy) => { copy.routes.a.inputs[0].scene.afterHidden = copy.routes.a.inputs[1].scene.afterHidden; },
    (copy) => { copy.routes.a.inputs[0].scene.layoutAfter.hud[0].width = 17; },
  ]) {
    const copy = structuredClone(receipt);
    corrupt(copy);
    const result = await score(copy);
    assert.equal(result.details.sceneVerdicts.opening.status, 'NOT_RUN');
    assert.equal(result.status, 'NOT_RUN');
  }
});

test('only the current receipt version can be assessed, including historical scene requests', async (t) => {
  const { receipt, score } = await fixture(t);
  assert.equal((await score()).status, 'PASS');
  for (const version of [undefined, 1, 2, PLAY_EXPERIENCE_VERSION + 1]) {
    const copy = { ...receipt, version };
    const result = await score(copy, { historicalScene: true });
    assert.equal(result.status, 'NOT_RUN');
    assert.match(result.summary, /current v3/);
    assert.ok(Object.values(result.details.verdicts).every(({ status }) => status === 'NOT_RUN'));
    assert.ok(Object.values(result.details.sceneVerdicts).every(({ status }) => status === 'NOT_RUN'));
  }
});
