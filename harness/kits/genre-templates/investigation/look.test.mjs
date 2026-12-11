import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { materializeTemplate } from '../build.mjs';
import { coverage } from '../../style-packs/_shared/look/index.mjs';
import { requirements, contentRoles } from './game/look-roles.mjs';

const packs = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
for (const pack of packs) test(pack + ' ships every investigation role and state', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'ga-investigation-look-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const root = materializeTemplate('investigation', path.join(tmp, pack), { pack });
  const fromGame = (name) => import(pathToFileURL(path.join(root, 'game', name)).href);
  const { content, look, packForLook } = await fromGame('art-look.js');
  const palette = (await fromGame('audio/cues.mjs')).default;
  const result = coverage(packForLook(look), requirements);
  const manifest = JSON.parse(await readFile(path.join(root, 'ga.json'), 'utf8'));
  assert.deepEqual(result, { covered: requirements.length, total: requirements.length, missing: [] });
  assert.equal(manifest.templateStyle.pack, pack);
  assert.equal(palette.pack, pack);
  assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
  for (const role of contentRoles) assert.ok(content.require(role).visual.symbol);
  for (const lang of manifest.i18n.locales) {
    const locale = JSON.parse(await readFile(path.join(root, 'game', 'i18n', lang + '.json'), 'utf8'));
    assert.equal(locale.title, 'XXX');
    assert.equal(locale.subtitle, 'XXX');
  }
  t.diagnostic(result.covered + '/' + result.total + ' roles, ' +
    requirements.reduce((sum, row) => sum + row.states.length, 0) + ' declared role states');
});
