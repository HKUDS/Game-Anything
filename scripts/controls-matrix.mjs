import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const usage = 'Usage: node scripts/controls-matrix.mjs [--games id,id]';

function verifyControls(id) {
  const evidence = mkdtempSync(join(root, '.controls-matrix-'));
  try {
    return spawnSync(process.execPath, ['harness/cli/ga.mjs', 'verify', join('games', id),
      '--only', 'controls', '--json', '--evidence-dir', evidence], { cwd: root, encoding: 'utf8' });
  } finally {
    rmSync(evidence, { recursive: true, force: true });
  }
}

function controlsStatus(child) {
  if (child.error) throw child.error;
  if (child.signal) throw new Error(`verify stopped by ${child.signal}`);
  if (![0, 1].includes(child.status)) {
    throw new Error(`verify exited ${child.status}: ${child.stderr.trim().split('\n')[0] || 'no diagnostic'}`);
  }

  let report;
  try {
    report = JSON.parse(child.stdout);
  } catch {
    throw new Error('verify output is not valid JSON');
  }
  const status = report?.suites?.controls?.status;
  if (!['PASS', 'FAIL', 'NOT_RUN'].includes(status)) {
    throw new Error(`unknown controls status: ${JSON.stringify(status) ?? 'missing'}`);
  }
  if (report.infrastructureError) throw new Error(report.infrastructureError);
  if (report.status !== status || child.status !== (status === 'PASS' ? 0 : 1)) {
    throw new Error('verify result disagrees with controls status');
  }
  return status;
}

export function runMatrix(args, { runner = verifyControls, log = console.log, error = console.error } = {}) {
  const available = readdirSync(join(root, 'games'), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  let games = available;
  if (args.length) {
    if (args.length !== 2 || args[0] !== '--games' || !args[1]) {
      error(usage);
      return 2;
    }
    games = [...new Set(args[1].split(',').map(id => id.trim()))];
    for (const id of games) {
      if (!available.includes(id)) {
        error(`Unknown game: ${id || '(empty)'}\n${usage}`);
        return 2;
      }
    }
  }

  const counts = { PASS: 0, FAIL: 0, NOT_RUN: 0 };
  for (const id of games) {
    let status;
    let reason = '';
    try {
      status = controlsStatus(runner(id));
    } catch (err) {
      status = 'FAIL';
      reason = ` (${String(err.message ?? err).replace(/\s+/g, ' ')})`;
    }
    counts[status]++;
    log(`${id} ${status}${reason}`);
  }
  log(`${games.length} games: ${counts.PASS} pass, ${counts.FAIL} fail, ${counts.NOT_RUN} not run`);
  return counts.FAIL ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runMatrix(process.argv.slice(2));
}
