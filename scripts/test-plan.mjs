import { readdirSync, statSync } from 'node:fs';
import { posix as path } from 'node:path';

// Approximate wall-clock seconds for the slowest test files.
const longTests = {
  'record': 190,
  'i18n-switch': 115,
  'i18n-locales': 100,
  'record-serial': 100,
  'i18n': 95,
  'record-scene': 95,
  'pack': 85,
  'ga': 60,
  'soak': 60,
  'ux': 60,
  'browser-verification': 50,
  'starter3d': 50,
  'install-hosts': 35,
  'artstaging': 30,
  'input-witness': 30,
  'anim': 25,
  'perf': 25,
  'scene': 25,
  'showcase': 25,
  'asset-import-packages': 20,
  'hub': 20,
  'realtime': 20,
  'registry': 20,
  'animation-i18n-browser': 15,
  'browser-readiness-performance': 15,
  'env': 10,
  'input-readiness': 10,
  'life': 10,
  'notext': 10,
  'suites-ground-truth': 10,
};

function weight(file) {
  const name = path.basename(file, '.test.mjs');
  return Object.hasOwn(longTests, name) ? longTests[name] : 4;
}

export function testFiles(root, { ci = false } = {}) {
  const files = readdirSync(new URL('harness/cli/test/', root), { withFileTypes: true })
    .filter((file) => file.isFile() && file.name.endsWith('.test.mjs'))
    .map(({ name }) => 'harness/cli/test/' + name);
  if (ci) {
    const readmeTest = 'scripts/sync-readme-links.test.mjs';
    if (!statSync(new URL(readmeTest, root), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing CI test file: ${readmeTest}`);
    }
    files.push(readmeTest);
  }
  return files.sort((a, b) => weight(b) - weight(a) || a.localeCompare(b, 'en'));
}

export function testShards(files, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > files.length) {
    throw new Error('Shard count must be between 1 and the number of test files');
  }
  const shards = Array.from({ length: count }, () => []);
  const loads = Array(count).fill(0);
  for (const file of files) {
    const index = loads.indexOf(Math.min(...loads));
    shards[index].push(file);
    loads[index] += weight(file);
  }
  return shards;
}

export function checkShards(files, shards) {
  const remaining = new Set(files);
  for (const shard of shards) {
    if (!shard.length) throw new Error('Empty test shard');
    for (const file of shard) {
      if (!remaining.delete(file)) throw new Error(`Unexpected or duplicate shard entry: ${file}`);
    }
  }
  if (remaining.size) throw new Error(`Missing from shards: ${[...remaining].join(', ')}`);
}

// These suites drive continuous WebGL scenes against a real-time clock.
// A second software renderer can starve the page during a timed input.
const realtimeBrowserFiles = new Set([
  'harness/cli/test/c2a-decision-mode.test.mjs',
  'harness/cli/test/c2a-production.test.mjs',
  'harness/cli/test/c2a-refine.test.mjs',
  'harness/cli/test/creation-host.test.mjs',
  'harness/cli/test/sculpt.test.mjs',
]);

export function testBatches(files, concurrency) {
  if (concurrency === 1) return [{ files, concurrency }];
  const timed = [], regular = [];
  for (const file of files) {
    (realtimeBrowserFiles.has(file) ? timed : regular).push(file);
  }
  const batches = [
    { files: timed, concurrency: 1 },
    { files: regular, concurrency },
  ].filter(batch => batch.files.length);
  checkShards(files, batches.map(batch => batch.files));
  return batches;
}
