import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { inspectStarter, verifyStarter, writeStarterGuide } from '../lib/starter-card.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { verificationDigest } from '../lib/registry.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const put = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};
function fixture(t) {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'ga-starter-card-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'source');
  put(root, 'ga.json', { id: 'starter-source', title: 'Starter inspection probe', version: '1.0.0', genre: 'input probe',
    entry: 'game/index.html', license: { code: 'MIT', file: 'LICENSE' },
    i18n: { locales: ['en', 'zh-CN'], default: 'en', dir: 'game/i18n' },
    onboarding: { firstAction: 'advance' }, claims: { agents: false, knowledge: false, audio: false } });
  cpSync(path.join(repo, 'LICENSE'), path.join(root, 'LICENSE'));
  put(root, 'game/index.html', '<!doctype html><title>Starter probe</title><button id="advance">Advance</button><script type="module" src="./scene.js"></script>');
  put(root, 'game/rules.js', 'globalThis.__starterInspectedCodeRan=true;\n// export function invented(){}\nexport function advance(value){return value+1;}');
  put(root, 'game/scene.js', `import{advance}from'./rules.js';let count=0;document.querySelector('#advance').onclick=()=>{count=advance(count);document.querySelector('#advance').textContent='Moves '+count;};`);
  put(root, 'game/i18n/en.json', { title: 'Starter probe' });
  put(root, 'game/i18n/zh-CN.json', { title: '起点检查' });
  return { temporary, root };
}

test('inspection records exact files/exports and declarations without executing code or guessing mechanics', (t) => {
  const { root } = fixture(t);
  const card = inspectStarter(root);
  assert.equal(globalThis.__starterInspectedCodeRan, undefined);
  assert.equal(card.source.id, 'starter-source');
  assert.equal(card.source.buildDigest, playableIdentity(root, JSON.parse(readFileSync(path.join(root, 'ga.json')))).digest);
  assert.equal(card.declared.dimension, null);
  assert.equal(card.declared.engine, null);
  assert.equal(card.declared.firstAction, 'advance');
  assert.equal(card.declared.actionSpace, null);
  assert.deepEqual(card.apiClues.exports.map((row) => row.symbol), ['advance']);
  assert.deepEqual(card.apiClues.exports[0], { file: 'game/rules.js', line: 3, symbol: 'advance' });
  assert.equal(card.findings.rulesSceneSeparation.distinctCandidateFiles, true);
  assert.equal(card.findings.rulesSceneSeparation.status, 'unverified');
  assert.equal(card.findings.localization.status, 'confirmed-files');
  assert.equal(card.findings.localization.coverage, 'unverified');
  const old = card.fileMap.rules[0].sha256;
  put(root, 'game/rules.js', 'export function changed(){return 2;}');
  assert.notEqual(inspectStarter(root).fileMap.rules[0].sha256, old);
});

test('generated guides stay outside all package and verification digests and do not prescribe a reskin or scene percentage', (t) => {
  const { root } = fixture(t);
  const before = verificationDigest(root);
  const guide = writeStarterGuide(root);
  assert.equal(path.dirname(guide.directory), path.join(path.dirname(realpathSync(root)), '.ga-tmp/starter-guides'));
  assert.equal(verificationDigest(root), before);
  assert.equal(existsSync(path.join(root, 'starter.json')), false);
  const text = readFileSync(guide.guide, 'utf8');
  assert.match(text, /new player decisions, rules and consequences/u);
  assert.match(text, /cross-work reviewed components/u);
  assert.match(text, /replace or dismantle the old mechanic/u);
  assert.match(text, /no scene-change percentage limit/u);
  assert.match(text, /not.*quality certificate/u);
  assert.equal(JSON.parse(readFileSync(guide.card)).source.files.some((file) => file.path === 'game/rules.js'), true);
  assert.equal(globalThis.__starterInspectedCodeRan, undefined);
});

test('the file map follows an explicitly declared locale directory', (t) => {
  const { root } = fixture(t);
  const manifest = JSON.parse(readFileSync(path.join(root, 'ga.json')));
  manifest.i18n.dir = 'game/locale-tables';
  put(root, 'ga.json', manifest);
  mkdirSync(path.join(root, 'game/locale-tables'));
  for (const locale of manifest.i18n.locales) cpSync(path.join(root, 'game/i18n', locale + '.json'), path.join(root, 'game/locale-tables', locale + '.json'));
  rmSync(path.join(root, 'game/i18n'), { recursive: true });
  const card = inspectStarter(root);
  assert.deepEqual(card.fileMap.copy.map((file) => file.path).sort(), ['game/locale-tables/en.json', 'game/locale-tables/zh-CN.json']);
  assert.equal(card.findings.localization.status, 'confirmed-files');
});

test('missing locale files remain unverified and source/output symlinks are refused', (t) => {
  const { root, temporary } = fixture(t);
  rmSync(path.join(root, 'game/i18n/zh-CN.json'));
  assert.equal(inspectStarter(root).findings.localization.status, 'unverified');
  const outside = path.join(temporary, 'outside');
  mkdirSync(outside);
  symlinkSync(outside, path.join(temporary, '.ga-tmp'));
  assert.throws(() => writeStarterGuide(root), /real directories/);
  assert.equal(existsSync(path.join(outside, 'starter-guides')), false);
  symlinkSync(path.join(root, 'game/rules.js'), path.join(root, 'game/linked.js'));
  assert.throws(() => inspectStarter(root), /regular reusable path/);
});

test('verifyStarter really copies and loads a native entry, while a copied runtime exception fails', { timeout: 60_000 }, async (t) => {
  const { root } = fixture(t);
  const before = verificationDigest(root);
  const healthy = await verifyStarter(root);
  assert.equal(healthy.status, 'PASS', JSON.stringify(healthy));
  assert.equal(healthy.details.launch.mode, 'native-browser-entry');
  assert.equal(healthy.details.findings.rulesSceneSeparation.status, 'unverified');
  assert.equal(verificationDigest(root), before);
  put(root, 'game/rules.js', 'throw new Error("actual copied startup failure");export function advance(x){return x+1;}');
  const broken = await verifyStarter(root);
  assert.equal(broken.status, 'FAIL');
  assert.match(JSON.stringify(broken), /actual copied startup failure/u);
});

test('three actual existing sources copy and pass their real launch path without becoming gameplay-quality approvals', { timeout: 120_000 }, async () => {
  const results = await Promise.all(['objection', 'bridge', 'traffic'].map(async (id) => ({ id, report: await verifyStarter(path.join(repo, 'games', id)) })));
  for (const { id, report } of results) {
    assert.equal(report.status, 'PASS', `${id}: ${JSON.stringify(report)}`);
    assert.equal(report.details.source.id, id);
    assert.equal(report.details.launch.status, 'PASS');
    assert.equal(report.details.findings.rulesSceneSeparation.status, 'unverified');
    assert.equal(report.details.findings.localization.status, 'confirmed-files');
    assert.match(report.details.limitation, /not.*publication approval/u);
  }
});
