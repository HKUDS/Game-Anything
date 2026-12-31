// Local feasibility experiment. Only run with the trusted repository baselines.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runArena } from '../harness/cli/lib/arena.mjs';

const recipe = { policies: ['informed'], split: 'train', difficulty: 2, n: 32, keepTrace: true };
export function comparePaired(base, candidate, count=recipe.n) {
  assert.equal(base.seats, 1);
  assert.equal(candidate.seats, 1);
  assert.equal(base.game.id, candidate.game.id);
  assert.equal(base.maxSteps, candidate.maxSteps);
  assert.deepEqual(base.tasks, candidate.tasks);
  assert.equal(base.table.length, 1);
  assert.equal(candidate.table.length, 1);
  const [a, b] = [base.table[0], candidate.table[0]];
  assert.ok(a.policyId);
  assert.equal(a.policyId, b.policyId);
  assert.equal(a.episodes.length, count);
  assert.equal(b.episodes.length, count);
  const flips = [];
  for (const [i, left] of a.episodes.entries()) {
    const right = b.episodes[i];
    assert.deepEqual(left.task, right.task);
    assert.ok(left.trace.policySeeds);
    assert.deepEqual(left.trace.policySeeds, right.trace.policySeeds);
    const [before, after] = [left, right].map(e => {
      assert.equal(e.truncated, false);
      assert.equal(Object.keys(e.outcomes).length, 1);
      const outcome = Object.values(e.outcomes)[0];
      assert.equal(typeof outcome.success, 'boolean');
      return outcome;
    });
    if (before.success !== after.success) flips.push({ task: left.task, before, after });
  }
  for (const row of [a,b]) assert.equal(row.wins, row.episodes.filter(e => Object.values(e.outcomes)[0].success).length);
  return { base: base.game, candidate: candidate.game, policy: a.policyId,
    wins: [a.wins, b.wins], changed: flips.length, first: flips[0] };
}

export async function runPairedPilot() {
  const results = [];
  for (const id of ['traffic', 'sorter']) {
    const source = fileURLToPath(new URL('../games/' + id, import.meta.url));
    const dir = await mkdtemp(join(tmpdir(), 'ga-pair-'));
    try {
      await cp(source, dir, { recursive: true, dereference: false });
      const base = await runArena(source, recipe);
      const control = await runArena(dir, recipe);
      assert.deepEqual(base.table, control.table);
      results.push(comparePaired(base, control));
      if (id === 'sorter') {
        const file = join(dir, 'game/rules.js');
        const original = await readFile(file, 'utf8');
        const reduced = original.replace('battery: 55, pay: 1.1,', 'battery: 55, pay: 0.6,');
        assert.notEqual(original, reduced);
        await writeFile(file, reduced);
        const change = comparePaired(base, await runArena(dir, recipe));
        assert.notEqual(change.base.digest, change.candidate.digest);
        assert.ok(change.wins[0] > change.wins[1]);
        results.push(change);
        await writeFile(file, original);
        assert.deepEqual((await runArena(dir, recipe)).table, base.table);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return {recipe,results};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(await runPairedPilot(), null, 2));
}
