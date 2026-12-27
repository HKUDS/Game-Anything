import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installReuse, inspectReuse, loadReuseCatalog, recordReuseRecommendations, searchReuse, shownRecommendations, stageStarter } from '../lib/reuse.mjs';
import { moduleTree, unpackReuseArchive } from '../lib/reuse-files.mjs';
import { checkoutStarter, reuseFeedback } from '../lib/reuse-observe.mjs';
import { collectReuseFeedback, feedbackHTML } from '../../../gamehub/reuse-feedback.mjs';
import { initGame } from '../lib/init.mjs';
import { playableIdentity } from '../lib/blind.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const bundle = path.join(repo, 'harness/reuse');
function temp(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const put = (directory, file, value) => {
  mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
  writeFileSync(path.join(directory, file), typeof value === 'string' ? value : JSON.stringify(value));
};

test('skill invocation does not recommend unrelated start cues', () => {
  const catalog = { index: { modules: [{ id: 'bell', api: 'play("start")' }] } };
  assert.deepEqual(searchReuse(catalog, '用 ga-start 做一个航海游戏'), []);
  assert.equal(searchReuse(catalog, 'start cue')[0].id, 'bell');
  catalog.index.modules.push({ id: 'town', description: '街道', api: '安全范围 x=0..2' });
  assert.deepEqual(searchReuse(catalog, '食品安全', { includeApi: false }), []);
  assert.equal(searchReuse(catalog, '安全范围')[0].id, 'town');
  assert.equal(searchReuse(catalog, '街道', { includeApi: false })[0].id, 'town');
});

test('English mechanism searches find simulation descriptions without API text', async () => {
  const catalog = await loadReuseCatalog(path.join(bundle, 'index.json'));
  const queries = {
    truss: 'bridge-truss', overload: 'circuits-network', predator: 'ecology-balance',
    quota: 'garden-transfer', updraft: 'glider-uplift', melody: 'harmony-songbook',
    chord: 'harmony-voicing', 'supply shock': 'monetary-cycle', gravity: 'orbit-kepler',
    beacon: 'relay-navigation', swap: 'sorter-sequence', congestion: 'traffic-queues',
    'air pressure': 'weather-front',
  };
  for (const [query, id] of Object.entries(queries)) {
    const hits = searchReuse(catalog, query, { includeApi: false });
    assert.ok(hits.some(row => row.id === id && row.componentKind === 'simulation'), query);
  }
  const unrelated = { index: { modules: [{ id: 'other', description: '价格上升，需求冲击，气压变化' }] } };
  for (const query of ['water pressure', 'updraft', 'supply shock']) {
    assert.deepEqual(searchReuse(unrelated, query), []);
  }
  for (const query of ['barometric pressure', 'demand shocks', '需求']) {
    assert.equal(searchReuse(unrelated, query)[0].id, 'other');
  }
});

test('installed library offers both kinds without forcing an irrelevant choice', async () => {
  const catalog = await loadReuseCatalog();
  assert.equal(catalog.index.modules.length, 71);
  assert.equal(searchReuse(catalog, 'zzzzq').length, 0);
  assert.ok(searchReuse(catalog, '资源转移').some((row) => row.id === 'garden-transfer'));
  catalog.index.starters = [{ id: 'transfer-world', description: '资源转移', labels: { mechanic: 'transfer' } }];
  const choices = searchReuse(catalog, '资源转移');
  assert.ok(choices.some((row) => row.kind === 'starter'));
  assert.ok(choices.some((row) => row.kind === 'component'));
});

test('Native create retrieves both kinds and adopts a licensed source without inventing Guided approvals', async (t) => {
  const root = temp(t);
  const catalogRoot = path.join(root, 'catalog');
  cpSync(bundle, catalogRoot, { recursive: true });
  const source = path.join(root, 'source');
  initGame(repo, source, { from: path.join(repo, 'games/objection'), id: 'source', title: 'Source' }, () => {});
  const manifest = JSON.parse(readFileSync(path.join(source, 'ga.json')));
  const archive = path.join(catalogRoot, 'source.zip');
  execFileSync('zip', ['-qr', archive, '.'], { cwd: source });
  const bytes = readFileSync(archive);
  const indexFile = path.join(catalogRoot, 'index.json');
  const index = JSON.parse(readFileSync(indexFile));
  index.starters = [{ id: 'source', description: '资源转移', source: { id: 'source', version: manifest.version,
    buildDigest: playableIdentity(source, manifest).digest, license: manifest.license, author: 'Source fixture author' },
  archive: { url: 'source.zip', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } }];
  writeFileSync(indexFile, JSON.stringify(index));
  const game = path.join(root, 'native-reuse');
  const cli = (...args) => execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: indexFile } });
  const request = '资源转移';
  const status = JSON.parse(cli('start', game, request, '--mode', 'native', '--discover', '--json'));
  assert.equal(status.current, 'create');
  assert.ok(status.reuse.candidates.some(row => row.kind === 'starter'));
  assert.ok(status.reuse.candidates.some(row => row.kind === 'component'));
  const expanded = JSON.parse(cli('next', game, '--discover', '--all', '--json')).reuse.candidates;
  const shortlist = JSON.parse(cli('next', game, '--discover', '--json')).reuse.candidates;
  assert.deepEqual(shortlist, status.reuse.candidates);
  assert.deepEqual(shortlist.map(row => row.id), expanded.map(row => row.id));
  for (const [i, row] of shortlist.entries()) {
    assert.equal('observedUses' in row, false);
    assert.ok(Array.isArray(expanded[i].observedUses));
    assert.deepEqual(row.runtimeFeedback, expanded[i].runtimeFeedback);
    if (row.kind === 'starter') assert.equal(row.source.buildDigest, expanded[i].source.buildDigest);
    else assert.equal(row.revision, expanded[i].revision);
  }
  assert.match(cli('next', game, '--discover'), /可复用的整款与组件/);
  const receipt = path.join(game, 'qa/reuse/recommendation.json');
  const initial = readFileSync(receipt, 'utf8');
  const list = JSON.parse(cli('reuse', game, '--list', '--json'));
  assert.ok(list.candidates.some(row => !row.score));
  assert.equal(readFileSync(receipt, 'utf8'), initial);
  writeFileSync(receipt, JSON.stringify({ version: 1, candidates: list.candidates }));
  assert.deepEqual(shownRecommendations(JSON.parse(readFileSync(receipt))), []);
  writeFileSync(receipt, initial);
  cli('reuse', game, '--query', 'weather-cues');
  cli('next', game, '--discover');
  const shown = shownRecommendations(JSON.parse(readFileSync(receipt)));
  assert.equal(shown.filter(r => r.id === 'weather-cues').length, 1);
  assert.ok(shown.some(r => r.id === 'source'));
  const adopt = ['init', game, '--adopt', '--from', 'source', '--catalog', indexFile, '--id', 'native-reuse', '--title', 'native-reuse'];
  const suggestion = cli('reuse', game, '--query', request);
  assert.ok(suggestion.includes(`init '${game}' --adopt --from source --catalog '${indexFile}' --id 'native-reuse' --title 'native-reuse'`));
  assert.throws(() => cli(...adopt), /freeze requirements/);
  const requirements = { version: 1, frozen: true, userWords: request,
    requirements: [{ id: 'R1', source: 'user', text: request, quote: request, check: { kind: 'play' } }] };
  writeFileSync(path.join(game, 'requirements.json'), JSON.stringify(requirements));
  const preselected = path.join(root, 'preselected');
  cpSync(game, preselected, { recursive: true });
  cli('reuse', preselected, '--use', 'garden-transfer');
  cli('init', preselected, ...adopt.slice(2));
  assert.doesNotMatch(cli('reuse', preselected, '--query', request), /--adopt/);
  const early = reuseFeedback(preselected);
  assert.equal(early.starter.id, 'source');
  assert.equal(early.modules[0].id, 'garden-transfer');
  assert.equal(early.modules[0].installed, true);
  assert.equal(early.modules[0].inherited, false);
  assert.equal(early.modules[0].selected, true);
  assert.deepEqual(early.recommended, shown);
  cli(...adopt);
  assert.deepEqual(reuseFeedback(game).recommended, shown);
  cli('reuse', game, '--use', 'garden-transfer');
  const provenance = inspectReuse(game);
  assert.equal(provenance.starter.id, 'source');
  assert.equal(provenance.modules[0].id, 'garden-transfer');
  assert.equal(provenance.modules[0].execution, 'unverified');
  assert.deepEqual(JSON.parse(readFileSync(path.join(game, 'requirements.json'))), requirements);
  for (const file of ['production/checkpoints.json', 'design/concept-scores.json', 'design/concept-pick.json']) {
    assert.equal(existsSync(path.join(game, file)), false);
  }
});

test('reuse observe CLI stages the exact catalog original and measures physical starter calls without awarding usefulness', { timeout: 90_000 }, (t) => {
  const root = temp(t);
  const source = path.join(root, 'original');
  const game = path.join(root, 'derived');
  const wrong = path.join(root, 'wrong-version');
  const manifest = { id: 'whole-cli-source', title: 'Original CLI input probe', version: '1.0.0', genre: 'input probe',
    entry: 'game/index.html', license: { code: 'MIT', file: 'LICENSE' }, author: 'CLI source test fixture',
    viewport: { width: 640, height: 360 }, claims: { agents: false, knowledge: false, audio: false } };
  put(source, 'ga.json', manifest);
  cpSync(path.join(repo, 'LICENSE'), path.join(source, 'LICENSE'));
  put(source, 'game/index.html', `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
    <style>body{font:24px system-ui;background:#f4ecd9;color:#392f25;padding:28px}
    button{font:inherit;padding:18px}#count{background:#d6b787;padding:24px}</style>
    <h1>Physical input probe</h1><p id="count">Count: 0</p><button id="advance">Advance</button>
    <script type="module" src="./main.js"></script>`);
  put(source, 'game/retained.js', `export function initial(){return 0;}
    export function advance(count){return count+1;}
    export function snapshot(state){return {count:state.count};}`);
  put(source, 'game/main.js', `import {initial,advance,snapshot} from './retained.js';
    const state={count:initial()};window.__GA__={version:1,state:()=>snapshot(state)};
    document.querySelector('#advance').onclick=event=>{
      if(!event.isTrusted)throw Error('Physical input required');
      state.count=advance(state.count);document.querySelector('#count').textContent='Count: '+state.count;
    };`);
  cpSync(source, wrong, { recursive: true });
  put(wrong, 'ga.json', { ...manifest, version: '2.0.0' });
  const archive = path.join(root, 'original.zip');
  execFileSync('zip', ['-qr', archive, '.'], { cwd: source });
  const bytes = readFileSync(archive);
  const indexFile = path.join(root, 'index.json');
  const index = { version: 1, modules: [], starters: [{ id: 'archived-input-probe', source: {
    id: manifest.id, version: manifest.version, buildDigest: playableIdentity(source, manifest).digest,
    license: manifest.license, author: manifest.author },
  archive: { url: 'original.zip', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } }] };
  put(root, 'index.json', index);
  const cli = (...args) => spawnSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), ...args], {
    encoding: 'utf8', timeout: 30_000,
    env: { ...process.env, GA_REUSE_CATALOG: indexFile, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' },
  });
  const initialized = cli('init', game, '--from', 'archived-input-probe', '--catalog', indexFile,
    '--id', 'derived-input-probe', '--title', 'Derived CLI input probe');
  assert.equal(initialized.status, 0, initialized.stdout + initialized.stderr);
  rmSync(source, { recursive: true }); // The CLI must recover the exact source from its pinned archive.
  const scenario = path.join(root, 'scenario.json');
  put(root, 'scenario.json', { version: 1, cases: [{ id: 'physical-advance', events: [{ kind: 'click', target: '#advance',
    when: { source: 'state', path: ['count'], equals: 0 } }],
  expect: { source: 'state', path: ['count'], equals: 1, changes: true } }] });
  const observationFile = path.join(game, 'qa/reuse/observation.json');
  const evidence = path.join(root, 'detached');
  const external = cli('reuse', game, '--observe', scenario, '--evidence-dir', evidence);
  assert.equal(external.status, 0, external.stderr);
  assert.ok(existsSync(path.join(evidence, 'qa/reuse/case-0-after.png')));
  assert.equal(existsSync(observationFile), false);
  const detached = cli('reuse', game, '--feedback', '--evidence-dir', evidence);
  assert.equal(detached.status, 0, detached.stderr);
  assert.equal(JSON.parse(detached.stdout).starter.executedDuringInput, true);
  const nested = cli('reuse', game, '--observe', scenario, '--evidence-dir', path.join(game, 'nested'));
  assert.match(nested.stderr, /separate directories/);
  const linked = path.join(root, 'linked-evidence');
  mkdirSync(linked);
  symlinkSync(game, path.join(linked, 'qa'), 'dir');
  assert.match(cli('reuse', game, '--observe', scenario, '--evidence-dir', linked).stderr, /real directory/);
  const misplaced = cli('reuse', game, '--status', '--starter-source', wrong);
  assert.notEqual(misplaced.status, 0);
  assert.match(misplaced.stderr + misplaced.stdout, /--starter-source requires --observe/);
  const rejected = cli('reuse', game, '--observe', scenario, '--starter-source', wrong);
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr + rejected.stdout, /does not match derivedFrom/);
  assert.equal(existsSync(observationFile), false);

  put(root, 'index.json', { ...index, starters: [{ ...index.starters[0],
    source: { ...index.starters[0].source, version: '2.0.0' } }] });
  const unmatched = cli('reuse', game, '--observe', scenario, '--catalog', indexFile);
  assert.equal(unmatched.status, 0, unmatched.stdout + unmatched.stderr);
  assert.match(unmatched.stderr, /no matching source revision/);
  assert.equal(JSON.parse(unmatched.stdout).starterProof, null);
  const unverified = cli('reuse', game, '--feedback');
  assert.equal(unverified.status, 0, unverified.stdout + unverified.stderr);
  assert.equal(JSON.parse(unverified.stdout).starter.executedDuringInput, false);

  put(root, 'index.json', index);
  const observed = cli('reuse', game, '--observe', scenario, '--catalog', indexFile);
  assert.equal(observed.status, 0, observed.stdout + observed.stderr);
  const report = JSON.parse(observed.stdout);
  assert.equal(report.status, 'PASS');
  assert.equal(report.starterProof.id, manifest.id);
  assert.equal(report.starterProof.gameVersion, manifest.version);
  assert.equal(report.starterProof.buildDigest, index.starters[0].source.buildDigest);
  assert.deepEqual([report.cases[0].before, report.cases[0].after], [0, 1]);
  assert.ok(report.cases[0].starterInputExecution.calls.some(call => call.function === 'advance' && call.count > 0));
  assert.equal(report.cases[0].starterInputExecution.calls.some(call => ['initial', 'snapshot'].includes(call.function)), false);
  const feedback = cli('reuse', game, '--feedback');
  assert.equal(feedback.status, 0, feedback.stdout + feedback.stderr);
  const starter = JSON.parse(feedback.stdout).starter;
  assert.equal(starter.author, manifest.author);
  assert.equal(starter.executedDuringInput, true);
  assert.ok(starter.calls.some(call => call.function === 'advance' && call.count > 0));
  assert.equal(starter.effectiveContribution, 'unverified');
  assert.equal(starter.evidenceStatus, 'current-local-observation');
  assert.deepEqual(JSON.parse(readFileSync(observationFile)), report);
});

test('a source game and a cross-work component keep both origins; a real component changes state', async (t) => {
  const root = temp(t);
  const game = path.join(root, 'food-inspector');
  initGame(repo, game, { from: path.join(repo, 'games/objection'), id: 'food-inspector', title: 'Food Inspector' }, () => {});
  const receipt = await installReuse(game, ['garden-transfer'], await loadReuseCatalog());
  assert.equal(receipt.starter.id, 'objection');
  assert.equal(receipt.modules[0].game, 'garden');
  assert.equal(receipt.modules[0].license, 'MIT');
  const source = path.join(game, receipt.modules[0].entry);
  const { create } = await import(pathToFileURL(source).href);
  const transfer = create({});
  const changed = transfer.step([6, 4, 2], [6, 0, 0], [2, 2, 2], 0, 1);
  assert.equal(changed.changed, true);
  assert.deepEqual(changed.amount, [2, 4, 0]);
  const unchanged = transfer.step([6, 4, 2], [6, 0, 0], [2, 2, 2]);
  assert.deepEqual(unchanged.amount, [6, 0, 0]);
  assert.equal(inspectReuse(game).modules[0].execution, 'unverified');
  assert.equal(inspectReuse(game).modules[0].contribution, 'unverified');
  const sourceRecordFile = path.join(game, 'game/reuse/sources.json');
  const changedAttribution = JSON.parse(readFileSync(sourceRecordFile, 'utf8'));
  changedAttribution.modules[0].author = 'Accidental edit';
  writeFileSync(sourceRecordFile, JSON.stringify(changedAttribution));
  await installReuse(game, ['garden-transfer'], await loadReuseCatalog());
  assert.equal(inspectReuse(game).modules[0].author, receipt.modules[0].author);
  rmSync(path.dirname(source), { recursive: true });
  assert.equal(inspectReuse(game).modules[0].installed, false);
  await installReuse(game, ['garden-transfer'], await loadReuseCatalog());
  assert.equal(inspectReuse(game).modules.length, 1);
  writeFileSync(source, readFileSync(source, 'utf8') + '\n// changed\n');
  await assert.rejects(installReuse(game, ['garden-transfer'], await loadReuseCatalog()), /modified component/);
  assert.equal(inspectReuse(game).modules[0].installed, false);
});

test('offline catalog installs pinned component ZIPs without masking a damaged local tree', async (t) => {
  const root = temp(t);
  const game = path.join(root, 'target');
  mkdirSync(game);
  writeFileSync(path.join(game, 'ga.json'), JSON.stringify({ id: 'target' }));
  // Use the legacy index explicitly. The default R1 catalog also pins
  // its archive map, so mutating it would fail before the ZIP is read.
  const catalog = await loadReuseCatalog(path.join(bundle,'index.json'));
  catalog.root = root;
  const id = 'garden-transfer';
  const source = path.join(bundle, 'rules', id);
  const archive = path.join(root, 'component.zip');
  execFileSync('zip', ['-qr', archive, '.'], { cwd: source });
  const bytes = readFileSync(archive);
  const pin = { url: 'component.zip', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  catalog.index.archives = { [id]: pin };
  writeFileSync(archive, Buffer.alloc(bytes.length));
  await assert.rejects(installReuse(game, [id], catalog), /checksum mismatch/);
  assert.equal(existsSync(path.join(game, 'game')), false);
  writeFileSync(archive, bytes);
  const local = path.join(root, 'rules', id);
  mkdirSync(local, { recursive: true });
  await assert.rejects(installReuse(game, [id], catalog), /ENOENT/);
  symlinkSync(path.join(source, 'index.mjs'), path.join(local, 'index.mjs'));
  await assert.rejects(installReuse(game, [id], catalog), /regular reusable path/);
  rmSync(local, { recursive: true });
  await installReuse(game, [id], catalog);
  assert.equal(inspectReuse(game).modules[0].installed, true);
});

test('changed or linked source modules cannot be copied into a game', async (t) => {
  const root = temp(t);
  const local = path.join(root, 'catalog');
  cpSync(bundle, local, { recursive: true });
  const catalog = await loadReuseCatalog(path.join(local, 'index.json'));
  const game = path.join(root, 'game');
  mkdirSync(path.join(game, 'game'), { recursive: true });
  writeFileSync(path.join(game, 'ga.json'), JSON.stringify({ id: 'game' }));
  writeFileSync(path.join(local, 'rules/garden-transfer/index.mjs'), 'changed');
  await assert.rejects(installReuse(game, ['garden-transfer'], catalog), /Changed reviewed/);
  assert.equal(existsSync(path.join(game, 'game/reuse/garden-transfer')), false);
  rmSync(path.join(local, 'rules/garden-transfer/index.mjs'));
  symlinkSync(path.join(bundle, 'rules/garden-transfer/index.mjs'), path.join(local, 'rules/garden-transfer/index.mjs'));
  await assert.rejects(installReuse(game, ['garden-transfer'], catalog), /regular reusable path/);
});

test('pinned local starter archive survives source removal and rejects corruption', async (t) => {
  const root = temp(t);
  const source = path.join(root, 'source');
  mkdirSync(path.join(source, 'game'), { recursive: true });
  const manifest = { id: 'source', title: 'Source', version: '1.0.0', entry: 'game/index.html' };
  writeFileSync(path.join(source, 'ga.json'), JSON.stringify(manifest));
  writeFileSync(path.join(source, 'game/index.html'), '<html>Source</html>');
  const identity = playableIdentity(source, manifest);
  const archive = path.join(root, 'source.zip');
  execFileSync('zip', ['-qr', archive, 'ga.json', 'game'], { cwd: source });
  const bytes = readFileSync(archive);
  const index = { version: 1, modules: [], starters: [{ id: 'source', source: { id: 'source', version: '1.0.0', buildDigest: identity.digest,
    author: 'Registered Author', contributors: [{ name: 'Registered Author', role: 'creator' }] },
    archive: { url: 'source.zip', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } }] };
  writeFileSync(path.join(root, 'index.json'), JSON.stringify(index));
  rmSync(source, { recursive: true });
  const catalog = await loadReuseCatalog(path.join(root, 'index.json'));
  const staged = await stageStarter(catalog, 'source');
  try { assert.equal(playableIdentity(staged.directory, manifest).digest, identity.digest); } finally { staged.close(); }
  const derived = path.join(root, 'derived');
  execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), 'init', derived,
    '--from', 'source', '--catalog', path.join(root, 'index.json'), '--id', 'derived', '--title', 'Derived'], { stdio: 'pipe' });
  const attribution = JSON.parse(readFileSync(path.join(derived, 'ga.json'), 'utf8')).derivedFrom;
  assert.equal(attribution.author, 'Registered Author');
  assert.deepEqual(attribution.contributors, index.starters[0].source.contributors);
  writeFileSync(archive, 'changed');
  await assert.rejects(stageStarter(catalog, 'source'), /checksum mismatch/);
});

test('archive extraction rejects links and traversal before writing any file', (t) => {
  const root = temp(t);
  const source = path.join(root, 'source');
  mkdirSync(source);
  writeFileSync(path.join(source, 'legit'), 'value');
  symlinkSync('legit', path.join(source, 'linked'));
  const linked = path.join(root, 'linked.zip');
  execFileSync('zip', ['-yq', linked, 'legit', 'linked'], { cwd: source });
  const output = path.join(root, 'output');
  mkdirSync(output);
  assert.throws(() => unpackReuseArchive(readFileSync(linked), output), /Unsafe reusable ZIP member/);
  assert.equal(existsSync(path.join(output, 'legit')), false);
  assert.throws(() => moduleTree(path.join(source, 'linked')), /real directories/);
  const traversal = path.join(root, 'traversal.zip');
  execFileSync('zip', ['-q', traversal, 'legit'], { cwd: source });
  const bytes = readFileSync(traversal);
  // Equal byte length in both the local and central names keeps the archive well-formed.
  for (let i = 0; i <= bytes.length - 5; i++) {
    if (bytes.toString('utf8', i, i + 5) === 'legit') bytes.write('../xx', i);
  }
  assert.throws(() => unpackReuseArchive(bytes, output), /Unsafe reusable ZIP member/);
  assert.equal(existsSync(path.join(root, 'xx')), false);
});

test('fresh Native project accepts components without a starter and refuses linked bodies', async t => {
  const root = temp(t);
  const game = path.join(root, 'storm');
  const cli = (...args) => execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: path.join(bundle, 'index.json') } });
  cli('start', game, 'Repair the grid', '--mode', 'native');
  assert.equal(existsSync(path.join(game, 'game')), false);
  cli('reuse', game, '--use', 'circuits-network,weather-cues');
  const beforePlay = JSON.parse(cli('next', game, '--json')).reusePlayback;
  assert.deepEqual(beforePlay.entries, ['game/reuse/circuits-network/index.mjs', 'game/reuse/weather-cues/index.mjs']);
  const hint = cli('next', game);
  assert.match(hint, /Installed, no input route yet/);
  assert.doesNotMatch(hint, /--observe @play|Called during input/);
  const sources = inspectReuse(game);
  assert.equal(sources.starter, null);
  assert.deepEqual(sources.modules.map(m => m.id).sort(), ['circuits-network', 'weather-cues']);
  assert.ok(sources.modules.every(m => m.installed && m.execution === 'unverified'));
  writeFileSync(path.join(game, beforePlay.entries[0]), 'changed');
  assert.deepEqual(JSON.parse(cli('next', game, '--json')).reusePlayback, { damaged: ['circuits-network'] });
  const linked = path.join(root, 'linked');
  mkdirSync(linked);
  writeFileSync(path.join(linked, 'ga.json'), JSON.stringify({ id: 'linked' }));
  symlinkSync(root, path.join(linked, 'game'), 'dir');
  await assert.rejects(installReuse(linked, ['weather-cues'], await loadReuseCatalog()), /real directory/);
  assert.equal(existsSync(path.join(root, 'reuse')), false);
});

test('weather feedback keeps a missing author distinct from the pinned MIT notice', async t => {
  const game = path.join(temp(t), 'storm');
  initGame(repo, game, { from: path.join(repo, 'games/objection'), id: 'storm', title: 'Storm' }, () => {});
  await installReuse(game, ['weather-cues'], await loadReuseCatalog());
  const [module] = reuseFeedback(game).modules;
  assert.equal(module.author, null);
  assert.equal(module.licenseNotice, 'Copyright (c) 2026 Game-Anything contributors');
  const html = feedbackHTML(collectReuseFeedback([{ packageDir: game }]));
  assert.ok(html.includes('未标明作者'));
  assert.ok(html.includes(module.licenseNotice));
  writeFileSync(path.join(game, 'game/reuse/weather-cues/LICENSE'), 'Copyright (c) 2026 Someone else');
  assert.equal(reuseFeedback(game).modules[0].licenseNotice, null);
});

test('Native text and explicit search distinguish an overload effect from its simulation', t => {
  const root = temp(t);
  const cli = (...args) => execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), ...args],
    { cwd: root, encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: path.join(bundle, 'index.json') } });
  for (const output of [cli('start', 'demo', 'Make a game with overload', '--mode', 'native','--discover'),
    cli('next', 'demo','--discover'), cli('reuse', 'demo', '--query', 'overload')]) {
    assert.match(output, /circuits-festival-lights[: —]+\[effect\]/);
    assert.match(output, /circuits-network[: —]+\[simulation\]/);
  }
});

test('Native suggests a mechanism query only for catalogs with components and protects linked receipts', t => {
  const root = temp(t), game = path.join(root, 'no-match');
  const cli = (...args) => execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: path.join(bundle, 'index.json') } });
  const output = cli('start', game, 'xyzzynotfound', '--mode', 'native','--discover');
  assert.match(output, /--query/);
  const receipt = path.join(game, 'qa/reuse/recommendation.json');
  assert.deepEqual(JSON.parse(readFileSync(receipt)).candidates, []);
  const empty = path.join(root, 'empty.json');
  writeFileSync(empty, JSON.stringify({ version: 1, starters: [], modules: [] }));
  const second = execFileSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'), 'next', game, '--discover'],
    { encoding: 'utf8', env: { ...process.env, GA_REUSE_CATALOG: empty } });
  assert.doesNotMatch(second, /--query/);
  rmSync(receipt);
  symlinkSync(empty, receipt);
  assert.match(cli('next', game, '--discover'), /Unsafe recommendation file/);
  assert.deepEqual(JSON.parse(readFileSync(empty)), { version: 1, starters: [], modules: [] });
});

test('initial bilingual traffic and underwater queries find matching assets without API text or double counting', async () => {
  const catalog = await loadReuseCatalog(path.join(bundle, 'index.json'));
  const search = q => searchReuse(catalog, q, { includeApi: false });
  const traffic = search('做一个关于城市交通调度的游戏');
  assert.ok(traffic.some(row => row.id === 'traffic-queues'));
  const queues = search('traffic 交通 队列 排队 queues');
  assert.equal(queues[0].id, 'traffic-queues');
  assert.equal(queues[0].score, 2);
  const water = search('做一个关于深海潜水打捞的游戏');
  assert.ok(water.some(row => row.id === 'reef-depth-stage' && row.score === 1));
  assert.ok(!search('陆路运输').some(row => row.id === 'reef-depth-stage'));
});

test('selected mechanic breaks topic ties without admitting unrelated cards or replacing stronger matches', () => {
  const catalog = { index: { modules: [
    { id: 'a-bell', description: 'traffic after dark', api: 'queue' },
    { id: 'b-bridge', description: 'traffic dispatch' },
    { id: 'c-road', description: 'traffic 排队' },
    { id: 'd-ship', description: 'queue at the dock' },
  ] } };
  const query = '交通调度';
  const settings = { includeApi: false, mechanic: 'Choose traffic queues after reading 队列' };
  const rows = searchReuse(catalog, query, settings);
  assert.deepEqual(rows.map(r => r.id), ['b-bridge', 'c-road', 'a-bell']);
  assert.deepEqual(rows[1].mechanicMatches, ['queue']);
  assert.equal(rows[1].score, 1);
  assert.equal(rows[2].mechanicMatches, undefined);
  assert.deepEqual(searchReuse(catalog, query, { ...settings, all: true }),
    searchReuse(catalog, query, { includeApi: false, all: true }));
});

test('electrical restoration finds circuit mechanics without expanding generic power or grids', async () => {
  const catalog = await loadReuseCatalog(path.join(bundle, 'index.json'));
  const rows = q => searchReuse(catalog, q, { includeApi: false });
  const network = q => rows(q).find(row => row.id === 'circuits-network');
  for (const query of ['暴雨后恢复村庄供电', 'restore power after a storm', '停电后修复电网', 'power outage', 'electric circuits 电路 供电']) {
    assert.deepEqual(network(query)?.matched, ['electricity']);
  }
  for (const query of ['collect power ups', 'tile grid', '暴雨后修桥']) assert.equal(network(query), undefined);
  assert.ok(rows('暴雨后恢复村庄供电').some(row => row.id === 'relay-storm-deck'));
});

test('feedback refresh retains earlier exact matches without crediting changed or withdrawn revisions', t => {
  const root = temp(t);
  writeFileSync(path.join(root, 'ga.json'), '{}');
  const starter = { id: 'court', source: { buildDigest: 'sha256:' + 'a'.repeat(64) }, description: 'appeal' };
  const component = { id: 'queue', revision: 'b'.repeat(64), description: 'appeal' };
  const index = { starters: [starter], modules: [component] };
  const report = (query, location = 'catalog.json') => {
    const catalog = { location, index };
    recordReuseRecommendations(root, catalog, query, searchReuse(catalog, query));
    return JSON.parse(readFileSync(path.join(root, 'qa/reuse/recommendation.json')));
  };
  const first = report('appeal');
  index.feedback = { uses: [] };
  const second = report('other');
  assert.notEqual(first.catalogDigest, second.catalogDigest);
  assert.deepEqual(second.earlier.map(row => row.id), ['court', 'queue']);
  assert.ok(second.earlier.every(row => row.catalogDigest === first.catalogDigest));
  component.revision = 'c'.repeat(64);
  const third = report('other');
  assert.deepEqual(third.earlier.map(row => row.id), ['court']);
  assert.equal(third.earlier[0].catalogDigest, first.catalogDigest);
  index.starters = [];
  assert.deepEqual(shownRecommendations(report('other')), []);
  report('appeal');
  delete index.feedback;
  assert.deepEqual(shownRecommendations(report('other', 'another.json')), []);
});

test('a complete localized phrase avoids cross-game fragments while a longer brief keeps mechanism discovery', () => {
  const catalog = { index: {
    starters: [
      { id: 'check', labels: { localized: ['最后复核', 'One Last Check'] } },
      { id: 'clock', labels: { localized: ['最后一刻', 'The Last Hour'] } },
    ],
    modules: [
      { id: 'own', game: 'check', description: '最后一步 last action' },
      { id: 'other', game: 'clock', description: '最后一步 last action' },
      { id: 'complete', game: 'clock', description: '最后复核记录 One Last Check log' },
    ],
  } };
  for (const query of ['最后复核', ' ONE LAST CHECK ']) {
    const rows = searchReuse(catalog, query);
    assert.deepEqual(rows.map(r => r.id), ['check', 'complete', 'own']);
    assert.equal(searchReuse(catalog, query, { all: true }).length, 5);
    assert.ok(searchReuse(catalog, query + ' action').some(r => r.id === 'other'));
  }
  assert.ok(searchReuse(catalog, '最后').some(r => r.id === 'other'));
});

test('offline observation only resolves exact originals inside the CLI checkout', async t => {
  const root = temp(t);
  const options = { env: {}, siteFile: path.join(root, 'site.json') };
  assert.equal((await loadReuseCatalog(undefined, options)).offlineDefault, true);
  const index = path.join(bundle, 'index.json');
  assert.ok(!(await loadReuseCatalog(index, options)).offlineDefault);
  assert.ok(!(await loadReuseCatalog(undefined, { ...options, env: { GA_REUSE_CATALOG: index } })).offlineDefault);
  put(root, 'site.json', { reuseCatalogUrl: 'https://example.org/index.json' });
  const unavailable = await loadReuseCatalog(undefined, { ...options, fetch: async () => { throw Error('offline'); } });
  assert.ok(unavailable.unavailable && !unavailable.offlineDefault);

  const game = path.join(root, 'games', 'probe');
  const manifest = { id: 'probe', version: '1.0.0', entry: 'game/index.html' };
  put(game, 'ga.json', manifest);
  put(game, manifest.entry, '<p>Hello</p>');
  const from = { ...manifest, buildDigest: playableIdentity(game, manifest).digest };
  assert.equal(checkoutStarter(root, from), game);
  for (const patch of [{ id: '../probe' }, { id: ['probe'] }, { version: '1.0.1' }, { buildDigest: 'sha256:' + '0'.repeat(64) }]) {
    assert.equal(checkoutStarter(root, { ...from, ...patch }), undefined);
  }
  const alternate = temp(t);
  symlinkSync(path.join(root, 'games'), path.join(alternate, 'games'), 'dir');
  assert.equal(checkoutStarter(alternate, from), undefined);
  put(game, manifest.entry, '<p>Changed</p>');
  assert.equal(checkoutStarter(root, from), undefined);
});
