import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { generateAsset, checkManifest } from '../../tools/assets.mjs';
import { loadPackage } from '../../core/runtime.mjs';
import { generateVideo, videoProviders } from '../lib/video-gen.mjs';

const env = { DASHSCOPE_API_KEY: 'wan-test', DASHSCOPE_WORKSPACE_ID: 'ws-demo', ARK_API_KEY: 'ark-test' };
const base = { prompt: 'Breeze through the birches', env, yes: true, poll: { intervalMs: 1, timeoutMs: 3000 } };
const wan = 'https://ws-demo.ap-southeast-1.maas.aliyuncs.com/api/v1';
const ark = 'https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks';
const video = 'https://cdn.example.test/output.mp4?signature=private';
const mp4 = Buffer.concat(['ftyp', 'moov', 'mdat'].map((tag) => Buffer.from('\0\0\0\x0c' + tag + 'data')));
const success = { status: 'succeeded', content: { video_url: video } };

function scripted(...replies) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, ...opts });
    const reply = replies.shift();
    assert.ok(reply, 'unexpected network request');
    return reply instanceof Response ? reply : Response.json(reply);
  };
  return { calls, fetchImpl };
}

function tempClip(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-video-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'clip.mp4');
}

test('readiness checks the workspace and region without exposing credentials', () => {
  assert.deepEqual(videoProviders(env).map((p) => p.ready), [true, true]);
  assert.deepEqual(videoProviders({ DASHSCOPE_API_KEY: 'key' }).map((p) => p.ready), [false, false]);
  assert.ok(!JSON.stringify(videoProviders(env)).includes('wan-test'));
});

test('HappyWan uploads a local first frame, polls the workspace, downloads without credentials and writes once', async (t) => {
  const out = tempClip(t);
  const image = out + '.png';
  const png = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ccc' } }).png().toBuffer();
  writeFileSync(image, png);
  const { calls, fetchImpl } = scripted({ output: { task_id: 'task-1' } }, { output: { task_status: 'RUNNING' } },
    { output: { task_status: 'SUCCEEDED', video_url: video } }, new Response(mp4));
  const options = { ...base, provider: 'happywan', image, out, seconds: 3, fetchImpl };
  const result = await generateVideo(options);
  assert.deepEqual(readFileSync(result.file), mp4);
  assert.deepEqual(calls.map((c) => c.url), [wan + '/services/aigc/video-generation/video-synthesis',
    wan + '/tasks/task-1', wan + '/tasks/task-1', video]);
  assert.equal(calls[0].headers['X-DashScope-Async'], 'enable');
  assert.equal(calls[1].headers.authorization, 'Bearer wan-test');
  assert.equal(calls.at(-1).headers, undefined);
  const sent = JSON.parse(calls[0].body);
  assert.deepEqual(sent.input.media, [{ type: 'first_frame', url: 'data:image/png;base64,' + png.toString('base64') }]);
  assert.equal(sent.parameters.duration, 3);
  assert.equal(sent.parameters.audio, false);
  assert.doesNotMatch(JSON.stringify(result.provenance), /signature|base64|wan-test/);
  await assert.rejects(generateVideo(options), /already exists/);
  assert.equal(calls.length, 4);
});

test('Seedance text-only and first-frame clips use one paid request per clip and return MP4 bytes', async () => {
  for (const image of [undefined, 'https://example.test/picture.jpg']) {
    const { calls, fetchImpl } = scripted({ id: 'demo' }, { status: 'queued' }, success, new Response(mp4));
    const result = await generateVideo({ ...base, provider: 'seedance', fetchImpl, image });
    assert.deepEqual(calls.map((c) => c.url), [ark, ark + '/demo', ark + '/demo', video]);
    assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
    assert.equal(calls[0].headers.authorization, 'Bearer ark-test');
    assert.equal(calls.at(-1).headers, undefined);
    const sent = JSON.parse(calls[0].body);
    assert.deepEqual(sent.content[0], { type: 'text', text: base.prompt });
    if (image) assert.deepEqual(sent.content[1], { type: 'image_url', image_url: { url: image }, role: 'first_frame' });
    else assert.equal(sent.content.length, 1);
    assert.equal(sent.model, result.provenance.model);
    assert.deepEqual(result.body, mp4);
  }
});

test('reject invalid settings and missing consent before sending anything', async () => {
  const { calls, fetchImpl } = scripted();
  for (const overrides of [{ yes: false }, { yes: 'false' }, { seconds: 46 }, { prompt: '' }, { env: {} },
    { env: { ...env, DASHSCOPE_WORKSPACE_ID: 'malformed/' } }, { env: { ...env, DASHSCOPE_REGION: 'elsewhere' } },
    { image: Buffer.from('text') }, { out: 'out.webm' }, { provider: 'seedance', seconds: 3 }]) {
    await assert.rejects(generateVideo({ ...base, provider: 'happywan', fetchImpl, ...overrides }));
  }
  assert.equal(calls.length, 0);
});

test('terminal errors, unsafe URLs and bad downloads keep the task ID for recovery without writing partial files', async (t) => {
  const out = tempClip(t);
  for (const [status, response, match] of [
    [{ status: 'failed' }, null, /failed/],
    [{ status: 'expired' }, null, /expired/],
    [{ status: 'succeeded', content: { video_url: 'http://example.test/x' } }, null, /HTTPS/],
    [success, new Response(mp4.subarray(0, -1)), /MP4/],
    [success, new Response('error', { status: 403 }), /HTTP 403/],
    [success, new Response('huge', { headers: { 'content-length': '100000000' } }), /64 MiB/],
  ]) {
    const { calls, fetchImpl } = scripted({ id: 'job-2' }, status, response);
    await assert.rejects(generateVideo({ ...base, provider: 'seedance', fetchImpl, out }), (err) => {
      assert.match(err.message, match);
      assert.match(err.message, /job-2/);
      assert.doesNotMatch(err.message, /signature|ark-test/);
      return true;
    });
    assert.equal(calls.length, response ? 3 : 2);
    assert.ok(!existsSync(out));
  }
});

test('a timeout does not submit a second job', async () => {
  const { calls, fetchImpl } = scripted({ id: 'job-3' }, { status: 'running' });
  await assert.rejects(generateVideo({ ...base, provider: 'seedance', fetchImpl, poll: { intervalMs: 500, timeoutMs: 30 } }),
    /job-3: timed out/);
  assert.equal(calls.length, 2);
});

test('the registry writes both clips, credits their first frame, and preserves a single style anchor', async (t) => {
  const root = path.dirname(tempClip(t));
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({
    id: 'forest', title: 'Forest', genre: 'puzzle', knowledgeGoal: 'trees', version: '0', entry: 'game/index.html', art: { line: 'gen' },
  }));
  const pkg = loadPackage(root);
  const png = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ccc' } }).png().toBuffer();
  await generateAsset(pkg, { provider: 'openai', prompt: 'Watercolour forest', kind: 'background', out: 'birch.png', yes: true,
    env: { OPENAI_API_KEY: 'image-test' }, fetchImpl: scripted({ data: [{ b64_json: png.toString('base64') }] }).fetchImpl });
  for (const provider of ['happywan', 'seedance']) {
    const replies = provider === 'happywan'
      ? [{ output: { task_id: 'wan' } }, { output: { task_status: 'SUCCEEDED', video_url: video } }]
      : [{ id: 'ark' }, success];
    const { fetchImpl } = scripted(...replies, new Response(mp4));
    const out = 'video/' + provider + '.mp4';
    const result = await generateAsset(pkg, { provider, image: 'birch.png', params: ['seconds=6'], out, fetchImpl, ...base });
    assert.deepEqual(readFileSync(result.file), mp4);
    const manifest = readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8');
    assert.doesNotMatch(manifest, /signature|base64|wan-test|ark-test|image-test/);
    const entry = JSON.parse(manifest).assets.find((asset) => asset.path === out);
    assert.equal(entry.kind, 'video');
    assert.equal(entry.derivedFrom, 'birch.png');
    assert.equal(entry.source.input.path, 'birch.png');
    assert.equal(entry.source.provider, provider);
    assert.equal(entry.source.seconds, 6);
    assert.match(entry.source.prompt, /Watercolour forest/);
  }
  assert.deepEqual(checkManifest(pkg).problems, []);
});
