import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { materializeFixture } from './fixtures/materialize.mjs';

const exec = promisify(execFile);
const cwd = path.resolve(import.meta.dirname, '../../..');
const run = (...args) => exec(process.execPath, args, { cwd });

async function scratch(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-run-card-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return path.join(dir, 'new card');
}

async function readCard(dir) {
  return JSON.parse(await readFile(path.join(dir, 'run-card.json'), 'utf8'));
}

async function writeMakingFixture(out, making) {
  const game = path.join(path.dirname(out), 'game');
  await cp(path.join(cwd, 'harness/cli/test/fixtures/env-market'), game, { recursive: true });
  await mkdir(path.join(game, 'production'), { recursive: true });
  await writeFile(path.join(game, 'production/making.json'), JSON.stringify(making));
  return game;
}

async function reproduce(card) {
  const { stdout } = await exec('sh', ['-c', card.reproduce.command], { cwd });
  return JSON.parse(stdout);
}

test('the default room-management card reproduces verifier results using its printed command', async (t) => {
  const out = await scratch(t);
  await run('harness/cli/lib/runcard.mjs', '--out', out);
  const card = await readCard(out);
  const arena = await reproduce(card);
  assert.equal(card.format, 'ga.run-card.v1');
  assert.equal(Object.hasOwn(card, 'making'), false);
  assert.equal(card.game.id, 'corner-bakery');
  assert.equal(card.game.version, arena.game.version);
  assert.equal(card.game.digest, arena.game.digest);
  assert.equal(card.capability.id, 'deadline-service');
  assert.equal(card.capability.evaluationSplit, 'heldout');
  assert.equal(card.sample.n, 32);
  assert.equal(card.sample.episodes, 64);
  assert.equal(card.sample.split, 'showcase');
  assert.deepEqual(card.sample.seeds, arena.tasks.map(({ seed }) => seed));
  for (const role of ['baseline', 'candidate']) {
    const policy = card.policies[role];
    const summary = arena.table.find(({ policy: id }) => id === policy.id);
    assert.match(policy.entrySha256, /^[a-f0-9]{64}$/);
    assert.equal(card.result[role].successes, summary.wins);
    assert.deepEqual(card.result[role].interval, summary.interval);
    assert.equal(card.benchmark.metrics[role].successes, summary.wins);
    assert.deepEqual(card.benchmark.metrics[role].wilson95, summary.interval);
    assert.ok(Number.isFinite(card.benchmark.metrics[role].meanReturn));
  }
  assert.equal(card.result.comparison.delta, card.result.candidate.rate - card.result.baseline.rate);
  assert.ok(card.result.comparison.interval[0] > 0);
  assert.ok(card.notCovered.includes('human improvement'));
  assert.deepEqual(Object.keys(card.sample), ['split', 'scenario', 'difficulty', 'seeds', 'n', 'episodes', 'seats']);
  const html = await readFile(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /<main id="en" lang="en">\s*<header><p class="meta">[^<]+<\/p><h1>XXX<\/h1>/);
  assert.match(html, /<main id="zh-CN" lang="zh-CN">\s*<header><p class="meta">[^<]+<\/p><h1>XXX<\/h1>/);
  assert.ok(html.includes(card.reproduce.command));
  await assert.rejects(run('harness/cli/lib/runcard.mjs', '--out', out), { code: 2 });
  assert.deepEqual(await readCard(out), card);
});

test('a two-seat card uses one unit per seed and reports candidate minus baseline', async (t) => {
  const out = await scratch(t);
  const duo = path.join(path.dirname(out), 'env-market-duo');
  materializeFixture('env-market-duo', duo);
  await run('harness/cli/ga.mjs', 'runcard', duo, '--out', out,
    '--scenario', 'rival', '--seeds', '700182,702738,701526,707621');
  const card = await readCard(out);
  const { table: [match] } = await reproduce(card);
  assert.equal(card.sample.seats, 2);
  assert.equal(card.result.metric, 'seat-score-difference');
  assert.equal(card.sample.n, match.n);
  assert.equal(card.sample.episodes, 2 * match.n);
  assert.equal(card.result.comparison.delta, match.delta === 0 ? 0 : -match.delta);
  assert.deepEqual(card.result.comparison.interval, [-match.interval[1], -match.interval[0]]);
  assert.equal(card.benchmark.metrics.candidate.n, 2 * match.n);
  assert.equal(card.benchmark.metrics.candidate.wilson95, null);
});

test('run card returns and window wins follow the seats assigned at reset', async (t) => {
  const out = await scratch(t);
  const game = path.join(path.dirname(out), 'market');
  await cp(path.join(cwd, 'harness/cli/test/fixtures/env-market'), game, { recursive: true });
  const file = path.join(game, 'game/rules.js');
  const rules = await readFile(file, 'utf8');
  // Change only the order of the participating IDs. The active shop still determines each turn.
  const reordered = rules.replace('seats: (s) => ids.filter',
    'seats: (s) => (s.day > 1 ? [...ids].reverse() : ids).filter');
  assert.notEqual(reordered, rules);
  await writeFile(file, reordered);

  await run('harness/cli/lib/runcard.mjs', game, '--out', out, '--scenario', 'rival',
    '--policies', 'idle,informed', '--n', '2', '--window-policy', 'idle', '--window-n', '2');
  const { result, benchmark: { metrics, difficultyWindow } } = await readCard(out);
  assert.equal(result.comparison.delta, 1);
  assert.deepEqual([metrics.baseline.successes, metrics.candidate.successes], [0, 4]);
  assert.ok(metrics.candidate.meanReturn > metrics.baseline.meanReturn);
  assert.equal(difficultyWindow.curve.find(({ difficulty }) => difficulty === 3).wins, 0);
});

test('held-out seeds cannot appear in a public run card', async (t) => {
  const out = await scratch(t);
  await assert.rejects(run('harness/cli/lib/runcard.mjs', '--seeds', '400001', '--out', out),
    { code: 2, stderr: /Seed is outside split showcase/ });
  await assert.rejects(access(out), { code: 'ENOENT' });
});

test('private benchmark cards can select held-out data and emit only JSON', async (t) => {
  const out = await scratch(t);
  const pack = 'harness/cli/test/fixtures/env-market';
  await assert.rejects(run('harness/cli/lib/runcard.mjs', pack, '--split', 'heldout', '--out', out),
    { code: 2, stderr: /Use --private/ });
  await run('harness/cli/lib/runcard.mjs', pack, '--private', '--split', 'heldout', '--difficulty', '3',
    '--scenario', 'solo', '--seeds', '400001,400002', '--out', out,
    '--window-policy', 'informed', '--window-n', '2');
  const card = await readCard(out);
  assert.equal(card.sample.split, 'heldout');
  assert.deepEqual(card.sample.seeds, [400001, 400002]);
  assert.equal(card.benchmark.format, 'ga.rl-benchmark.v1');
  assert.ok(card.benchmark.availableSplits.includes('train'));
  assert.equal(card.benchmark.difficultyWindow.split, 'train');
  assert.equal(card.benchmark.difficultyWindow.curve.length, 7);
  assert.ok(card.benchmark.difficultyWindow.curve.every((rung) => rung.n === 2 && rung.band.endsWith('-window')));
  assert.equal(card.benchmark.knowledgeAblation.status, 'not-measured');
  assert.equal(card.benchmark.humanLadder.status, 'not-measured');
  assert.match(card.reproduce.command, /--split heldout/);
  await assert.rejects(access(path.join(out, 'index.html')), { code: 'ENOENT' });
});

test('the CLI saves a complete self-reported making block', async (t) => {
  const out = await scratch(t);
  const making = {
    host: 'local-cli', model: 'builder-model', turns: 6, wallMinutes: 12.5,
    inputTokens: 2400, outputTokens: 900, costUsd: 0.15, costSource: 'host report',
    generations: {
      image: [{ provider: 'image-service', count: 2 }, { provider: 'local', count: 1 }],
      audio: [{ provider: 'audio-service', count: 1 }],
      model: [{ provider: 'mesh-service', count: 1 }],
    },
    paidCalls: 4,
  };
  const game = await writeMakingFixture(out, making);
  await run('harness/cli/ga.mjs', 'runcard', game, '--out', out, '--n', '1');
  assert.deepEqual((await readCard(out)).making, making);
});

test('a partial making block preserves an explicit zero and omits unreported fields', async (t) => {
  const out = await scratch(t);
  const making = { paidCalls: 0, costSource: 'unknown', generations: { image: [{ provider: 'local' }] } };
  const game = await writeMakingFixture(out, making);
  await run('harness/cli/ga.mjs', 'runcard', game, '--out', out, '--n', '1', '--private');
  assert.deepEqual((await readCard(out)).making, making);
});

test('the CLI rejects a wrongly typed making field before writing the card', async (t) => {
  const out = await scratch(t);
  const game = await writeMakingFixture(out, { generations: { audio: [{ count: '2' }] } });
  await assert.rejects(run('harness/cli/ga.mjs', 'runcard', game, '--out', out, '--n', '1'), {
    code: 2, stderr: /production\/making\.json\.generations\.audio\[0\]\.count must be integer/,
  });
  await assert.rejects(access(out), { code: 'ENOENT' });
});

test('making options override file fields and parse numeric and generation values', async (t) => {
  const out = await scratch(t);
  const game = await writeMakingFixture(out, {
    host: 'local-cli', model: 'builder-model', costUsd: 0.15, costSource: 'host report',
  });
  await run('harness/cli/ga.mjs', 'runcard', game, '--out', out, '--n', '1', '--private',
    '--making-host', 'api-wrapper', '--making-turns', '0', '--making-wall-minutes', '1.5',
    '--making-cost-usd', '0.05', '--making-cost-source', 'estimate',
    '--making-generations', '{"audio":[{"count":1}]}');
  assert.deepEqual((await readCard(out)).making, {
    host: 'api-wrapper', model: 'builder-model', turns: 0, wallMinutes: 1.5,
    costUsd: 0.05, costSource: 'estimate', generations: { audio: [{ count: 1 }] },
  });
});
