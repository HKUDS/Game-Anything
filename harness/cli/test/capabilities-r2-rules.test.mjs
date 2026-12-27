import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { describeMechanics, extractMechanic, inspectComposition, previewCapability } from '../lib/capabilities/index.mjs';
import { sourceLocation } from '../lib/capabilities/source-map.mjs';
import { port } from '../lib/capabilities/ports.mjs';
import { variant } from '../lib/capabilities/variants.mjs';
import { moduleTree, sha256 } from '../lib/reuse-files.mjs';
import { localCandidates, readMechanicDetails } from '../../../gamehub/capabilities/index.mjs';
import { choices } from '../../../gamehub/capabilities/examples.mjs';
import { playComposition } from '../../../gamehub/capabilities/compositions.mjs';
import { sample } from '../../contracts/r2/fixtures.mjs';

const code = `
let state = null;
const rate = 2;
const cost = n => n * rate;
function pay(n) {
  if (cost(n) > state.cash) return 'denied';
  state.cash -= cost(n);
  return 'paid';
}
function randomTime(){return Date.now() + Math.random()}
function paint(ctx){ctx.fillRect(0, 0, 1, 1)}
function broken(){return unavailableHost()}
function click(){pay(2); document.body.textContent=state.cash}
button.addEventListener("click", click);
`;

function fixture(t) {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'rules-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'source');
  mkdirSync(root);
  writeFileSync(path.join(root, 'index.mjs'), code);
  writeFileSync(path.join(root, 'LICENSE'), 'MIT License');
  const capability = { schemaVersion: 1, kind: 'mechanic', id: 'market', domain: 'simulation', title: 'market',
    capabilities: ['pay'], source: { game: 'market', entry: 'index.mjs', revision: moduleTree(root), author: null,
      editable: true, fileDigest: sha256(code) }, lineage: [], license: { code: 'MIT', file: 'LICENSE' } };
  const payload = { version: 1, capabilities: [capability] };
  const catalogRevision = 'sha256:' + sha256(JSON.stringify(payload));
  return { resource: { root, capability, catalogRevision }, dir, catalog: { ...payload, schemaVersion: 1, revision: catalogRevision } };
}

test('event, closure, unknown units, failure and one-parameter restoration', async t => {
  const { resource, dir } = fixture(t);
  const rules = await describeMechanics(resource);
  const rule = rules.find(r => r.symbol === 'pay');
  assert.ok(rule.traces.some(trace => trace.event.includes('click')));
  assert.ok(rule.writes.some(p => p.name === 'state.cash' && p.unit === 'unknown'));
  assert.equal(rules.find(r => r.symbol === 'paint').classification, 'presentation');
  assert.equal(rules.find(r => r.symbol === 'broken').portable, false);
  assert.equal(rule.reviewed, false);
  assert.equal(rule.equivalence, 'unknown');
  const initial = { state: { cash: 4 } };
  const selection = { symbol: 'pay', outputDir: path.join(dir, 'out'), example: { initial, args: [2], expected: 'paid' } };
  const out = await extractMechanic(resource, selection);
  const file = path.join(out.root, out.entry);
  const bytes = readFileSync(file);
  assert.equal(sha256(bytes), out.mechanic.derivedDigest);
  assert.doesNotMatch(bytes.toString(), /document|button|paint/);
  const { invoke } = await import(file);
  const run = x => invoke(x.initial, x.args);
  const expected = ({ args: [n] }) => ({ args: [n], value: n > 2 ? 'denied' : 'paid',
    after: { state: { cash: n > 2 ? 4 : 4 - 2 * n } } });
  assert.equal((await choices(expected, run, initial, [[1], [2], [3]])).equivalence, 'passed');
  assert.equal((await choices(expected, () => null, initial, [[2]])).equivalence, 'failed');
  const delta = await variant(run, selection.example, ['args',0], 3);
  assert.ok(delta.restored && delta.differences.some(d => d.path === '/after/state/cash'));
  assert.throws(() => invoke(), /Missing host/);
  assert.equal(initial.state.cash, 4);
  await assert.rejects(extractMechanic(resource, selection), { code: 'CONFLICT' });
  const random = await extractMechanic(resource, { symbol: 'randomTime', outputDir: path.join(dir, 'rng') });
  const rng = await import(path.join(random.root, random.entry));
  assert.deepEqual(rng.invoke({ now: 3, seed: 1 }), rng.invoke({ now: 3, seed: 1 }));
});

test('reject stale maps, catalogue substitution, unsafe destinations and absent licences', async t => {
  const { resource, catalog, dir } = fixture(t);
  const { root } = resource;
  const rules = await describeMechanics(resource);
  const { identity } = rules[0];
  assert.equal((await readMechanicDetails(catalog, identity)).mechanics.length, 0);
  assert.deepEqual((await readMechanicDetails(catalog, identity, root)).mechanics, rules);
  await assert.rejects(readMechanicDetails(catalog, { ...identity, id: 'other' }, root), { code: 'INVALID_SOURCE' });
  assert.deepEqual(await localCandidates([resource, resource]), await localCandidates([resource]));
  const selection = { symbol: 'pay', outputDir: path.join(root, 'out') };
  await assert.rejects(extractMechanic(resource, selection), { code: 'UNSAFE_PATH' });
  symlinkSync(root, path.join(dir, 'alias'));
  await assert.rejects(extractMechanic(resource, { ...selection, outputDir: path.join(dir, 'alias/out') }), { code: 'UNSAFE_PATH' });
  await assert.rejects(extractMechanic({ root }, selection), { code: 'LICENSE_DENIED' });
  const local = await describeMechanics({ root });
  assert.ok(local.every(r => r.license === 'unknown' && r.localOnly && !r.reviewed));
  writeFileSync(path.join(root, 'index.mjs'), code + ' ');
  assert.throws(() => sourceLocation(root, rules[0]), { code: 'INVALID_SOURCE' });
  await assert.rejects(previewCapability(resource), { code: 'INVALID_SOURCE' });
  await assert.rejects(previewCapability({ root, mechanic: local[0] }), { code: 'INVALID_SOURCE' });
});

test('explicit offline replay and muted fallback', async t => {
  const { resource } = fixture(t);
  const result = await previewCapability(resource, { initial: { state: { cash: 4 } },
    actions: [{ symbol: 'pay', args: [2] }, { symbol: 'pay', args: [1] }] });
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.steps.map(s => s.value), ['paid','denied']);
  assert.equal(result.steps[1].before.state.cash, 0);
  assert.equal((await previewCapability(resource, { actions: [{ host: 'audio', symbol: 'x' }] })).steps.length, 0);
});

test('direction, unit conversion, lifecycle, ambiguity and manual restoration', async () => {
  const [a,b] = sample('composition').nodes;
  const producer = { identity: a, reads: [], writes: [port('litres','L','turn')] };
  const input = port('litres','L','turn');
  const consumer = { identity: b, reads: [input], writes: [] };
  const inspect = () => inspectComposition([producer, consumer]);
  assert.equal((await inspect()).edges[0].conversion, 'identity');
  input.reset = 'level';
  assert.equal((await inspect()).compatible, false);
  input.reset = 'run';
  input.unit = 'vehicles';
  assert.match((await inspect()).diagnostics.join(), /conversion/);
  Object.assign(input, { fromUnit: 'L', scale: 4 });
  assert.equal((await inspect()).status, 'planned');
  assert.equal((await inspectComposition([producer, producer, consumer])).compatible, false);
  assert.equal((await inspectComposition([producer])).compatible, false);
  const result = await playComposition({ producer, consumer, initial: 4, routes: [[4],[2,2]],
    transfer: (s,n) => s-n, demand: (s,n) => s-n,
    goal: s => s === 0, settle: (q,n) => Math.max(0,q+n-10), limit: 5 });
  assert.equal(result.runs[0].coupled.outcome,'blocked');
  assert.equal(result.runs[1].coupled.outcome,'won');
  assert.deepEqual(result.runs[0].control,result.runs[0].restored);
});
