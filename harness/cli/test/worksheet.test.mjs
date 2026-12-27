import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { projectHost } from '../lib/project/index.mjs';

const host = projectHost();
const baseline = JSON.parse(
  fs.readFileSync(new URL('../lib/project/production/examples/economy.json', import.meta.url)),
);
const file = (bundle, name) => bundle.files.find((f) => f.name === name).content;
const sheet = (input) => host.invoke('economy', 'worksheet', input);
const expected = baseline.ledger[1];
const input = {
  ledgerCsv:
    '\uFEFF"route",amount,source,sink,time,key,unit\r\n' +
    [...baseline.ledger.slice(3), ...baseline.ledger.slice(0, 3)]
      .map((r) => [r.route, '"' + r.amount + '"', r.source, r.sink, r.time, r.key, r.unit].join(','))
      .join('\r\n'),
  combatCsv: 'id,cost,unit,damage\nslash,4,charge,12\n',
  patches: [{ expected, amount: 6 }],
};

test('stable transaction patches survive sheet reordering and undo preserves every byte', () => {
  const result = sheet(input),
    report = JSON.parse(file(result, 'audit.json'));
  assert.equal(report.before.firstShortages[0].csvCell, 'ledger.csv!B6');
  assert.deepEqual(report.after.firstShortages, []);
  assert.equal(report.differences[0].csvCell, 'ledger.csv!B5');
  assert.deepEqual(report.differences[0].after.affordable, ['slash']);
  assert.equal(file(result, 'candidate.csv'), input.ledgerCsv.replace('"7"', '"6"'));
  const undo = JSON.parse(file(result, 'undo.json'));
  assert.equal(file(sheet(undo), 'candidate.csv'), input.ledgerCsv);
  assert.throws(() => sheet({ ...undo, ledgerCsv: input.ledgerCsv }), /Stale repair\/fix at ledger.csv!B5/);
  const generated = host.invoke('economy', 'audit', baseline);
  const round = sheet({
    ...input,
    ledgerCsv: file(generated, 'ledger.csv'),
    combatCsv: file(generated, 'combat.csv'),
  });
  assert.deepEqual(JSON.parse(file(round, 'candidate.json')), JSON.parse(file(generated, 'candidate.json')));
});

test('stale, duplicate or malformed cells fail without a partial patch', () => {
  for (const [from, to, reason] of [
    ['"7"', '"0.1"', /B5/],
    ['"7"', '1e3', /B5/],
    ['"7"', '1000000001', /B5/],
    ['"7"', '=2+5', /B5/],
    ['pier', 'lamp', /Stale.*D5/],
    ['fix', 'lost', /Missing event/],
    ['fix', 'initial', /Duplicate route/],
    ['amount', 'key', /Duplicate/],
    ['key,unit', 'key', /Expected/],
  ])
    assert.throws(() => sheet({ ...input, ledgerCsv: input.ledgerCsv.replace(from, to) }), reason);
  assert.throws(() => sheet({ ...input, patches: [...input.patches, ...input.patches] }), /Duplicate edit/);
  assert.throws(() => sheet({ ...input, combatCsv: input.combatCsv.replace('12', '-1') }), /combat.csv!D2/);
});
