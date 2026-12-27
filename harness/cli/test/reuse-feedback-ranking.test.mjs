import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { admittedReuseFeedback, collectReuseFeedback } from '../../../gamehub/reuse-feedback.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { initGame } from '../lib/init.mjs';
import { observeReuse } from '../lib/reuse-observe.mjs';
import { installReuse, loadReuseCatalog, recordReuseRecommendations, searchReuse } from '../lib/reuse.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
function put(root, file, value) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

async function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-ranking-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'source');
  put(source, 'ga.json', { id: 'a-whole-source', title: 'Ranking input probe source', version: '1.0.0',
    genre: 'input probe', entry: 'game/index.html', author: 'Ranking source test fixture',
    license: { code: 'MIT', file: 'LICENSE' }, viewport: { width: 640, height: 360 },
    claims: { agents: false, knowledge: false, audio: false } });
  cpSync(path.join(repo, 'LICENSE'), path.join(source, 'LICENSE'));
  put(source, 'game/index.html', `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
    <style>body{font:24px system-ui;background:#f4ecd9;color:#392f25;padding:28px}
    button{font:inherit;padding:18px}#amount{background:#d6b787;padding:24px}</style>
    <h1>Ranking input probe</h1><p id="amount">6 / 0 / 0</p>
    <button id="advance">Transfer</button><button id="other">Other control</button>
    <script type="module" src="./main.js"></script>`);
  put(source, 'game/retained.js', `export function initial(){return [6,0,0];}
    export function advance(count){return count+1;}
    export function snapshot(state){return {amount:[...state.amount],count:state.count,other:state.other};}`);
  put(source, 'game/main.js', `import {initial,snapshot} from './retained.js';
    const state={amount:initial(),count:0,other:0};window.__GA__={version:1,state:()=>snapshot(state)};`);
  const catalogRoot = path.join(root, 'catalog');
  cpSync(path.join(repo, 'harness/reuse'), catalogRoot, { recursive: true });
  const index = read(path.join(catalogRoot, 'index.json'));
  index.modules = index.modules.filter(row => ['garden-transfer', 'traffic-queues'].includes(row.id));
  index.starters = [];
  for (const id of ['a-whole-source', 'z-whole-source']) {
    const original = id === 'a-whole-source' ? source : path.join(root, 'alternative');
    if (original !== source) {
      cpSync(source, original, { recursive: true });
      put(original, 'ga.json', { ...read(path.join(original, 'ga.json')), id });
    }
    const manifest = read(path.join(original, 'ga.json'));
    const archive = path.join(catalogRoot, `${id}.zip`);
    execFileSync('zip', ['-qr', archive, '.'], { cwd: original });
    const bytes = readFileSync(archive);
    index.starters.push({ id, description: '转移 排队', source: { id, version: manifest.version,
      buildDigest: playableIdentity(original, manifest).digest, license: manifest.license, author: manifest.author },
    archive: { url: path.basename(archive), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } });
  }
  const indexFile = path.join(catalogRoot, 'index.json');
  put(catalogRoot, 'index.json', index);
  const catalog = await loadReuseCatalog(indexFile);
  const query = '转移 排队';
  const first = searchReuse(catalog, query);
  async function consumer(name, { invoke = true, broken = false, unrelated = false } = {}) {
    const directory = path.join(root, name);
    initGame(repo, directory, { from: source, id: 'ranking-probe', title: 'Ranking input probe' }, () => {});
    recordReuseRecommendations(directory, catalog, query, first);
    await installReuse(directory, ['garden-transfer'], catalog);
    put(directory, 'game/main.js', `import {initial,advance,snapshot} from './retained.js';
      import {create} from './reuse/garden-transfer/index.mjs';
      const state={amount:initial(),count:0,other:0};
      document.querySelector('#advance').onclick=event=>{
        if(!event.isTrusted)throw Error('physical input required');
        ${invoke ? `state.count=advance(state.count);state.amount=create({}).step([6,4,2],state.amount,[2,2,2],0,${broken ? 0 : 1}).amount;` : 'state.count++;'}
        document.querySelector('#amount').textContent=state.amount.join(' / ');
      };
      document.querySelector('#other').onclick=event=>{if(!event.isTrusted)throw Error('physical input required');state.other++;};
      window.__GA__={version:1,state:()=>snapshot(state)};`);
    const cases = [{ id: 'transfer', events: [{ kind: 'click', target: '#advance' }],
      expect: { source: 'state', path: ['amount'], equals: [2, 4, 0], changes: true } }];
    if (unrelated) cases.push({ id: 'unrelated-control', events: [{ kind: 'click', target: '#other' }],
      expect: { source: 'state', path: ['other'], equals: 2, changes: true } });
    const scenario = path.join(root, `${name}.json`);
    put(root, `${name}.json`, { version: 1, cases });
    const observed = await observeReuse(directory, scenario, { starterSource: source });
    assert.equal(observed.status, broken || !invoke || unrelated ? 'FAIL' : 'PASS');
    return { directory, observed };
  }
  return { root, catalog, query, first, consumer };
}

test('real failed input changes the second retrieval tie and its recorded explanation, with duplicates and mixed results neutralized', { timeout: 90_000 }, async (t) => {
  const { catalog, query, first, consumer } = await fixture(t);
  const ids = (rows, kind) => rows.filter(row => row.kind === kind).map(row => row.id);
  assert.deepEqual(ids(first, 'starter'), ['a-whole-source', 'z-whole-source']);
  assert.deepEqual(ids(first, 'component'), ['garden-transfer', 'traffic-queues']);
  assert.equal(first.find(row => row.id === 'garden-transfer').score, first.find(row => row.id === 'traffic-queues').score);
  const failed = await consumer('failed-transfer', { broken: true });
  assert.ok(failed.observed.cases[0].starterInputExecution.calls.some(call => call.function === 'advance' && call.count > 0));
  assert.ok(failed.observed.cases[0].inputExecution.find(row => row.id === 'garden-transfer').calls.some(call => call.function === 'step' && call.count > 0));
  const feedback = collectReuseFeedback([{ packageDir: failed.directory }, { packageDir: failed.directory }]);
  assert.deepEqual(feedback.skipped, []);
  const withFeedback = data => ({ ...catalog, index: { ...catalog.index, feedback: data } });
  const incomplete = structuredClone(feedback);
  for (const use of incomplete.uses) {
    for (const row of use.observation?.cases ?? []) row.incompletePlayerRoute = true;
  }
  const interrupted = searchReuse(withFeedback(incomplete), query).find(r => r.id === 'garden-transfer');
  assert.equal(interrupted.runtimeFeedback.status, 'inconclusive');
  assert.equal(interrupted.evidenceTieBreak, 0);
  const second = searchReuse(withFeedback(feedback), query);
  assert.deepEqual(ids(second, 'starter'), ['z-whole-source', 'a-whole-source']);
  assert.deepEqual(ids(second, 'component'), ['traffic-queues', 'garden-transfer']);
  for (const id of ['z-whole-source', 'traffic-queues']) {
    assert.equal(second.find(row => row.id === id).runtimeFeedback.distinctBuilds, 0);
    assert.equal(second.find(row => row.id === id).evidenceTieBreak, 0);
  }
  for (const id of ['a-whole-source', 'garden-transfer']) {
    const row = second.find(row => row.id === id);
    assert.equal(row.score, first.find(row => row.id === id).score);
    assert.equal(row.evidenceTieBreak, -1);
    assert.equal(row.runtimeFeedback.status, 'failing');
    assert.equal(row.runtimeFeedback.failingBuilds, 1);
    assert.equal(row.runtimeFeedback.passingBuilds, 0);
    assert.equal(row.runtimeFeedback.distinctBuilds, 1);
    assert.match(row.runtimeFeedback.reason, /without attributing the failure/);
  }
  const repeated = { ...feedback, uses: [...feedback.uses, ...feedback.uses, ...feedback.uses] };
  assert.deepEqual(searchReuse(withFeedback(repeated), query).map(row => row.runtimeFeedback), second.map(row => row.runtimeFeedback));
  recordReuseRecommendations(failed.directory, withFeedback(feedback), query, second);
  const recorded = read(path.join(failed.directory, 'qa/reuse/recommendation.json'));
  assert.deepEqual(recorded.candidates.map(row => row.id), second.map(row => row.id));
  assert.deepEqual(recorded.candidates.find(row => row.id === 'garden-transfer').runtimeFeedback,
    second.find(row => row.id === 'garden-transfer').runtimeFeedback);
  assert.ok(!searchReuse(withFeedback(feedback), 'zzzz-unrelated-topic').length);
  assert.ok(feedback.uses.every(use => use.effectiveContribution === 'unverified'));

  const passed = await consumer('passed-transfer');
  const mixed = collectReuseFeedback([{ packageDir: failed.directory }, { packageDir: passed.directory }]);
  const mixedRows = searchReuse(withFeedback(mixed), query);
  for (const id of ['a-whole-source', 'garden-transfer']) {
    const row = mixedRows.find(row => row.id === id);
    assert.equal(row.evidenceTieBreak, 0);
    assert.equal(row.runtimeFeedback.status, 'mixed');
    assert.equal(row.runtimeFeedback.passingBuilds, 1);
    assert.equal(row.runtimeFeedback.failingBuilds, 1);
    assert.equal(row.runtimeFeedback.distinctBuilds, 2);
  }
  const passOnly = searchReuse(withFeedback(collectReuseFeedback([{ packageDir: passed.directory }])), query);
  assert.equal(passOnly.find(row => row.id === 'garden-transfer').evidenceTieBreak, 1);
  // Synthetic aggregation guard: conflicting records for one build are one
  // sample, never two independent votes or a positive bonus.
  const conflict = structuredClone(mixed);
  const failedDigest = conflict.uses.find(use => use.observationResult === 'FAIL').derivative.buildDigest;
  for (const use of conflict.uses) use.derivative.buildDigest = failedDigest;
  const conflicted = searchReuse(withFeedback(conflict), query).find(row => row.id === 'garden-transfer');
  assert.equal(conflicted.evidenceTieBreak, 0);
  assert.equal(conflicted.runtimeFeedback.status, 'mixed');
  assert.equal(conflicted.runtimeFeedback.mixedBuilds, 1);
  assert.equal(conflicted.runtimeFeedback.distinctBuilds, 1);

  const imported = await consumer('imported-only', { invoke: false });
  const importedRows = searchReuse(withFeedback(collectReuseFeedback([{ packageDir: imported.directory }])), query);
  assert.deepEqual(ids(importedRows, 'component'), ids(first, 'component'));
  assert.equal(importedRows.find(row => row.id === 'garden-transfer').evidenceTieBreak, 0);
  assert.equal(importedRows.find(row => row.id === 'garden-transfer').runtimeFeedback.distinctBuilds, 0);
  assert.equal(importedRows.find(row => row.id === 'a-whole-source').runtimeFeedback.distinctBuilds, 0);
  const unrelated = await consumer('unrelated-failure', { unrelated: true });
  assert.deepEqual(unrelated.observed.cases.map(row => row.status), ['PASS', 'FAIL']);
  const attributed = collectReuseFeedback([{ packageDir: unrelated.directory }]);
  const rankTransfer = data => searchReuse(withFeedback(data), query).find(row => row.id === 'garden-transfer');
  const transfer = attributed.uses.find(use => use.id === 'garden-transfer');
  assert.deepEqual([...new Set(transfer.calls.map(c => c.caseId))], ['transfer']);
  assert.equal(rankTransfer(attributed).runtimeFeedback.status, 'passing');
  assert.equal(rankTransfer(attributed).evidenceTieBreak, 1);
  for (const corrupt of [
    use => use.calls.forEach(call => delete call.caseId),
    use => { use.calls[0].caseId = 'missing'; },
    use => { use.observation.cases[1].id = 'transfer'; },
    use => { use.observation.cases[0].incompletePlayerRoute = true; },
    use => { use.observation.result = 'PASS'; },
  ]) {
    const copy = structuredClone(attributed);
    corrupt(copy.uses.find(use => use.id === 'garden-transfer'));
    const row = rankTransfer(copy);
    assert.equal(row.runtimeFeedback.status, 'inconclusive');
    assert.equal(row.evidenceTieBreak, 0);
  }
  transfer.calls.push({ ...transfer.calls[0], caseId: 'unrelated-control' });
  assert.equal(rankTransfer(attributed).runtimeFeedback.status, 'mixed');
  assert.equal(rankTransfer(attributed).evidenceTieBreak, 0);
  const staleRevision = structuredClone(feedback);
  staleRevision.uses.forEach(use => { use.revision = 'sha256:' + '0'.repeat(64); });
  assert.deepEqual(ids(searchReuse(withFeedback(staleRevision), query), 'component'), ids(first, 'component'));
  assert.deepEqual(ids(searchReuse(withFeedback(staleRevision), query), 'starter'), ids(first, 'starter'));
  t.diagnostic(`Second retrieval changed starter ${ids(first, 'starter').join(' → ')} to ${ids(second, 'starter').join(' → ')} and component ${ids(first, 'component').join(' → ')} to ${ids(second, 'component').join(' → ')}. Runtime observation only; usefulness remains unverified.`);
});

test('post-admission observations take precedence without writing to release evidence', async t => {
  const { root, consumer, catalog, query } = await fixture(t);
  const { directory } = await consumer('detached-input', { broken: true });
  const manifest = read(path.join(directory, 'ga.json'));
  const games = [{ packageDir: directory, manifest }];
  const release = path.join(root, 'release'), later = path.join(root, 'later');
  const qa = path.join(directory, 'qa');
  cpSync(qa, path.join(later, manifest.id, 'qa'), { recursive: true });
  const original = 'frozen';
  const marker = path.join(manifest.id, 'qa/verification.json');
  put(release, marker, original);
  const old = { GA_RELEASE_EVIDENCE_ROOT: release };
  const before = admittedReuseFeedback(games, old);
  assert.ok(before.uses.some(row => row.selected));
  assert.ok(before.uses.every(row => !row.executedDuringInput));
  const after = admittedReuseFeedback(games, { ...old, GA_REUSE_EVIDENCE_ROOT: later });
  assert.equal(after.scope, 'hub-admitted-builds');
  assert.deepEqual(after.skipped, []);
  assert.ok(after.uses.some(row => row.executedDuringInput && row.observationResult === 'FAIL'));
  const runs = path.join(later, manifest.id, 'runs');
  cpSync(qa, path.join(runs, 'duplicate', 'qa'), { recursive: true });
  const readRuns = () => admittedReuseFeedback(games, { ...old, GA_REUSE_EVIDENCE_ROOT: later });
  assert.deepEqual(readRuns(), after);
  const scenario = path.join(root, 'count.json');
  put(root, 'count.json', { version: 1, cases: [{ id: 'counter', events: [{ kind: 'click', target: '#advance' }],
    expect: { source: 'state', path: ['count'], equals: 1, changes: true } }] });
  const evidenceDir = path.join(runs, 'counter');
  const replay = await observeReuse(directory, scenario, { evidenceDir });
  assert.equal(replay.status, 'PASS');
  const feedback = readRuns();
  assert.deepEqual(feedback.uses.filter(row => row.id === 'garden-transfer').map(row => row.observationResult), ['FAIL', 'PASS']);
  const row = searchReuse({ index: { ...catalog.index, feedback } }, query).find(row => row.id === 'garden-transfer');
  assert.equal(row.runtimeFeedback.distinctBuilds, 1);
  assert.equal(row.runtimeFeedback.status, 'mixed');
  assert.equal(row.evidenceTieBreak, 0);
  rmSync(path.join(later, manifest.id, 'qa'), { recursive: true });
  assert.equal(readRuns().uses.filter(row => row.id === 'garden-transfer').length, 2);
  cpSync(qa, path.join(runs, 'expired', 'qa'), { recursive: true });
  put(path.join(runs, 'expired'), 'qa/reuse/observation.json', { version: 1 });
  symlinkSync(path.join(runs, 'expired'), path.join(runs, 'link'), 'dir');
  assert.deepEqual(readRuns().skipped.map(item => item.run), ['expired']);
  cpSync(runs, path.join(release, manifest.id, 'runs'), { recursive: true });
  assert.deepEqual(admittedReuseFeedback(games, old), before);
  assert.equal(readFileSync(path.join(release, marker), 'utf8'), original);
});

test('only observed calls from a matching, exact starter build fill unused component slots', () => {
  const buildDigest = 'sha256:' + '1'.repeat(64);
  const starter = { id: 'expedition', labels: { mechanic: 'rescue 救援' }, source: { buildDigest } };
  const component = { id: 'rope', revision: '2'.repeat(64), description: 'winch' };
  const use = { ...component, kind: 'component', derivative: { id: starter.id, buildDigest },
    selected: true, executedDuringInput: true, calls: [{ count: 1 }], evidenceStatus: 'current-local-observation',
    observationResult: 'PASS', observation: { result: 'PASS', cases: [{ status: 'PASS' }] } };
  const search = (uses, query = '救援', options) => searchReuse({ index: { starters: [starter],
    modules: [component, { id: 'radio', description: 'beacon' }], feedback: { uses } } }, query, options);
  assert.equal(search([], 'rescue')[0].score, 1);
  const [match, related] = search([use]);
  assert.equal(match.score, 1);
  assert.deepEqual(related.viaStarter, use.derivative);
  assert.deepEqual(related.matched, []);
  const carried = { ...use, selected: false, inherited: true };
  const inherited = search([carried])[1];
  assert.deepEqual(inherited.viaStarter, { ...use.derivative, inherited: true });
  assert.equal(inherited.runtimeFeedback.distinctBuilds, 0);
  assert.equal(inherited.evidenceTieBreak, 0);
  assert.equal(search([{ ...carried, executedDuringInput: false }]).length, 1);
  assert.equal(search([{ ...carried, revision: '3'.repeat(64) }]).length, 1);
  assert.equal(search([{ ...carried, derivative: { ...use.derivative, buildDigest: 'sha256:' + '9'.repeat(64) } }]).length, 1);
  const failed = { ...carried, observationResult: 'FAIL', observation: { result: 'FAIL', cases: [{ status: 'FAIL' }] } };
  assert.equal(search([failed]).length, 1);
  assert.equal(search([failed, use]).length, 1);

  assert.equal(search([use], '救援 beacon', { limit: 1 })[1].id, 'radio');
  assert.equal(search([use], '救援 winch')[1].viaStarter, undefined);
  assert.deepEqual(search([use], 'unknown'), []);
  assert.equal(search([use], '救援', { all: true }).find(row => row.id === 'rope').score, 0);
  for (const change of [{ revision: '3'.repeat(64) }, { executedDuringInput: false }, { selected: false },
    { calls: [] }, { derivative: { ...use.derivative, buildDigest: 'sha256:' + '9'.repeat(64) } },
    { derivative: { ...use.derivative, id: 'another' } }, { observationResult: 'FAIL' }]) {
    assert.equal(search([{ ...use, ...change }]).length, 1);
  }
  assert.equal(search([use, { ...use, observationResult: 'FAIL' }]).length, 1);
});

test('chronological order directly matches sequencing without incidental clock matches', () => {
  const catalog = { index: { modules: [
    { id: 'clock', description: '放行时间' }, { id: 'sorter-sequence', description: '排列' },
  ] } };
  for (const query of ['按时间顺序整理证据', '按时间先后顺序', 'chronological order', '顺序 sequence 时序']) {
    const rows = searchReuse(catalog, query);
    assert.deepEqual(rows.map(row => [row.id, row.matched]), [['sorter-sequence', ['sequence']]]);
  }
  assert.deepEqual(searchReuse(catalog, '放行时间').map(row => row.id), ['clock']);
});

test('bundled dependencies retain call evidence without voting for a starter', () => {
  const revision = 'sha256:' + '1'.repeat(64);
  const starter = { id: 'canteen', source: { buildDigest: revision } };
  const rank = (calls, result = 'FAIL') => searchReuse({ index: { modules: [], starters: [starter],
    feedback: { uses: [{ kind: 'starter', id: starter.id, revision, selected: true, executedDuringInput: true,
      evidenceStatus: 'current-local-observation', derivative: { id: 'test', buildDigest: 'sha256:' + '2'.repeat(64) },
      observationResult: result, observation: { result, cases: [{ id: 'clean', status: 'PASS' }, { id: 'other', status: result }] },
      calls }] } } }, 'canteen')[0];
  const vendor = { file: 'game/vendor/three/three.core.js', count: 4, caseId: 'other' };
  const audio = { file: 'game/audio.js', count: 1, caseId: 'clean' };
  for (const result of ['PASS', 'FAIL']) {
    const row = rank([vendor], result);
    assert.equal(row.evidenceTieBreak, 0);
    assert.equal(row.runtimeFeedback.distinctBuilds, 0);
    assert.deepEqual(row.observedUses[0].calls, [vendor]);
  }
  assert.equal(rank([{ ...vendor, caseId: undefined }], 'PASS').evidenceTieBreak, 0);
  assert.equal(rank([vendor, audio]).evidenceTieBreak, 1);
  assert.equal(rank([{ ...audio, caseId: 'other' }, { ...vendor, caseId: 'clean' }]).evidenceTieBreak, -1);
  assert.equal(rank([{ ...audio, file: 'game/vendor-market.js' }]).evidenceTieBreak, 1);
});
