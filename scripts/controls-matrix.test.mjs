import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { runMatrix } from './controls-matrix.mjs';

function verified(status) {
  return {
    status: status === 'PASS' ? 0 : 1,
    stdout: JSON.stringify({ status, suites: { controls: { status } } }),
    stderr: '',
  };
}

function matrix(args, resultFor) {
  const calls = [], lines = [], errors = [];
  const code = runMatrix(args, {
    runner(id) {
      calls.push(id);
      return resultFor(id);
    },
    log: line => lines.push(line),
    error: message => errors.push(message),
  });
  return { calls, lines, errors, code };
}

test('the default matrix runs every game and exits zero when all pass', () => {
  const games = readdirSync(new URL('../games/', import.meta.url), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const { calls, lines, code } = matrix([], () => verified('PASS'));
  assert.deepEqual(calls, games);
  assert.deepEqual(lines, [...games.map(id => id + ' PASS'),
    `${games.length} games: ${games.length} pass, 0 fail, 0 not run`]);
  assert.equal(code, 0);
});

test('a failure exits one after reporting the rest of the selected games', () => {
  const { calls, lines, code } = matrix(['--games', 'sorter,bridge'],
    id => verified(id === 'sorter' ? 'FAIL' : 'PASS'));
  assert.deepEqual(calls, ['sorter', 'bridge']);
  assert.deepEqual(lines, ['sorter FAIL', 'bridge PASS', '2 games: 1 pass, 1 fail, 0 not run']);
  assert.equal(code, 1);
});

test('NOT_RUN from verify exits zero in the matrix', () => {
  const { lines, code } = matrix(['--games', 'bridge'], () => verified('NOT_RUN'));
  assert.deepEqual(lines, ['bridge NOT_RUN', '1 games: 0 pass, 0 fail, 1 not run']);
  assert.equal(code, 0);
});

test('an unknown selection is a usage error before any game starts', () => {
  const { calls, errors, lines, code } = matrix(['--games', 'sorter,unknown']);
  assert.deepEqual(calls, []);
  assert.deepEqual(lines, []);
  assert.match(errors.join('\n'), /Unknown game: unknown\nUsage:/);
  assert.equal(code, 2);
});

for (const [name, child, reason] of [
  ['unparseable output', { status: 0, stdout: 'PASS' }, 'verify output is not valid JSON'],
  ['missing suite', { status: 0, stdout: '{"status":"PASS"}' }, 'unknown controls status: missing'],
  ['unknown status', verified('SKIPPED'), 'unknown controls status: "SKIPPED"'],
  ['setup failure', { status: 2, stderr: 'setup failed' }, 'verify exited 2: setup failed'],
]) {
  test(`${name} counts as a failure with a reason on the game row`, () => {
    const { lines, code } = matrix(['--games', 'sorter'], () => child);
    assert.deepEqual(lines, [`sorter FAIL (${reason})`, '1 games: 0 pass, 1 fail, 0 not run']);
    assert.equal(code, 1);
  });
}
