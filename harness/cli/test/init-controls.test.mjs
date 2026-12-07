import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));

for (const [name, options] of [
  ['default browser', []],
  ['room-management', ['--template', 'room-management']],
]) {
  test(`ga init with the ${name} template passes the browser controls suite`, (t) => {
    const workspace = mkdtempSync(path.join(tmpdir(), 'ga-init-controls-'));
    t.after(() => rmSync(workspace, { recursive: true, force: true }));
    const game = path.join(workspace, 'garden');
    execFileSync(process.execPath, [cli, 'init', game, '--id', 'garden', '--title', 'Garden', ...options],
      { cwd: workspace });

    const result = spawnSync(process.execPath, [cli, 'verify', game, '--only', 'controls', '--json'],
      { cwd: workspace, encoding: 'utf8' });
    assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
    const { controls } = JSON.parse(result.stdout).suites;
    assert.equal(controls.status, 'PASS', controls.summary);
  });
}
