import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { playGame, replayGame } from '../lib/workshop/controller.mjs';
import { execute as knowledge } from '../lib/workshop/knowledge.mjs';

test('a resumed simulation finishes by the reporting clock unless given a fixed start', async (t) => {
  const dir = fileURLToPath(new URL('../../../games/bridge/', import.meta.url));
  const env = await loadEnv(dir);
  t.after(() => env.close());
  const profile = knowledge('recipe', { id: 'bridge-session', seed: 400001 }, dir);
  const now = Date.parse('2026-12-25T13:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });

  for (const at of [new Date(now).toISOString(), undefined]) {
    const options = { id: 'bridge-run', at };
    const complete = playGame(env, profile, options);
    const checkpoint = playGame(env, profile, { ...options, pauseAt: 1 });
    const resume = JSON.parse(JSON.stringify(checkpoint));
    const resumed = playGame(env, profile, { resume });
    if (at) assert.equal(resumed.events[0].at, at);
    else assert.ok(Date.parse(resumed.events.at(-1).at) <= now);
    assert.deepEqual(resumed, complete);
    assert.equal(replayGame(env, resumed).verified, true);
  }
});
