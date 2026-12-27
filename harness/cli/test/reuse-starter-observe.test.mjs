import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { collectReuseFeedback } from '../../../gamehub/reuse-feedback.mjs';
import { initGame } from '../lib/init.mjs';
import { observeReuse, reuseFeedback } from '../lib/reuse-observe.mjs';
import { installReuse, loadReuseCatalog, recordReuseRecommendations, searchReuse } from '../lib/reuse.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const put = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
};

async function consumer(t, { invoke = true, modified = false, spoof = false, observerComponent = false, bundled = false } = {}) {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'ga-whole-reuse-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const source = path.join(temporary, 'original');
  const directory = path.join(temporary, 'consumer');
  put(source, 'ga.json', { id: 'whole-probe', title: 'Original input probe', version: '1.0.0', genre: 'input probe', entry: 'game/index.html',
    license: { code: 'MIT', file: 'LICENSE' }, author: 'Whole source test fixture',
    viewport: { width: 640, height: 360 }, claims: { agents: false, knowledge: false, audio: false } });
  cpSync(path.join(repo, 'LICENSE'), path.join(source, 'LICENSE'));
  put(source, 'game/index.html', `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
    <title>Whole source input probe</title><style>body{font:24px system-ui;background:#f4ecd9;color:#392f25;padding:28px}
    button{font:inherit;padding:18px}#amount{background:#d6b787;padding:24px}</style>
    <h1>Whole source input probe</h1><p id="amount">6 / 0 / 0</p><button id="advance">Advance</button>
    <script type="module" src="./main.js"></script>`);
  put(source, 'game/retained.js', `export function initial(){return [6,0,0];}
    export function advance(count){return count+1;}
    export function snapshot(state){return {amount:[...state.amount],count:state.count};}
  `);
  put(source, 'game/main.js', `import {initial,snapshot} from './retained.js';
    const state={amount:initial(),count:0};window.__GA__={version:1,state:()=>snapshot(state)};`);
  const catalog = await loadReuseCatalog();
  if (bundled) await installReuse(source, ['garden-transfer'], catalog);
  initGame(repo, directory, { from: source, id: 'derivative-probe', title: 'Derivative input probe' }, () => {});
  await installReuse(directory, ['garden-transfer'], catalog);
  const derived = read(path.join(directory, 'ga.json')).derivedFrom;
  const query = 'input probe garden transfer';
  const available = { ...catalog, index: { ...catalog.index, starters: [
    { id: derived.id, source: derived, author: derived.author, description: 'input probe' },
  ] } };
  recordReuseRecommendations(directory, available, query, searchReuse(available, query));
  put(directory, 'game/main.js', `import {initial,advance,snapshot} from './retained.js';
    import {create} from './reuse/garden-transfer/index.mjs';
    const state={amount:initial(),count:0};
    document.querySelector('#advance').onclick=event=>{
      if(!event.isTrusted)throw Error('physical input required');
      ${invoke ? 'state.count=advance(state.count);state.amount=create({}).step([6,4,2],state.amount,[2,2,2],0,1).amount;' : 'state.count++;'}
      ${spoof ? "(0,eval)('function forged(){return 7;} forged();\\n//# sourceURL='+new URL('./retained.js',location.href).href);" : ''}
      document.querySelector('#amount').textContent=state.amount.join(' / ');
    };
    // Only the observer reads this retained getter. It must not earn input credit.
    window.__GA__={version:1,state:()=>{${observerComponent ? 'create({}).step([6,4,2],state.amount,[2,2,2],0,1);' : ''}return snapshot(state);}};
  `);
  if (modified) writeFileSync(path.join(directory, 'game/retained.js'),
    readFileSync(path.join(directory, 'game/retained.js'), 'utf8') + '\n// Edited file: do not credit its unchanged-looking functions.\n');
  const scenario = path.join(temporary, 'scenario.json');
  put(temporary, 'scenario.json', { version: 1, cases: [{ id: 'physical-advance',
    events: [{ kind: 'click', target: '#advance', when: { source: 'state', path: ['count'], equals: 0 } }],
    expect: { source: 'state', path: ['count'], equals: 1, changes: true } }] });
  return { temporary, source, directory, scenario };
}

test('one real input records unchanged whole-game and component calls separately, with both authors and no usefulness claim', { timeout: 60_000 }, async (t) => {
  const f = await consumer(t);
  const report = await observeReuse(f.directory, f.scenario, { starterSource: f.source });
  assert.equal(report.status, 'PASS');
  assert.equal(report.starterProof.id, 'whole-probe');
  assert.equal(JSON.stringify(report.starterProof).includes(f.temporary), false);
  const row = report.cases[0];
  assert.ok(row.starterInitialization.calls.some((call) => call.function === 'initial'));
  assert.ok(row.starterInputExecution.calls.some((call) => call.function === 'advance' && call.count > 0));
  assert.equal(row.starterInputExecution.calls.some((call) => call.function === 'initial' || call.function === 'snapshot'), false);
  assert.deepEqual([row.before, row.after], [0, 1]);
  const current = reuseFeedback(f.directory);
  assert.equal(current.starter.executedDuringInput, true);
  assert.equal(current.starter.effectiveContribution, 'unverified');
  assert.equal(current.modules[0].executedDuringInput, true);
  const feedback = collectReuseFeedback([{ packageDir: f.directory }]);
  const starter = feedback.uses.find((use) => use.kind === 'starter');
  const component = feedback.uses.find((use) => use.kind === 'component');
  for (const use of [starter, component]) {
    assert.equal(use.recommended, true);
    assert.equal(use.selected, true);
    assert.equal(use.executedDuringInput, true);
    assert.equal(use.observationResult, 'PASS');
    assert.equal(use.effectiveContribution, 'unverified');
  }
  assert.equal(starter.samePlayableFiles, false);
  assert.equal(starter.componentOnlyNoInput, false);
  assert.equal(starter.author, 'Whole source test fixture');
  assert.equal(component.game, 'garden');
  assert.notEqual(starter.author, component.author);
  assert.equal(starter.revision, report.starterProof.buildDigest);
  // The recorded proof is self-contained; feedback does not depend on a checkout path.
  rmSync(f.source, { recursive: true });
  assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, true);

  const originalImage = readFileSync(path.join(f.directory, row.screenshots[0].path));
  unlinkSync(path.join(f.directory, row.screenshots[0].path));
  assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, false);
  writeFileSync(path.join(f.directory, row.screenshots[0].path), originalImage);
  assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, true);
  const manifest = read(path.join(f.directory, 'ga.json'));
  put(f.directory, 'ga.json', { ...manifest, viewport: { width: 641, height: 360 } });
  assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, false);
  put(f.directory, 'ga.json', manifest);
  assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, true);
  writeFileSync(path.join(f.directory, 'game/main.js'), readFileSync(path.join(f.directory, 'game/main.js'), 'utf8') + '\n// new build\n');
  const stale = reuseFeedback(f.directory);
  assert.equal(stale.starter.executedDuringInput, false);
  assert.deepEqual(stale.starter.calls, []);
  assert.equal(stale.modules[0].executedDuringInput, false);
});

test('import/initialization and observer-only state polling do not count as whole-game or component input execution', { timeout: 60_000 }, async (t) => {
  const f = await consumer(t, { invoke: false, observerComponent: true });
  const observed = await observeReuse(f.directory, f.scenario, { starterSource: f.source });
  assert.equal(observed.status, 'PASS');
  assert.ok(observed.cases[0].starterInitialization.calls.some((call) => call.function === 'initial'));
  assert.deepEqual(observed.cases[0].starterInputExecution.calls, []);
  const feedback = reuseFeedback(f.directory);
  assert.equal(feedback.starter.executedDuringInput, false);
  assert.equal(feedback.modules[0].executedDuringInput, false);
});

test('edited source files and spoofed script URLs receive no whole-game call credit', { timeout: 90_000 }, async (t) => {
  for (const options of [{ modified: true }, { invoke: false, spoof: true }]) await t.test(JSON.stringify(options), async (t) => {
    const f = await consumer(t, options);
    const observed = await observeReuse(f.directory, f.scenario, { starterSource: f.source });
    assert.equal(observed.status, 'PASS');
    assert.deepEqual(observed.cases[0].starterInputExecution.calls, []);
    assert.ok(observed.cases[0].starterInputExecution.scripts.some((script) => script.retained === false));
    assert.equal(reuseFeedback(f.directory).starter.executedDuringInput, false);
  });
});

test('wrong original identities are rejected, while an omitted original stays explicitly unverified', { timeout: 60_000 }, async (t) => {
  const f = await consumer(t);
  const original = read(path.join(f.source, 'ga.json'));
  for (const change of [{ id: 'wrong-id' }, { version: '2.0.0' }]) {
    put(f.source, 'ga.json', { ...original, ...change });
    await assert.rejects(observeReuse(f.directory, f.scenario, { starterSource: f.source }), /does not match derivedFrom/);
    assert.equal(existsSync(path.join(f.directory, 'qa/reuse/observation.json')), false);
  }
  put(f.source, 'ga.json', original);
  put(f.source, 'game/retained.js', 'export function initial(){return []; }');
  await assert.rejects(observeReuse(f.directory, f.scenario, { starterSource: f.source }), /does not match derivedFrom/);
  const observed = await observeReuse(f.directory, f.scenario);
  assert.equal(observed.status, 'PASS');
  assert.equal(observed.starterProof, null);
  const feedback = reuseFeedback(f.directory);
  assert.equal(feedback.starter.evidenceStatus, 'source-bytes-unverified');
  assert.equal(feedback.starter.executedDuringInput, false);
  assert.equal(feedback.modules[0].executedDuringInput, true);
});

test('copying a derivative preserves live calls without a fresh component choice', { timeout: 60000 }, async t => {
  const f = await consumer(t);
  const next = path.join(f.temporary, 'second-copy');
  initGame(repo, next, { from: f.directory, id: 'second-copy', title: 'Second copy' }, () => {});
  const catalog = await loadReuseCatalog();
  const inherited = () => reuseFeedback(next).modules.find(row => row.id === 'garden-transfer');
  assert.equal(inherited().selected, false);
  assert.equal(inherited().inherited, true);
  const third = path.join(f.temporary, 'third-copy');
  initGame(repo, third, { from: next, id: 'derivative-probe', title: 'Third copy' }, () => {});
  assert.equal(reuseFeedback(third).modules[0].selected, false);
  await installReuse(next, ['traffic-queues'], catalog);
  assert.equal(inherited().selected, false);
  assert.equal(reuseFeedback(next).modules.find(row => row.id === 'traffic-queues').selected, true);
  const result = await observeReuse(next, f.scenario, { starterSource: f.directory });
  assert.equal(result.status, 'PASS');
  const feedback = collectReuseFeedback([{ packageDir: next }]);
  const starter = feedback.uses.find(use => use.kind === 'starter');
  assert.equal(starter.samePlayableFiles, false);
  assert.equal(starter.executedDuringInput, true);
  assert.equal(starter.componentOnlyNoInput, true);
  const source = read(path.join(next, 'ga.json')).derivedFrom;
  const index = { starters: [{ id: source.id, source, description: 'probe' }], modules: [], feedback };
  const [match] = searchReuse({ index }, 'probe', { includeApi: false });
  assert.equal(match.runtimeFeedback.distinctBuilds, 0);
  assert.equal(match.evidenceTieBreak, 0);
  const row = feedback.uses.find(row => row.id === 'garden-transfer');
  assert.equal(row.executedDuringInput, true);
  assert.equal(row.selected, false);
  assert.equal(row.inherited, true);
  assert.equal(row.effectiveContribution, 'unverified');
  const ranked = searchReuse({ index: { ...catalog.index, feedback: { uses: [row] } } }, 'garden transfer');
  assert.equal(ranked.find(r => r.id === row.id).evidenceTieBreak, 0);
  await installReuse(next, ['garden-transfer'], catalog);
  assert.equal(inherited().selected, true);
  assert.equal(inherited().inherited, false);
});

test('a copied component alone cannot earn whole-game execution or ranking credit', async (t) => {
  const f = await consumer(t, { bundled: true, modified: true });
  const report = await observeReuse(f.directory, f.scenario, { starterSource: f.source });
  assert.equal(report.status, 'PASS');
  const feedback = reuseFeedback(f.directory);
  assert.equal(feedback.modules[0].executedDuringInput, true);
  assert.equal(feedback.starter.executedDuringInput, false);
  assert.deepEqual(report.cases[0].starterInputExecution.calls, []);
  const catalog = { index: { modules: [], starters: [{ id: feedback.starter.id, source: feedback.starter,
    description: 'input probe' }], feedback: { uses: [{ ...feedback.starter, kind: 'starter',
    revision: feedback.starter.buildDigest, executedDuringInput: true, calls: feedback.modules[0].calls,
    observationResult: 'PASS', observation: feedback.observation,
    derivative: { id: feedback.game, buildDigest: feedback.buildDigest } }] } } };
  assert.equal(searchReuse(catalog, 'input probe')[0].runtimeFeedback.distinctBuilds, 0);
  catalog.index.feedback.uses[0].calls = [...feedback.modules[0].calls, { file: 'game/retained.js', count: 1 }];
  assert.equal(searchReuse(catalog, 'input probe')[0].runtimeFeedback.distinctBuilds, 1);
});

test('a renamed exact import keeps real input calls without influencing starter ranking', async (t) => {
  const f = await consumer(t);
  const copy = path.join(f.temporary, 'renamed');
  initGame(repo, copy, { from: f.directory, id: 'renamed', title: 'Renamed' }, () => {});
  const report = await observeReuse(copy, f.scenario, { starterSource: f.directory });
  assert.equal(report.status, 'PASS');
  const feedback = collectReuseFeedback([{ packageDir: copy }]);
  const starter = feedback.uses.find(use => use.kind === 'starter');
  assert.equal(starter.samePlayableFiles, true);
  assert.equal(starter.executedDuringInput, true);
  const source = read(path.join(copy, 'ga.json')).derivedFrom;
  const index = { starters: [{ id: source.id, source, description: 'probe' }], modules: [], feedback };
  const [result] = searchReuse({ index }, 'probe', { includeApi: false });
  assert.equal(result.runtimeFeedback.distinctBuilds, 0);
  assert.equal(result.evidenceTieBreak, 0);
});
