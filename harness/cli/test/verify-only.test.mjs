import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const toy = fileURLToPath(new URL('./fixtures/toy', import.meta.url));
const verify = (only) => spawnSync(process.execPath, [cli, 'verify', toy, '--only', only], { encoding: 'utf8' });

test('verify --only names an unknown suite and lists the valid ones', () => {
  const result = verify('launch,i18m');
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /^ga: unknown --only suite: i18m; choose from: .*\bi18n\b/m);
  assert.match(result.stderr, /\blaunch\b.*\bproduction\b|\bproduction\b.*\blaunch\b/);
  assert.doesNotMatch(result.stderr, /unknown command/);
});

test('verify --only with an empty entry is a usage error, not a blank suite name', () => {
  for (const only of ['launch,', ',', 'launch,,render']) {
    const result = verify(only);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stderr, /^ga: --only has an empty suite name in ".*"; choose from: .*\blaunch\b/m);
  }
});

test('verify --only trims spaces around suite names', () => {
  const result = verify(' launch , i18m ');
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /^ga: unknown --only suite: i18m; choose from: /m);
});
