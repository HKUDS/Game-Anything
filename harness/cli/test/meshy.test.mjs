// The Meshy mesh adapter, against a scripted Meshy API. No test reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPackage } from '../../core/runtime.mjs';
import { checkManifest, generateAsset, generationReadiness } from '../../tools/assets.mjs';
import { meshyGenerate, meshyImageDataUri, meshyTaskRequest } from '../lib/providers/meshy.mjs';
import { glbSummary } from '../lib/providers/media.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const GLB_URL = 'https://assets.meshy.ai/tasks/task-1/output/model.glb?Expires=1';

// A GLB holding one mesh of two indexed triangles, placed by two nodes.
function glb(gltf = {
  asset: { version: '2.0' }, accessors: [{ count: 6 }, { count: 4 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] }], nodes: [{ mesh: 0 }, { mesh: 0 }],
}) {
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + json.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16, 'ascii');
  return Buffer.concat([header, json]);
}

function reply(body, { status = 200, headers = {} } = {}) {
  return new Response(Buffer.isBuffer(body) ? body : JSON.stringify(body), { status, headers });
}

// Plays the Meshy API in order: create, then each task read, then the GLB download.
function meshyServer(reads, { download = glb(), created = { id: 'task-1', status: 'PENDING' } } = {}) {
  const calls = [];
  const queue = [...reads];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === GLB_URL) return reply(download);
    if (init.method === 'POST') return reply(created, { status: 202, headers: { 'retry-after': '0' } });
    const next = queue.shift();
    if (next instanceof Response) return next;
    if (next instanceof Error) throw next;
    return reply(next, { headers: next.status === 'SUCCEEDED' ? {} : { 'retry-after': '0' } });
  };
  return { calls, fetchImpl };
}
const succeeded = { id: 'task-1', status: 'SUCCEEDED', progress: 100, consumed_credits: 30, output: { model_urls: { glb: GLB_URL } } };
const options = (server, extra = {}) => ({ key: 'synthetic-key', fetchImpl: server.fetchImpl, sleep: async () => {}, ...extra });

function gamePackage(manifest) {
  const root = path.join(mkdtempSync(path.join(os.tmpdir(), 'ga-meshy-')), 'game-package');
  mkdirSync(path.join(root, 'game', 'assets'), { recursive: true });
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({ id: 't', title: 'T', genre: 'puzzle', knowledgeGoal: 'stacking', version: '0', entry: 'game/index.html', art: { line: 'gen' } }));
  if (manifest) {
    for (const a of manifest.assets) writeFileSync(path.join(root, 'game', 'assets', a.path), PNG);
    writeFileSync(path.join(root, 'game', 'assets', 'manifest.json'), JSON.stringify(manifest));
  }
  return loadPackage(root);
}

test('text to 3D sends one textured, remeshed GLB task', () => {
  const { path: route, body } = meshyTaskRequest({ prompt: 'a wooden crate' });
  assert.equal(route, '/openapi/v2/text-to-3d');
  assert.deepEqual(body, { prompt: 'a wooden crate', ai_model: 'latest', should_texture: true, texture_model: 'meshy-7',
    should_remesh: true, target_polycount: 30000, target_formats: ['glb'] });
});

test('image to 3D sends the image and uses the prompt only for the texture', (t) => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'ga-meshy-')), 'crate.png');
  writeFileSync(file, PNG);
  const image = meshyImageDataUri(file);
  assert.match(image, /^data:image\/png;base64,/);
  const { path: route, body } = meshyTaskRequest({ image, texturePrompt: 'weathered oak', model: 'meshy-7.1', polycount: '8000' });
  assert.equal(route, '/openapi/v2/image-to-3d');
  assert.equal(body.image_url, image);
  assert.equal(body.texture_prompt, 'weathered oak');
  assert.equal(body.ai_model, 'meshy-7.1');
  assert.equal(body.target_polycount, 8000);
  assert.equal(body.prompt, undefined);
  assert.throws(() => meshyImageDataUri(path.join(path.dirname(file), 'crate.gif')), /PNG, JPG or WebP/);
});

test('requests Meshy would refuse fail before any call', async () => {
  assert.throws(() => meshyTaskRequest({ prompt: 'x'.repeat(801) }), /up to 800 characters; this one has 801/);
  assert.throws(() => meshyTaskRequest({ prompt: 'crate', polycount: 50 }), /polycount is a whole number/);
  assert.throws(() => meshyTaskRequest({ prompt: 'crate', polycount: '3e4.5' }), /polycount is a whole number/);
  assert.throws(() => meshyTaskRequest({ prompt: '  ' }), /needs --prompt/);
  const server = meshyServer([]);
  await assert.rejects(meshyGenerate({ prompt: 'x'.repeat(900) }, options(server)), /800 characters/);
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(server, { key: '' })), /MESHY_API_KEY is not set/);
  assert.equal(server.calls.length, 0);
});

test('a task is followed on the Tasks route and its GLB downloaded without the key', async () => {
  const server = meshyServer([{ id: 'task-1', status: 'IN_PROGRESS', progress: 40 }, succeeded]);
  const waits = [];
  const r = await meshyGenerate({ prompt: 'a wooden crate' }, options(server, { sleep: async (ms) => { waits.push(ms); } }));
  assert.deepEqual(server.calls.map(({ url }) => url), ['https://api.meshy.ai/openapi/v2/text-to-3d',
    'https://api.meshy.ai/openapi/v2/tasks/task-1', 'https://api.meshy.ai/openapi/v2/tasks/task-1', GLB_URL]);
  assert.equal(server.calls[0].init.headers.authorization, 'Bearer synthetic-key');
  assert.equal(JSON.parse(server.calls[0].init.body).prompt, 'a wooden crate');
  assert.equal(server.calls[3].init.headers, undefined);
  assert.deepEqual(waits, [0, 0]);
  assert.deepEqual({ taskId: r.taskId, triangles: r.summary.triangles, credits: r.credits, model: r.model },
    { taskId: 'task-1', triangles: 4, credits: 30, model: 'latest' });
  assert.ok(r.body.equals(glb()));
});

test('Meshy failures say what to fix', async () => {
  const failed = { id: 'task-1', status: 'FAILED', task_error: { message: 'The prompt was rejected.' } };
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(meshyServer([failed]))), /task-1 failed: The prompt was rejected/);
  const unauthorized = { fetchImpl: async () => reply({ code: 'unauthorized', message: 'Invalid API key' }, { status: 401 }) };
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(unauthorized)), /HTTP 401 unauthorized: Invalid API key\. Check MESHY_API_KEY/);
  const noCredits = { fetchImpl: async () => reply({ code: 'insufficient_credits' }, { status: 402 }) };
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(noCredits)), /credits and plan/);
  const noLink = { ...succeeded, output: { model_urls: { glb: 'http://insecure.example/model.glb' } } };
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(meshyServer([noLink]))), /no GLB link/);
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(meshyServer([succeeded], { download: PNG }))),
    /task task-1 succeeded but the download is not a complete glTF 2.0 binary.*read it again at https:\/\/api\.meshy\.ai\/openapi\/v2\/tasks\/task-1/);
});

test('dropped reads and rate limits while waiting are retried, client errors are not', async () => {
  const flaky = meshyServer([new TypeError('fetch failed'), reply({ message: 'busy' }, { status: 503 }),
    reply({ code: 'rate_limit_exceeded' }, { status: 429 }), succeeded]);
  assert.equal((await meshyGenerate({ prompt: 'crate' }, options(flaky))).taskId, 'task-1');
  const gone = meshyServer([reply({ code: 'request_invalid', message: 'no such task' }, { status: 400 })]);
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(gone)), /HTTP 400 request_invalid: no such task \(Meshy task task-1\)/);
  const down = meshyServer(Array.from({ length: 4 }, () => new TypeError('fetch failed')));
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(down)), /fetch failed \(Meshy task task-1\)/);
});

test('a task that outlives the deadline names where to read it later', async () => {
  let clock = 0;
  const running = meshyServer(Array.from({ length: 10 }, () => ({ id: 'task-1', status: 'IN_PROGRESS' })));
  await assert.rejects(meshyGenerate({ prompt: 'crate' }, options(running, {
    timeoutMs: 60_000, now: () => clock, sleep: async () => { clock += 25_000; },
  })), /did not finish within 1 min; it keeps running, so read it later at https:\/\/api\.meshy\.ai\/openapi\/v2\/tasks\/task-1/);
});

test('GLB summary counts placed triangles and rejects other files', () => {
  assert.deepEqual(glbSummary(glb()), { triangles: 4, meshes: 1 });
  const strip = glb({ asset: { version: '2.0' }, accessors: [{ count: 5 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 5 }] }] });
  assert.deepEqual(glbSummary(strip), { triangles: 3, meshes: 1 });
  const truncated = glb().subarray(0, 30);
  assert.throws(() => glbSummary(truncated), /not a complete glTF 2.0 binary/);
});

// Runs generateAsset against the scripted API with a synthetic key in the environment.
function useMeshy(t, reads = [succeeded]) {
  t.mock.method(console, 'error', () => {});
  const server = meshyServer(reads);
  t.mock.method(globalThis, 'fetch', server.fetchImpl);
  const previous = process.env.MESHY_API_KEY;
  process.env.MESHY_API_KEY = 'synthetic-key';
  t.after(() => { if (previous === undefined) delete process.env.MESHY_API_KEY; else process.env.MESHY_API_KEY = previous; });
  return server;
}
const readManifest = (pkg) => JSON.parse(readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8')).assets;
const hero = { path: 'hero.png', kind: 'sprite', size: { w: 1, h: 1 }, anchor: true,
  source: { kind: 'generated', provider: 'openai', prompt: 'chunky toon props, warm palette', license: 'openai terms' } };

test('ga assets gen --provider meshy writes a GLB and a manifest entry that passes the asset check', async (t) => {
  const server = useMeshy(t);

  const pkg = gamePackage();
  await assert.rejects(generateAsset(pkg, { provider: 'meshy', prompt: 'crate', out: 'props/crate.glb' }), /paid call.*--yes/);
  await assert.rejects(generateAsset(pkg, { provider: 'meshy', prompt: 'crate', out: 'props/crate.png', yes: true }), /--out ends in \.glb/);
  await assert.rejects(generateAsset(pkg, { provider: 'meshy', prompt: 'crate', out: 'crate.glb', params: ['polycount=50'], yes: true }), /polycount is from 100 to 300000/);
  await assert.rejects(generateAsset(pkg, { provider: 'openai', prompt: 'crate', out: 'crate.png', params: ['polycount=9000'], yes: true }), /openai has no parameter polycount/);
  await assert.rejects(generateAsset(pkg, { provider: 'openai', image: 'x.png', out: 'crate.png', yes: true }), /openai takes no --image/);
  assert.equal(server.calls.length, 0);

  const r = await generateAsset(pkg, { provider: 'meshy', prompt: 'a wooden crate', out: 'props/crate.glb', yes: true });
  assert.deepEqual({ triangles: r.triangles, summary: r.summary }, { triangles: 4, summary: '30 credits, task task-1' });
  assert.ok(readFileSync(pkg.path('game', 'assets', 'props', 'crate.glb')).equals(glb()));
  const [entry] = JSON.parse(readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8')).assets;
  assert.equal(entry.kind, 'model');
  assert.equal(entry.triangles, 4);
  assert.equal(entry.anchor, true);
  assert.equal(entry.source.provider, 'meshy');
  assert.equal(entry.source.prompt, 'a wooden crate');
  assert.equal(entry.source.termsUrl, 'https://www.meshy.ai/terms-of-use');
  assert.equal(entry.source.taskId, 'task-1');
  assert.deepEqual(checkManifest(pkg).problems, []);
});

test('a model made from the generated hero image derives from that hero, however the path is given', async (t) => {
  for (const image of ['hero.png', path.join('game', 'assets', 'hero.png'), 'absolute']) {
    const server = useMeshy(t);
    const pkg = gamePackage({ version: 1, assets: [hero] });
    const given = image === 'absolute' ? pkg.path('game', 'assets', 'hero.png') : image;
    const cwd = process.cwd();
    process.chdir(pkg.path());
    try {
      await generateAsset(pkg, { provider: 'meshy', image: given, prompt: 'painted wood', out: 'hero.glb', yes: true });
    } finally { process.chdir(cwd); }
    const body = JSON.parse(server.calls[0].init.body);
    assert.equal(server.calls[0].url, 'https://api.meshy.ai/openapi/v2/image-to-3d');
    assert.match(body.image_url, /^data:image\/png;base64,/);
    // The image carries the look; the prompt stays the person's own words for the texture.
    assert.equal(body.texture_prompt, 'painted wood');
    const model = readManifest(pkg).find((a) => a.path === 'hero.glb');
    assert.equal(model.derivedFrom, 'hero.png', `--image ${image}`);
    assert.equal(model.anchor, undefined);
    assert.equal(model.source.prompt, 'Image to 3D from hero.png. Texture: painted wood');
    assert.deepEqual(model.source.input, { path: 'hero.png', kind: 'generated', license: 'openai terms' });
    assert.deepEqual(checkManifest(pkg).problems, []);
    t.mock.restoreAll();
  }
});

test('a text-to-3d model in a set with a hero must derive from it, and the hero image guides its texture', async (t) => {
  const server = useMeshy(t);
  const pkg = gamePackage({ version: 1, assets: [hero] });
  await assert.rejects(generateAsset(pkg, { provider: 'meshy', prompt: 'crate', out: 'crate.glb', yes: true }),
    /already has the generated hero hero\.png: pass --derived-from hero\.png/);
  await assert.rejects(generateAsset(pkg, { provider: 'meshy', prompt: 'crate', out: 'crate.glb', derivedFrom: 'missing.png', yes: true }),
    /--derived-from missing\.png must name a generated entry/);
  assert.equal(server.calls.length, 0);
  await generateAsset(pkg, { provider: 'meshy', prompt: 'a wooden crate', out: 'crate.glb', derivedFrom: 'hero.png', yes: true });
  const body = JSON.parse(server.calls[0].init.body);
  assert.equal(body.prompt, 'a wooden crate');
  assert.match(body.texture_image_url, /^data:image\/png;base64,/);
  assert.equal(body.texture_prompt, undefined);
  const model = readManifest(pkg).find((a) => a.path === 'crate.glb');
  assert.equal(model.derivedFrom, 'hero.png');
  assert.equal(model.source.prompt, 'a wooden crate. Texture guided by hero.png');
  assert.equal(readManifest(pkg).filter((a) => a.anchor).length, 1);
  assert.deepEqual(checkManifest(pkg).problems, []);
});

test('a model made from an open-licence image keeps that image\'s rights in its provenance', async (t) => {
  useMeshy(t);
  const prop = { path: 'lamp.png', kind: 'sprite', size: { w: 1, h: 1 },
    source: { kind: 'pack', license: 'CC0', author: 'Kenney', url: 'https://kenney.nl/assets' } };
  const pkg = gamePackage({ version: 1, assets: [prop] });
  await generateAsset(pkg, { provider: 'meshy', image: 'lamp.png', out: 'lamp.glb', yes: true });
  const model = readManifest(pkg).find((a) => a.path === 'lamp.glb');
  assert.deepEqual(model.source.input, { path: 'lamp.png', kind: 'pack', license: 'CC0', author: 'Kenney', url: 'https://kenney.nl/assets' });
  assert.equal(model.source.prompt, 'Image to 3D from lamp.png');
});

test('generation readiness lists Meshy as a mesh provider without echoing the key', async () => {
  const gen = await generationReadiness({ MESHY_API_KEY: 'synthetic-test-key' });
  assert.equal(gen.cli.ok, true);
  assert.deepEqual(gen.cli.providers.find(({ provider }) => provider === 'meshy'),
    { provider: 'meshy', media: 'mesh', key: 'MESHY_API_KEY', configured: true });
  assert.doesNotMatch(JSON.stringify(gen), /synthetic-test-key/);
});
