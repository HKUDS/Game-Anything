import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { initGame } from '../harness/cli/lib/init.mjs';
import { installReuse, loadReuseCatalog, recordReuseRecommendations, searchReuse } from '../harness/cli/lib/reuse.mjs';
import { observeReuse } from '../harness/cli/lib/reuse-observe.mjs';
import { catalogFeedback, collectReuseFeedback, feedbackHTML, writeReuseFeedback } from './reuse-feedback.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

async function probe(root, invoke, catalog) {
  const directory = path.join(root, invoke ? 'active-probe' : 'import-only-probe');
  initGame(repo, directory, { from: path.join(repo, 'games/objection'), id: 'feedback-probe',
    title: 'Consumer <probe> & "title"' }, () => {});
  const original = read(path.join(directory, 'ga.json'));
  rmSync(path.join(directory, 'game'), { recursive: true });
  mkdirSync(path.join(directory, 'game'));
  writeFileSync(path.join(directory, 'ga.json'), JSON.stringify({
    id: original.id, title: original.title, version: '0.1.0', genre: 'consumer input probe',
    entry: 'game/index.html', viewport: { width: 640, height: 360 },
    license: original.license, derivedFrom: original.derivedFrom,
    claims: { knowledge: false, agents: false, audio: false },
  }));
  const shown = searchReuse(catalog, '转移 排队')
    .filter((row) => ['garden-transfer', 'traffic-queues'].includes(row.id));
  assert.equal(shown.length, 2);
  recordReuseRecommendations(directory, catalog, '转移 排队', shown);
  await installReuse(directory, ['garden-transfer'], catalog);
  writeFileSync(path.join(directory, 'game/index.html'), `<!doctype html><html><head>
    <link rel="icon" href="data:,"><title>Input probe</title></head><body>
    <h1>Actual component consumer probe</h1><button id="advance">Advance</button><p id="amount">6 / 0 / 0</p>
    <script type="module" src="./main.js"></script></body></html>`);
  writeFileSync(path.join(directory, 'game/main.js'), `
    import { create } from './reuse/garden-transfer/index.mjs';
    let amount=[6,0,0], clicks=0;
    document.querySelector('#advance').onclick=()=>{
      clicks++;
      ${invoke ? 'amount=create({}).step([6,4,2],amount,[2,2,2],0,1).amount;' : ''}
      document.querySelector('#amount').textContent=amount.join(' / ')+' (click '+clicks+')';
    };
    window.__GA__={version:1,state:()=>({amount:[...amount],clicks})};
  `);
  const scenario = path.join(root, invoke ? 'active-scenario.json' : 'import-scenario.json');
  writeFileSync(scenario, JSON.stringify({ version: 1, cases: [{ id: 'actual-input',
    events: [{ kind: 'click', target: '#advance' }], expect: { source: 'state',
      path: [invoke ? 'amount' : 'clicks'], equals: invoke ? [2, 4, 0] : 1, changes: true } }] }));
  const observed = await observeReuse(directory, scenario);
  assert.equal(observed.status, 'PASS');
  return directory;
}

test('real local observations keep recommendation, selection, input execution and author feedback distinct', { timeout: 90000 }, async (t) => {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'ga-feedback-browser-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const catalog = await loadReuseCatalog();
  const active = await probe(temporary, true, catalog);
  const imported = await probe(temporary, false, catalog);
  const activeData = collectReuseFeedback([{ packageDir: active }], { scope: 'local-input-probes' });
  const importedData = collectReuseFeedback([{ packageDir: imported }], { scope: 'local-input-probes' });
  assert.deepEqual(activeData.skipped, []);
  assert.deepEqual(importedData.skipped, []);

  await t.test('both real sources and the declared component author survive without claiming usefulness', () => {
    const actual = activeData.uses.find((use) => use.kind === 'component' && use.id === 'garden-transfer');
    const offered = activeData.uses.find((use) => use.kind === 'component' && use.id === 'traffic-queues');
    const starter = activeData.uses.find((use) => use.kind === 'starter');
    const original = catalog.index.modules.find(({ id }) => id === 'garden-transfer');
    assert.equal(actual.game, 'garden');
    assert.equal(actual.author, original.author);
    assert.deepEqual(actual.sources, original.sources);
    assert.equal(actual.recommended, true);
    assert.equal(actual.selected, true);
    assert.equal(actual.executedDuringInput, true);
    assert.equal(actual.observationResult, 'PASS');
    assert.equal(actual.effectiveContribution, 'unverified');
    assert.equal(offered.recommended, true);
    assert.equal(offered.selected, false);
    assert.equal(offered.executedDuringInput, false);
    assert.equal(starter.id, 'objection');
    assert.equal(starter.selected, true);
    assert.equal(starter.executedDuringInput, false);
    assert.ok(starter.credits.length > 0);
    assert.deepEqual(starter.contributors, read(path.join(active, 'ga.json')).derivedFrom.contributors);
    assert.ok(activeData.uses.every((use) => use.effectiveContribution === 'unverified'));
    const onlyImported = importedData.uses.find((use) => use.id === 'garden-transfer');
    assert.equal(onlyImported.selected, true);
    assert.equal(onlyImported.observationResult, 'PASS');
    assert.equal(onlyImported.executedDuringInput, false);
  });

  await t.test('detached playback cannot establish a negative recommendation or erase a matching receipt', () => {
    const evidenceDir = path.join(temporary, 'playback-only');
    cpSync(path.join(active, 'qa'), path.join(evidenceDir, 'qa'), { recursive: true });
    rmSync(path.join(evidenceDir, 'qa/reuse/recommendation.json'));
    const detached = { packageDir: active, evidenceDir };
    const original = { packageDir: active };
    const component = inputs => collectReuseFeedback(inputs).uses.filter(row => row.id === 'garden-transfer');
    assert.deepEqual(component([detached]).map(row => row.recommended), [null]);
    for (const inputs of [[detached, original], [original, detached]]) {
      assert.deepEqual(component(inputs).map(row => [row.recommended, row.executedDuringInput]), [[true, true]]);
    }
  });

  await t.test('inconsistent detached calls cannot give a component a vote or hide just its failed route', () => {
    const evidenceDir = path.join(temporary, 'changed-trace');
    cpSync(path.join(active, 'qa'), path.join(evidenceDir, 'qa'), { recursive: true });
    const file = path.join(evidenceDir, 'qa/reuse/observation.json');
    const original = read(file);
    const route = original.cases[0];
    const call = route.inputExecution[0].calls[0];
    const length = readFileSync(path.join(active, call.file), 'utf8').length;
    const inspect = () => {
      const feedback = collectReuseFeedback([{ packageDir: active, evidenceDir }]);
      assert.deepEqual(feedback.skipped, []);
      return searchReuse({ index: { ...catalog.index, feedback } }, '转移')
        .find(row => row.id === 'garden-transfer');
    };
    assert.equal(inspect().evidenceTieBreak, 1);
    for (const change of [{ sha256: '0'.repeat(64) }, { scriptSha256: '0'.repeat(64) },
      { file: 'game/main.js' }, { start: -1 }, { start: 0, end: length }, { end: length + 1 }, { count: 0 }]) {
      const copy = structuredClone(original);
      const failed = structuredClone(route);
      failed.id = 'failed';
      failed.status = copy.status = 'FAIL';
      Object.assign(failed.inputExecution[0].calls[0], change);
      copy.cases.push(failed);
      writeFileSync(file, JSON.stringify(copy));
      const row = inspect();
      assert.equal(row.evidenceTieBreak, 0);
      const [use] = row.observedUses;
      assert.equal(use.evidenceStatus, 'invalid-component-calls');
      assert.equal(use.executedDuringInput, false);
      assert.deepEqual(use.calls, []);
      assert.match(feedbackHTML({ uses: [use] }), /调用记录与组件不符/);
    }
  });

  await t.test('one build retains both outcomes regardless of input order and receives only one mixed vote', async () => {
    const file = path.join(temporary, 'active-scenario.json');
    const scenario = read(file);
    scenario.cases[0].expect.equals = [0, 0, 6];
    const wrong = path.join(temporary, 'wrong-outcome.json');
    writeFileSync(wrong, JSON.stringify(scenario));
    const evidenceDir = path.join(temporary, 'failed');
    const failure = await observeReuse(active, wrong, { evidenceDir });
    assert.equal(failure.status, 'FAIL');
    const pass = { packageDir: active };
    const fail = { packageDir: active, evidenceDir };
    for (const inputs of [[pass, fail, pass], [fail, fail, pass]]) {
      const feedback = collectReuseFeedback(inputs);
      const uses = feedback.uses.filter(row => row.id === 'garden-transfer');
      assert.deepEqual(uses.map(row => row.observationResult).sort(), ['FAIL', 'PASS']);
      assert.ok(uses.every(row => row.executedDuringInput));
      const [entry] = searchReuse({ index: { ...catalog.index, feedback } }, '转移', { all: true })
        .filter(row => row.id === 'garden-transfer');
      assert.equal(entry.runtimeFeedback.distinctBuilds, 1);
      assert.equal(entry.runtimeFeedback.mixedBuilds, 1);
      assert.equal(entry.evidenceTieBreak, 0);
    }
  });

  await t.test('two paths to exactly the same derivative build count once', () => {
    const duplicate = path.join(temporary, 'duplicate-active-build');
    cpSync(active, duplicate, { recursive: true });
    const repeated = collectReuseFeedback([{ packageDir: active }, { packageDir: duplicate }, { packageDir: active }]);
    assert.deepEqual(repeated.skipped, []);
    assert.deepEqual(repeated.uses, activeData.uses);
    const distinct = collectReuseFeedback([{ packageDir: active }, { packageDir: duplicate }, { packageDir: imported }]);
    assert.equal(distinct.uses.length, activeData.uses.length + importedData.uses.length);
    assert.equal(new Set(distinct.uses.map(({ derivative }) => derivative.buildDigest)).size, 2);
  });

  await t.test('JSON preserves facts while HTML escapes derivative titles, authors and scope', () => {
    const out = path.join(temporary, 'feedback');
    const data = structuredClone(activeData);
    data.scope = 'local <input> & "probe"';
    data.uses[0].author = 'Test <author> & "name"';
    writeReuseFeedback(out, data);
    assert.deepEqual(read(path.join(out, 'feedback.json')), JSON.parse(JSON.stringify(data)));
    const html = readFileSync(path.join(out, 'authors.html'), 'utf8');
    assert.match(html, /Consumer &lt;probe&gt; &amp; &quot;title&quot;/);
    assert.match(html, /Test &lt;author&gt; &amp; &quot;name&quot;/);
    assert.match(html, /local &lt;input&gt; &amp; &quot;probe&quot;/);
    assert.ok(!html.includes('Consumer <probe>'));
    assert.ok(!html.includes('Test <author>'));
    assert.match(html, /运行记录来自供给端；有效贡献仍待独立对照/);
    assert.match(html, /待独立对照/);
  });

  await t.test('only a matching-revision PASS call breaks a keyword tie, and history cannot create relevance', () => {
    const pick = (feedback, query = '调配') => searchReuse({ ...catalog, index: { ...catalog.index, feedback } }, query);
    const ids = (rows) => rows.filter((row) => ['garden-measuring-glass', 'garden-transfer'].includes(row.id)).map(({ id }) => id);
    const plain = pick(undefined);
    assert.deepEqual(ids(plain), ['garden-measuring-glass', 'garden-transfer']);
    assert.equal(plain.find(({ id }) => id === 'garden-measuring-glass').score,
      plain.find(({ id }) => id === 'garden-transfer').score);
    const importRanked = pick(importedData);
    assert.deepEqual(ids(importRanked), ids(plain));
    assert.equal(importRanked.find(({ id }) => id === 'garden-transfer').evidenceTieBreak, 0);
    const activeRanked = pick(activeData);
    assert.deepEqual(ids(activeRanked), ['garden-transfer', 'garden-measuring-glass']);
    assert.equal(activeRanked.find(({ id }) => id === 'garden-transfer').evidenceTieBreak, 1);
    for (const mode of ['revision', 'failure']) {
      const mismatched = structuredClone(activeData);
      const use = mismatched.uses.find(({ id }) => id === 'garden-transfer');
      if (mode === 'revision') use.revision = '0'.repeat(64);
      else use.observationResult = 'FAIL';
      assert.deepEqual(ids(pick(mismatched)), ids(plain), mode);
    }
    assert.ok(!pick(activeData, '电流').some(({ id }) => id === 'garden-transfer'));
    assert.ok(pick(activeData, '电流').some(({ id }) => id === 'circuits-network'));
    assert.ok(!pick(activeData, 'zzzz-no-related-component').length);
  });
});

test('catalog totals preserve cases, file boundaries, revisions and legacy uncertainty', () => {
  const base = { caseId: 'west', file: 'game/play.js', sha256: 'a', scriptSha256: 'b', count: 1 };
  const separate = [{ caseId: 'east' }, { file: 'game/vendor/a.js' }, { file: 'game/reuse/b.js' },
    { sha256: 'c' }, { scriptSha256: 'd' }].map(delta => ({ ...base, ...delta }));
  const trace = [{ ...base, function: 'play' }, { ...base, function: 'tick', count: 4 }, ...separate];
  const legacy = { file: base.file, count: 2 };
  const untouched = [{}, { calls: [] }, ...[0, -1, 1.5, Number.MAX_SAFE_INTEGER].map(count =>
    ({ calls: [base, { ...base, count }] })), { calls: [base, { ...base, caseId: null }] }];
  const data = { uses: [{ calls: trace }, { calls: [legacy, legacy] }, ...untouched] };
  const before = structuredClone(data);
  const [row, old, ...rest] = catalogFeedback(data).uses;
  assert.deepEqual(data, before);
  assert.equal(row.callDetail, 'file-totals');
  assert.deepEqual(row.calls, [{ ...base, count: 5 }, ...separate]);
  assert.equal(old.calls[0].count, 4);
  assert.equal('caseId' in old.calls[0], false);
  assert.deepEqual(rest, untouched);
});

test('long traces fit the remote catalog without raising the CLI download limit', async () => {
  const calls = Array.from({ length: 12000 }, (_, start) => ({ file: 'game/play.js', caseId: 'east',
    sha256: 'a'.repeat(64), scriptSha256: 'b'.repeat(64), function: 'tick', start, count: 1 }));
  const load = feedback => loadReuseCatalog('https://hub.example.test/reuse/index.json', {
    fetch: async () => new Response(JSON.stringify({ version: 1, modules: [], feedback })),
  });
  const full = { uses: [{ calls }] };
  await assert.rejects(load(full), /exceeds 2 MiB/);
  const { index } = await load(catalogFeedback(full));
  assert.equal(index.feedback.uses[0].calls[0].count, calls.length);
});

test('author view distinguishes failed expectations, silent routes and unattributed legacy calls', () => {
  const cases = [{ id: 'open', status: 'PASS' }, { id: 'decision', status: 'PASS' },
    { id: '<old>', status: 'FAIL', incompletePlayerRoute: true, failure: 'expected <script> & "text"' }];
  const show = (calls, recommended) => feedbackHTML({ uses: [{ id: 'ruling', kind: 'component',
    derivative: { id: 'kitchen' }, observation: { cases }, observationResult: 'FAIL',
    executedDuringInput: true, selected: true, recommended, calls }] });
  const html = show([{ caseId: 'decision', count: 1 }, { caseId: '<old>', count: 1 }], false);
  assert.match(html, /查看 3 条路线/);
  assert.match(html, /open<\/strong> · PASS · 未见调用/);
  assert.match(html, /decision<\/strong> · PASS · 已调用/);
  assert.match(html, /&lt;old&gt;<\/strong> · FAIL · 已调用 · 路线未完成/);
  assert.ok(!html.includes('<script>'));
  assert.match(html, /expected &lt;script&gt; &amp; &quot;text&quot;/);
  assert.match(html, /data-label="推荐">否/);
  for (const call of [{ count: 1 }, { caseId: 'unknown', count: 1 }, { caseId: 'open', count: -1 }]) {
    const legacy = show([call], null);
    assert.equal(legacy.match(/调用归属未知/g).length, 3);
    assert.match(legacy, /data-label="推荐">未记录/);
  }
});
