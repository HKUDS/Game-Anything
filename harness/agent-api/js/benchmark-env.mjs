import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { availableParallelism, cpus, loadavg, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { connectStdio } from './ga-env.mjs';

const WIDTHS = [1, 4, 16];
const TRIALS = 11;
const EPISODES = 32;
const RSS_INTERVAL_MS = 100;
const exec = promisify(execFile);
const script = fileURLToPath(import.meta.url);
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function quantiles(values, percentiles) {
  const sorted = values.toSorted((a, b) => a - b);
  return Object.fromEntries(percentiles.map((p) => ['p' + p, sorted[Math.ceil(p / 100 * sorted.length) - 1]]));
}

async function measure(dir, replayPath, mode, width, seat) {
  const replay = JSON.parse(await readFile(replayPath, 'utf8'));
  assert.ok(Array.isArray(replay) && replay.length > 0, 'Replay needs an array of trajectories');
  assert.ok(replay.every(({ params, steps }) => params && Array.isArray(steps) && steps.length > 0),
    'Each trajectory needs reset params and a nonempty array of step params');
  const clients = Array.from({ length: mode === 'ipc' ? width : 1 }, () => connectStdio(dir));
  const [host] = clients;
  const pixelOptions = mode === 'pixels' ? { pixels: { version: 1, seat } } : {};
  try {
    const descriptions = await Promise.all(clients.map((client) => client.describe()));
    const description = descriptions[0];
    for (const info of descriptions) assert.equal(info.digest, description.digest);
    if (mode !== 'ipc') assert.ok((await host.describeBatch()).maxEnvs >= width);
    const actionIds = Object.keys(description.actionSpace).sort();

    async function exchange(op, items) {
      if (mode === 'ipc') return Promise.all(items.map(({ env, params }) => clients[env].request(op, params)));
      const rows = await host.request(op + '-batch', { items });
      return rows.map(({ env, result, error }, i) => {
        assert.equal(env, items[i].env);
        assert.ok(!error, JSON.stringify(error));
        return result;
      });
    }

    async function run(count, { prove = false, latencies } = {}) {
      let decisions = 0;
      const evidence = [];
      for (let start = 0; start < count; start += width) {
        const lanes = Array.from({ length: Math.min(width, count - start) }, (_, env) => {
          const { params, steps } = replay[(start + env) % replay.length];
          return { env, params: { ...params, ...pixelOptions }, steps, trace: [] };
        });
        const openings = await exchange('reset', lanes.map(({ env, params }) => ({ env, params })));
        function record(lane, result, decisionIndex) {
          if (mode === 'pixels') {
            assert.ok(result.frame, JSON.stringify(result.frameError));
            assert.equal(result.frame.decisionIndex, decisionIndex);
            assert.equal(result.frame.tick, result.tick);
            assert.equal(result.frame.seat, seat);
          }
          if (prove) {
            const { frame, decisionIndex: _, ...view } = result;
            const legal = new Set(view.legal.map(({ id }) => id));
            lane.trace.push({ view, mask: actionIds.map((id) => Number(legal.has(id))) });
          }
        }
        openings.forEach((result, i) => record(lanes[i], result, 0));
        for (let turn = 0; turn < Math.max(...lanes.map(({ steps }) => steps.length)); turn++) {
          const ready = lanes.filter(({ steps }) => turn < steps.length);
          const items = ready.map(({ env, steps }) => ({ env, params: { ...steps[turn], ...pixelOptions } }));
          const sent = performance.now();
          const results = await exchange('step', items);
          latencies?.push(performance.now() - sent);
          decisions += results.length;
          for (const [i, result] of results.entries()) {
            record(ready[i], result, turn + 1);
            if (turn === ready[i].steps.length - 1) assert.equal(result.active.length, 0, 'Replay must end the episode');
          }
        }
        if (prove) for (const { trace } of lanes) {
          const { outcomes, terminated, truncated } = trace.at(-1).view;
          evidence.push({ trajectory: digest(trace), outcomes, terminated, truncated });
        }
      }
      return { decisions, evidence };
    }

    // Include at least one warm trajectory per worker and prove the same inputs
    // in a separate pass, so parity hashing is outside the measured interval.
    await run(width);
    const { evidence } = await run(replay.length, { prove: true });
    const rates = [];
    const latencies = [];
    const startingLoad = loadavg();
    for (let i = 0; i < TRIALS; i++) {
      const started = performance.now();
      const { decisions } = await run(EPISODES, { latencies });
      rates.push(decisions / ((performance.now() - started) / 1000));
    }
    return { width, mode, buildDigest: description.digest, evidence, rates,
      decisionsPerSec: quantiles(rates, [10, 50]),
      requestMs: quantiles(latencies, [50, 95, 99]), requestSamples: latencies.length, startingLoad };
  } finally { await Promise.allSettled(clients.map((client) => client.close())); }
}

async function familyRssKiB(root) {
  const { stdout } = await exec('ps', ['-axo', 'pid=,ppid=,rss=']);
  const children = new Map();
  const rss = new Map();
  for (const row of stdout.trim().split('\n')) {
    const [pid, parent, size] = row.trim().split(/\s+/).map(Number);
    rss.set(pid, size);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(pid);
  }
  function sum(pid) {
    return (rss.get(pid) ?? 0) + (children.get(pid) ?? []).reduce((size, child) => size + sum(child), 0);
  }
  return sum(root);
}

async function runProcess(dir, replay, mode, width, seat) {
  const child = spawn(process.execPath, [script, '--worker', dir, replay, mode, String(width), ...(seat ? [seat] : [])], {
    env: { ...process.env, GA_NO_ANALYTICS: '1' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  let stdout = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
  let peakRssKiB = 0;
  let samples = 0;
  let measuring = false;
  const timer = setInterval(async () => {
    if (measuring) return;
    measuring = true;
    try {
      peakRssKiB = Math.max(peakRssKiB, await familyRssKiB(child.pid));
      samples++;
    } catch (error) {
      process.stderr.write(`RSS sample failed: ${error.message}\n`);
    } finally { measuring = false; }
  }, RSS_INTERVAL_MS);
  try {
    await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`${mode} × ${width} failed (${code})`)));
    });
    assert.ok(samples > 0 && peakRssKiB > 0, 'Process RSS sampling produced no evidence');
    return { ...JSON.parse(stdout), peakRssKiB, rssSamples: samples };
  } finally { clearInterval(timer); }
}

const [first, second, third, fourth, fifth, sixth] = process.argv.slice(2);
if (first === '--worker') console.log(JSON.stringify(await measure(second, third, fourth, Number(fifth), sixth)));
else {
  assert.ok(first && second && (third === undefined || (third === '--pixels' && fourth)),
    'Usage: node benchmark-env.mjs <package> <replay.json> [--pixels <seat>]');
  const modes = fourth ? ['ipc', 'batch', 'pixels'] : ['ipc', 'batch'];
  const rows = [];
  for (const [i, width] of WIDTHS.entries()) {
    for (const mode of i % 2 ? modes.toReversed() : modes) {
      const row = await runProcess(first, second, mode, width, fourth);
      if (rows.length) assert.deepEqual(row.evidence, rows[0].evidence, `Trajectory, mask or outcome mismatch at ${mode} × ${width}`);
      rows.push(row);
    }
  }
  console.log(JSON.stringify({
    platform: process.platform, arch: process.arch, node: process.version, cpu: cpus()[0]?.model,
    availableParallelism: availableParallelism(), hostBytes: totalmem(), trials: TRIALS, episodesPerTrial: EPISODES,
    rssMethod: `Peak aggregate RSS sampled every ${RSS_INTERVAL_MS} ms for the driver and its process tree`,
    replaySha256: createHash('sha256').update(await readFile(second)).digest('hex'), rows,
  }, null, 2));
}
