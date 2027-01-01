import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { checkShards, testBatches, testFiles, testShards } from '../../../scripts/test-plan.mjs';

function fixture(t, { readmeTest = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ga-test-plan-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'harness/cli/test');
  mkdirSync(join(dir, 'nested'), { recursive: true });
  for (const name of ['record.test.mjs', 'hub.test.mjs', 'env.test.mjs', 'alpha.test.mjs', 'zeta.test.mjs', 'notes.md']) {
    writeFileSync(join(dir, name), '');
  }
  writeFileSync(join(dir, 'nested/inner.test.mjs'), '');
  if (readmeTest) {
    mkdirSync(join(root, 'scripts'), { recursive: true });
    writeFileSync(join(root, 'scripts/sync-readme-links.test.mjs'), '');
  }
  return pathToFileURL(root + '/');
}

test('testFiles lists test files by weight, then name, ignoring other entries', (t) => {
  const files = testFiles(fixture(t));
  assert.deepEqual(files, [
    'harness/cli/test/record.test.mjs',
    'harness/cli/test/hub.test.mjs',
    'harness/cli/test/env.test.mjs',
    'harness/cli/test/alpha.test.mjs',
    'harness/cli/test/zeta.test.mjs',
  ]);
});

test('testFiles adds the README sync test in CI mode and requires it', (t) => {
  const root = fixture(t);
  assert.throws(() => testFiles(root, { ci: true }), /Missing CI test file: scripts\/sync-readme-links\.test\.mjs/);
  const withReadme = fixture(t, { readmeTest: true });
  assert.deepEqual(testFiles(withReadme, { ci: true }).at(-1), 'scripts/sync-readme-links.test.mjs');
});

test('testShards assigns each file to the least loaded shard', () => {
  const files = [
    'harness/cli/test/record.test.mjs',
    'harness/cli/test/hub.test.mjs',
    'harness/cli/test/env.test.mjs',
    'harness/cli/test/alpha.test.mjs',
  ];
  assert.deepEqual(testShards(files, 2), [
    ['harness/cli/test/record.test.mjs'],
    ['harness/cli/test/hub.test.mjs', 'harness/cli/test/env.test.mjs', 'harness/cli/test/alpha.test.mjs'],
  ]);
  assert.deepEqual(testShards(files, 1), [files]);
  assert.deepEqual(testShards(files, 4).flat(), files);
});

test('testShards weights files by basename, not by their directory', () => {
  const shards = testShards(['other/plain.test.mjs', 'deep/nested/hub.test.mjs'], 2);
  assert.deepEqual(shards, [['other/plain.test.mjs'], ['deep/nested/hub.test.mjs']]);
});

test('testShards rejects an out of range shard count', () => {
  const files = ['harness/cli/test/alpha.test.mjs'];
  for (const count of [0, -1, 1.5, files.length + 1]) {
    assert.throws(() => testShards(files, count), /Shard count must be between 1 and the number of test files/);
  }
});

test('checkShards accepts an exact partition and names every defect', () => {
  const files = ['harness/cli/test/alpha.test.mjs', 'harness/cli/test/hub.test.mjs'];
  assert.doesNotThrow(() => checkShards(files, [['harness/cli/test/alpha.test.mjs'], ['harness/cli/test/hub.test.mjs']]));
  assert.throws(() => checkShards(files, [files, []]), /Empty test shard/);
  assert.throws(
    () => checkShards(files, [['harness/cli/test/alpha.test.mjs', 'harness/cli/test/alpha.test.mjs', 'harness/cli/test/hub.test.mjs']]),
    /Unexpected or duplicate shard entry: harness\/cli\/test\/alpha\.test\.mjs/);
  assert.throws(
    () => checkShards(files, [['harness/cli/test/alpha.test.mjs', 'elsewhere.test.mjs']]),
    /Unexpected or duplicate shard entry: elsewhere\.test\.mjs/);
  assert.throws(
    () => checkShards(files, [['harness/cli/test/alpha.test.mjs']]),
    /Missing from shards: harness\/cli\/test\/hub\.test\.mjs/);
});

test('timed WebGL suites run alone without changing shard membership or ordinary concurrency', () => {
  const timed = ['c2a-decision-mode', 'c2a-production', 'c2a-refine', 'creation-host', 'sculpt'].map(name => 'harness/cli/test/' + name + '.test.mjs');
  const regular = ['harness/cli/test/play-host.test.mjs', 'scripts/sync-readme-links.test.mjs'];
  const all = [...regular, ...timed];
  assert.deepEqual(testBatches(all, 2), [{files: timed, concurrency: 1}, {files: regular, concurrency: 2}]);
  assert.deepEqual(testBatches(timed, 2), [{files: timed, concurrency: 1}]);
  assert.deepEqual(testBatches(regular, 3), [{files: regular, concurrency: 3}]);
  assert.deepEqual(testBatches(all, 1), [{files: all, concurrency: 1}]);
});
