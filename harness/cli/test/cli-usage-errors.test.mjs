import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const toy = fileURLToPath(new URL('./fixtures/toy', import.meta.url));

function workspace(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga-usage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function assertUsageError(result, message) {
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stderr, /\n\s+at /, 'no stack trace');
}

test('verify with --evidence-dir inside the game package is a usage error', (t) => {
  const dir = workspace(t);
  const game = path.join(dir, 'toy');
  cpSync(toy, game, { recursive: true });
  const result = spawnSync(process.execPath, [cli, 'verify', game, '--only', 'launch', '--evidence-dir', path.join(game, 'evidence')],
    { cwd: dir, encoding: 'utf8' });
  assertUsageError(result, /^ga: Evidence directory and game package must be separate directories$/m);
});

test('publish of a package whose id is not a lowercase slug is a usage error', (t) => {
  const dir = workspace(t);
  const game = path.join(dir, 'g');
  cpSync(toy, game, { recursive: true });
  const file = path.join(game, 'ga.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), id: 'Bad ID' }, null, 2));
  writeFileSync(path.join(dir, 'registry.json'), '{"version":1,"games":[]}');
  const result = spawnSync(process.execPath, [cli, 'publish', game], { cwd: dir, encoding: 'utf8' });
  assertUsageError(result, /^ga: Invalid game ID for release evidence$/m);
});

test('styles --match with a missing or malformed reference is a usage error', (t) => {
  const dir = workspace(t);
  const missing = spawnSync(process.execPath, [cli, 'styles', '--match', 'missing.json'], { cwd: dir, encoding: 'utf8' });
  assertUsageError(missing, /^ga: Could not read style reference: .*missing\.json/m);
  writeFileSync(path.join(dir, 'broken.json'), '{');
  const broken = spawnSync(process.execPath, [cli, 'styles', '--match', 'broken.json'], { cwd: dir, encoding: 'utf8' });
  assertUsageError(broken, /^ga: Could not read style reference: /m);
});
