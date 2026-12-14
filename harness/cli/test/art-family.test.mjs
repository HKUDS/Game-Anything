import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { familyArchive, globPattern, importFamily, loadFamilies, planFamily, readZip } from '../lib/art-family.mjs';
import { checkManifest, loadManifest } from '../../tools/assets.mjs';
import { loadPackage } from '../../core/runtime.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ga = path.join(here, '..', 'ga.mjs');
const zipBytes = readFileSync(path.join(here, 'fixtures', 'art-family', 'pack.zip'));
const zipSha = createHash('sha256').update(zipBytes).digest('hex');

// A registry entry for the fixture archive: two characters with the same file name in different folders, two tiles.
const fixtureFamily = (downloadUrl = 'https://example.org/files/pack.zip') => ({
  id: 'fixture-pack', title: 'Fixture Pack', author: 'Fixture Author', license: 'CC0-1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', licenseEvidence: 'License.txt: "CC0"',
  pageUrl: 'https://example.org/content/fixture-pack', downloadUrl, sha256: zipSha, bytes: zipBytes.length,
  covers: ['characters', 'tiles'], look: ['test'], palette: ['#5aa03c'],
  groups: [
    { id: 'characters', kind: 'sprite', include: ['*/PNG/*.png'], folder: 0 },
    { id: 'tiles', kind: 'tile', include: ['Tiles/*.png'] },
  ],
});

async function workspace(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-art-family-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

function initPackage(dir) {
  const result = spawnSync(process.execPath, [ga, 'init', dir, '--id', 't', '--title', 'T'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return loadPackage(dir);
}

async function cacheWithFixture(root) {
  const cache = path.join(root, 'cache');
  await mkdir(cache);
  writeFileSync(path.join(cache, zipSha), zipBytes);
  return cache;
}

test('the shipped registry is whole CC0 packs pinned by sha256, covering different looks', () => {
  const { families } = loadFamilies();
  assert.ok(families.length >= 6 && families.length <= 10, `${families.length} families`);
  for (const f of families) {
    assert.equal(f.license, 'CC0-1.0', f.id);
    assert.match(f.downloadUrl, /^https:\/\/opengameart\.org\/sites\/default\/files\/[^/]+\.zip$/, f.id);
    assert.match(f.pageUrl, /^https:\/\/opengameart\.org\/content\//, f.id);
    assert.match(f.licenseEvidence, /CC0/, f.id);
    assert.ok(f.bytes < 64 * 1024 * 1024, `${f.id} fits the download cap`);
  }
  const looks = families.map((f) => f.look.join(' ').toLowerCase());
  for (const look of ['pixel', 'flat vector', 'hand-drawn', 'top-down', 'side view', 'ui']) {
    assert.ok(looks.some((l) => l.includes(look)), `some family looks ${look}`);
  }
  for (const role of ['characters', 'props', 'tiles', 'ui']) assert.ok(families.some((f) => f.covers.includes(role)), role);
});

test('the registry refuses entries that cannot ship or are not pinned', async (t) => {
  const root = await workspace(t);
  const write = (family) => {
    const file = path.join(root, `${Math.random()}.json`);
    writeFileSync(file, JSON.stringify({ version: 1, families: [family] }));
    return file;
  };
  assert.equal(loadFamilies(write(fixtureFamily())).families.length, 1);
  assert.throws(() => loadFamilies(write({ ...fixtureFamily(), license: 'CC-BY-NC-4.0' })), /cannot ship/);
  assert.throws(() => loadFamilies(write({ ...fixtureFamily(), sha256: 'abc' })), /sha256/);
  assert.throws(() => loadFamilies(write({ ...fixtureFamily(), downloadUrl: 'http://example.org/p.zip' })), /HTTPS/);
  assert.throws(() => loadFamilies(write({ ...fixtureFamily(), covers: ['monsters'] })), /covers/);
  assert.throws(() => loadFamilies(write({ ...fixtureFamily(), groups: [{ id: 'x', kind: 'script', include: ['*'] }] })), /kind/);
});

test('readZip reads stored and deflated members and skips folders', () => {
  const zip = readZip(zipBytes);
  assert.deepEqual([...zip.keys()].sort(), ['Hero A/PNG/idle.png', 'Hero B/PNG/idle.png', 'License.txt', 'Tiles/dirt.png', 'Tiles/grass.png']);
  assert.match(zip.get('License.txt').read().toString(), /CC0/);
  for (const name of ['Hero A/PNG/idle.png', 'Tiles/grass.png']) {
    assert.deepEqual(zip.get(name).read().subarray(1, 4).toString(), 'PNG', name);
  }
  assert.throws(() => readZip(Buffer.from('not a zip at all, just some bytes padding padding')), /not a ZIP/);
});

test('planFamily picks members by group, keeps same-named files apart and names collisions', () => {
  assert.equal(globPattern('Tiles/*.png').test('Tiles/a/b.png'), false);
  assert.equal(globPattern('**/b.png').test('Tiles/a/b.png'), true);
  const names = readZip(zipBytes).keys();
  const plan = planFamily(fixtureFamily(), names);
  assert.deepEqual(plan.map((s) => s.out), [
    'family/fixture-pack/characters/hero-a/idle.png', 'family/fixture-pack/characters/hero-b/idle.png',
    'family/fixture-pack/tiles/dirt.png', 'family/fixture-pack/tiles/grass.png']);
  assert.deepEqual(planFamily(fixtureFamily(), [...readZip(zipBytes).keys()], { only: ['tiles'] }).map((s) => s.kind), ['tile', 'tile']);
  const flat = { ...fixtureFamily(), groups: [{ id: 'characters', kind: 'sprite', include: ['*/PNG/*.png'] }] };
  assert.throws(() => planFamily(flat, [...readZip(zipBytes).keys()]), /share a file name/);
  assert.throws(() => planFamily(fixtureFamily(), [...readZip(zipBytes).keys()], { only: ['ui'] }), /has no group ui/);
});

test('importFamily brings the chosen files in with ledger entries and one credit, and a rerun changes nothing', async (t) => {
  const root = await workspace(t);
  const pkg = initPackage(path.join(root, 'game'));
  const cache = await cacheWithFixture(root);
  const before = readFileSync(pkg.path('ga.json'), 'utf8');

  const dry = await importFamily(pkg, fixtureFamily(), { cache, dryRun: true });
  assert.equal(dry.plan.length, 4);
  assert.equal(existsSync(pkg.path('game', 'assets', 'family')), false, 'a dry run writes nothing');

  const r = await importFamily(pkg, fixtureFamily(), { cache });
  assert.equal(r.cached, true);
  assert.equal(r.added.length, 4);
  const entry = loadManifest(pkg).assets.find((a) => a.path === 'family/fixture-pack/characters/hero-b/idle.png');
  assert.equal(entry.kind, 'sprite');
  assert.deepEqual(entry.size, { w: 4, h: 4 });
  assert.equal(entry.source.kind, 'reuse');
  assert.equal(entry.source.url, 'https://example.org/content/fixture-pack');
  assert.equal(entry.source.downloadUrl, 'https://example.org/files/pack.zip#Hero%20B/PNG/idle.png');
  assert.equal(entry.source.license, 'CC0-1.0');
  assert.equal(entry.source.sha256, createHash('sha256').update(readZip(zipBytes).get('Hero B/PNG/idle.png').read()).digest('hex'));
  assert.equal(entry.source.sha256, createHash('sha256').update(readFileSync(pkg.path('game', 'assets', entry.path))).digest('hex'));
  const notices = readFileSync(r.notices, 'utf8');
  assert.match(notices, /## Fixture Pack \(family:fixture-pack\)/);
  assert.match(notices, new RegExp(`sha256 ${zipSha}`));
  assert.match(notices, /Files: game\/assets\/family\/fixture-pack\/characters\/hero-a\/, .*tiles\//);
  assert.deepEqual(checkManifest(pkg).problems, []);
  assert.equal(readFileSync(pkg.path('ga.json'), 'utf8'), before, 'ga.json is left alone');

  const again = await importFamily(pkg, fixtureFamily(), { cache });
  assert.equal(again.added.length, 0);
  assert.equal(again.kept.length, 4);
  assert.equal(readFileSync(r.notices, 'utf8'), notices, 'the credit is written once');
});

test('importFamily --only imports one group; a tampered cache is refused', async (t) => {
  const root = await workspace(t);
  const pkg = initPackage(path.join(root, 'game'));
  const cache = await cacheWithFixture(root);
  const r = await importFamily(pkg, fixtureFamily(), { cache, only: ['tiles'] });
  assert.deepEqual(r.added.map((e) => e.path), ['family/fixture-pack/tiles/dirt.png', 'family/fixture-pack/tiles/grass.png']);
  writeFileSync(path.join(cache, zipSha), Buffer.concat([zipBytes, Buffer.from('x')]));
  await assert.rejects(importFamily(pkg, fixtureFamily(), { cache }), /does not match the pinned sha256/);
});

test('familyArchive downloads once, checks the pin and the content type, and caches by sha256', async (t) => {
  const root = await workspace(t);
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    if (req.url === '/pack.zip') res.writeHead(200, { 'content-type': 'application/zip' }).end(zipBytes);
    else if (req.url === '/page.zip') res.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>');
    else res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cache = path.join(root, 'cache');

  const first = await familyArchive(fixtureFamily(`${base}/pack.zip`), { cache, allowLoopback: true });
  assert.equal(first.cached, false);
  assert.ok(first.bytes.equals(zipBytes));
  assert.ok(readFileSync(path.join(cache, zipSha)).equals(zipBytes));
  const second = await familyArchive(fixtureFamily(`${base}/pack.zip`), { cache, allowLoopback: true });
  assert.equal(second.cached, true);
  assert.deepEqual(requests, ['/pack.zip']);

  const wrong = { ...fixtureFamily(`${base}/pack.zip`), sha256: 'a'.repeat(64) };
  await assert.rejects(familyArchive(wrong, { cache, allowLoopback: true }), /checksum mismatch/);
  assert.equal(existsSync(path.join(cache, 'a'.repeat(64))), false);
  await assert.rejects(familyArchive({ ...fixtureFamily(`${base}/page.zip`), sha256: 'b'.repeat(64) }, { cache, allowLoopback: true }), /HTML page/);
  await assert.rejects(familyArchive({ ...fixtureFamily(`${base}/pack.zip`), sha256: 'c'.repeat(64) }, { cache }), /public address|HTTPS/);
});

test('ga art family lists the families without a package', () => {
  const result = spawnSync(process.execPath, [ga, 'art', 'family'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  for (const f of loadFamilies().families) assert.match(result.stdout, new RegExp(`^${f.id} `, 'm'));
  assert.match(result.stderr, /--only group,group/);
  const unknown = spawnSync(process.execPath, [ga, 'art', 'family', '.', 'no-such-family'], { encoding: 'utf8' });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /unknown family no-such-family/);
});
