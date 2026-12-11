import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { racingFiles } from './materialize.mjs';

test('each racing look ships every required painter, semantic audio and identical playable rule data', async (t) => {
  const workspace = await mkdtemp(path.join(tmpdir(), 'ga-racing-look-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const unstyled = racingFiles('default');
  for (const pack of ['cozy-pixel', 'ink-and-paper', 'bold-comic']) {
    const files = racingFiles('default', { pack });
    const dir = path.join(workspace, pack);
    for (const [file, body] of Object.entries(files).filter(([file]) => file.startsWith('game/') && file.endsWith('.mjs'))) {
      const output = path.join(dir, file);
      await mkdir(path.dirname(output), { recursive: true });
      await writeFile(output, body);
    }
    const from = (file) => import(pathToFileURL(path.join(dir, 'game', file)).href);
    const [{ look }, { canvasRoles, overlays }, { coverage, packForLook }, { default: audio }] = await Promise.all([
      from('art-look.mjs'), from('racing-look.mjs'), from('look-packs/_shared/look/index.mjs'), from('audio/cues.mjs'),
    ]);
    const roles = Object.entries(canvasRoles).flatMap(([method, items]) =>
      Object.entries(items).map(([role, states]) => ({ method, role, states })));
    const overlayStates = { label: ['normal', 'warning'], control: ['ready', 'primary'],
      delta: ['gain', 'cost'], readout: ['normal', 'warning'] };
    roles.push(...Object.entries(overlays).flatMap(([method, names]) =>
      names.map((role) => ({ method, role, states: overlayStates[role] }))));
    assert.deepEqual(coverage(packForLook(look), roles), { covered: roles.length, total: roles.length, missing: [] }, pack);
    for (const role of ['ack', 'contact', 'mistake', 'pressure', 'success', 'loss', 'win', 'bed']) assert.ok(audio.roles[role], role);
    assert.notEqual(audio.roles.loss.id, audio.roles.success.id, pack);
    const manifest = JSON.parse(files['ga.json']);
    assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
    assert.equal(manifest.style.pack, pack);
    for (const name of ['game/rules.js', 'game/data/rules.json', 'design/levels.json', 'design/knowledge.json', 'game/presentation.js',
      'agents/model.mjs', 'agents/informed.mjs', 'game/i18n/en.json', 'game/i18n/zh-CN.json']) {
      assert.equal(files[name], unstyled[name], name);
    }
  }
});
