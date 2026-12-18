import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { baselineCompetence, envSuite } from '../../evaluation/envgate.mjs';
import { loadPackage } from '../../core/runtime.mjs';

const shape = new URL('fixtures/envw-shape/', import.meta.url);

async function measure(t, thresholds, { multiplayer = false, secondScenario, ...manifestOverrides } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-envw-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const game = path.join(dir, 'game');
  await mkdir(game);
  const [manifest, source] = await Promise.all([
    readFile(new URL('ga.json', shape), 'utf8').then(JSON.parse),
    readFile(new URL('rules.js', shape), 'utf8'),
  ]);
  let rules = source.replace('[0.65, 0.35, 0]', JSON.stringify(thresholds));
  if (secondScenario) {
    manifest.env.tasks.scenarios = ['normal', 'variant'];
    rules = rules.replace('task({ difficulty }, random)', 'task({ difficulty, scenario }, random)')
      .replace('return { tier: difficulty, draw: random() };', 'return { tier: difficulty, scenario, draw: random() };')
      .replace('threshold: thresholds[spec.tier]', `threshold: (spec.scenario === 'variant' ? ${JSON.stringify(secondScenario)} : thresholds)[spec.tier]`);
  }
  if (multiplayer) {
    manifest.env.seats = { mode: 'simultaneous', ids: ['left', 'right'] };
    rules = rules.replace('env: {', `env: {
      apply(s, moves) {
        if (Object.values(moves).some((a) => a.params.latch !== 'flush')) throw new Error('Missing move');
        window.GAME_RULES.apply(s, moves.left);
      },`);
  }
  await Promise.all([
    writeFile(path.join(dir, 'ga.json'), JSON.stringify({ ...manifest, ...manifestOverrides })),
    writeFile(path.join(game, 'rules.js'), rules),
    copyFile(new URL('../../../modes/guided/starters/browser/game/ga-kernel.js', import.meta.url), path.join(game, 'ga-kernel.js')),
  ]);
  return envSuite({ pkg: loadPackage(dir) });
}

for (const rate of [0, 1]) {
  test(`rejects a flat ${rate * 100}% window even with effective task input changes`, async (t) => {
    const { status, details } = await measure(t, [rate, rate, rate]);
    assert.equal(status, 'FAIL');
    const windowProblems = details.problems.filter((problem) => problem.startsWith('window:'));
    assert.equal(windowProblems.length, 1);
    assert.match(windowProblems[0], /20–80% win tier/);
    assert.equal(details.window.pass, false);
    assert.equal(details.tasks.length, 12);
    assert.deepEqual(details.window.witnesses, []);
    for (const curve of Object.values(details.window.curves)) {
      assert.deepEqual(curve.map(({ rate }) => rate), [rate, rate, rate]);
    }
  });
}

test('rejects a backwards curve even when a tier lands in the middle band', async (t) => {
  const { status, details } = await measure(t, [0, 0.5, 1]);
  assert.equal(status, 'FAIL');
  assert.match(details.problems.join('\n'), /random wins more at difficulty \d than 0/);
  assert.ok(details.window.curves.random[1].rate >= 0.2 && details.window.curves.random[1].rate <= 0.8);
});

test('rejects an intermediate rate with no measurable difficulty gradient', async (t) => {
  const { status, details } = await measure(t, [0.5, 0.5, 0.5]);
  assert.equal(status, 'FAIL');
  assert.match(details.problems.join('\n'), /measurable decline/);
  assert.equal(new Set(details.window.curves.random.map(({ wins }) => wins)).size, 1);
});

test('accepts overlapping noise and simultaneous structured moves without loading a package baseline', async (t) => {
  const { status, summary, details } = await measure(t, [0.6, 0.7, 0], {
    multiplayer: true,
    baselines: { informed: 'absent.mjs' },
  });
  // The one-action fixture isolates the window. It cannot pass the separate opening replay check.
  assert.equal(details.window.pass, true, summary);
  assert.equal(status, 'FAIL');
  assert.match(summary, /opening-only replay/);
  assert.deepEqual(details.window.seats, ['left', 'right']);
  assert.deepEqual(details.window.curves.random[0].bySeat.left.n, 8);
  assert.deepEqual(details.window.curves.random[0].bySeat.right.n, 8);
  assert.deepEqual(Object.keys(details.window.curves), ['random', 'greedy', 'informed']);
  assert.deepEqual(details.window.curves.random.map(({ difficulty }) => difficulty), [0, 1, 2]);
  assert.ok(details.window.witnesses.some(({ policy }) => policy === 'random'));
  const [easy, medium, hard] = details.window.curves.random;
  assert.ok(medium.wins > easy.wins);
  assert.ok(easy.interval[1] >= medium.interval[0]);
  assert.equal(hard.wins, 0);
});

test('samples each declared scenario and rejects a flat second curve', async (t) => {
  const good = await measure(t, [0.65, 0.35, 0], { secondScenario: [0.6, 0.7, 0], multiplayer: true });
  assert.equal(good.status, 'FAIL');
  assert.match(good.summary, /opening-only replay/);
  assert.ok(good.details.windows.every(({ pass }) => pass), good.summary);
  assert.deepEqual(good.details.windows.map(({ scenario }) => scenario), ['normal', 'variant']);
  for (const { curves } of good.details.windows) {
    assert.deepEqual(curves.random[0].bySeat.left.n, 8);
    assert.deepEqual(curves.random[0].bySeat.right.n, 8);
  }
  const bad = await measure(t, [0.65, 0.35, 0], { secondScenario: [1, 1, 1], multiplayer: true });
  assert.equal(bad.status, 'FAIL', bad.summary);
  assert.equal(bad.details.windows[0].pass, true);
  assert.equal(bad.details.windows[1].pass, false);
  assert.match(bad.summary, /scenario variant: .*20–80% win tier/);
});

test('the trained baselines read the observation: a light that must be obeyed is learnable', async () => {
  // Ten lights, go on green and stop on red; the legal moves never change, so a policy that keys only
  // on them cannot tell the states apart. Random play rarely gets enough right.
  const { loadEnv } = await import('../lib/env.mjs');
  const { sampleTasks } = await import('../lib/arena.mjs');
  const { trainWindowPolicies } = await import('../../evaluation/envgate.mjs');
  const { randomMove } = await import('../../agent-api/baselines/policy.mjs');
  const { seededRandom } = await import('../lib/env.mjs');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-envw-light-'));
  try {
    const fixture = new URL('fixtures/envw-light/', import.meta.url);
    await mkdir(path.join(dir, 'game'));
    await Promise.all([
      copyFile(new URL('ga.json', fixture), path.join(dir, 'ga.json')),
      copyFile(new URL('rules.js', fixture), path.join(dir, 'game', 'rules.js')),
      copyFile(new URL('../../../modes/guided/starters/browser/game/ga-kernel.js', import.meta.url), path.join(dir, 'game', 'ga-kernel.js')),
    ]);
    const env = await loadEnv(dir);
    try {
      const train = sampleTasks(env, { split: 'train', n: 48, difficulty: 0 });
      train.forEach((task, i) => { task.difficulty = i % 3; });
      const { informed } = await trainWindowPolicies(env, train, 100);
      const play = (task, act, seed) => {
        const random = seededRandom(seed);
        let view = env.reset(task);
        while (view.status === 'playing') view = env.step({ action: act(view, random) });
        return view.outcomes[env.seats()[0]].success;
      };
      const tasks = sampleTasks(env, { split: 'heldout', n: 16, difficulty: 1 });
      const wins = (act) => tasks.filter((task, i) => play(task, act, 0x73291a00 + i * 47)).length;
      const trained = wins((view, random) => informed.act(view.legal, random, view.observation));
      const randomWins = wins((view, random) => randomMove(view.legal, random));
      assert.ok(trained >= 14, `trained informed won ${trained}/16`);
      assert.ok(trained > randomWins + 8, `trained ${trained}/16 vs random ${randomWins}/16`);
    } finally { env.close(); }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('competence drops seeds tied on total wins even when different tiers were won', () => {
  const informed = [[true, true, false], [false, false, false], [false, true, false]];
  const random = [[false, false, true], [true, false, false], [false, true, false]];
  assert.deepEqual(baselineCompetence(informed, random), { informedOnly: 1, randomOnly: 1, pValue: 1 });
});

const readLight = "export const act = ({ observation }) => observation.light === 'green' ? 'go' : 'stop';";
for (const [label, body, competent, smallSample] of [
  ['reads the light', readLight, true],
  ['wins three tiers on just two seeds', readLight, false, true],
  ['ignores the light', "export const act = () => 'go';", false],
]) {
  test(`a declared informed policy that ${label} ${competent ? 'passes' : 'fails'} the competence check`, async (t) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-envw-competence-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const fixture = new URL('fixtures/envw-light/', import.meta.url);
    await mkdir(path.join(dir, 'game')); await mkdir(path.join(dir, 'agents'));
    const manifest = JSON.parse(await readFile(new URL('ga.json', fixture), 'utf8'));
    manifest.baselines = { informed: 'agents/informed.mjs' };
    if (smallSample) manifest.env.tasks.splits.heldout.to = manifest.env.tasks.splits.heldout.from + 1;
    await Promise.all([
      writeFile(path.join(dir, 'ga.json'), JSON.stringify(manifest)),
      writeFile(path.join(dir, 'agents', 'informed.mjs'), `${body}\nexport const reset = () => null;\n`),
      copyFile(new URL('rules.js', fixture), path.join(dir, 'game', 'rules.js')),
      copyFile(new URL('../../../modes/guided/starters/browser/game/ga-kernel.js', import.meta.url), path.join(dir, 'game', 'ga-kernel.js')),
    ]);
    const { details } = await envSuite({ pkg: loadPackage(dir), trustedPackage: true });
    const flagged = (details.problems ?? []).some((p) => p.startsWith('baseline: the declared informed policy does not beat random'));
    assert.equal(flagged, !competent, JSON.stringify(details.window?.competence ?? details.problems));
    const { competence, curves } = details.window;
    assert.ok(competence.informedOnly + competence.randomOnly <= curves.random[0].n);
    if (smallSample) {
      assert.deepEqual(curves.informed.map(({ wins }) => wins), [2, 2, 2]);
      assert.deepEqual(curves.random.map(({ wins }) => wins), [0, 0, 0]);
      assert.deepEqual(competence, { informedOnly: 2, randomOnly: 0, pValue: 0.5 });
    }
  });
}
