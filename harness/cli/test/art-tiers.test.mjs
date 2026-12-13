import test from 'node:test';
import assert from 'node:assert/strict';
import { GPU_MIN_GB, detectTier } from '../lib/art-tiers.mjs';

const GB = 1024 ** 3;

/** Probes for a machine: which tools exist, what answers on the network, what nvidia-smi prints. */
function machine({ tools = [], online = false, comfy = false, smi = null, platform = 'linux', arch = 'x64', memGB = 16 } = {}) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    requests.push({ url: String(url), method: init.method ?? 'GET', timed: Boolean(init.signal) });
    if (String(url).endsWith('/system_stats')) {
      if (!comfy) throw new TypeError('fetch failed');
      return new Response('{}', { status: 200 });
    }
    if (!online) throw new TypeError('fetch failed');
    return new Response(null, { status: 200 });
  };
  const all = smi ? [...tools, 'nvidia-smi'] : tools;
  const which = (name) => (all.includes(name) ? `/usr/bin/${name}` : null);
  const exec = async (file, args) => {
    assert.equal(file, '/usr/bin/nvidia-smi');
    assert.deepEqual(args, ['--query-gpu=name,memory.total', '--format=csv,noheader']);
    return { stdout: smi, stderr: '' };
  };
  return { requests, probes: { fetch, which, exec, platform, arch, totalmem: () => memGB * GB } };
}

const best = (r) => Object.fromEntries(Object.entries(r.perMedia).map(([k, v]) => [k, v.best.option]));

test('T0: a laptop with nothing still has a way to make every kind', async () => {
  const m = machine();
  const r = await detectTier({}, m.probes);
  assert.equal(r.tier, 'T0');
  assert.deepEqual(r.tiers, ['T0']);
  assert.equal(r.facts.network, false);
  assert.equal(r.facts.gpu, null);
  assert.deepEqual(best(r), { image: 'code', video: 'engine', cutout: 'local', texture: 'procedural', model: 'code', sound: 'code', music: 'code', voice: 'captions' });
  assert.deepEqual(r.ready, best(r), 'ready names the best route of every kind');
  for (const kind of Object.values(r.perMedia)) for (const alt of kind.alternatives) assert.ok(alt.how, 'every alternative says how to enable it');
  const head = m.requests.find((q) => q.url === 'https://api.openverse.org/');
  assert.deepEqual(head, { url: 'https://api.openverse.org/', method: 'HEAD', timed: true });
});

test('T0 with offline speech: espeak-ng gives voice lines without a network', async () => {
  const r = await detectTier({}, machine({ tools: ['espeak-ng', 'ffmpeg'] }).probes);
  assert.equal(r.tier, 'T0');
  assert.equal(r.perMedia.voice.best.option, 'system');
  assert.equal(r.facts.clis['espeak-ng'], '/usr/bin/espeak-ng');
});

test('T1: with the internet, open-licence search comes before code', async () => {
  const r = await detectTier({}, machine({ online: true }).probes);
  assert.equal(r.tier, 'T1');
  assert.deepEqual(best(r), { image: 'family', video: 'engine', cutout: 'local', texture: 'polyhaven', model: 'polyhaven', sound: 'openverse', music: 'openverse', voice: 'captions' });
  assert.equal(r.perMedia.image.alternatives.find((a) => a.option === 'openverse').ready, true, 'single-image search stays available after the family');
  const withFreesound = await detectTier({ FREESOUND_API_KEY: 'k' }, machine({ online: true }).probes);
  assert.equal(withFreesound.perMedia.sound.best.option, 'freesound');
  assert.equal(withFreesound.tier, 'T1', 'a free search key is not a paid tier');
});

test('a strong GPU alone is not a ready route: the tier and the image route stay where they are', async () => {
  // Health side: the 16 GB Apple machine with only the internet reports T1 and an open family for images.
  const mac16 = await detectTier({}, machine({ online: true, platform: 'darwin', arch: 'arm64', memGB: 16 }).probes);
  assert.equal(mac16.tier, 'T1');
  assert.deepEqual(mac16.tiers, ['T0', 'T1']);
  assert.equal(mac16.ready.image, 'family');
  assert.equal(mac16.facts.gpu.strong, true);
  assert.equal(mac16.notes.length, 1);
  assert.match(mac16.notes[0], /could run a local image model, but none is ready: start ComfyUI .* or set GA_LOCAL_IMAGE_CMD/);
  const big = await detectTier({}, machine({ online: true, smi: 'NVIDIA GeForce RTX 3060, 12288 MiB\nNVIDIA T400, 2048 MiB\n' }).probes);
  assert.equal(big.tier, 'T1');
  assert.deepEqual(big.facts.gpu, { vendor: 'nvidia', name: 'NVIDIA GeForce RTX 3060', memoryGB: 12, count: 2, strong: true });
  const offline = await detectTier({}, machine({ smi: `NVIDIA X, ${GPU_MIN_GB.nvidia * 1024} MiB` }).probes);
  assert.equal(offline.tier, 'T0');
  assert.equal(offline.ready.image, 'code');
  assert.equal(offline.facts.gpu.strong, true, 'the threshold is inclusive');
  // The same GPU with a configured local command is T2, and the note goes away.
  const configured = await detectTier({ GA_LOCAL_IMAGE_CMD: 'sd {prompt} {out}' }, machine({ online: true, platform: 'darwin', arch: 'arm64', memGB: 16 }).probes);
  assert.equal(configured.tier, 'T2');
  assert.equal(configured.ready.image, 'local');
  assert.deepEqual(configured.notes, []);
  const small = await detectTier({}, machine({ online: true, smi: 'NVIDIA GeForce GTX 1660, 6144 MiB' }).probes);
  assert.equal(small.facts.gpu.strong, false);
  assert.deepEqual(small.notes, [], 'a small GPU gets no local-model note');
  const smallMac = await detectTier({}, machine({ platform: 'darwin', arch: 'arm64', memGB: 8 }).probes);
  assert.equal(smallMac.facts.gpu.strong, false);
  const intelMac = await detectTier({}, machine({ platform: 'darwin', arch: 'x64', memGB: 64 }).probes);
  assert.equal(intelMac.facts.gpu, null);
});

test('T2: a running ComfyUI with a workflow and configured commands become the best local paths', async () => {
  const env = { GA_COMFYUI_WORKFLOW: '/w.json', GA_LOCAL_MODEL_CMD: 'trellis {image} {out}', GA_LOCAL_VOICE_CMD: 'kokoro {text} {out}' };
  const r = await detectTier(env, machine({ online: true, comfy: true }).probes);
  assert.equal(r.tier, 'T2');
  assert.deepEqual(r.facts.servers.comfyui, { url: 'http://127.0.0.1:8188', up: true });
  assert.equal(r.perMedia.image.best.option, 'comfyui');
  assert.equal(r.perMedia.model.best.option, 'local');
  assert.equal(r.perMedia.voice.best.option, 'local');
  const down = await detectTier({ GA_COMFYUI_WORKFLOW: '/w.json' }, machine({ online: true }).probes);
  assert.equal(down.perMedia.image.best.option, 'family', 'a workflow without a running server is not ready');
  assert.match(down.perMedia.image.alternatives.find((a) => a.option === 'comfyui').how, /start ComfyUI/);
});

test('T3: paid keys win, and only whether a key is set is reported, never its value', async () => {
  const env = { MESHY_API_KEY: 'msy-secret-1', ELEVENLABS_API_KEY: 'el-secret-2', OPENAI_API_KEY: 'sk-secret-3' };
  const r = await detectTier(env, machine({ online: true }).probes);
  assert.equal(r.tier, 'T3');
  assert.deepEqual(r.tiers, ['T0', 'T1', 'T3']);
  assert.deepEqual(r.facts.keys, { ARK_API_KEY: false, ATLASCLOUD_API_KEY: false, DASHSCOPE_API_KEY: false, ELEVENLABS_API_KEY: true, GEMINI_API_KEY: false, MESHY_API_KEY: true, OPENAI_API_KEY: true, TRIPO_API_KEY: false });
  assert.deepEqual(best(r), { image: 'openai', video: 'engine', cutout: 'local', texture: 'polyhaven', model: 'meshy', sound: 'elevenlabs', music: 'elevenlabs', voice: 'elevenlabs' });
  assert.doesNotMatch(JSON.stringify(r), /secret/);
});
