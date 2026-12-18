import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localPlaySteps } from '../lib/flow.mjs';

test('local play precedes verification but cannot record delivery', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-first-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (cmd, ...args) => execFileSync(process.execPath, [fileURLToPath(new URL('../ga.mjs', import.meta.url)), cmd, root, ...args],
    { encoding: 'utf8', stdio: 'pipe', cwd: root });
  const request = '开一家小店';
  const first = run('start', request, '--mode', 'native', '--again');
  assert.match(first, /3–5/);
  assert.match(first, /ga serve/);
  assert.doesNotMatch(first, /ga verify|ga shots/);
  for (const file of ['game', 'ga.json']) cpSync(new URL('./fixtures/toy/' + file, import.meta.url), path.join(root, file), { recursive: true });
  writeFileSync(path.join(root, 'requirements.json'), JSON.stringify({ version: 1, frozen: true, userWords: request,
    requirements: [{ id: 'R1', source: 'user', quote: request, text: request, check: { kind: 'play' } }] }));
  const next = JSON.parse(run('next', '--json'));
  assert.equal(next.current, 'verify');
  assert.match(next.next[0], /ga serve/);
  assert.doesNotMatch(run('next'), /ga verify|ga shots/);
  assert.match(run('next', '--all'), /ga verify/);
  assert.throws(() => run('next', '--delivered', 'receipt.json'), /finish current flow checks/);
  assert.equal(existsSync(path.join(root, 'qa/verification.json')), false);
});

test('Guided keeps owner decisions, classroom trials and review issues visible', () => {
  const status = { root: tmpdir(), lang: 'en', current: { id: 'slice' } };
  assert.match(localPlaySteps(status)[0], /ga serve/);
  for (const change of [{ current: { id: 'slice', awaitingPlay: true } }, { current: { id: 'style' } },
    { classroomMode: 'offline' }, { handover: { state: 'preview' } }, { mode: 'polish' }]) {
    assert.equal(localPlaySteps({ ...status, ...change }), undefined);
  }
});
