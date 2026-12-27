import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agxArchive } from './agx.mjs';
import { playableIdentity } from '../../harness/cli/lib/blind.mjs';

test('AGX never opens or publishes an archive for a different playable build', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agx-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const packageDir = fileURLToPath(new URL('../../games/sunset-run/', import.meta.url));
  const manifest = JSON.parse(readFileSync(path.join(packageDir, 'ga.json')));
  const item = { manifest, packageDir, firstParty: true };
  const card = { ...manifest, buildDigest: playableIdentity(packageDir, manifest).digest + '0' };
  await assert.rejects(agxArchive(item, card, dir, () => assert.fail()), /identity changed/);
});
