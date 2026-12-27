import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { flowTiming } from '../lib/flow.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const at = minute => new Date(Date.UTC(2026, 11, 17, 8, minute)).toISOString();
const timeline = [
  { round: 1, stage: 'ask', at: at(0), reason: 'await reply' },
  { round: 1, stage: 'ask', at: at(2), reason: 'freeze reply' },
  { round: 1, stage: 'concept', at: at(4) },
  { round: 1, stage: 'ask', at: at(6) },
  { round: 2, stage: 'ask', at: at(7) },
];

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-flow-timing-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'production'));
  writeFileSync(path.join(root, 'production/flow.json'), JSON.stringify({
    version: 9, request: 'timing fixture', timeline,
  }));
  return root;
}

test('timing merges reason changes, preserves regressions and rounds, and stays read-only', t => {
  {
    const root = fixture(t);
    const file = path.join(root, 'production/flow.json');
    const before = readFileSync(file);
    const report = flowTiming(root, { now: Date.parse(at(10)) });
    assert.equal(report.clock, 'wall');
    assert.deepEqual(report.visits.map(row => [row.stage, row.round, row.elapsedMs]), [
      ['ask', 1, 240000], ['concept', 1, 120000], ['ask', 1, 60000], ['ask', 2, 180000],
    ]);
    assert.equal(report.visits[0].passedAt, at(4));
    assert.equal(report.visits[1].passedAt, undefined, 'going backwards is not a passed stage');
    assert.equal(report.visits[2].passedAt, undefined, 'a new round does not pass the prior stage');
    assert.deepEqual(readFileSync(file), before);
  }
  const root = fixture(t);
  writeFileSync(path.join(root, 'production/flow.json'), JSON.stringify({ version: 9, request: 'delivered timing',
    timeline: [{ stage: 'deliver', at: at(0) }, { stage: 'deliver', at: at(2) }, { stage: 'delivered', at: at(4) }] }));
  const report = flowTiming(root, { now: Date.parse(at(10)) });
  assert.equal(report.visits.length, 2);
  assert.equal(report.visits[0].passedAt, at(4));
  assert.equal(report.visits[1].elapsedMs, 0, 'time after delivery is not work on the game');
});

test('where keeps the package path and exposes timing through the real CLI', t => {
  const root = fixture(t);
  const run = (...args) => spawnSync(process.execPath, [cli, 'where', ...args], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  const result = run(root, '--timing', '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).visits.length, 4);
  assert.match(run(root, '--timing').stdout, /includes time waiting for replies/);
  assert.equal(run('--timing').status, 2);
});
