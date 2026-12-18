// What this machine can make, by resources, so every media kind has a path for every person:
//   T0  a laptop with no keys and no network: code-drawn art, procedural textures, the local cutout,
//       synthesized audio, offline speech or captions
//   T1  plus the internet: open-licence search (Openverse, Poly Haven, ambientCG, Freesound)
//   T2  plus a strong local GPU or a local generator (ComfyUI, a configured GA_LOCAL_*_CMD)
//   T3  plus paid mainstream APIs with the person's own key (OpenAI images, Meshy, Tripo, ElevenLabs)
// The tier is the highest tier with a route that is ready now (a strong GPU alone is not a route: a local
// image model still has to be running or configured). perMedia names the best ready way to make each kind
// and the alternatives with what would enable them; ready maps each kind to that best route's name.
import os from 'node:os';
import { detectBlender } from './capabilities.mjs';
import { videoProviders } from './video-gen.mjs';
import { loadProviders } from './providers/index.mjs';
import { searchSources } from './art-search.mjs';
import { findOnPath, mediaReadiness, runTool } from './media-gen.mjs';

export const TIERS = ['T0', 'T1', 'T2', 'T3'];
// Memory a local GPU needs before local image or 3D models are practical. A judgement, not a measurement:
// common local image models are run on 8 GB cards; Apple silicon shares its memory with the system.
export const GPU_MIN_GB = { nvidia: 8, apple: 16 };
const CLIS = ['espeak-ng', 'piper', 'ffmpeg', 'blender'];
const NETWORK_URL = 'https://api.openverse.org/';
const COMFYUI_URL = 'http://127.0.0.1:8188';

async function probeNetwork(fetch) {
  try {
    await fetch(NETWORK_URL, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    return true; // any HTTP answer means the internet is reachable
  } catch { return false; }
}

// nvidia-smi --query-gpu=name,memory.total --format=csv,noheader prints one "name, 12288 MiB" line per GPU
// (https://docs.nvidia.com/deploy/nvidia-smi/; field names from nvidia-smi --help-query-gpu).
function parseNvidia(stdout) {
  const units = { kib: 1 / 1024 ** 2, mib: 1 / 1024, gib: 1, tib: 1024 };
  return stdout.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const cut = line.lastIndexOf(',');
    const m = /([\d.]+)\s*([KMGT]iB)?/i.exec(line.slice(cut + 1));
    const gb = m ? Number(m[1]) * (units[(m[2] ?? 'MiB').toLowerCase()] ?? 1 / 1024) : 0;
    return { vendor: 'nvidia', name: line.slice(0, cut).trim(), memoryGB: Math.round(gb * 10) / 10 };
  }).filter((g) => g.name);
}

async function probeGpu({ which, exec, platform, arch, totalmem }) {
  const smi = which('nvidia-smi');
  if (smi) {
    try {
      const { stdout } = await exec(smi, ['--query-gpu=name,memory.total', '--format=csv,noheader'], { timeoutMs: 5000 });
      const gpus = parseNvidia(stdout).sort((a, b) => b.memoryGB - a.memoryGB);
      if (gpus.length) return { ...gpus[0], count: gpus.length };
    } catch { /* driver present but not answering: fall through */ }
  }
  if (platform === 'darwin' && arch === 'arm64') {
    return { vendor: 'apple', name: 'Apple silicon (unified memory)', memoryGB: Math.round(totalmem() / 1024 ** 3), count: 1 };
  }
  return null;
}

async function probeComfy(fetch, env) {
  const url = (env.GA_COMFYUI_URL?.trim() || COMFYUI_URL).replace(/\/+$/, '');
  try {
    const res = await fetch(`${url}/system_stats`, { signal: AbortSignal.timeout(2000) });
    return { url, up: res.ok };
  } catch { return { url, up: false }; }
}

const option = (name, tier, ready, how) => ({ option: name, tier, ready: Boolean(ready), how });

export function hostImageCapability(env = process.env) {
  const declaration = env.GA_HOST_IMAGE_TOOL?.trim();
  if (!declaration) return { status: 'unknown', why: 'ask the active host which image tools it can use' };
  if (declaration === 'none') return { status: 'unavailable', why: 'the active host reported no image tool' };
  if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(declaration)) {
    return { status: 'unknown', why: 'GA_HOST_IMAGE_TOOL expects a tool identifier or none' };
  }
  return { status: 'available', tool: declaration, why: 'reported by the active host; generate there and import the result' };
}

/**
 * Detects what this machine can make.
 *
 * Args:
 *   env: environment (only whether keys are set is read, never their values).
 *   probes: injectable { fetch, which, exec, platform, arch, totalmem } for tests.
 *
 * Returns:
 *   { tier, tiers, ready: { kind: option }, notes, facts: { keys, network, gpu, servers, clis, localCommands },
 *     perMedia: { kind: { best, alternatives } } }. tier is the highest tier with a ready route; gpu.strong
 *   says whether the GPU could run local models, which alone does not make a route ready.
 */
export async function detectTier(env = process.env, probes = {}) {
  const {
    fetch = globalThis.fetch, which = (name) => findOnPath(name, env), exec = runTool,
    platform = process.platform, arch = process.arch, totalmem = os.totalmem,
  } = probes;
  const media = mediaReadiness(env, { which });
  const paidKeys = new Set((await loadProviders(env)).map((p) => p.env));
  for (const kind of Object.values(media)) for (const p of kind.providers) if (p.paid && p.key) paidKeys.add(p.key);
  const keys = Object.fromEntries([...paidKeys].sort().map((k) => [k, Boolean(env[k]?.trim())]));
  const [network, gpu, comfyui] = await Promise.all([probeNetwork(fetch), probeGpu({ which, exec, platform, arch, totalmem }), probeComfy(fetch, env)]);
  const clis = Object.fromEntries(CLIS.map((name) => [name, which(name)]));
  if (!probes.which && (env.GA_BLENDER || (!clis.blender && platform === 'darwin'))) {
    clis.blender = (await detectBlender({ env, platform })).command ?? null;
  }
  const localCommands = Object.fromEntries(['image', 'model', 'sound', 'voice', 'music'].map((k) => [k, Boolean(env[`GA_LOCAL_${k.toUpperCase()}_CMD`]?.trim())]));
  const strongGpu = Boolean(gpu && gpu.memoryGB >= (GPU_MIN_GB[gpu.vendor] ?? Infinity));

  const has = (kind, provider) => media[kind].configured.includes(provider);
  const source = Object.fromEntries(searchSources(env).map((s) => [s.source, network && s.ok]));
  const comfyReady = comfyui.up && has('image', 'comfyui');
  const plan = {
    image: [
      option('openai', 'T3', keys.OPENAI_API_KEY, 'ga art gen with OPENAI_API_KEY'),
      option('nano-banana-3', 'T3', keys.GEMINI_API_KEY, 'ga art gen <dir> --provider nano-banana-3 with GEMINI_API_KEY'),
      option('comfyui', 'T2', comfyReady, comfyui.up ? 'set GA_COMFYUI_WORKFLOW to an API-format workflow with {prompt}' : `start ComfyUI (${comfyui.url}) and set GA_COMFYUI_WORKFLOW`),
      option('local', 'T2', has('image', 'local'), 'set GA_LOCAL_IMAGE_CMD to a command that writes {out}'),
      option('family', 'T1', network, 'ga art family: one coherent CC0 pack (cast, props, ground, UI by one hand)'),
      option('openverse', 'T1', source.openverse, 'ga art search for single open-licence images'),
      option('code', 'T0', true, 'draw it in code (canvas, SVG, the diorama kit)'),
    ],
    video: [
      ...videoProviders(env).map((v) => option(v.id, 'T3', v.ready,
        'ga art make <dir> video --provider ' + v.id + ' with ' + v.env + (v.id === 'happywan' ? ' and DASHSCOPE_WORKSPACE_ID' : ''))),
      option('engine', 'T0', true, 'stage a skippable in-engine shot with a still for reduced motion'),
    ],
    cutout: [option('local', 'T0', true, 'ga art make cutout: flat, magenta or transparent backgrounds')],
    texture: [
      option('polyhaven', 'T1', source.polyhaven, 'ga art search for CC0 textures'),
      option('ambientcg', 'T1', source.ambientcg, 'ga art search for CC0 textures'),
      option('procedural', 'T0', true, 'harness/tools/art-kits/textures (seeded, tileable, follows the palette)'),
    ],
    model: [
      option('meshy', 'T3', has('model', 'meshy'), 'set MESHY_API_KEY'),
      option('tripo', 'T3', has('model', 'tripo'), 'set TRIPO_API_KEY'),
      option('local', 'T2', has('model', 'local'), 'set GA_LOCAL_MODEL_CMD (an image-to-3D model on this GPU)'),
      option('polyhaven', 'T1', source.polyhaven, 'ga art search for CC0 models'),
      option('code', 'T0', true, `build it from primitives with the diorama kit${clis.blender ? ', or run ga assets blender <dir> <recipe> --author <name>' : ''}`),
    ],
    sound: [
      option('elevenlabs', 'T3', has('sound', 'elevenlabs'), 'set ELEVENLABS_API_KEY'),
      option('local', 'T2', has('sound', 'local'), 'set GA_LOCAL_SOUND_CMD'),
      option('freesound', 'T1', source.freesound, 'set FREESOUND_API_KEY (free) and ga art search'),
      option('openverse', 'T1', source.openverse, 'ga art search for open-licence sounds'),
      option('code', 'T0', true, 'synthesize it with the ga-audio kit (Web Audio)'),
    ],
    music: [
      option('elevenlabs', 'T3', has('music', 'elevenlabs'), 'set ELEVENLABS_API_KEY'),
      option('local', 'T2', has('music', 'local'), 'set GA_LOCAL_MUSIC_CMD'),
      option('openverse', 'T1', source.openverse, 'ga art search for open-licence music'),
      option('freesound', 'T1', source.freesound, 'set FREESOUND_API_KEY (free) and ga art search'),
      option('code', 'T0', true, 'compose it with the ga-audio score kit'),
    ],
    voice: [
      option('elevenlabs', 'T3', has('voice', 'elevenlabs'), 'set ELEVENLABS_API_KEY'),
      option('local', 'T2', has('voice', 'local'), 'set GA_LOCAL_VOICE_CMD'),
      option('system', 'T0', has('voice', 'system'), 'install espeak-ng, or piper with PIPER_MODEL'),
      option('captions', 'T0', true, 'show the line as text, with no voice'),
    ],
  };
  const perMedia = Object.fromEntries(Object.entries(plan).map(([kind, options]) => {
    const best = options.find((o) => o.ready);
    return [kind, { best, alternatives: options.filter((o) => o !== best) }];
  }));
  const ready = Object.fromEntries(Object.entries(perMedia).map(([kind, m]) => [kind, m.best.option]));
  // Tiers that have at least one ready route, so the headline never promises what nothing here can make.
  const tiers = TIERS.filter((t) => Object.values(plan).some((options) => options.some((o) => o.ready && o.tier === t)));
  const hostImage = hostImageCapability(env);
  const notes = hostImage.status === 'unknown' ? [] : [
    hostImage.tool ? `host image tool: ${hostImage.tool} (${hostImage.why})` : `host image tool: ${hostImage.why}`,
  ];
  if (strongGpu && !['comfyui', 'local'].includes(ready.image)) {
    notes.push(`${gpu.name} (${gpu.memoryGB} GB) could run a local image model, but none is ready: ${comfyui.up ? 'set GA_COMFYUI_WORKFLOW' : `start ComfyUI (${comfyui.url}) with GA_COMFYUI_WORKFLOW`}, or set GA_LOCAL_IMAGE_CMD`);
  }
  return { tier: tiers.at(-1), tiers, ready, notes,
    review: { model: 'MiniMax-M4', configured: Boolean(env.MINIMAX_API_KEY?.trim()) },
    facts: { keys, network, gpu: gpu && { ...gpu, strong: strongGpu }, servers: { comfyui }, clis, localCommands, hostImage }, perMedia };
}
