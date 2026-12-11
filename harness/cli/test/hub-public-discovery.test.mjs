import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { discoverLaunch } from '../../../gamehub/launch-catalog.mjs';
import { playableIdentity } from '../lib/blind.mjs';

test('public discovery admits completed games and current offline evidence while local discovery keeps materials', async (t) => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'ga-hub-discovery-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = 'demo';
  const directory = path.join(root, 'games', id);
  const manifest = { id, title: 'Garden paths', version: '1.0.0', entry: 'game/index.html',
    i18n: { locales: ['en', 'zh-CN'], default: 'en' } };
  const options = { config: { firstParty: [id] }, history: { gameUpdated: () => null } };
  const write = (file, contents) => {
    const target = path.join(directory, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, typeof contents === 'string' ? contents : JSON.stringify(contents));
  };
  const published = async (expected, reason) => {
    const warnings = [];
    const found = await discoverLaunch(root, { ...options, warn: (warning) => warnings.push(warning), publicRelease: true });
    assert.deepEqual(found.map(({ game }) => game.id), expected ? [id] : []);
    if (reason) assert.ok(warnings.some((message) => reason.test(message)), warnings.join('\n'));
  };
  const local = async () => {
    const found = await discoverLaunch(root, { ...options, warn: () => {} });
    assert.deepEqual(found.map(({ game, html }) => [game.id, html]), [[id, '<title>Game entry</title>']]);
  };
  write('game/index.html', '<title>Game entry</title>');
  mkdirSync(path.join(directory, 'store'));
  write('ga.json', manifest);
  await published(true);
  write('ga.json', { ...manifest, title: ' ＸＸＸ ' });
  await published(false, /placeholder/);
  await local();
  write('ga.json', { ...manifest, material: { version: 1, kind: 'template' } });
  await published(false, /materials/);
  await local();
  write('ga.json', { ...manifest, material: false });
  await published(false, /materials/);
  await local();
  write('ga.json', manifest);
  write('game/i18n/zh-CN.json', { ui: { title: 'xxx' } });
  await published(false, /placeholder/);
  write('game/i18n/zh-CN.json', { ui: { title: '果园小径' } });
  await published(true);

  const offline = { html: { artifact: 'offline/game.html', receipt: 'offline/game-receipt.json' } };
  write('ga.json', { ...manifest, offline });
  await published(false, /game-receipt\.json/);
  const artifact = '<!doctype html><html><title>Game entry</title></html>';
  const receipt = {
    game: id, gameVersion: manifest.version, format: 'html', buildDigest: playableIdentity(directory, manifest).digest,
    tested: [{ device: 'desktop', locale: 'en' }], bytes: Buffer.byteLength(artifact),
    sha256: createHash('sha256').update(artifact).digest('hex'),
  };
  write(offline.html.artifact, artifact);
  write(offline.html.receipt, receipt);
  await published(false, /missing tested languages: zh-CN/);
  receipt.tested.push({ device: 'desktop', locale: 'zh-CN' });
  write(offline.html.receipt, receipt);
  await published(true);
  write(offline.html.artifact, artifact.replace('Game', 'Fake'));
  await published(false, /byte count differs|hash differs/);
  write(offline.html.artifact, artifact);
  write('game/index.html', '<title>Updated game entry</title>');
  await published(false, /current build/);
});
