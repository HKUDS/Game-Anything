import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { playableIdentity } from '../harness/cli/lib/blind.mjs';
import { moduleTree, sha256, unpackReuseArchive } from '../harness/cli/lib/reuse-files.mjs';
import { loadReuseCatalog, searchReuse } from '../harness/cli/lib/reuse.mjs';
import { buildReuseCatalog } from './reuse-catalog.mjs';

const write = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, 'components/index.json', { version: 1, modules: [] });
  return root;
}
function game(root, extra = {}) {
  const manifest = { id: 'harbour', version: '0.1.0', title: 'Harbour', genre: 'logistics',
    entry: 'game/index.html', license: { code: 'MIT', file: 'LICENSE' },
    look: { dimension: '3d', camera: 'isometric', palette: ['#ccbbaa'] }, ...extra };
  const packageDir = path.join(root, 'games', manifest.id);
  write(packageDir, 'ga.json', manifest);
  write(packageDir, 'game/index.html', '<script type="module" src="./main.js"></script>');
  write(packageDir, 'game/main.js', 'export const action = "dock";');
  write(packageDir, 'game/[captions].json', '{"caption":"你好"}');
  write(packageDir, 'LICENSE', 'MIT License\nCopyright Harbour contributors\n');
  write(packageDir, 'THIRD_PARTY_NOTICES.md', '# Credits\n');
  write(packageDir, 'agents/informed.mjs', 'export default () => "dock";');
  write(packageDir, 'design/knowledge.json', { rules: [] });
  return { manifest, packageDir, firstParty: true };
}
function component(root, extra = {}, code = 'export { follow } from "./helper.mjs";') {
  const folder = path.join(root, 'components/rules/transfer');
  write(folder, 'index.mjs', code);
  write(folder, 'helper.mjs', 'export const follow = x => x + 1;');
  write(folder, 'LICENSE', 'MIT License\n');
  write(folder, 'contract.json', { actions: ['follow'] });
  const module = { id: 'transfer', entry: 'rules/transfer/index.mjs', license: 'MIT', verified: true,
    description: 'Transfer a payload', api: 'follow(number)', revision: moduleTree(folder),
    sources: [{ path: 'games/harbour/game/main.js', sha256: sha256('source'), lines: [1, 1], license: 'MIT' }], ...extra };
  write(root, 'components/index.json', { version: 1, modules: [module] });
  return module;
}
const build = (root, games = [], suffix = 'out') => buildReuseCatalog({ repo: root, games,
  componentRoot: path.join(root, 'components'), out: path.join(root, suffix) });

test('localized gallery text makes a starter discoverable without changing its archive', async (t) => {
  const root = fixture(t);
  const source = game(root);
  const plain = await build(root, [source]);
  const card = { titles: { en: 'Harbour' }, domain: { 'zh-CN': '航海' }, pitch: { 'zh-CN': '安排船只靠岸' } };
  const index = await build(root, [{ ...source, card }], 'localized');
  assert.deepEqual(index.starters[0].archive, plain.starters[0].archive);
  for (const query of ['航海', '靠岸']) {
    assert.equal(searchReuse({ index }, query)[0].id, 'harbour');
  }
});

test('approved games become source archives without inheriting process evidence or inventing original claims', async (t) => {
  const root = fixture(t);
  const source = game(root, { derivedFrom: { id: 'earlier', version: '0.0.1' },
    contributors: [{ name: 'A creator', url: 'https://example.org/creator' }] });
  for (const file of ['qa/verification.json', 'production/flow.json', 'store/cover.json', 'requirements.json', 'env-card.md']) {
    write(source.packageDir, file, '{}');
  }
  const originalManifest = readFileSync(path.join(source.packageDir, 'ga.json'));
  const result = await build(root, [source]);
  assert.deepEqual(result.skipped, []);
  assert.equal(result.starters.length, 1);
  const card = result.starters[0];
  assert.equal(card.source.buildDigest, playableIdentity(source.packageDir, source.manifest).digest);
  assert.equal(card.source.author, 'A creator');
  assert.equal(Object.hasOwn(card.source, 'original'), false);
  assert.deepEqual(card.source.derivedFrom, source.manifest.derivedFrom);
  assert.deepEqual(card.labels.palette, ['#ccbbaa']);
  assert.equal(card.declared.dimension, '3d');
  assert.equal(card.fileMap.code.some((file) => file.path === 'game/main.js' && file.sha256.length === 64), true);
  assert.ok(card.apiClues.exports.some((row) => row.file === 'game/main.js' && row.symbol === 'action'));
  assert.equal(card.findings.rulesSceneSeparation.status, 'unverified');
  const bytes = readFileSync(path.join(root, 'out', card.archive.url));
  assert.equal(card.archive.sha256, sha256(bytes));
  assert.equal(card.archive.bytes, bytes.length);
  const extracted = path.join(root, 'extracted');
  unpackReuseArchive(bytes, extracted);
  assert.deepEqual(readFileSync(path.join(extracted, 'ga.json')), originalManifest);
  assert.deepEqual(readFileSync(path.join(source.packageDir, 'ga.json')), originalManifest);
  assert.equal(playableIdentity(extracted, source.manifest).digest, card.source.buildDigest);
  assert.ok(existsSync(path.join(extracted, 'design/knowledge.json')));
  for (const file of ['qa', 'production', 'store', 'requirements.json', 'env-card.md']) {
    assert.equal(existsSync(path.join(extracted, file)), false, file);
  }
});

test('archives stay byte-identical when source times and permissions change', async (t) => {
  const root = fixture(t);
  const source = game(root);
  const first = await build(root, [source], 'one');
  chmodSync(path.join(source.packageDir, 'game/main.js'), 0o755);
  utimesSync(path.join(source.packageDir, 'game/main.js'), new Date(), new Date());
  const second = await build(root, [source], 'two');
  assert.deepEqual(first, second);
  assert.deepEqual(readFileSync(path.join(root, 'one', first.starters[0].archive.url)),
    readFileSync(path.join(root, 'two', second.starters[0].archive.url)));
});

test('unknown and non-derivative licenses are skipped with reasons, while an open asset ledger is preserved', async (t) => {
  const root = fixture(t);
  const source = game(root);
  write(source.packageDir, 'game/assets/paper.txt', 'paper');
  const asset = { path: 'paper.txt', kind: 'reference', source: { kind: 'made', license: 'CC-BY-ND-4.0' } };
  write(source.packageDir, 'game/assets/manifest.json', { version: 1, assets: [asset] });
  const denied = await build(root, [source], 'denied');
  assert.equal(denied.starters.length, 0);
  assert.match(denied.skipped[0].reason, /does not permit public adaptation/);
  assert.equal(existsSync(path.join(root, 'denied/starters/harbour.zip')), false);
  asset.source.license = 'CC0-1.0';
  write(source.packageDir, 'game/assets/manifest.json', { version: 1, assets: [asset] });
  const allowed = await build(root, [source], 'allowed');
  assert.equal(allowed.starters.length, 1);
  const extracted = path.join(root, 'asset-extracted');
  unpackReuseArchive(readFileSync(path.join(root, 'allowed', allowed.starters[0].archive.url)), extracted);
  assert.deepEqual(readFileSync(path.join(extracted, 'game/assets/manifest.json')),
    readFileSync(path.join(source.packageDir, 'game/assets/manifest.json')));
  source.manifest.license.code = 'All-Rights-Reserved';
  write(source.packageDir, 'ga.json', source.manifest);
  const closed = await build(root, [source], 'closed');
  assert.equal(closed.starters.length, 0);
  assert.match(closed.skipped[0].reason, /license/);
});

test('source links, unsafe entry paths and manifest mismatches cannot become starters', async (t) => {
  const root = fixture(t);
  const source = game(root);
  symlinkSync(path.join(source.packageDir, 'LICENSE'), path.join(source.packageDir, 'game/link.txt'));
  const linked = await build(root, [source], 'linked');
  assert.equal(linked.starters.length, 0);
  assert.match(linked.skipped[0].reason, /links/);
  rmSync(path.join(source.packageDir, 'game/link.txt'));
  source.manifest.entry = '../elsewhere.html';
  write(source.packageDir, 'ga.json', source.manifest);
  const unsafe = await build(root, [source], 'unsafe');
  assert.equal(unsafe.starters.length, 0);
  assert.match(unsafe.skipped[0].reason, /entry/);
  source.manifest.title = 'Mismatch';
  const mismatch = await build(root, [source], 'mismatch');
  assert.equal(mismatch.starters.length, 0);
  assert.match(mismatch.skipped[0].reason, /manifest changed/);
});

test('reviewed modules retain metadata, complete dependencies and license in local paths and downloadable archives', async (t) => {
  const root = fixture(t);
  const module = component(root);
  const result = await build(root);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(result.modules, [module]);
  assert.equal(moduleTree(path.join(root, 'out/rules/transfer')), module.revision);
  const archive = result.archives[module.id];
  const bytes = readFileSync(path.join(root, 'out', archive.url));
  assert.equal(sha256(bytes), archive.sha256);
  assert.equal(bytes.length, archive.bytes);
  const extracted = path.join(root, 'module-extracted');
  unpackReuseArchive(bytes, extracted);
  assert.equal(moduleTree(extracted), module.revision);
  assert.ok(existsSync(path.join(extracted, 'helper.mjs')));
  assert.ok(existsSync(path.join(extracted, 'LICENSE')));
  assert.equal(existsSync(path.join(extracted, 'rules')), false);
});

test('a changed revision, unreviewed record, link or import outside a package is refused', async (t) => {
  const root = fixture(t);
  let module = component(root);
  write(root, 'components/rules/transfer/helper.mjs', 'export const follow = x => x + 2;');
  const changed = await build(root, [], 'changed');
  assert.equal(changed.modules.length, 0);
  assert.match(changed.skipped[0].reason, /revision/);
  module = component(root, { verified: false });
  const unreviewed = await build(root, [], 'unreviewed');
  assert.equal(unreviewed.modules.length, 0);
  assert.match(unreviewed.skipped[0].reason, /reviewed identity/);
  component(root, {}, 'export { follow } from "../other/index.mjs";');
  const escaped = await build(root, [], 'escaped');
  assert.equal(escaped.modules.length, 0);
  assert.match(escaped.skipped[0].reason, /leaves its reviewed package/);
  component(root, {}, 'import THREE from "three"; export { THREE };');
  const bare = await build(root, [], 'bare');
  assert.equal(bare.modules.length, 0);
  assert.match(bare.skipped[0].reason, /non-local import/);
  component(root);
  symlinkSync(path.join(root, 'components/rules/transfer/LICENSE'), path.join(root, 'components/rules/transfer/alias'));
  const linked = await build(root, [], 'linked');
  assert.equal(linked.modules.length, 0);
  assert.match(linked.skipped[0].reason, /links/);
});

test('unreachable original source remains in the approved package without requiring its old dependencies', async (t) => {
  const root = fixture(t);
  const module = component(root);
  write(root, 'components/rules/transfer/original/source.js', 'import "./missing-original-engine.js";\n');
  module.revision = moduleTree(path.join(root, 'components/rules/transfer'));
  write(root, 'components/index.json', { version: 1, modules: [module] });
  const result = await build(root);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(result.modules, [module]);
  assert.equal(moduleTree(path.join(root, 'out/rules/transfer')), module.revision);
  const extracted = path.join(root, 'extracted');
  unpackReuseArchive(readFileSync(path.join(root, 'out', result.archives.transfer.url)), extracted);
  assert.equal(moduleTree(extracted), module.revision);
  assert.deepEqual(readFileSync(path.join(extracted, 'original/source.js')),
    readFileSync(path.join(root, 'components/rules/transfer/original/source.js')));
});

test('an entry dependency is checked recursively, including missing, external and computed imports', async (t) => {
  const root = fixture(t);
  for (const [name, code, reason] of [
    ['escape', 'export { follow } from "../other/index.mjs";', /leaves its reviewed package/],
    ['missing', 'export { follow } from "./missing.mjs";', /is missing/],
    ['external', 'export { follow } from "https://example.org/module.mjs";', /non-local import/],
    ['computed', 'export const follow = value => import(value);', /non-local import/],
  ]) {
    const module = component(root);
    write(root, 'components/rules/transfer/helper.mjs', code);
    module.revision = moduleTree(path.join(root, 'components/rules/transfer'));
    write(root, 'components/index.json', { version: 1, modules: [module] });
    const result = await build(root, [], name);
    assert.equal(result.modules.length, 0, name);
    assert.match(result.skipped[0].reason, reason);
  }
});

test('missing source evidence is excluded so the published index remains readable by the consumer', async (t) => {
  const root = fixture(t);
  component(root, { sources: [] });
  const result = await build(root);
  assert.equal(result.modules.length, 0);
  assert.match(result.skipped[0].reason, /source evidence/);
  const catalog = await loadReuseCatalog(path.join(root, 'out/index.json'));
  assert.deepEqual(catalog.index.modules, []);
});

test('localized genres keep legacy labels and provide a scalar R1 domain', async t => {
  const root = fixture(t);
  const genre = { en: 'Exploration', 'zh-CN': '飞行探索' };
  const source = game(root, { genre });
  const index = await build(root, [source]);
  assert.deepEqual(index.starters[0].labels.mechanic, genre);
  assert.equal(index.capabilities[0].domain, genre.en);
  assert.deepEqual(index.capabilities[0].capabilities, [genre.en]);
});
