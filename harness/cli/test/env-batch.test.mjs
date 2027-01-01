import assert from 'node:assert/strict';
import { copyFile, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { connectHTTP, connectStdio } from '../../agent-api/js/ga-env.mjs';
import { loadEnv, serveHTTP } from '../lib/env.mjs';

const market = fileURLToPath(new URL('fixtures/env-market/', import.meta.url));
const v2 = new URL('fixtures/env-v2/', import.meta.url);
const item = (env, params) => ({ env, params });

for (const transport of ['stdio', 'http']) {
  test(`${transport} closes once after queued work and refuses later requests`, async () => {
    const root = transport === 'http' ? await loadEnv(market) : null;
    const server = root ? await serveHTTP(root) : null;
    const client = server ? connectHTTP(server.url) : connectStdio(market);
    try {
      const reset = client.reset({ seed: 100004, split: 'train', difficulty: 3 });
      const [start] = await Promise.all([
        reset, client.close(), client.close(), client.request('close'),
        assert.rejects(client.describe(), /Environment is closed/),
      ]);
      assert.deepEqual(start.legal.map(({ id }) => id), ['crate-half', 'crate-full', 'open']);
      await client.close();
      await assert.rejects(client.describe(), /Environment is closed/);
    } finally {
      await server?.close();
      root?.close();
    }
  });

  test(`${transport} reports the request size limit and keeps the queue usable`, async () => {
    const root = transport === 'http' ? await loadEnv(market) : null;
    const server = root ? await serveHTTP(root) : null;
    const client = server ? connectHTTP(server.url) : connectStdio(market);
    try {
      const oversized = client.reset({ padding: 'x'.repeat(4 * 1024 * 1024) });
      const next = client.reset({ seed: 100004, split: 'train', difficulty: 3 });
      await assert.rejects(oversized, /Request exceeds 4 MiB/);
      assert.deepEqual((await next).legal.map(({ id }) => id), ['crate-half', 'crate-full', 'open']);
    } finally {
      try { await client.close(); }
      finally { await server?.close(); root?.close(); }
    }
  });

  test(`${transport} sends each queued reset with the batch supplied at call time`, async () => {
    const root = transport === 'http' ? await loadEnv(market) : null;
    const server = root ? await serveHTTP(root) : null;
    const client = server ? connectHTTP(server.url) : connectStdio(market);
    try {
      const batch = [item(0, { seed: 100004, split: 'train', difficulty: 3 })];
      const first = client.resetBatch(batch);
      const invalid = client.reset({ seed: 1n });
      batch[0].env = 1;
      batch[0].params.seed = 100007;
      const second = client.resetBatch(batch);
      // A serialization error must not reject ahead of the in-flight reset.
      const a = await Promise.race([first, invalid]);
      await assert.rejects(invalid, TypeError);
      const b = await second;
      assert.equal(a[0].env, 0);
      assert.equal(b[0].env, 1);
      assert.deepEqual(a[0].result, await client.reset({ seed: 100004, split: 'train', difficulty: 3 }));
      assert.deepEqual(b[0].result, await client.reset(batch[0].params));

      assert.deepEqual(await client.observeBatch([item(0)]), [{ env: 0, result: a[0].result.observation }]);

      // A request made by toJSON must follow the reset being serialized.
      await client.step('crate-full');
      let observed;
      const reset = await client.reset({
        toJSON() {
          observed = client.observe();
          return batch[0].params;
        },
      });
      assert.deepEqual(await observed, reset.observation);
    } finally {
      try { await client.close(); }
      finally { await server?.close(); root?.close(); }
    }
  });

  test(`${transport} batch preserves row order, scalar parity, and independent resets`, async () => {
    const root = transport === 'http' ? await loadEnv(market) : null;
    const server = root ? await serveHTTP(root) : null;
    const client = server ? connectHTTP(server.url) : connectStdio(market);
    const initial = [
      item(9, { seed: 100004, split: 'train', difficulty: 3 }),
      item(0, { seed: 100007, split: 'train', difficulty: 4 }),
    ];
    try {
      assert.deepEqual(await client.describeBatch(), { version: 1, maxEnvs: 16 });
      const first = await client.reset(initial[0].params);
      const second = await client.reset(initial[1].params);
      assert.deepEqual(await client.resetBatch(initial), [{ env: 9, result: first }, { env: 0, result: second }]);
      const good = await client.step('crate-full');
      const results = await client.stepBatch([item(0, { action: 'crate-full' }), item(9, { action: 'invalid' }),
        item(5, { action: 'crate-half' }), item(16, { action: 'crate-half' })]);
      assert.deepEqual(results[0], { env: 0, result: good });
      assert.match(results[1].error.message, /Illegal action/);
      assert.match(results[2].error.message, /Reset this batch environment first/);
      assert.equal(results[3].env, null);
      assert.match(results[3].error.message, /index from 0 to 15/);
      const duplicates = await client.stepBatch([item(9, { action: 'crate-half' }), item(9, { action: 'crate-full' })]);
      for (const { error } of duplicates) assert.match(error.message, /Duplicate/);
      assert.deepEqual(await client.observeBatch([item(9)]), [{ env: 9, result: first.observation }]);
      assert.deepEqual(await client.observe(), good.observation);
      assert.deepEqual(await client.resetBatch([initial[0]]), [{ env: 9, result: first }]);
      assert.deepEqual(await client.observeBatch([item(0)]), [{ env: 0, result: good.observation }]);
      const rejectedReset = await client.resetBatch([item(0, { ...initial[1].params, seed: 7 })]);
      assert.match(rejectedReset[0].error.message, /outside split/);
      assert.deepEqual(await client.observeBatch([item(0)]), [{ env: 0, result: good.observation }]);
      await assert.rejects(client.resetBatch([]), /Batch needs 1 to 16/);
    } finally {
      try { await client.close(); }
      finally { await server?.close(); root?.close(); }
    }
  });
}

const drawSeat = `
  function renderPixels({ observation, ...stamp }) {
    if (typeof window !== 'undefined' || typeof process !== 'undefined'
        || 'hidden' in observation || 'rival' in observation) throw new Error('Unexpected scene input');
    globalThis.cached ??= observation.own;
    return { ...stamp, rects: [[0, 0, 2, 2, globalThis.cached, observation.ticks, observation.count]] };
  }
`;

async function pixelFixture(t, renderer) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-pixels-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(v2, dir, { recursive: true });
  await copyFile(new URL('fixtures/env-market/game/ga-kernel.js', import.meta.url), path.join(dir, 'game/ga-kernel.js'));
  const manifestPath = path.join(dir, 'ga.json');
  const manifest = JSON.parse(await readFile(manifestPath));
  manifest.env.pixels = { version: 1 };
  manifest.env.observationSpace.properties.own = { type: 'integer' };
  await writeFile(manifestPath, JSON.stringify(manifest));
  const rulesPath = path.join(dir, 'game/rules.js');
  const rules = (await readFile(rulesPath, 'utf8')).replace('ticks: 0, count: 0',
    'ticks: 0, count: 0, secret: { left: 117, right: 229 }, hidden: 74')
    .replace('observe: (s) => ({ count: s.count, ticks: s.ticks })',
      'observe: (s, seat) => ({ count: s.count, ticks: s.ticks, own: s.secret[seat] })');
  await writeFile(rulesPath, rules);
  await writeFile(path.join(dir, 'game/ga-pixels.js'), renderer);
  return dir;
}

const pixelRequest = (seat) => ({ version: 1, seat });
const task = { seed: 21, split: 'heldout', difficulty: 1, scenario: 'asymmetric' };
const send = { id: 'send', params: { chips: [1, 3], word: 'go' } };
const moves = { left: send, right: send };

test('an over-budget worker is replaced on reset while its peer continues', async (t) => {
  const dir = await pixelFixture(t, drawSeat);
  const rulesPath = path.join(dir, 'game/rules.js');
  const rules = (await readFile(rulesPath, 'utf8')).replace('  progress:',
    '  tags: (s, action, seat) => s.seed === 22 && seat === "left" ? ["x".repeat(8 * 1024 * 1024)] : [],\n  progress:');
  await writeFile(rulesPath, rules);

  const client = connectStdio(dir);
  try {
    assert.ok((await client.resetBatch([item(0, { ...task, seed: 22 }), item(1, task)]))
      .every(({ result }) => result?.tick === 0));
    const [failed, healthy] = await client.stepBatch([item(0, { moves }), item(1, { moves })]);
    assert.match(failed.error.message, /response exceeds 8 MiB/);
    assert.equal(healthy.result.tick, 1);
    const [requiresReset] = await client.stepBatch([item(0, { moves })]);
    assert.match(requiresReset.error.message, /Reset this batch environment first/);

    const [restarted] = await client.resetBatch([item(0, task)]);
    assert.equal(restarted.result.tick, 0);
    const remainingMove = { moves: { right: 'wait' } };
    const after = await client.stepBatch([item(0, { moves }), item(1, remainingMove)]);
    assert.deepEqual(after.map(({ result }) => result.tick), [1, 2]);
  } finally { await client.close(); }
});

function assertFrame(view, seat, decisionIndex, tick, sample) {
  const { data, ...stamp } = view.frame;
  assert.deepEqual(stamp, { version: 1, width: 160, height: 120, format: 'rgb8', seat, decisionIndex, tick });
  assert.equal(view.decisionIndex, decisionIndex);
  assert.equal(view.tick, tick);
  assert.equal(view.seat, seat);
  const bytes = Buffer.from(data, 'base64');
  assert.equal(bytes.length, 160 * 120 * 3);
  assert.deepEqual([...bytes.subarray(0, 3)], sample);
}

test('pixel-v1 is opt-in and renders one seat at the result decision and clock', async (t) => {
  const client = connectStdio(await pixelFixture(t, drawSeat));
  try {
    const start = await client.reset(task);
    assert.equal(start.frame, undefined);
    assert.equal(start.decisionIndex, undefined);
    assert.deepEqual(await client.observe('right'), { own: 229, count: 0, ticks: 0 });
    await assert.rejects(client.observe(undefined, 'pixels-v1'), /explicit declared observation seat/);
    assertFrame(await client.observe('right', 'pixels-v1'), 'right', 0, 0, [229, 0, 0]);
    assertFrame(await client.observe('left', 'pixels-v1'), 'left', 0, 0, [117, 0, 0]);
    await assert.rejects(client.stepMoves(moves, { pixels: pixelRequest('unknown'), advanceTicks: 2 }), /declared/);
    assertFrame(await client.observe('left', 'pixels-v1'), 'left', 0, 0, [117, 0, 0]);
    const first = await client.stepMoves(moves, { pixels: pixelRequest('left'), advanceTicks: 2, tick: 1 });
    assertFrame(first, 'left', 1, 2, [117, 2, 1]);
    assert.deepEqual(first.active, ['right']);
    assert.deepEqual(first.legal, []);
    assert.deepEqual(first.observation, { own: 117, count: 1, ticks: 2 });
    const saved = await client.snapshot();
    await client.stepMoves({ right: 'wait' });
    await client.restore(saved);
    assertFrame(await client.observe('left', 'pixels-v1'), 'left', 1, 2, [117, 2, 1]);
    const result = await client.resetBatch([item(11, { ...task, pixels: pixelRequest('right') }), item(1, task)]);
    assertFrame(result[0].result, 'right', 0, 0, [229, 0, 0]);
    assert.equal(result[1].result.frame, undefined);
    const batch = await client.stepBatch([item(11, { moves, pixels: pixelRequest('right') }),
      item(1, { moves, pixels: { version: 2, seat: 'left' } })]);
    assertFrame(batch[0].result, 'right', 1, 1, [229, 1, 1]);
    assert.match(batch[1].error.message, /version 1/);
    const [unchanged] = await client.observeBatch([item(1, { seat: 'left', view: 'pixels-v1' })]);
    assertFrame(unchanged.result, 'left', 0, 0, [117, 0, 0]);
  } finally { await client.close(); }
});

test('a reset for a nonparticipating pixel seat never substitutes the other seat', async (t) => {
  const dir = await pixelFixture(t, drawSeat);
  const rulesPath = path.join(dir, 'game/rules.js');
  const rules = (await readFile(rulesPath, 'utf8')).replace('  env: {',
    '  env: { seats: (s) => s.asymmetric ? ["left", "right"] : ["left"],');
  await writeFile(rulesPath, rules);
  const client = connectStdio(dir);
  try {
    const twoSeats = await client.reset({ ...task, pixels: pixelRequest('right') });
    assertFrame(twoSeats, 'right', 0, 0, [229, 0, 0]);
    const solo = await client.reset({ ...task, scenario: 'symmetric', pixels: pixelRequest('right') });
    assert.equal(solo.observation, null);
    assert.deepEqual(solo.legal, []);
    assert.equal(solo.frame, null);
    assert.match(solo.frameError.message, /not participating/);
    assert.deepEqual(solo.active, ['left']);
    assertFrame(await client.observe('left', 'pixels-v1'), 'left', 0, 0, [117, 0, 0]);
  } finally { await client.close(); }
});

const defects = [
  ['viewport', drawSeat.replace('...stamp, rects', '...stamp, width: 159, rects'), /wrong version or viewport/],
  ['clock', drawSeat.replace('...stamp, rects', '...stamp, tick: 999, rects'), /wrong seat, decision index or tick/],
  ['decision', drawSeat.replace('...stamp, rects', '...stamp, decisionIndex: 4, rects'), /wrong seat, decision index or tick/],
  ['other seat label', drawSeat.replace('...stamp, rects', '...stamp, seat: "right", rects'), /wrong seat, decision index or tick/],
  ['private overlay', drawSeat.replace('observation.own', 'window.GAME_RULES.secret.right'), /sandbox/],
];

for (const [defect, source, message] of defects) {
  test(`pixel-v1 rejects ${defect} and structured observations still work`, async (t) => {
    const client = connectStdio(await pixelFixture(t, source));
    try {
      const before = await client.reset(task);
      await assert.rejects(client.observe('left', 'pixels-v1'), message);
      assert.deepEqual(await client.observe(), before.observation);
      const first = await client.stepMoves(moves, { pixels: pixelRequest('left') });
      assert.equal(first.frame, null);
      assert.match(first.frameError.message, message);
      assert.equal(first.decisionIndex, 1);
      assert.equal((await client.snapshot()).state.turn, 1);
      assert.deepEqual(await client.observe('right'), { own: 229, count: 1, ticks: 1 });
    } finally { await client.close(); }
  });
}

test('a package without an authorized pixel renderer retains its structured API', async () => {
  const client = connectStdio(market);
  try {
    await assert.rejects(client.reset({ pixels: pixelRequest('player') }), /no authorized/);
    await assert.rejects(client.observe(), /Reset the environment first/);
    const view = await client.reset();
    assert.deepEqual(await client.observe(), view.observation);
  } finally { await client.close(); }
});
