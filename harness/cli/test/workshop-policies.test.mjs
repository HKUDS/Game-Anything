import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { execute as knowledge } from '../lib/workshop/knowledge.mjs';
import { playGame, replayGame } from '../lib/workshop/npc.mjs';

const projects = {
  circuits: '跳闸',
  ecology: '干旱',
  genetics: '温室',
  hanzi: '形声',
  harmony: '终止',
  monetary: '过冲',
  objection: '耐心',
  orbit: '对接',
  'os-clinic': '调度',
  pharma: '资源条',
  reaction: '取整',
  triage: '队列',
  'wreck-it': '配额',
};
const output = process.env.GA_POLICY_RESULTS;
const games = new URL('../../../games/', import.meta.url);
for (const [id, fault] of Object.entries(projects))
  test(id + ' selects a gameplay policy and verifies its decisions', { timeout: 180000 }, async (t) => {
    const root = new URL(id + '/', games),
      dir = fileURLToPath(root);
    const [card] = knowledge('find', { fault }, dir);
    assert.equal(card.id, id + '-session');
    const env = await loadEnv(dir);
    t.after(() => env.close());
    const tasks = env.manifest.env.tasks;
    const baseline = output
      ? await import(new URL(id === 'ecology' ? 'agents/warden.mjs' : 'agents/informed.mjs', root))
      : undefined;
    const rows = [];
    const trials = output ? 20 : 1;
    for (let i = 0; i < trials + (output ? 12 : 0); i++) {
      const seed = (output ? 400700 : 400100) + i;
      const request = { id: card.id, seed };
      if (i >= trials) {
        request.difficulty = tasks.difficulties.at(-1);
        if (tasks.scenarios?.length > 1) request.scenario = tasks.scenarios.at(-1);
      }
      const p = knowledge('recipe', request, dir);
      const s = playGame(env, p);
      assert.ok(s.verdict, id + ' cutoff at ' + seed);
      if (!output) assert.equal(s.verdict.success, true, id + ' failed the reference task');
      assert.ok(s.trace.some((r) => r.source === 'policy'));
      if (i === 0 || i === trials) {
        assert.ok(replayGame(env, JSON.parse(JSON.stringify(s))).verified);
        const resume = playGame(env, p, {
          pauseAt: Math.max(1, Math.floor(s.trace.length / 2)),
          ...s.session,
        });
        assert.deepEqual(playGame(env, p, { resume }), s);
      }
      if (output) {
        const probe = playGame(env, knowledge('recipe', { ...request, strategy: 'probe' }, dir));
        baseline.reset?.(seed);
        const reference = playGame(env, { ...p, tree: { advisor: true } }, { advisor: baseline.act });
        const result = (r) => ({ verdict: r.verdict, steps: r.trace.length });
        rows.push({
          task: p.task,
          group: i < trials ? 'default' : 'challenge',
          probe: result(probe),
          reference: result(reference),
          policy: result(s),
          differences: s.trace.filter((r, j) => r.action !== reference.trace[j]?.action).length,
        });
      }
    }
    if (output)
      fs.writeFileSync(path.resolve(output, id + '.json'), JSON.stringify({ card, rows }, null, 2), {
        flag: 'wx',
      });
  });

test('paired review checks task and replay before explaining the first differing action', async (t) => {
  const { compareGames } = await import('../lib/workshop/npc.mjs');
  const dir = fileURLToPath(new URL('monetary/', games));
  const env = await loadEnv(dir);
  t.after(() => env.close());
  const request = { id: 'monetary-session', seed: 400100 };
  const profile = knowledge('recipe', request, dir);
  const s = playGame(env, profile);
  const control = playGame(env, knowledge('recipe', { ...request, strategy: 'probe' }, dir));
  const review = compareGames(env, control, s);
  assert.equal(review.after.verdict.success, true);
  assert.equal(review.before.verdict.success, false);
  assert.ok(review.firstChange.legal.includes(review.firstChange.after));
  assert.equal(review.firstChange.observation.stage, 'decide');
  assert.equal(compareGames(env, s, s).firstChange, null);
  assert.throws(
    () => compareGames(env, s, playGame(env, { ...profile, task: { ...profile.task, seed: 400101 } })),
    /same seed/,
  );
  control.trace[0].hash = 'edited';
  assert.throws(() => compareGames(env, control, s), /decision 1/);
  profile.tree.selector[1].policy.settings.typo = 42;
  assert.throws(() => playGame(env, profile), /Invalid policy/);
});
