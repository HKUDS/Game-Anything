import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const declared = JSON.parse(readFileSync(path.join(repo, 'registry.json'), 'utf8'));

test('community build overlay cannot remove, replace or lower declared listings or grant trusted status', t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-effective-registry-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'gamehub'));
  writeFileSync(path.join(root, 'registry.json'), JSON.stringify(declared));
  writeFileSync(path.join(root, 'gamehub/catalog.config.json'), JSON.stringify({ firstParty: ['trusted-game'] }));
  const overlay = path.join(root, 'effective.json');
  function rejected(games, pattern) {
    writeFileSync(overlay, JSON.stringify({ version: 1, games }));
    const env = { ...process.env, GA_EFFECTIVE_REGISTRY_FILE: overlay };
    for (const key of ['GA_HUB_ORIGIN', 'GA_GAME_DOMAIN', 'GA_HUB_SITE_URL', 'GA_AGX_ORIGIN']) delete env[key];
    const result = spawnSync(process.execPath, [path.join(repo, 'gamehub/build.mjs'), path.join(root, 'output'), root], { env, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, pattern);
  }
  rejected([], /preserve the declared listing/);
  rejected([{ ...declared.games[0], title: 'Replacement' }], /preserve the declared listing/);
  rejected([{ ...declared.games[0], verification: { report: 'qa/verification.json', level: 'basic' }, capabilities: [] }], /preserve the declared listing/);
  const addition = { ...declared.games[0], id: 'new-game', source: { kind: 'in-repo', path: 'games/new-game' },
    verification: { report: 'qa/verification.json', level: 'basic' }, capabilities: [] };
  rejected([...declared.games, { ...addition, id: 'trusted-game' }], /new in-repo basic community games/);
  rejected([...declared.games, { ...addition, verification: { report: 'qa/verification.json', level: 'auto' } }], /new in-repo basic community games/);
});
