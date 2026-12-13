// The Atlas Cloud image provider, against a scripted Atlas Cloud API. No test reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPackage } from '../lib/runtime.mjs';
import { generateAsset } from '../lib/assets.mjs';
import { atlasCloudImage, ATLASCLOUD_DEFAULT_MODEL } from '../lib/providers/atlascloud.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const API = 'https://api.atlascloud.ai/api/v1';
const IMAGE_URL = 'https://cdn.example.com/outputs/pred-1.png';

function reply(body, { status = 200 } = {}) {
  return new Response(Buffer.isBuffer(body) ? body : JSON.stringify(body), { status });
}
const prediction = (status, extra = {}) => ({ code: 200, message: 'success', data: { id: 'pred-1', status, outputs: [], ...extra } });
const completed = prediction('completed', { outputs: [IMAGE_URL] });

// Plays the Atlas Cloud API in order: the create call, then each prediction read, then the image download.
function atlasServer(reads, { created = prediction('processing'), download = PNG } = {}) {
  const calls = [];
  const queue = [...reads];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === IMAGE_URL) return download instanceof Response ? download : reply(download);
    if (init.method === 'POST') return created instanceof Response ? created : reply(created);
    const next = queue.shift();
    if (next instanceof Response) return next;
    if (next instanceof Error) throw next;
    return reply(next);
  };
  return { calls, fetchImpl };
}
const options = (server, extra = {}) => ({ key: 'synthetic-key', fetchImpl: server.fetchImpl, sleep: async () => {}, ...extra });

function gamePackage() {
  const root = path.join(mkdtempSync(path.join(os.tmpdir(), 'ga-atlascloud-')), 'game-package');
  mkdirSync(path.join(root, 'game', 'assets'), { recursive: true });
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({ id: 't', title: 'T', genre: 'puzzle', knowledgeGoal: 'x', version: '0', entry: 'game/index.html', art: { line: 'gen' } }));
  return loadPackage(root);
}

test('one prediction is created, read until completed, and its image downloaded without the key', async () => {
  const server = atlasServer([prediction('processing'), completed]);
  const r = await atlasCloudImage({ prompt: 'a red mushroom', size: '2048*2048', format: 'png' }, options(server));
  assert.ok(r.body.equals(PNG));
  assert.equal(r.id, 'pred-1');
  assert.equal(r.model, ATLASCLOUD_DEFAULT_MODEL);
  const [create, ...rest] = server.calls;
  assert.equal(create.url, `${API}/model/generateImage`);
  assert.equal(create.init.headers.authorization, 'Bearer synthetic-key');
  assert.deepEqual(JSON.parse(create.init.body), { model: ATLASCLOUD_DEFAULT_MODEL, prompt: 'a red mushroom', size: '2048*2048', output_format: 'png' });
  assert.deepEqual(rest.map(({ url }) => url), [`${API}/model/prediction/pred-1`, `${API}/model/prediction/pred-1`, IMAGE_URL]);
  assert.equal(rest.at(-1).init.headers, undefined);
});

test('a failed prediction, an error envelope, a bad size and a lost download each say why', async () => {
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer([prediction('failed', { error: 'content policy' })]))),
    /prediction pred-1 failed: content policy/);
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer([], { created: reply({ code: 401, msg: 'invalid token' }, { status: 401 }) }))),
    /HTTP 401: invalid token\. Check ATLASCLOUD_API_KEY/);
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer([], { created: { code: 400, message: 'size not supported' } }))),
    /HTTP 400: size not supported/);
  await assert.rejects(atlasCloudImage({ prompt: 'x', size: '2048x2048' }, options(atlasServer([]))), /size is WIDTH\*HEIGHT/);
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer([completed], { download: reply('gone', { status: 403 }) }))),
    /pred-1 completed but the image download returned HTTP 403; read it again at .*prediction\/pred-1/);
  let clock = 0;
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer(Array(2).fill(prediction('processing'))),
    { timeoutMs: 60000, intervalMs: 30000, now: () => clock, sleep: async (ms) => { clock += ms; } })), /pred-1 did not finish within 1 min/);
});

test('a dropped read or a server error while waiting does not lose the prediction', async () => {
  const server = atlasServer([new TypeError('fetch failed'), reply({ code: 500, message: 'busy' }, { status: 500 }), completed]);
  const r = await atlasCloudImage({ prompt: 'x' }, options(server));
  assert.ok(r.body.equals(PNG));
  await assert.rejects(atlasCloudImage({ prompt: 'x' }, options(atlasServer(Array(4).fill(new TypeError('fetch failed'))))),
    /fetch failed \(Atlas Cloud prediction pred-1\)/);
});

test('gen writes the image and its provenance, and a derived image repeats the hero prompt', async () => {
  const env = { ATLASCLOUD_API_KEY: 'synthetic-key' };
  const pkg = gamePackage();
  const first = atlasServer([], { created: completed });
  const hero = await generateAsset(pkg, { provider: 'atlascloud', prompt: 'ink-wash fox', out: 'fox.png', env, fetchImpl: first.fetchImpl, yes: true, log: () => {} });
  assert.deepEqual(hero.size, { w: 1, h: 1 });
  assert.equal(hero.summary, 'prediction pred-1');
  const [entry] = JSON.parse(readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8')).assets;
  assert.deepEqual({ provider: entry.source.provider, model: entry.source.model, taskId: entry.source.taskId, terms: entry.source.termsUrl, anchor: entry.anchor },
    { provider: 'atlascloud', model: ATLASCLOUD_DEFAULT_MODEL, taskId: 'pred-1', terms: 'https://www.atlascloud.ai/privacy', anchor: true });

  const second = atlasServer([], { created: completed });
  await generateAsset(pkg, { provider: 'atlascloud', prompt: 'ink-wash hill', out: 'hill.png', kind: 'background', derivedFrom: 'fox.png',
    params: ['size=2816*1584', 'model=bytedance/seedream-v5.0-pro/text-to-image'], env, fetchImpl: second.fetchImpl, yes: true, log: () => {} });
  assert.deepEqual(JSON.parse(second.calls[0].init.body), { model: 'bytedance/seedream-v5.0-pro/text-to-image',
    prompt: 'Match this established style exactly: ink-wash fox. ink-wash hill', size: '2816*1584', output_format: 'png' });
  await assert.rejects(generateAsset(pkg, { provider: 'atlascloud', prompt: 'x', out: 'x.png', derivedFrom: 'fox.png', params: ['format=gif'], env, yes: true }),
    /format is one of png, jpeg/);
});
