import { plugin, obj, list, str, id, int, check, unique, json } from '../../cli/lib/project/production/common.mjs';

const row = obj({ route: id, time: int(), source: id, sink: id, amount: int(), unit: id, key: id });
const move = obj({ id, cost: int(), unit: id, damage: int() });

const columns = Object.keys(row.properties);

// Integer minor units keep every prefix exact, even at the table size limit.
const auditFields = {
  ledger: list(row, 1),
  combat: list(move),
  edits: list(obj({ row: int(1, 10000), amount: int() })),
};
function audit(input) {
  const { ledger, combat, edits } = input;
  // Each trace can list every affordable move at every step.
  check(ledger.length * combat.length <= 100000, 'Too many ledger and move combinations');
  unique(
    combat.map((m) => m.id),
    'move',
  );
  unique(
    edits.map((e) => e.row),
    'edit',
  );
  function run(rows) {
    const balances = new Map(),
      clocks = new Map(),
      seen = new Set(),
      first = new Map();
    const trace = rows.map((r, i) => {
      const { route, time, source, sink, unit, amount, key } = r;
      const cell = '/ledger/' + i + '/amount';
      check((source === 'player') !== (sink === 'player'), 'Expected one player endpoint at ' + cell);
      check(time >= (clocks.get(route) ?? 0), 'Time reversed at ' + cell);
      clocks.set(route, time);
      const event = route + '/' + key,
        account = route + '/' + unit;
      check(!seen.has(event), 'Duplicate award or expense ' + event + ' at ' + cell);
      seen.add(event);
      const delta = sink === 'player' ? amount : -amount;
      const balance = (balances.get(account) ?? 0) + delta;
      balances.set(account, balance);
      if (balance < 0 && !first.has(account))
        first.set(account, { cell, route, unit, time, sink, shortage: -balance });
      return {
        ...r,
        cell,
        delta,
        balance,
        affordable: combat.filter((m) => m.unit === unit && balance >= m.cost).map((m) => m.id),
      };
    });
    return { trace, closing: Object.fromEntries(balances), firstShortages: [...first.values()] };
  }
  const before = run(ledger);
  const candidate = structuredClone(ledger);
  const undo = edits.map(({ row, amount }) => {
    check(row <= ledger.length, 'Unknown row ' + row);
    candidate[row - 1].amount = amount;
    return { row, amount: ledger[row - 1].amount };
  });
  const after = run(candidate);
  const differences = after.trace.flatMap((r, i) =>
    r.balance === before.trace[i].balance && r.amount === before.trace[i].amount
      ? []
      : [{ before: before.trace[i], after: r }],
  );
  return {
    assets: {
      'audit.json': json({
        assumption: 'Scripted routes, zero opening inventory, integer minor units',
        before,
        after,
        differences,
        undo,
      }),
      'candidate.json': json({ ledger: candidate, combat, edits: [] }),
      'original.json': json(input),
      'ledger.csv':
        [columns.join(','), ...ledger.map((r) => columns.map((c) => r[c]).join(','))].join('\n') + '\n',
      'combat.csv':
        ['id,cost,unit,damage', ...combat.map((m) => [m.id, m.cost, m.unit, m.damage].join(','))].join('\n') +
        '\n',
    },
  };
}

export const economy = plugin('economy', 'audit', auditFields, audit);
Object.assign(
  economy.operations,
  plugin(
    'economy',
    'replay',
    {
      ...auditFields,
      capture: obj({
        origin: { type: 'string', pattern: '^(simulation|playtest)$' },
        route: id,
        revision: int(1, 10000),
        closing: list(obj({ unit: id, amount: int(0, 1e13) }), 1, 10000),
      }),
    },
    (input) => {
      const { capture, ...recipe } = input;
      unique(
        capture.closing.map((c) => c.unit),
        'captured unit',
      );
      for (const [i, r] of recipe.ledger.entries()) {
        check(
          r.route === capture.route &&
            r.time <= capture.revision &&
            r.time > (recipe.ledger[i - 1]?.time ?? 0),
          'Invalid captured transaction /ledger/' + i,
        );
      }
      const { assets } = audit(recipe);
      const report = JSON.parse(assets['audit.json']);
      const { closing, firstShortages } = report.before;
      check(!firstShortages.length, 'Impossible captured spend at ' + firstShortages[0]?.cell);
      for (const item of capture.closing) {
        check(
          closing[capture.route + '/' + item.unit] === item.amount,
          'Ending balance mismatch ' + item.unit,
        );
      }
      check(Object.keys(closing).length === capture.closing.length, 'Missing captured account');
      report.capture = capture;
      report.assumption =
        'Caller-labelled ' +
        capture.origin +
        ' run. Zero opening balance. Time is the checkpoint action number. Edits are hypothetical.';
      assets['audit.json'] = json(report);
      assets['original.json'] = json(input);
      return { assets };
    },
  ).operations,
);

// Every field is an identifier or a nonnegative integer. Quoted fields are
// accepted, but commas, newlines and quotes cannot occur inside those values.
function sheet(text, schema, name, minimum) {
  const fields = schema.properties;
  const lines = text.split(/(\r\n|\n)/);
  const count = Math.ceil(lines.length / 2) - Number(lines.at(-1) === '');
  check(count >= minimum + 1 && count <= 10001, 'Invalid row count in ' + name);
  const tokens = (i) => lines[2 * i].split(',');
  const unquote = (s) => (/^"[^"]*"$/.test(s) ? s.slice(1, -1) : s);
  const header = tokens(0);
  header[0] = header[0].replace(/^\uFEFF/, '');
  const labels = header.map(unquote);
  unique(labels, name + ' column');
  check(
    labels.length === schema.required.length && labels.every((k) => Object.hasOwn(fields, k)),
    'Expected ' + schema.required.join(',') + ' in ' + name,
  );
  const cell = (i, k) => name + '!' + String.fromCharCode(65 + labels.indexOf(k)) + (i + 2);
  const rows = Array.from({ length: count - 1 }, (_, i) => {
    const values = tokens(i + 1);
    check(values.length === labels.length, 'Wrong column count in ' + name + ' row ' + (i + 2));
    return Object.fromEntries(
      labels.map((k, j) => {
        const v = unquote(values[j]),
          spec = fields[k];
        if (spec.type === 'integer') {
          check(/^(0|[1-9][0-9]*)$/.test(v) && Number(v) <= spec.maximum, 'Invalid integer at ' + cell(i, k));
          return [k, Number(v)];
        }
        check(new RegExp(spec.pattern).test(v), 'Invalid identifier at ' + cell(i, k));
        return [k, v];
      }),
    );
  });
  function update(i, k, value) {
    const values = tokens(i + 1),
      j = labels.indexOf(k);
    values[j] = values[j].startsWith('"') ? '"' + value + '"' : String(value);
    lines[2 * (i + 1)] = values.join(',');
  }
  return { rows, cell, update, render: () => lines.join('') };
}

Object.assign(
  economy.operations,
  plugin(
    'economy',
    'worksheet',
    {
      ledgerCsv: str,
      combatCsv: str,
      patches: list(obj({ expected: row, amount: int() })),
    },
    (input) => {
      const table = sheet(input.ledgerCsv, row, 'ledger.csv', 1);
      const ledger = table.rows,
        combat = sheet(input.combatCsv, move, 'combat.csv', 0).rows;
      const index = new Map(ledger.map((r, i) => [r.route + '/' + r.key, i]));
      check(index.size === ledger.length, 'Duplicate route/event in ledger.csv');
      const reverse = [];
      const edits = input.patches.map(({ expected, amount }) => {
        const event = expected.route + '/' + expected.key;
        const i = index.get(event);
        check(i !== undefined, 'Missing event ' + event);
        for (const k of columns)
          check(ledger[i][k] === expected[k], 'Stale ' + event + ' at ' + table.cell(i, k));
        table.update(i, 'amount', amount);
        reverse.push({ expected: { ...expected, amount }, amount: expected.amount });
        return { row: i + 1, amount };
      });
      const { assets } = audit({ ledger, combat, edits });
      const report = JSON.parse(assets['audit.json']);
      const address = (pointer) => table.cell(Number(pointer.split('/')[2]), 'amount');
      for (const run of [report.before, report.after]) {
        for (const r of [...run.trace, ...run.firstShortages]) r.csvCell = address(r.cell);
      }
      for (const d of report.differences) d.csvCell = address(d.before.cell);
      return {
        assets: {
          ...assets,
          'audit.json': json(report),
          'ledger.csv': input.ledgerCsv,
          'combat.csv': input.combatCsv,
          'candidate.csv': table.render(),
          'worksheet.json': json(input),
          'undo.json': json({ ...input, ledgerCsv: table.render(), patches: reverse }),
        },
      };
    },
  ).operations,
);
