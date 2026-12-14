// The generation provider registry: drop-in provider files, their contract, and the shared gen core.
// No test reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPackage } from '../../core/runtime.mjs';
import { checkManifest, generateAsset } from '../../tools/assets.mjs';
import { readCommand } from '../lib/command-meta.mjs';
import { describeProvider, loadProviders, mediaKeys, resolveParams } from '../lib/providers/index.mjs';
import { detectCapabilities } from '../lib/capabilities.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const scratch = (prefix) => mkdtempSync(path.join(os.tmpdir(), prefix));

// A provider folder outside the harness, as a person would add with GA_PROVIDER_PATH.
function pluginDir(files) {
  const dir = scratch('ga-providers-');
  for (const [name, body] of Object.entries(files)) writeFileSync(path.join(dir, name), body);
  return dir;
}
const audioProvider = `export default {
  id: 'chime', media: 'audio', env: 'CHIME_API_KEY', termsUrl: 'https://chime.example/terms',
  params: { seconds: { type: 'integer', min: 1, max: 30, default: 4 } },
  async generate({ prompt, params, key, style }) {
    return { body: Buffer.from('ID3' + prompt + params.seconds + key.length), prompt: (style?.prompt ? style.prompt + ' / ' : '') + prompt,
      provenance: { model: 'chime-1' }, summary: params.seconds + ' s' };
  },
};
`;

function gamePackage() {
  const root = path.join(scratch('ga-gen-'), 'game-package');
  mkdirSync(path.join(root, 'game', 'assets'), { recursive: true });
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify({ id: 't', title: 'T', genre: 'puzzle', knowledgeGoal: 'x', version: '0', entry: 'game/index.html', art: { line: 'gen' } }));
  return loadPackage(root);
}

test('the built-in providers load, each named after its file', async () => {
  const providers = await loadProviders({});
  assert.deepEqual(providers.map(({ id, media, env }) => [id, media, env]),
    [['atlascloud', 'image', 'ATLASCLOUD_API_KEY'], ['happywan', 'video', 'DASHSCOPE_API_KEY'], ['meshy', 'mesh', 'MESHY_API_KEY'], ['nano-banana-3', 'image', 'GEMINI_API_KEY'], ['openai', 'image', 'OPENAI_API_KEY'], ['seedance', 'video', 'ARK_API_KEY']]);
  assert.deepEqual(await mediaKeys({}), { image: ['ATLASCLOUD_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY'], mesh: ['MESHY_API_KEY'], audio: [], video: ['DASHSCOPE_API_KEY', 'ARK_API_KEY'] });
  const row = describeProvider(providers.find((p) => p.id === 'meshy'), { MESHY_API_KEY: 'synthetic-secret' });
  assert.equal(row.configured, true);
  assert.equal(row.builtIn, true);
  assert.deepEqual(row.params.polycount, { type: 'integer', min: 100, max: 300000, default: 30000, help: 'faces after remeshing' });
  assert.doesNotMatch(JSON.stringify(row), /synthetic-secret/);
});

test('a provider file in GA_PROVIDER_PATH plugs a new media kind into gen, readiness and capabilities', async (t) => {
  const env = { GA_PROVIDER_PATH: pluginDir({ 'chime.mjs': audioProvider, '_draft.mjs': 'throw new Error("skipped")' }), CHIME_API_KEY: 'k3y' };
  const providers = await loadProviders(env);
  assert.deepEqual(providers.map(({ id }) => id), ['atlascloud', 'happywan', 'meshy', 'nano-banana-3', 'openai', 'seedance', 'chime']);
  assert.equal(describeProvider(providers.at(-1), env).builtIn, false);
  assert.deepEqual((await mediaKeys(env)).audio, ['CHIME_API_KEY']);
  const report = await detectCapabilities({ env, probes: {
    tool: async () => ({ available: false, version: null }), browser: async () => ({ available: false, version: null }),
    fetch: async () => ({ ok: false }), statfs: async () => null, gpu: async () => [],
    engines: () => ({ godot: { supported: false }, unity: { editor: { supported: false } } }),
  } });
  assert.deepEqual({ ...report.tools.audio, status: undefined }, { available: false, keyConfigured: true, status: undefined, localTool: null });
  assert.equal(report.tools.mesh.keyConfigured, false);

  const pkg = gamePackage();
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.png', env, yes: true }), /--out ends in \.mp3/);
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.mp3', kind: 'sprite', env, yes: true }), /--kind is one of audio/);
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.mp3', params: ['seconds=99'], env, yes: true }), /seconds is from 1 to 30/);
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.mp3', env }), /audio generation is a paid call/);
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.mp3', env: { ...env, CHIME_API_KEY: ' ' }, yes: true }), /CHIME_API_KEY is not set/);

  const r = await generateAsset(pkg, { provider: 'chime', prompt: 'door creak', out: 'sfx/door.mp3', params: ['seconds=7'], env, yes: true });
  assert.equal(r.media, 'audio');
  assert.equal(r.summary, '7 s');
  assert.equal(readFileSync(pkg.path('game', 'assets', 'sfx', 'door.mp3'), 'utf8'), 'ID3door creak73');
  const [entry] = JSON.parse(readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8')).assets;
  assert.deepEqual({ kind: entry.kind, anchor: entry.anchor, provider: entry.source.provider, model: entry.source.model, terms: entry.source.termsUrl },
    { kind: 'audio', anchor: true, provider: 'chime', model: 'chime-1', terms: 'https://chime.example/terms' });

  // The set keeps one hero: a second file must derive from it, and then inherits its look.
  await assert.rejects(generateAsset(pkg, { provider: 'chime', prompt: 'door slam', out: 'sfx/slam.mp3', env, yes: true }),
    /already has the generated hero sfx\/door\.mp3: pass --derived-from sfx\/door\.mp3/);
  await generateAsset(pkg, { provider: 'chime', prompt: 'door slam', out: 'sfx/slam.mp3', derivedFrom: 'sfx/door.mp3', env, yes: true });
  const slam = JSON.parse(readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8')).assets.find((a) => a.path === 'sfx/slam.mp3');
  assert.equal(slam.source.prompt, 'door creak / door slam');
  assert.equal(slam.derivedFrom, 'sfx/door.mp3');
  assert.deepEqual(checkManifest(pkg).problems.filter((p) => /generated|derive|anchor/.test(p)), []);
});

test('a broken or clashing provider file is refused with the file named', async () => {
  const load = (files) => loadProviders({ GA_PROVIDER_PATH: pluginDir(files) });
  await assert.rejects(load({ 'openai.mjs': audioProvider.replace("'chime'", "'openai'") }), /provider openai is defined twice/);
  await assert.rejects(load({ 'bell.mjs': audioProvider }), /bell\.mjs: the file is named after the id: chime\.mjs/);
  await assert.rejects(load({ 'chime.mjs': audioProvider.replace("'audio'", "'smell'") }), /media is one of image, mesh, audio, video/);
  await assert.rejects(load({ 'chime.mjs': audioProvider.replace("'https://chime.example/terms'", "'http://chime.example'") }), /termsUrl/);
  await assert.rejects(load({ 'chime.mjs': audioProvider.replace("type: 'integer'", "type: 'list'") }), /parameter seconds has a type/);
  await assert.rejects(load({ 'chime.mjs': 'export default {}' }), /chime\.mjs: id is lowercase/);
});

test('--param values are typed by the provider and checked before any call', async () => {
  const { meshy, openai } = Object.fromEntries((await loadProviders({})).map((p) => [p.id, p]));
  assert.deepEqual(resolveParams(meshy, ['polycount=8000']), { model: 'latest', 'texture-model': 'meshy-7', polycount: 8000 });
  assert.throws(() => resolveParams(meshy, ['polycount=8000.5']), /polycount is a whole number/);
  assert.throws(() => resolveParams(meshy, ['polycount=1', 'polycount=2']), /polycount is from 100/);
  assert.throws(() => resolveParams(meshy, ['polycount=200', 'polycount=300']), /given twice/);
  assert.throws(() => resolveParams(openai, ['size=999x999']), /size is one of 1024x1024/);
  assert.throws(() => resolveParams(openai, ['size']), /--param takes name=value/);
  assert.throws(() => resolveParams(openai, ['seed=1']), /openai has no parameter seed; it takes model, size/);
  const { args } = readCommand(['assets', 'gen', 'g', '--param', 'polycount=8000', '--param=model=latest', '--provider', 'meshy']);
  assert.deepEqual(args.param, ['polycount=8000', 'model=latest']);
  assert.equal(args.provider, 'meshy');
});

test('the OpenAI provider prepends the hero prompt and asks for transparency on sprites', async (t) => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ data: [{ b64_json: PNG.toString('base64') }] }));
  };
  const env = { OPENAI_API_KEY: 'synthetic-key' };
  const pkg = gamePackage();
  const hero = await generateAsset(pkg, { provider: 'openai', prompt: 'ink-wash fox', out: 'fox.png', env, fetchImpl, yes: true });
  assert.deepEqual(hero.size, { w: 1, h: 1 });
  await generateAsset(pkg, { provider: 'openai', prompt: 'ink-wash hill', out: 'hill.png', kind: 'background', derivedFrom: 'fox.png',
    params: ['size=1536x1024'], env, fetchImpl, yes: true });
  assert.deepEqual(calls[0], { model: 'gpt-image-2.5-sunburst', prompt: 'ink-wash fox', size: '1024x1024', n: 1, background: 'transparent' });
  assert.deepEqual(calls[1], { model: 'gpt-image-2.5-sunburst', prompt: 'Match this established style exactly: ink-wash fox. ink-wash hill', size: '1536x1024', n: 1 });
});
