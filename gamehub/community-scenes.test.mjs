import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepareScene, publishScenes } from './community-scenes.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const community = 'harness/reuse/community';
const row = JSON.parse(readFileSync(path.join(root, community, 'index.json'))).modules.find(m => m.id === 'folio-whalefall');

test('only the official main deployment scans scenes', async () => {
  const env = { GITHUB_SHA: 'a'.repeat(40), GITHUB_REPOSITORY: 'HKUDS/Game-Anything', GITHUB_REF: 'refs/heads/main' };
  await publishScenes('missing', 'missing', assert.fail, { ...env, GITHUB_REF: 'refs/pull/1/merge' });
  await publishScenes('missing', 'missing', assert.fail, { ...env, GITHUB_REPOSITORY: 'fork/Game-Anything' });
});

test('the standalone demo only bundles attributed, licensed and hash-verified sources', async t => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'scene-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const dir = path.join(repo, community, row.id);
  cpSync(path.join(root, 'LICENSE'), path.join(repo, 'LICENSE'));
  cpSync(path.join(root, community, row.id), dir, { recursive: true });
  const files = await prepareScene(repo, row);
  assert.match(files['index.html'], /<script>/);
  assert.doesNotMatch(files['index.html'], /<script type=module>/);
  const file = path.join(dir, 'provenance.json');
  const p = JSON.parse(readFileSync(file));
  for (const patch of [{ contributor: '' }, { license: '' }, { sha256: 'a'.repeat(64) },
    { files: { ...p.files, '../../LICENSE': p.files.LICENSE } }]) {
    writeFileSync(file, JSON.stringify({ ...p, ...patch }));
    await assert.rejects(prepareScene(repo, row));
  }
  writeFileSync(file, JSON.stringify(p));
  writeFileSync(path.join(dir, 'demo.html'), '<script type=module></script>');
  await assert.rejects(prepareScene(repo, row), /source hash mismatch/);
});
