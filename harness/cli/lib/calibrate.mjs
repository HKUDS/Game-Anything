/**
 * ga calibrate <dir>
 *
 * Binary-searches the value of one numeric spec parameter per difficulty tier
 * so that a chosen policy lands within a declared target success-rate band on
 * heldout seeds.  The result is written to design/difficulty-params.json as a
 * suggestion; the game author then copies the values into rules.js.
 *
 * ga.json calibrate declaration (inside "env"):
 *
 *   "calibrate": {
 *     "policy": "random",          // which policy to measure (default: "random")
 *     "param":  "rent",            // the spec field to vary
 *     "range":  [5, 100],          // inclusive [min, max] integer range
 *     "targets": [                 // one entry per declared difficulty in order
 *       { "difficulty": 0, "rate": 0.90 },
 *       { "difficulty": 1, "rate": 0.75 },
 *       ...
 *     ],
 *     "n": 32,                     // seeds per evaluation (default: 32)
 *     "scenario": "solo"           // optional scenario
 *   }
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluatePolicy, sampleTasks, winInterval } from './arena.mjs';
import { loadEnv } from './env.mjs';
import { UsageError } from './runtime.mjs';

const BISECT_ITERS = 12;      // ≤ 2^-12 of range after convergence
const TOLERANCE    = 0.05;    // accept if |measured − target| ≤ this

export async function runCalibrate(dir, { out: outArg } = {}) {
  const env = await loadEnv(dir);
  const cal = env.manifest.env?.calibrate;
  if (!cal) throw new UsageError(
    'env.calibrate is not declared in ga.json. ' +
    'Add a "calibrate" block with policy, param, range and targets.'
  );

  const { policy = 'random', param, range, targets, n = 32, scenario } = cal;
  if (!param) throw new UsageError('env.calibrate.param must name the spec field to vary');
  if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isInteger))
    throw new UsageError('env.calibrate.range must be [minInteger, maxInteger]');
  if (!Array.isArray(targets) || !targets.length)
    throw new UsageError('env.calibrate.targets must be a non-empty array');

  const [lo, hi] = range;
  if (lo >= hi) throw new UsageError('env.calibrate.range[0] must be less than range[1]');

  const results = [];
  for (const { difficulty, rate: targetRate } of targets) {
    if (!Number.isFinite(targetRate) || targetRate < 0 || targetRate > 1)
      throw new UsageError(`target rate for difficulty ${difficulty} must be in [0, 1]`);

    process.stderr.write(`[calibrate] difficulty ${difficulty}: target success rate ${(targetRate * 100).toFixed(0)}%\n`);

    // Sample tasks once — reuse the same seeds for every probe of this difficulty.
    const tasks = sampleTasks(env, { split: 'heldout', difficulty, scenario, n });

    let left = lo, right = hi, best = null;

    for (let iter = 0; iter < BISECT_ITERS; iter++) {
      const mid = Math.round((left + right) / 2);
      if (best?.value === mid) break;        // integer grid exhausted

      // Inject specOverride so env-runtime merges it over the generated spec.
      const patchedTasks = tasks.map((t) => ({ ...t, specOverride: { [param]: mid } }));

      const { rate } = await evaluatePolicy(dir, env, policy, patchedTasks);
      process.stderr.write(`  param=${mid}: rate=${(rate * 100).toFixed(1)}%\n`);

      if (Math.abs(rate - targetRate) <= TOLERANCE) {
        best = { value: mid, rate };
        break;
      }

      // Higher param value → harder → lower success rate.
      // We want measured rate ≈ targetRate.
      if (rate > targetRate) {
        // Too easy: raise param to make it harder.
        best = { value: mid, rate };
        left = mid + 1;
      } else {
        // Too hard: lower param to make it easier.
        right = mid - 1;
        if (!best || Math.abs(rate - targetRate) < Math.abs(best.rate - targetRate))
          best = { value: mid, rate };
      }

      if (left > right) break;
    }

    const { rate: measuredRate } = best
      ? await evaluatePolicy(dir, env,  policy,
          tasks.map((t) => ({ ...t, specOverride: { [param]: best.value } })))
      : { rate: null };

    results.push({
      difficulty,
      targetRate,
      [param]: best?.value ?? null,
      measuredRate: measuredRate !== null
        ? Math.round(measuredRate * 1000) / 1000
        : null,
      interval: best?.value != null
        ? winInterval(Math.round((measuredRate ?? 0) * n), n)
        : null,
      converged: best != null && Math.abs((measuredRate ?? 1) - targetRate) <= TOLERANCE,
    });
    process.stderr.write(`  → ${param}=${best?.value ?? 'not found'}, ` +
      `measured=${((measuredRate ?? 0) * 100).toFixed(1)}%, ` +
      `converged=${results.at(-1).converged}\n`);
  }

  const output = { version: 1, policy, param, n, scenario: scenario ?? null, results };
  const outPath = outArg
    ? path.resolve(outArg)
    : path.join(dir, 'design', 'difficulty-params.json');
  writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n');
  process.stderr.write(`[calibrate] written to ${outPath}\n`);

  const failed = results.filter((r) => !r.converged);
  if (failed.length) {
    process.stderr.write(
      `[calibrate] WARNING: ${failed.length} tier(s) did not converge: ` +
      failed.map((r) => `difficulty ${r.difficulty}`).join(', ') + '\n'
    );
  }

  return output;
}
