import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, renameSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { installReuse, loadReuseCatalog, inspectReuse } from '../lib/reuse.mjs';
import { reuseFeedback } from '../lib/reuse-observe.mjs';
import { adoptTarget, initGame } from '../lib/init.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cli = path.join(repo, 'harness/cli/ga.mjs');
const write = (root, name, content) => {
  mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  writeFileSync(path.join(root, name), typeof content === 'string' ? content : JSON.stringify(content));
};
const read = (root, name) => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
function fixture(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga-from-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source');
  write(source, 'ga.json', { id: 'source', title: 'Source', version: '2.0.0', entry: 'game/index.html',
    license: { code: 'MIT', file: 'LICENSE' }, contributors: ['previous author'], contentBindingVersion: 1 });
  for (const name of ['game/index.html', 'game/rules.js', 'game/i18n/en.json', 'agents/informed.mjs', 'design/levels.json',
    'requirements.json', 'env-card.md', 'run-card.md', 'design/concept-pick.json', 'design/art-route.json', 'qa/verification.json',
    'production/checkpoints.json', 'store/cover.json', 'offline/old.html']) write(source, name, '{}');
  write(source, 'LICENSE', 'Source copyright and MIT terms');
  write(source, 'game/assets/manifest.json', { assets: [{ author: 'Original artist', license: 'CC-BY-4.0' }] });
  return { dir, source, target: path.join(dir, 'new-game') };
}

test('local game copy preserves playable bytes and licenses, without inheriting approvals or identity', (t) => {
  const { source, target } = fixture(t);
  const original = readFileSync(path.join(source, 'ga.json'));
  const copied = initGame(repo, target, { from: source, id: 'new-game', title: 'New Game' }, () => {});
  const game = read(target, 'ga.json');
  assert.equal(game.id, 'new-game');
  assert.equal(game.title, 'New Game');
  assert.equal(game.version, '0.1.0');
  assert.equal(game.derivedFrom.id, 'source');
  assert.equal(game.derivedFrom.version, '2.0.0');
  assert.match(game.derivedFrom.buildDigest, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(game.derivedFrom.contributors, ['previous author']);
  assert.equal(game.contributors, undefined);
  assert.equal(game.contentBindingVersion, undefined);
  assert.equal(existsSync(copied.guide.card), true);
  assert.equal(existsSync(copied.guide.guide), true);
  const card = JSON.parse(readFileSync(copied.guide.card));
  assert.equal(card.source.id, 'new-game');
  assert.equal(card.source.derivedFrom.id, 'source');
  assert.equal(card.source.files.find((file) => file.path === 'game/rules.js').sha256.length, 64);
  for (const name of ['game/index.html', 'game/rules.js', 'game/i18n/en.json', 'game/assets/manifest.json', 'LICENSE', 'design/levels.json']) {
    assert.deepEqual(readFileSync(path.join(target, name)), readFileSync(path.join(source, name)), name);
  }
  for (const name of ['requirements.json', 'env-card.md', 'run-card.md', 'design/concept-pick.json', 'design/art-route.json', 'qa', 'production', 'store', 'offline']) {
    assert.equal(existsSync(path.join(target, name)), false, name);
  }
  assert.deepEqual(readFileSync(path.join(source, 'ga.json')), original);
});

test('local adoption keeps target requirements, chosen concept and version', async (t) => {
  const { source, target } = fixture(t);
  write(target, 'ga.json', { id: 'new-game', title: 'New Game', version: '0.0.7', domain: 'new topic' });
  write(target, 'requirements.json', { request: 'new request' });
  write(target, 'design/concept-pick.json', { picked: 2 });
  write(target, 'production/flow.json', { version: 9, lang: 'en' });
  const args = { from: source, id: 'new-game', title: 'New Game' };
  const adopted = await adoptTarget(target, args, (dir, options, log) => initGame(repo, dir, options, log), () => {});
  assert.equal(read(target, 'ga.json').version, '0.0.7');
  assert.equal(read(target, 'ga.json').domain, 'new topic');
  assert.deepEqual(read(target, 'requirements.json'), { request: 'new request' });
  assert.deepEqual(read(target, 'design/concept-pick.json'), { picked: 2 });
  assert.deepEqual(read(target, 'production/adoption.json'), { version: 1, game: 'new-game', entry: 'game/index.html' });
  assert.equal(existsSync(adopted.guide.card), true);
  assert.equal(adopted.guide.directory.includes('.ga-adopt.lock'), false);
  assert.equal(JSON.parse(readFileSync(adopted.guide.card)).source.version, '0.0.7');
});

test('a final guide failure reports the problem without undoing a successfully adopted game', async (t) => {
  const { dir, source, target } = fixture(t);
  write(target, 'ga.json', { id: 'new-game', title: 'New Game', version: '0.1.0' });
  const outside = path.join(dir, 'outside-guides');
  mkdirSync(outside);
  symlinkSync(outside, path.join(dir, '.ga-tmp'));
  const adopted = await adoptTarget(target, { from: source, id: 'new-game', title: 'New Game' },
    (destination, options, log) => initGame(repo, destination, options, log), () => {});
  assert.match(adopted.guideError, /real directories/);
  assert.equal(read(target, 'ga.json').entry, 'game/index.html');
  assert.equal(existsSync(path.join(target, 'game/index.html')), true);
  assert.equal(existsSync(path.join(outside, 'starter-guides')), false);
});

test('local copy refuses unsafe links and invalid entries without leaving a partial game', (t) => {
  const { dir, source, target } = fixture(t);
  const secret = path.join(dir, 'outside.txt');
  writeFileSync(secret, 'outside source');
  symlinkSync(secret, path.join(source, 'game/external.txt'));
  assert.throws(() => initGame(repo, target, { from: source, id: 'new-game', title: 'New Game' }), /refuses links/);
  assert.equal(existsSync(target), false);
  rmSync(path.join(source, 'game/external.txt'));
  write(source, 'ga.json', { id: 'source', entry: '../outside.txt' });
  assert.throws(() => initGame(repo, target, { from: source, id: 'new-game', title: 'New Game' }), /entry must be/);
  assert.equal(existsSync(target), false);
});

test('CLI accepts --from without applying a default style, and rejects competing sources', (t) => {
  const { source, target } = fixture(t);
  const args = ['init', target, '--from', source, '--id', 'new-game', '--title', 'New Game'];
  const conflict = spawnSync(process.execPath, [cli, ...args, '--engine', 'plain'], { encoding: 'utf8' });
  assert.equal(conflict.status, 2, conflict.stderr);
  assert.match(conflict.stderr, /do not combine/);
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readFileSync(path.join(target, 'game/index.html')), readFileSync(path.join(source, 'game/index.html')));
});

test('a destination through a linked parent cannot mutate the source game', (t) => {
  const { dir, source } = fixture(t);
  const alias = path.join(dir, 'source-alias');
  symlinkSync(source, alias, 'dir');
  assert.throws(() => initGame(repo, path.join(alias, 'new-game'),
    { from: source, id: 'new-game', title: 'New Game' }), /separate game directories/);
  assert.equal(existsSync(path.join(source, 'new-game')), false);
});

async function preselected(t) {
  const f = fixture(t);
  const args = { id: 'new-game', title: 'New Game' };
  write(f.target, 'ga.json', { ...args, version: '0.0.7', genre: 'strategy' });
  const catalog = await loadReuseCatalog();
  await installReuse(f.target, ['traffic-queues'], catalog);
  const adopt = options => adoptTarget(f.target, { ...args, ...options },
    (dir, settings, log) => initGame(repo, dir, settings, log), () => {});
  return { ...f, catalog, adopt };
}

test('adopting a browser engine preserves a component selected before the playable entry', async t => {
  const { target, adopt } = await preselected(t);
  const original = read(target, 'game/reuse/sources.json');
  await adopt({ engine: 'plain' });
  assert.deepEqual(read(target, 'game/reuse/sources.json'), original);
  assert.equal(inspectReuse(target).modules[0].installed, true);
  assert.ok(existsSync(path.join(target, read(target, 'ga.json').entry)));
});

test('whole-game adoption keeps preselected modules explicit and copied modules inherited', async t => {
  const { source, target, adopt, catalog } = await preselected(t);
  await installReuse(source, ['traffic-queues', 'garden-transfer'], catalog);
  const original = read(source, 'game/reuse/sources.json');
  await adopt({ from: source });
  assert.deepEqual(read(source, 'game/reuse/sources.json'), original);
  const report = reuseFeedback(target);
  assert.equal(report.starter.id, 'source');
  assert.deepEqual(report.modules.map(m => [m.id, m.selected, m.inherited, m.installed]), [
    ['traffic-queues', true, false, true], ['garden-transfer', false, true, true],
  ]);
});

test('a component receipt cannot permit unrelated, modified, or linked game files', async t => {
  for (const kind of ['extra', 'modified', 'link', 'missing', 'lock']) {
    const { source, target, adopt } = await preselected(t);
    if (kind === 'extra') write(target, 'game/author.txt', 'keep');
    if (kind === 'modified') write(target, 'game/reuse/traffic-queues/index.mjs', 'edited');
    if (kind === 'link') symlinkSync(source, path.join(target, 'game/reuse/extra'));
    if (kind === 'missing') rmSync(path.join(target, 'game/reuse/sources.json'));
    if (kind === 'lock') mkdirSync(path.join(target, 'game/reuse/.install.lock'));
    await assert.rejects(adopt({ from: source }), /cannot adopt over existing game/, kind);
    assert.equal(read(target, 'ga.json').entry, undefined);
    assert.ok(!existsSync(path.join(target, 'game/index.html')));
    if (kind === 'modified') assert.equal(readFileSync(path.join(target, 'game/reuse/traffic-queues/index.mjs'), 'utf8'), 'edited');
  }
});

test('adoption rejects conflicting credits before writing the playable body', async t => {
  const { source, target, adopt, catalog } = await preselected(t);
  await installReuse(source, ['traffic-queues'], catalog);
  const file = 'game/reuse/sources.json';
  const receipt = read(source, file);
  receipt.modules[0].author = 'Different author';
  write(source, file, receipt);
  const before = read(target, file);
  await assert.rejects(adopt({ from: source }), /conflicting revision or attribution/);
  assert.deepEqual(read(target, file), before);
  assert.equal(existsSync(path.join(target, 'game/index.html')), false);
});

test('interrupted adoption restores the original selection before retry and blocks concurrent installs', async t => {
  const { target, adopt, catalog } = await preselected(t);
  const file = 'game/reuse/sources.json';
  const receipt = read(target, file);
  const lock = path.join(target, '.ga-adopt.lock');
  mkdirSync(lock);
  await assert.rejects(installReuse(target, ['garden-transfer'], catalog), /adoption is in progress/);
  renameSync(path.join(target, file), path.join(lock, 'original-sources.json'));
  write(target, file, { ...receipt, starter: { id: 'aborted' } });
  const { ino, dev } = lstatSync(path.join(target, file));
  const { pid } = spawnSync(process.execPath, ['-e', '']);
  write(lock, 'journal.json', { version: 1, pid, files: [{ name: file, directory: false, replaced: true, ino, dev }] });
  await adopt({ engine: 'plain' });
  assert.deepEqual(read(target, file), receipt);
  assert.equal(existsSync(lock), false);
});

test('starter title preview follows Hub locale overrides without changing translations or gating adoption', async t => {
  const { listingPreview } = await import('../lib/listing-preview.mjs');
  const { source, target } = fixture(t);
  write(source, 'game/i18n/en.json', { title: 'Old town' });
  write(source, 'game/i18n/zh-CN.json', { ui: { title: '旧镇' } });
  assert.equal(listingPreview(source), undefined);
  const run = spawnSync(process.execPath, [cli, 'init', target, '--from', source, '--id', 'new-town', '--title', 'New town'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /GameHub overrides/);
  assert.match(run.stdout, /Old town.*game\/i18n\/en.json/);
  assert.match(run.stdout, /旧镇.*game\/i18n\/zh-CN.json/);
  assert.deepEqual(listingPreview(target).locales.map(row => row.title), ['Old town', '旧镇']);
  write(target, 'game/i18n/en.json', { title: 'New town' });
  assert.equal(listingPreview(target), undefined);
  assert.deepEqual(read(target, 'game/i18n/zh-CN.json'), { ui: { title: '旧镇' } });
  const manifest = read(target, 'ga.json');
  manifest.i18n = { locales: ['zh-CN'], dir: 'game/strings' };
  manifest.titleZh = '旧名';
  assert.deepEqual(listingPreview(target, manifest).locales, [{ locale: 'zh-CN', title: '旧名', file: 'ga.json titleZh' }]);
  write(target, 'game/strings/zh-CN.json', { title: 'New town' });
  assert.equal(listingPreview(target, manifest), undefined);
  symlinkSync(path.join(source, 'game/i18n/en.json'), path.join(target, 'game/strings/en.json'));
  manifest.i18n.locales = ['en'];
  assert.equal(listingPreview(target, manifest), undefined);
});
