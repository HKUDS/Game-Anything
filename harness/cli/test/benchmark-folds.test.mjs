import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runArena } from '../lib/arena.mjs';
import { runEvolution } from '../lib/evolve.mjs';
import { runWindow } from '../lib/window.mjs';

const exec = promisify(execFile);
const cli = (...args) => exec(process.execPath, [fileURLToPath(new URL('../ga.mjs', import.meta.url)), ...args]);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJSON = async (file) => JSON.parse(await readFile(file, 'utf8'));
const writeJSON = (file, data) => writeFile(file, JSON.stringify(data) + '\n');
const testSplit = 'family-test';

async function fixture(t, { alias = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-benchmark-folds-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, 'game');
  const file = (...parts) => path.join(root, ...parts);
  await mkdir(file('game', 'game'), { recursive: true });
  await copyFile(new URL('./fixtures/env-market/game/ga-kernel.js', import.meta.url), file('game', 'game', 'ga-kernel.js'));
  const splits = Object.fromEntries(['train', 'validation', 'heldout', 'showcase', 'family-train', testSplit]
    .map((split, i) => [split, { from: (i + 1) * 100, to: (i + 1) * 100 + 29 }]));
  const manifest = {
    id: 'benchmark-fixture', title: 'XXX', genre: 'test', version: '1', entry: 'game/index.html',
    playtest: { maxSteps: 2 }, baselines: { informed: 'policy.mjs' },
    env: {
      version: 1,
      observationSpace: { type: 'object', properties: { signal: { enum: ['left', 'right'] } } },
      actionSpace: { left: {}, right: {} },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: 1, splits },
      capabilities: [{ id: 'read', description: 'Read the observed signal', eval: { split: 'heldout' } }],
      benchmark: {
        familyFolds: { train: ['family-train'], heldout: [testSplit], mechanics: [['layout', 'offset']] },
        hiddenState: [],
      },
    },
  };
  const offsets = { train: 0, validation: 1, heldout: 2, showcase: 3, 'family-train': 4, [testSplit]: alias ? 1 : 5 };
  await writeJSON(file('game', 'ga.json'), manifest);
  await writeFile(file('game', 'game', 'rules.js'), `
    const offsets = ${JSON.stringify(offsets)};
    const start = (seed, offset, difficulty) => ({
      layout: { offset }, signal: (seed + offset) % 2 ? 'right' : 'left', difficulty, outcome: 'playing',
    });
    window.GAME_RULES = {
      init: (seed) => start(seed, 0, 1),
      status: (s) => s.outcome,
      progress: (s) => Number(s.outcome === 'won'),
      actions: () => [{ id: 'left' }, { id: 'right' }],
      apply(s, { id }) {
        s.outcome = (s.difficulty === 0 || (s.difficulty === 1 && s.signal === id)) ? 'won' : 'lost';
      },
      env: {
        task: ({ seed, split, difficulty }) => start(seed, offsets[split], difficulty),
        setup: (s, { spec }) => Object.assign(s, spec),
        observe: (s) => ({ signal: s.signal }),
        reward: () => 3,
        verify: (s) => ({ success: s.outcome === 'won', outcome: s.outcome, score: Number(s.outcome === 'won') }),
      },
    };
  `);
  await writeFile(file('game', 'policy.mjs'), `export { act } from './decision.mjs';`);
  await writeFile(file('game', 'decision.mjs'), `export function act({ observation }) { return observation.signal; }`);
  return { root, dir, file };
}

async function evidence(fixture, { foldUsage = [] } = {}) {
  const { dir, file } = fixture;
  await cli('arena', dir, '--policies', 'random,informed', '--split', testSplit,
    '--seeds', '600,601,602,603', '--trace', file('arena.json'));
  const index = {
    format: 'ga.benchmark-evidence.v1', capabilityId: 'read',
    arena: { path: 'arena.json', sha256: digest(await readFile(file('arena.json'))) }, foldUsage,
  };
  await writeJSON(file('evidence.json'), index);
  return index;
}

function privateCard({ dir, file }) {
  return cli('runcard', dir, '--private', '--split', testSplit, '--seeds', '600,601,602,603',
    '--evidence', file('evidence.json'), '--out', file('private'));
}

test('family benchmark card replays paired evidence and keeps a public showcase export', async (t) => {
  const game = await fixture(t);
  const { dir, file } = game;
  await evidence(game);
  const arena = await readJSON(file('arena.json'));
  assert.equal(arena.tasks[0].familyId, testSplit);
  assert.equal(new Set(arena.tasks.map(({ familySignature }) => familySignature)).size, 1);
  for (const entry of arena.table) {
    for (const { trace, task } of entry.episodes) {
      assert.deepEqual(trace.task, task);
      assert.equal(trace.policyIds.player, entry.policyId);
      assert.equal(trace.frames[0].rewards.player, 3);
    }
  }

  await privateCard(game);
  const card = await readJSON(file('private', 'run-card.json'));
  assert.equal(card.capability.evidenceLevel, 'replayed-family-holdout');
  assert.equal(card.benchmark.status, 'verified-benchmark');
  assert.equal(card.benchmark.evidence.family.id, testSplit);
  assert.equal(card.benchmark.verifiedSuccess.candidate.successes, 4);
  assert.equal(card.benchmark.shapedReturn.candidate.meanReturn, 3);
  assert.equal(card.benchmark.sampleEfficiency.status, 'not-measured');
  assert.equal(card.benchmark.transfer.status, 'not-measured');
  await assert.rejects(access(file('private', 'index.html')), { code: 'ENOENT' });

  await cli('runcard', dir, '--n', '2', '--out', file('showcase'));
  const showcase = await readJSON(file('showcase', 'run-card.json'));
  assert.equal(showcase.benchmark.status, 'evaluation-only');
  assert.equal(showcase.capability.evidenceLevel, 'native-policy-evaluation');
  assert.match(await readFile(file('showcase', 'index.html'), 'utf8'), /<html/);
});

test('seat-swapped arena traces bind the policy and RNG seed to the correct seat', async () => {
  const dir = fileURLToPath(new URL('./fixtures/env-market/', import.meta.url));
  const result = await runArena(dir, { policies: ['random', 'informed'], split: 'heldout',
    scenario: 'rival', seeds: [400000], keepTrace: true });
  const [match] = result.table;
  const [{ forward, reverse }] = match.episodes;
  assert.deepEqual(forward.trace.policyIds, { player: match.policyIds.random, rival: match.policyIds.informed });
  assert.deepEqual(reverse.trace.policyIds, { player: match.policyIds.informed, rival: match.policyIds.random });
  assert.deepEqual(forward.trace.policySeeds, reverse.trace.policySeeds);
  assert.notEqual(forward.trace.policySeeds.player, forward.trace.policySeeds.rival);
});

test('a changed checksum, rehashed fake trajectory or different policy import fails benchmark replay', async (t) => {
  const game = await fixture(t);
  const { file, dir } = game;
  const index = await evidence(game);
  const original = await readFile(file('arena.json'));
  const altered = JSON.parse(original);
  altered.table[0].episodes[0].trace.frames[0].rewards.player = 99;
  await writeJSON(file('arena.json'), altered);
  await assert.rejects(privateCard(game), { code: 2, stderr: /evidence digest mismatch/ });
  const amended = { ...index, arena: { ...index.arena, sha256: digest(await readFile(file('arena.json'))) } };
  await writeJSON(file('evidence.json'), amended);
  await assert.rejects(privateCard(game), { code: 2, stderr: /arena replay mismatch/ });

  await writeFile(file('arena.json'), original);
  await writeJSON(file('evidence.json'), index);
  await writeFile(file('game', 'decision.mjs'), `export function act({ observation }) { return observation.signal; }\n// new revision\n`);
  const changed = await runArena(dir, { policies: ['informed'], split: testSplit, n: 1 });
  assert.notEqual(changed.policies[0].policyId, JSON.parse(original).policies[1].policyId);
  await assert.rejects(privateCard(game), { code: 2, stderr: /arena replay mismatch/ });
  await assert.rejects(access(file('private')), { code: 'ENOENT' });
});

test('window chooses on validation and measures just the selected tier on a separate family', async (t) => {
  const { dir } = await fixture(t);
  const result = await runWindow(dir, { policy: 'random', split: testSplit, n: 12, serveCount: 2 });
  assert.equal(result.split, 'validation');
  assert.equal(result.selected, 1);
  assert.equal(result.holdout.difficulty, 1);
  assert.equal(result.holdout.familyId, testSplit);
  assert.match(result.policyId, /^sha256:[a-f0-9]{64}$/);
  assert(result.holdout.tasks.every(({ familyId }) => familyId === testSplit));
  assert(result.tasks.every(({ split }) => split === 'validation'));
  assert(result.foldUsage.every(({ split }) => split === 'validation'));
});

test('different names for the same selection and test mechanics fail both window and benchmark admission', async (t) => {
  const game = await fixture(t, { alias: true });
  await assert.rejects(runWindow(game.dir, { policy: 'random', split: testSplit, n: 12 }),
    /Family holdout overlaps window selection/);
  await evidence(game);
  await assert.rejects(privateCard(game), { code: 2, stderr: /test family overlaps fitting or selection/ });
});

test('a seed label cannot supply mechanics for a purported family', async (t) => {
  const { dir, file } = await fixture(t);
  const manifest = await readJSON(file('game', 'ga.json'));
  manifest.env.benchmark.familyFolds.mechanics = [['seed']];
  await writeJSON(file('game', 'ga.json'), manifest);
  await assert.rejects(runArena(dir, { policies: ['random'], split: testSplit, n: 1 }),
    /Task family mechanics need rule-state paths/);
});

test('evolution spends a held-out family before selection and the run card rejects that used fold', async (t) => {
  const game = await fixture(t);
  const { dir, file } = game;
  const revise = () => ({ language: 'js', source: 'export function act({ observation }) { return observation.signal; }' });
  const options = { reviser: revise, trainN: 3, n: 4 };
  const ordinary = await runEvolution(dir, { ...options, out: file('validation') });
  assert.equal(ordinary.records[0].split, 'validation');
  assert.equal(ordinary.foldUsage[1].status, 'used');

  const used = await runEvolution(dir, { ...options, out: file('used'), selectionSplit: testSplit });
  assert.equal(used.records[0].status, 'evaluated');
  assert.equal(used.foldUsage[1].status, 'spent');
  const logPath = file('used', 'selection.jsonl');
  const records = (await readFile(logPath, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(records[1].kind, 'fold-use');
  assert.equal(records[1].foldUsage[0].status, 'spent');
  assert(records[1].foldUsage[0].tasks.every(({ familyId }) => familyId === testSplit));
  assert.equal(records[1].policies.champion.policyId, used.records[0].policies.champion.policyId);

  await evidence(game, { foldUsage: [{ path: 'used/selection.jsonl', sha256: digest(await readFile(logPath)) }] });
  await assert.rejects(privateCard(game), { code: 2, stderr: /test family overlaps fitting or selection/ });
});

test('evolution rejects an incumbent changed by the reviser before spending the test fold', async (t) => {
  const { dir, file } = await fixture(t);
  const champion = file('game', 'policy.mjs');
  const out = file('changed');
  const result = await runEvolution(dir, {
    champion, out, trainN: 2, n: 2, selectionSplit: testSplit,
    async reviser() {
      await writeFile(file('game', 'decision.mjs'), 'export function act() { return "left"; }');
      return { language: 'js', source: 'export function act() { return "right"; }' };
    },
  });
  assert.equal(result.records[0].status, 'error');
  assert.match(result.records[0].reason, /Incumbent policy changed/);
  assert.deepEqual(result.foldUsage.map(({ purpose }) => purpose), ['fit']);
});
