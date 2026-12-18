import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { licenseFromUrl, noticesFile, searchAssets, searchSources, spdxLicense, useAsset } from '../lib/art-search.mjs';
import { assetAttribution, checkManifest, loadManifest } from '../../tools/assets.mjs';
import { loadPackage } from '../../core/runtime.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ga = path.join(here, '..', 'ga.mjs');
const fixtures = path.join(here, 'fixtures', 'art-search');
const recorded = (name) => JSON.parse(readFileSync(path.join(fixtures, name), 'utf8'));

// Serves the recorded responses by host and path; `override` replaces any route.
function fakeFetch(override = {}) {
  const calls = [];
  const fetch = async (href, init = {}) => {
    const url = new URL(href);
    calls.push({ url, headers: init.headers ?? {} });
    const route = `${url.host}${url.pathname}`;
    let body;
    if (Object.hasOwn(override, route)) body = override[route];
    else if (route === 'api.openverse.org/v1/images/') {
      body = recorded(url.searchParams.get('extension') === 'png' ? 'openverse-images-png.json' : 'openverse-images.json');
    } else if (route === 'api.openverse.org/v1/audio/') {
      body = recorded(url.searchParams.get('category') === 'music' ? 'openverse-audio-music.json' : 'openverse-audio.json');
    } else if (route === 'api.polyhaven.com/assets') {
      body = recorded(`polyhaven-assets-${url.searchParams.get('type')}.json`);
    } else if (route.startsWith('api.polyhaven.com/files/')) {
      try { body = recorded(`polyhaven-files-${route.split('/').at(-1)}.json`); } catch { body = 404; }
    } else if (route === 'ambientcg.com/api/v2/full_json') body = recorded('ambientcg-full_json.json');
    else if (route === 'freesound.org/apiv2/search/') body = recorded('freesound-search.json');
    else body = 404;
    if (typeof body === 'number') return new Response('{}', { status: body });
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

const env = {};
const withKey = { FREESOUND_API_KEY: 'test-key' };
const ids = (results) => results.map((result) => result.id);

test('licence mapping keeps open licences and drops NC, ND, sampling and unknown ones', () => {
  assert.equal(spdxLicense('cc0', '1.0'), 'CC0-1.0');
  assert.equal(spdxLicense('pdm', '1.0'), 'public domain');
  assert.equal(spdxLicense('by', '2.0'), 'CC-BY-2.0');
  assert.equal(spdxLicense('BY-SA', '3.0'), 'CC-BY-SA-3.0');
  assert.equal(spdxLicense('by', '4.0'), 'CC-BY-4.0');
  for (const [code, version] of [['by-nc', '4.0'], ['by-nd', '4.0'], ['by-nc-sa', '2.0'], ['by-nc-nd', '3.0'],
    ['sampling+', '1.0'], ['nc-sampling+', '1.0'], ['by', '2.1'], ['', ''], ['gpl', '3.0']]) {
    assert.equal(spdxLicense(code, version), null, `${code} ${version}`);
  }
  assert.equal(licenseFromUrl('http://creativecommons.org/publicdomain/zero/1.0/'), 'CC0-1.0');
  assert.equal(licenseFromUrl('https://creativecommons.org/licenses/by/4.0/'), 'CC-BY-4.0');
  assert.equal(licenseFromUrl('https://creativecommons.org/licenses/by-sa/3.0/'), 'CC-BY-SA-3.0');
  assert.equal(licenseFromUrl('https://creativecommons.org/publicdomain/mark/1.0/'), 'public domain');
  assert.equal(licenseFromUrl('http://creativecommons.org/licenses/by-nc/3.0/'), null);
  assert.equal(licenseFromUrl('http://creativecommons.org/licenses/sampling+/1.0/'), null);
  assert.equal(licenseFromUrl('https://example.org/licenses/by/4.0/'), null);
});

test('searchSources says which sources work now and why', () => {
  const status = Object.fromEntries(searchSources(env).map((row) => [row.source, row]));
  assert.deepEqual(Object.keys(status).sort(), ['ambientcg', 'freesound', 'openverse', 'polyhaven']);
  assert.equal(status.freesound.ok, false);
  assert.match(status.freesound.why, /set FREESOUND_API_KEY/);
  for (const source of ['openverse', 'polyhaven', 'ambientcg']) assert.equal(status[source].ok, true, source);
  assert.equal(searchSources(withKey).find((row) => row.source === 'freesound').ok, true);
  assert.equal(searchSources({ FREESOUND_API_KEY: '  ' }).find((row) => row.source === 'freesound').ok, false);
});

test('image search maps Openverse licences, drops NC and ND results and asks politely', async () => {
  const { fetch, calls } = fakeFetch();
  const results = await searchAssets('treasure chest', { kind: 'image', fetch, env });
  assert.deepEqual(ids(results), ['openverse:7cbcf52b-3b1c-42a9-87b2-7886a668abf8',
    'openverse:25104d56-3732-4dc3-bba0-4cc93ebba79f', 'openverse:cc875675-a26b-4725-a7ec-0a819068bf08',
    'openverse:b6aff70f-6ce8-40ab-b770-f14d17ea06a8']);
  assert.equal(results.length, 4);
  assert.deepEqual(results.map((r) => r.license), ['CC-BY-2.0', 'CC-BY-SA-2.0', 'CC-BY-2.0', 'CC-BY-SA-2.0']);
  assert.ok(!results.some((r) => /nc|nd/i.test(r.license)));
  assert.deepEqual(results[0], {
    id: 'openverse:7cbcf52b-3b1c-42a9-87b2-7886a668abf8', source: 'openverse', kind: 'image',
    title: 'Treasure Chest', author: 'TommyClicks', license: 'CC-BY-2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    pageUrl: 'https://www.flickr.com/photos/40201205@N06/4109922972',
    downloadUrl: 'https://live.staticflickr.com/2615/4109922972_7aa1abb7a8_b.jpg',
    preview: 'https://api.openverse.org/v1/images/7cbcf52b-3b1c-42a9-87b2-7886a668abf8/thumb/', format: 'jpg',
  });
  assert.equal(calls.length, 1);
  const [{ url, headers }] = calls;
  assert.equal(url.searchParams.get('q'), 'treasure chest');
  assert.equal(url.searchParams.get('page_size'), '12');
  assert.equal(url.searchParams.get('license'), 'cc0,pdm,by,by-sa');
  assert.equal(headers['user-agent'], 'game-anything-asset-search');
  assert.equal(headers.authorization, undefined);
  assert.equal((await searchAssets('chest', { kind: 'image', limit: 40, fetch, env }), calls.at(-1).url.searchParams.get('page_size')), '20');
});

test('kind decides the sources, the request filters and which formats survive', async () => {
  const sprite = fakeFetch();
  const sprites = await searchAssets('coin', { kind: 'sprite', fetch: sprite.fetch, env: withKey });
  assert.deepEqual(sprite.calls.map(({ url }) => url.host), ['api.openverse.org']);
  assert.equal(sprite.calls[0].url.searchParams.get('extension'), 'png');
  assert.deepEqual(sprites.map((r) => [r.format, r.license]),
    [['png', 'CC-BY-SA-3.0'], ['png', 'CC0-1.0'], ['png', 'CC-BY-SA-3.0']]);

  // A sprite search that gets JPEG photos back returns nothing rather than an unusable sprite.
  const photos = fakeFetch({ 'api.openverse.org/v1/images/': recorded('openverse-images.json') });
  assert.deepEqual(await searchAssets('coin', { kind: 'sprite', fetch: photos.fetch, env }), []);

  const model = fakeFetch();
  const models = await searchAssets('wooden crate 01', { kind: 'model', limit: 1, fetch: model.fetch, env });
  assert.deepEqual(model.calls.map(({ url }) => `${url.host}${url.pathname}${url.search}`),
    ['api.polyhaven.com/assets?type=models', 'api.polyhaven.com/files/wooden_crate_01']);
  assert.equal(models.length, 1);
  const [crate] = models;
  assert.equal(crate.id, 'polyhaven:wooden_crate_01');
  assert.equal(crate.license, 'CC0-1.0');
  assert.equal(crate.author, 'James Ray Cock');
  assert.equal(crate.pageUrl, 'https://polyhaven.com/a/wooden_crate_01');
  assert.equal(crate.format, 'gltf');
  assert.match(crate.downloadUrl, /\/gltf\/1k\/wooden_crate_01\/wooden_crate_01_1k\.gltf$/);
  assert.deepEqual(crate.includes.map((file) => file.path).sort(), ['textures/wooden_crate_01_arm_1k.jpg',
    'textures/wooden_crate_01_diff_1k.jpg', 'textures/wooden_crate_01_nor_gl_1k.jpg', 'wooden_crate_01.bin']);
  assert.equal(crate.size, 5612 + crate.includes.reduce((sum, file) => sum + file.size, 0));
  assert.equal('resolve' in crate, false);

  const hdri = fakeFetch();
  const skies = await searchAssets('partly cloudy', { kind: 'hdri', limit: 1, fetch: hdri.fetch, env });
  assert.deepEqual(skies.map((r) => [r.id, r.format, r.size]), [['polyhaven:kloofendal_48d_partly_cloudy_puresky', 'hdr', 1435119]]);
  assert.match(skies[0].downloadUrl, /_1k\.hdr$/);
  assert.deepEqual(hdri.calls.map(({ url }) => url.host), ['api.polyhaven.com', 'ambientcg.com', 'api.polyhaven.com']);
  assert.equal(hdri.calls[1].url.searchParams.get('type'), 'HDRI');

  const none = fakeFetch();
  await assert.rejects(searchAssets('x', { kind: 'video', fetch: none.fetch, env }), /kind must be one of/);
  await assert.rejects(searchAssets(' ', { kind: 'image', fetch: none.fetch, env }), /needs a query/);
  assert.equal(none.calls.length, 0);
});

test('texture results interleave sources by rank and only resolve files for returned results', async () => {
  const { fetch, calls } = fakeFetch();
  const results = await searchAssets('wood floor deck', { kind: 'texture', limit: 3, fetch, env });
  assert.deepEqual(ids(results), ['polyhaven:wood_floor_deck', 'ambientcg:Wood099', 'ambientcg:Wood098']);
  assert.deepEqual(results[0].includes.map((file) => file.path),
    ['wood_floor_deck_nor_gl_1k.jpg', 'wood_floor_deck_arm_1k.jpg']);
  assert.match(results[0].downloadUrl, /wood_floor_deck_diff_1k\.jpg$/);
  assert.deepEqual([results[1].format, results[1].license, results[1].author, results[1].pageUrl, results[1].downloadUrl],
    ['zip', 'CC0-1.0', 'ambientCG', 'https://ambientcg.com/a/Wood099', 'https://ambientcg.com/get?file=Wood099_1K-JPG.zip']);
  // The third slot belongs to Poly Haven's second hit, whose files are not recorded: it is dropped
  // with an error and the next candidate (ambientCG's second hit) fills the slot.
  assert.deepEqual(results.errors.map((error) => error.source), ['polyhaven']);
  const files = calls.filter(({ url }) => url.pathname.startsWith('/files/')).map(({ url }) => url.pathname);
  assert.deepEqual(files, ['/files/wood_floor_deck', '/files/old_wood_floor']);
});

test('sound search interleaves Freesound and Openverse, drops duplicates and keeps the key out of URLs', async () => {
  const { fetch, calls } = fakeFetch();
  const results = await searchAssets('coin', { kind: 'sound', fetch, env: withKey });
  // Openverse's "Coin GET!" and "Video Game Coin" are the same Freesound pages, so only one copy stays.
  assert.deepEqual(ids(results), ['freesound:242857', 'freesound:415083', 'openverse:6b689584-cecf-46b3-b65d-818be8e405aa']);
  assert.deepEqual(results.map((r) => r.license), ['CC0-1.0', 'CC-BY-4.0', 'CC0-1.0']);
  assert.equal(results[0].downloadUrl, 'https://cdn.freesound.org/previews/242/242857_4284968-hq.ogg');
  assert.equal(results[0].format, 'ogg');
  assert.match(results[0].note, /HQ preview/);
  assert.match(results[2].note, /HQ preview/);
  const freesound = calls.find(({ url }) => url.host === 'freesound.org');
  assert.equal(freesound.headers.authorization, 'Token test-key');
  assert.ok(calls.every(({ url }) => !url.href.includes('test-key')));
  assert.equal(calls.find(({ url }) => url.host === 'api.openverse.org').headers.authorization, undefined);

  const music = fakeFetch();
  const tracks = await searchAssets('battle', { kind: 'music', fetch: music.fetch, env });
  assert.deepEqual(music.calls.map(({ url }) => url.host), ['api.openverse.org']);
  assert.equal(music.calls[0].url.searchParams.get('category'), 'music');
  assert.deepEqual(tracks.map((r) => [r.format, r.license]),
    [['mp3', 'CC-BY-SA-2.0'], ['mp3', 'CC-BY-SA-2.5'], ['mp3', 'CC-BY-SA-3.0']]);
});

test('a failing source is reported while the others still return', async () => {
  const { fetch } = fakeFetch({ 'api.polyhaven.com/assets': 500 });
  const results = await searchAssets('wood', { kind: 'texture', fetch, env });
  assert.deepEqual(ids(results), ['ambientcg:Wood099', 'ambientcg:Wood098']);
  assert.deepEqual(results.errors, [{ source: 'polyhaven', error: 'api.polyhaven.com returned HTTP 500' }]);
  const thrown = await searchAssets('coin', {
    kind: 'sound', env: withKey,
    fetch: async (href, init) => {
      if (new URL(href).host === 'freesound.org') throw new Error('network down');
      return fakeFetch().fetch(href, init);
    },
  });
  assert.equal(thrown.length, 3);
  assert.ok(thrown.every((r) => r.source === 'openverse'));
  assert.deepEqual(thrown.errors, [{ source: 'freesound', error: 'network down' }]);
});

// ---------- useAsset ----------

async function workspace(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-art-search-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

function initPackage(dir) {
  const result = spawnSync(process.execPath, [ga, 'init', dir, '--id', 't', '--title', 'T'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return loadPackage(dir);
}

async function assetServer(t) {
  const files = {
    '/chest.jpg': ['image/jpeg', Buffer.from('jpeg bytes')],
    '/crate.gltf': ['model/gltf+json', Buffer.from('{"asset":{"version":"2.0"}}')],
    '/crate.bin': ['application/octet-stream', Buffer.from('binary')],
    '/diff.jpg': ['image/jpeg', Buffer.from('diffuse')],
    '/coin.ogg': ['audio/ogg', Buffer.from('OggS fixture')],
  };
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    const file = files[new URL(req.url, 'http://localhost').pathname];
    if (!file) { res.writeHead(404).end('missing'); return; }
    res.writeHead(200, { 'content-type': file[0] }).end(file[1]);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { base: `http://127.0.0.1:${server.address().port}`, requests, files };
}

async function firstResult(query, kind, options = {}) {
  const [result] = await searchAssets(query, { kind, limit: 1, fetch: fakeFetch().fetch, env: withKey, ...options });
  return result;
}

test('useAsset downloads through fetchAsset, records a reuse entry and credits a CC-BY result', async (t) => {
  const root = await workspace(t);
  const pkg = initPackage(path.join(root, 'game-package'));
  const { base, requests, files } = await assetServer(t);
  assert.deepEqual(checkManifest(pkg).problems, []);
  const found = await firstResult('treasure chest', 'image');
  const result = { ...found, downloadUrl: `${base}/chest.jpg` };

  const used = await useAsset(pkg, result, { allowLoopback: true });
  assert.equal(used.entry.path, 'openverse/treasure-chest-7cbcf52b-3b1.jpg');
  assert.equal(used.file, pkg.path('game', 'assets', 'openverse', 'treasure-chest-7cbcf52b-3b1.jpg'));
  assert.deepEqual(readFileSync(used.file), files['/chest.jpg'][1]);
  assert.deepEqual(used.entry.source, {
    kind: 'reuse', url: 'https://www.flickr.com/photos/40201205@N06/4109922972', author: 'TommyClicks',
    license: 'CC-BY-2.0', downloadUrl: `${base}/chest.jpg`, at: used.entry.source.at,
  });
  assert.equal(used.entry.kind, 'texture');
  assert.ok(loadManifest(pkg).assets.some((asset) => asset.path === used.entry.path));
  assert.equal(used.notices, pkg.path('THIRD_PARTY_NOTICES.md'));
  const notices = readFileSync(used.notices, 'utf8');
  assert.equal(notices, [
    '# Third-party notices', '',
    `## Treasure Chest (${result.id})`, '',
    'TommyClicks · https://www.flickr.com/photos/40201205@N06/4109922972 · CC-BY-2.0', '',
    'Licence: https://creativecommons.org/licenses/by/2.0/', '',
    'Files: game/assets/openverse/treasure-chest-7cbcf52b-3b1.jpg', '',
  ].join('\n'));
  assert.deepEqual(checkManifest(pkg).problems, []);

  // Second use of the same result: no request, no change to the ledger, notices or file.
  const manifestBefore = readFileSync(pkg.path('game', 'assets', 'manifest.json'));
  const again = await useAsset(pkg, result, { allowLoopback: true });
  assert.deepEqual(again.entry, used.entry);
  assert.equal(again.file, used.file);
  assert.deepEqual(readFileSync(pkg.path('game', 'assets', 'manifest.json')), manifestBefore);
  assert.equal(readFileSync(used.notices, 'utf8'), notices);
  assert.equal(requests.length, 1);

  // Without the notice the asset gate fails, so the credit is load-bearing.
  writeFileSync(used.notices, '# Third-party notices\n');
  assert.match(checkManifest(pkg).problems.join('\n'), /CC-BY-2\.0 attribution .*THIRD_PARTY_NOTICES\.md/);
});

test('useAsset brings a multi-file model, notes Freesound previews and appends to the enclosing notices', async (t) => {
  const root = await workspace(t);
  const workspaceNotices = path.join(root, 'THIRD_PARTY_NOTICES.md');
  writeFileSync(workspaceNotices, '# Notices\n\n## Existing\nSomeone · https://example.org · MIT\n');
  await mkdir(path.join(root, 'games'));
  const pkg = initPackage(path.join(root, 'games', 'yard'));
  const { base } = await assetServer(t);

  const found = await firstResult('wooden crate 01', 'model');
  const crate = {
    ...found, downloadUrl: `${base}/crate.gltf`,
    includes: [{ path: 'wooden_crate_01.bin', url: `${base}/crate.bin` }, { path: 'textures/diff_1k.jpg', url: `${base}/diff.jpg` }],
  };
  const model = await useAsset(pkg, crate, { allowLoopback: true });
  assert.equal(model.notices, workspaceNotices);
  assert.deepEqual(model.files.map(({ entry }) => [entry.path, entry.kind]), [
    ['polyhaven/wooden_crate_01/crate.gltf', 'model'],
    ['polyhaven/wooden_crate_01/wooden_crate_01.bin', 'model'],
    ['polyhaven/wooden_crate_01/textures/diff_1k.jpg', 'texture'],
  ]);
  assert.ok(model.files.every(({ entry }) => entry.source.kind === 'reuse' && entry.source.license === 'CC0-1.0' &&
    entry.source.url === 'https://polyhaven.com/a/wooden_crate_01'));

  const coin = { ...(await firstResult('coin', 'sound')), downloadUrl: `${base}/coin.ogg` };
  assert.equal(coin.id, 'freesound:242857');
  const sound = await useAsset(pkg, coin, { allowLoopback: true });
  assert.equal(sound.entry.kind, 'audio');
  assert.equal(sound.entry.path, 'freesound/coin-get-242857.ogg');
  assert.match(sound.entry.source.note, /HQ preview, not the original/);
  assert.match(loadManifest(pkg).assets.find((asset) => asset.path === sound.entry.path).source.note, /HQ preview/);

  const notices = readFileSync(workspaceNotices, 'utf8');
  assert.ok(notices.startsWith('# Notices\n\n## Existing\nSomeone · https://example.org · MIT\n\n## Wooden Crate 01 (polyhaven:wooden_crate_01)\n'));
  assert.match(notices, /James Ray Cock · https:\/\/polyhaven\.com\/a\/wooden_crate_01 · CC0-1\.0/);
  assert.match(notices, /Files: games\/yard\/game\/assets\/polyhaven\/wooden_crate_01\/crate\.gltf, games\/yard\/game\/assets\/polyhaven\/wooden_crate_01\/wooden_crate_01\.bin/);
  assert.match(notices, /## Coin GET! \(freesound:242857\)\n\nplasterbrain · https:\/\/freesound\.org\/people\/plasterbrain\/sounds\/242857\/ · CC0-1\.0/);
  assert.match(notices, /Freesound HQ preview, not the original upload/);
  assert.equal(existsSync(pkg.path('THIRD_PARTY_NOTICES.md')), false);
  assert.deepEqual(checkManifest(pkg).problems, []);

  const before = readFileSync(workspaceNotices, 'utf8');
  await useAsset(pkg, crate, { allowLoopback: true });
  await useAsset(pkg, coin, { allowLoopback: true });
  assert.equal(readFileSync(workspaceNotices, 'utf8'), before);
});

test('useAsset refuses zip archives and restricted licences before downloading', async (t) => {
  const root = await workspace(t);
  const pkg = initPackage(path.join(root, 'p'));
  const { base, requests } = await assetServer(t);
  const zip = (await searchAssets('wood', { kind: 'texture', fetch: fakeFetch({ 'api.polyhaven.com/assets': {} }).fetch, env }))[0];
  assert.equal(zip.format, 'zip');
  await assert.rejects(useAsset(pkg, zip, { allowLoopback: true }), /zip archive.*ga assets import/);
  const restricted = { ...(await firstResult('treasure chest', 'image')), license: 'CC-BY-NC-2.0', downloadUrl: `${base}/chest.jpg` };
  await assert.rejects(useAsset(pkg, restricted, { allowLoopback: true }), /unsupported asset licence/);
  await assert.rejects(useAsset(pkg, { ...restricted, author: '' }, { allowLoopback: true }), /missing author/);
  assert.equal(requests.length, 0);
  assert.equal(loadManifest(pkg).assets.some((asset) => asset.source?.kind === 'reuse' && /openverse|ambientcg/.test(asset.path)), false);
});

test('live: Openverse and Poly Haven answer real queries', { skip: process.env.GA_LIVE_SEARCH !== '1' && 'set GA_LIVE_SEARCH=1' }, async (t) => {
  for (const [query, kind] of [['treasure chest', 'image'], ['wooden crate', 'model'], ['coin', 'sound']]) {
    const results = await searchAssets(query, { kind, limit: 4, env: {} });
    t.diagnostic(`${kind} "${query}": ${results.length} results, errors ${JSON.stringify(results.errors)}`);
    for (const r of results) t.diagnostic(`  ${r.id} | ${r.license} | ${r.format} | ${r.author} | ${r.downloadUrl}`);
    assert.deepEqual(results.errors, []);
    assert.ok(results.length > 0, `${kind} search returned nothing`);
    for (const r of results) {
      assert.match(r.license, /^(?:CC0-1\.0|CC-BY(?:-SA)?-\d\.\d|public domain)$/);
      assert.match(r.downloadUrl, /^https:\/\//);
    }
  }
});

test('a scratch import cannot write credits into the enclosing catalogue', async (t) => {
  const root = await workspace(t);
  writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), '# Catalogue');
  const pkg = initPackage(path.join(root, '.ga-tmp', 'trial', 'yard'));
  assert.equal(noticesFile(pkg), pkg.path('THIRD_PARTY_NOTICES.md'));
});

test('detached QA evidence cannot replace package attribution', async (t) => {
  const root = await workspace(t);
  const game = path.join(root, 'game-pkg');
  initPackage(game);
  const evidenceDir = path.join(root, 'evidence');
  await mkdir(evidenceDir);
  const pkg = loadPackage(game, { evidenceDir });
  const source = { author: 'Example', url: 'https://example.org/item', license: 'CC-BY-4.0' };
  const credit = '## Item\nExample · https://example.org/item · CC-BY-4.0\n';
  writeFileSync(path.join(evidenceDir, 'THIRD_PARTY_NOTICES.md'), credit);
  const notice = path.join(game, 'THIRD_PARTY_NOTICES.md');
  writeFileSync(notice, '# Empty\n');
  assert.equal(noticesFile(pkg), notice);
  assert.match(assetAttribution(pkg)(source), /needs the author/);
  writeFileSync(notice, credit);
  assert.equal(assetAttribution(pkg)(source), null);
});
