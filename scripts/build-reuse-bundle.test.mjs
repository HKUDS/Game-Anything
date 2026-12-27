import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { moduleFiles } from '../harness/cli/lib/reuse-files.mjs';
import { moduleTree, REVIEW_FILES, reviewSnapshot, writeReviewedBundle } from './build-reuse-bundle.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

function fixture(t) {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-bundle-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const source = path.join(temporary, 'source'), base = path.join(source, 'generation');
  const folder = path.join(base, 'rules/sample');
  mkdirSync(folder, { recursive: true });
  const license = readFileSync(path.join(root, 'LICENSE'));
  writeFileSync(path.join(source, 'LICENSE'), license);
  writeFileSync(path.join(folder, 'LICENSE'), license);
  writeFileSync(path.join(folder, 'source.mjs'), 'export const twice = (value) => value * 2;\n');
  writeFileSync(path.join(folder, 'index.mjs'), "import {twice} from './source.mjs';\nexport function create(){return {twice};}\n");
  for (const name of REVIEW_FILES) {
    mkdirSync(path.dirname(path.join(source, name)), { recursive: true });
    writeFileSync(path.join(source, name), '[]\n');
  }
  const metadata = { id: 'sample', entry: 'rules/sample/index.mjs', kind: 'simulation', game: 'sample',
    description: 'A reviewed numeric contrast', api: 'm.twice(value)', license: 'MIT', verified: true,
    revision: moduleTree(folder), author: 'An existing contributor',
    sources: [{ path: 'games/sample/game/rules.js', sha256: sha('source'), lines: [1, 1], license: 'MIT' }],
    proof: { note: 'Keep original evidence fields, without upgrading their meaning' } };
  return { temporary, source, folder, out: path.join(temporary, 'bundle'), metadata,
    snapshot: { source, index: path.join(base, 'index.json'), modules: [metadata],
      commit: '1'.repeat(40), reviews: reviewSnapshot(source) } };
}

test('bundle keeps original metadata and code and runs after its source is removed', async (t) => {
  const { snapshot, metadata, source, out } = fixture(t);
  writeReviewedBundle(snapshot, out);
  assert.deepEqual(read(path.join(out, 'index.json')).modules, [metadata]);
  assert.equal(moduleTree(path.join(out, 'rules/sample')), metadata.revision);
  rmSync(source, { recursive: true });
  const { create } = await import(pathToFileURL(path.join(out, metadata.entry)));
  assert.equal(create().twice(7), 14);
});

test('changed module, symlink and escaping entry cannot leave a partial bundle', (t) => {
  for (const change of ['bytes', 'link', 'entry']) {
    const { snapshot, metadata, folder, out, temporary } = fixture(t);
    if (change === 'bytes') writeFileSync(path.join(folder, 'source.mjs'), 'changed');
    if (change === 'link') symlinkSync(path.join(folder, 'source.mjs'), path.join(folder, 'link.mjs'));
    if (change === 'entry') metadata.entry = '../outside/index.mjs';
    assert.throws(() => writeReviewedBundle(snapshot, out), /Changed reviewed module|links|package-relative/);
    assert.equal(existsSync(out), false);
    assert.equal(readdirSync(temporary).some((name) => name.startsWith('.ga-reuse-bundle-')), false);
  }
});

test('unknown permission and private metadata are refused without altering originals', (t) => {
  for (const change of ['license', 'private']) {
    const { snapshot, metadata, folder, out } = fixture(t);
    if (change === 'license') metadata.license = 'unknown';
    else metadata.proof.localPath = '/Users/example/private-evidence.json';
    const original = readFileSync(path.join(folder, 'index.mjs'));
    assert.throws(() => writeReviewedBundle(snapshot, out), /permission|Private paths/);
    assert.equal(existsSync(out), false);
    assert.deepEqual(readFileSync(path.join(folder, 'index.mjs')), original);
  }
});

test('changed review ledger and an existing destination are preserved and refused', (t) => {
  const { snapshot, source, out } = fixture(t);
  writeFileSync(path.join(source, REVIEW_FILES[0]), '["changed"]\n');
  assert.throws(() => writeReviewedBundle(snapshot, out), /Review ledger changed/);
  mkdirSync(out);
  writeFileSync(path.join(out, 'keep.txt'), 'existing work');
  assert.throws(() => writeReviewedBundle(snapshot, out), /fresh directory/);
  assert.equal(readFileSync(path.join(out, 'keep.txt'), 'utf8'), 'existing work');
});

test('shipped bundle contains all 71 reviewed packages and their detached review ledgers', async () => {
  const directory = path.join(root, 'harness/reuse'), index = read(path.join(directory, 'index.json'));
  assert.equal(index.version, 1);
  assert.equal(index.modules.length, 71);
  const reviews = read(path.join(directory, 'reviews/manifest.json'));
  assert.deepEqual(reviews.files.map(({ path }) => path), REVIEW_FILES);
  assert.equal(sha(JSON.stringify(reviews)), index.source.reviewDigest);
  for (const review of reviews.files) assert.equal(sha(readFileSync(path.join(directory, 'reviews', review.path))), review.sha256);
  for (const module of index.modules) {
    assert.equal(moduleTree(path.join(directory, path.posix.dirname(module.entry))), module.revision, module.id);
    if (module.sceneDigest) {
      // The source review predates the scene digest field rename. Verify that
      // reversing only that metadata change recovers the reviewed tree.
      const folder = path.join(directory, path.posix.dirname(module.entry));
      const origin = readFileSync(path.join(folder, 'origin.json'), 'utf8');
      assert.equal(JSON.parse(origin).sceneDigest, module.sceneDigest);
      const files = moduleFiles(folder);
      files['origin.json'] = sha(origin.replace('"sceneDigest":', '"sceneKey":'));
      assert.equal(sha(JSON.stringify(files)), module.sourceRevision, module.id);
    }
    assert.ok(existsSync(path.join(directory, path.posix.dirname(module.entry), 'LICENSE')), module.id);
  }
  const mixed = index.modules.find(({ id }) => id === 'hanzi-audio-audio');
  assert.equal(mixed.license, 'MIT AND CC0-1.0');
  assert.ok(existsSync(path.join(directory, path.posix.dirname(mixed.entry), 'ASSET-LICENSE.txt')));
  // A real original rule changes state only when the player supplies an action.
  const { create } = await import(pathToFileURL(path.join(directory, index.modules.find(({ id }) => id === 'garden-transfer').entry)));
  const first = create().step([6, 4, 2], [6, 0, 0], [2, 2, 2], 0, 1);
  assert.deepEqual(first.amount, [2, 4, 0]);
  assert.equal(first.solved, false);
  const second = create().step([6, 4, 2], first.amount, [2, 2, 2], 1, 2);
  assert.deepEqual(second.amount, [2, 2, 2]);
  assert.equal(second.solved, true);
});
