import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';

const ecology = fileURLToPath(new URL('../../../games/ecology', import.meta.url));
const overgrazed = (state) => state.events.some(({ kind }) => kind === 'overgrazed');

test('Ten Winters does not blame the herd for meadow lost to a hay drop', async (t) => {
  const env = await loadEnv(ecology);
  t.after(() => env.close());
  env.reset({ seed: 100000, split: 'train', difficulty: 0 });
  for (const action of ['cull-deer', 'end-season', 'feed-deer']) env.step({ action });
  const fed = env.snapshot().state.meadow;
  env.step({ action: 'end-season' });
  const { state } = env.snapshot();
  // Light grazing let the meadow regrow over the winter, although it is still below its level before the hay.
  assert.ok(state.last.pressure < 35, `grazing pressure ${state.last.pressure}%`);
  assert.ok(state.meadow > fed, `${fed} -> ${state.meadow}`);
  assert.ok(state.meadow < state.history.at(-2)[2]);
  assert.equal(overgrazed(state), false);
  assert.notEqual(state.line, 'warn-graze');
});

test('Ten Winters warns about grazing exactly when the herd wore the meadow down', async (t) => {
  const env = await loadEnv(ecology);
  t.after(() => env.close());
  const seen = { warned: 0, replanted: 0, quiet: 0 };
  for (const difficulty of [0, 1, 2, 3]) {
    for (let seed = 100000; seed < 100020; seed++) {
      env.reset({ seed, split: 'train', difficulty });
      for (let turn = seed; env.legal().length; turn += 1) {
        const actions = env.legal().map(({ id }) => id).filter((id) => id !== 'end-season');
        const action = actions[turn % actions.length];
        if (action) env.step({ action });
        env.step({ action: 'end-season' });
        if (!env.legal().length) break;
        const { state } = env.snapshot();
        assert.equal(state.line === 'warn-graze', overgrazed(state), `difficulty ${difficulty} seed ${seed} season ${state.clock}`);
        if (!overgrazed(state)) seen.quiet += 1;
        else if (action === 'restore-meadow') seen.replanted += 1;
        else seen.warned += 1;
      }
    }
  }
  for (const [kind, count] of Object.entries(seen)) assert.ok(count > 0, kind);
});
