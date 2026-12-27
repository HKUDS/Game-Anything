import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { projectHost } from '../lib/project/index.mjs';

const host = projectHost();
const example = fileURLToPath(new URL('../lib/project/production/examples/economy.json', import.meta.url));
const sample = () => JSON.parse(fs.readFileSync(example));
const generate = (operation, input) => host.invoke('economy', operation, input);
const report = (bundle) => JSON.parse(bundle.files.find((f) => f.name === 'audit.json').content);

test('route balances, first shortfalls and available moves reflect edits', () => {
  const input = sample();
  const result = report(generate('audit', input));
  assert.equal(result.before.firstShortages[0].cell, '/ledger/2/amount');
  assert.equal(result.before.closing['repair/charge'], -1);
  assert.equal(result.after.closing['repair/charge'], 0);
  assert.equal(result.after.closing['detour/charge'], 6);
  assert.deepEqual(result.differences[0].after.affordable, ['slash']);
  assert.deepEqual(input, sample());
  input.ledger[0].amount = 0;
  assert.equal(report(generate('audit', input)).before.firstShortages[0].shortage, 7);
  input.ledger[1].key = 'initial';
  assert.throws(() => generate('audit', input), /Duplicate award/);
  input.ledger[0].amount = 0.005;
  assert.throws(() => generate('audit', input), /integer/);
  delete input.ledger[0].amount;
  assert.throws(() => generate('audit', input), /Missing amount/);
});

test('offsetting edits both appear even when the final balance stays the same', () => {
  const input = sample();
  input.edits.push({ row: 3, amount: 5 });
  const { differences } = report(generate('audit', input));
  assert.deepEqual(
    differences.map((d) => d.after.amount),
    [6, 5],
  );
});

test('replay checks recorded balances before considering hypothetical edits', () => {
  const input = sample();
  input.ledger = input.ledger.slice(0, 2).map((r) => ({ ...r, time: r.time + 1 }));
  input.capture = {
    origin: 'playtest',
    route: 'repair',
    revision: 2,
    closing: [{ unit: 'charge', amount: 3 }],
  };
  assert.equal(report(generate('replay', input)).after.closing['repair/charge'], 4);
  input.capture.closing[0].amount = 4;
  assert.throws(() => generate('replay', input), /Ending balance mismatch/);
  input.ledger[1].amount = 11;
  assert.throws(() => generate('replay', input), /Impossible captured spend/);
});

test('reject invalid identifiers and excessive trace sizes', () => {
  const input = sample();
  input.ledger[0].key = '=SUM()';
  assert.throws(() => generate('audit', input), /key/);
  const { ledger, combat } = sample();
  assert.throws(
    () =>
      generate('audit', {
        ledger: Array(1000).fill(ledger[0]),
        combat: Array(101).fill(combat[0]),
        edits: [],
      }),
    /Too many/,
  );
});

test('CLI writes the SDK bundle once and preserves existing work', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-economy-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const output = path.join(root, 'report');
  const run = () =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('../ga.mjs', import.meta.url)),
        'project',
        'invoke',
        '--tool',
        'economy',
        '--operation',
        'audit',
        '--input',
        example,
        '--out',
        output,
        '--json',
      ],
      { encoding: 'utf8' },
    );
  const first = run();
  assert.equal(first.status, 0, first.stderr || first.stdout);
  const bundle = generate('audit', sample());
  assert.equal(JSON.parse(first.stdout).buildDigest, bundle.buildDigest);
  for (const f of bundle.files) assert.equal(fs.readFileSync(path.join(output, f.name), 'utf8'), f.content);
  const file = path.join(output, 'ledger.csv');
  fs.writeFileSync(file, 'edited');
  assert.equal(run().status, 4);
  assert.equal(fs.readFileSync(file, 'utf8'), 'edited');
});
