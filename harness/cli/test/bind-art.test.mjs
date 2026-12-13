import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { bindArt } from '../lib/bind-art.mjs';

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-bind-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pkg = { manifest: { entry: 'game/index.html' }, path: (...p) => path.join(root, ...p) };
  const file = (name) => pkg.path('game', 'assets', name);
  mkdirSync(file('pics'), { recursive: true });
  const entries = [['hero', 'pics/松 tree.webp', 'background'], ['clip', 'wind.mp4', 'video'], ['sound', 'music.ogg', 'audio']];
  const plan = { assets: entries.map(([id, path]) => ({ id, path })) };
  const assets = entries.map(([, path, kind]) => ({ path, kind, source: { kind: 'made', license: 'own' } }));
  for (const asset of assets) writeFileSync(file(asset.path), 'sample');
  const save = () => writeFileSync(file('manifest.json'), JSON.stringify({ assets }));
  save();
  return { pkg, plan, file, assets, save };
}
const hero = '<img data-ga-asset="hero">';
test('bind all three kinds once, leave unrelated bytes intact and preserve an idempotent second pass', (t) => {
  const { pkg, plan } = fixture(t);
  const script = '<script>const s = \'<img data-ga-asset="not-a-slot">\';</script>';
  const input = script + '\n<IMG data-ga-asset="hero" src=old />' + hero +
    '<video controls data-ga-asset=clip></video><audio data-ga-asset="sound"></audio>';
  const result = bindArt(pkg, plan, input);
  assert.deepEqual(result.bound, ['hero', 'clip', 'sound']);
  assert.equal(result.html, script + '\n<IMG data-ga-asset="hero" src="assets/pics/%E6%9D%BE%20tree.webp" />' +
    '<img src="assets/pics/%E6%9D%BE%20tree.webp" data-ga-asset="hero">' +
    '<video controls src="assets/wind.mp4" data-ga-asset=clip></video><audio src="assets/music.ogg" data-ga-asset="sound"></audio>');
  assert.deepEqual(bindArt(pkg, plan, result.html), result);
});

test('slot-free HTML needs no manifest and unsupported slots fail before any replacement', (t) => {
  const html = '<!-- <img data-ga-asset=hero> --><canvas></canvas>';
  assert.deepEqual(bindArt({}, null, html), { html, bound: [] });
  const { pkg, plan } = fixture(t);
  for (const input of ['<script data-ga-asset=hero></script>', '<img data-ga-asset=hero srcset=x>',
    '<base href="https://example.org/">' + hero, '<picture>' + hero + '</picture>', '<audio data-ga-asset=hero></audio>',
    '<img data-ga-asset=unknown>']) assert.throws(() => bindArt(pkg, plan, input));
  plan.assets.push(plan.assets[0]);
  assert.throws(() => bindArt(pkg, plan, hero), /exactly one/);
});

test('reject traversals, aliases, missing files, missing credits and duplicate ledger rows', (t) => {
  const { pkg, plan, file, assets, save } = fixture(t);
  const bind = () => bindArt(pkg, plan, hero);
  const original = plan.assets[0].path;
  for (const path of ['../hero.jpg', '/hero.jpg', 'https://host/a.jpg', '%2e%2e/hero.jpg', 'no.jpg', 'a\\b.jpg']) {
    plan.assets[0].path = path;
    assert.throws(bind);
  }
  plan.assets[0].path = original;
  assets[0].source = { kind: 'reuse', license: 'CC-BY-4.0', author: 'Artist', url: 'https://example.org/a' };
  save();
  assert.throws(bind, /THIRD_PARTY_NOTICES/);
  assets.push(assets[0]);
  save();
  assert.throws(bind, /exactly one entry/);
  assets.length = 0;
  save();
  assert.throws(bind, /manifest.json/);
  if (process.platform !== 'win32') {
    symlinkSync(file('pics'), file('alias'));
    plan.assets[0].path = 'alias/松 tree.webp';
    assert.throws(bind, /symlinks/);
  }
});
