// Text or an approved first frame -> silent clip. Never resubmit a paid request on timeout.
// https://www.alibabacloud.com/help/en/model-studio/happywan-video-generation-api-reference
// https://docs.byteplus.com/en/docs/ModelArk/seedance-2-5
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { FILE_LIMIT } from './providers/media.mjs';

const REGIONS = ['ap-southeast-1', 'cn-beijing', 'us-east-1', 'ap-northeast-1', 'eu-central-1', 'cn-hongkong'];
const ARK = 'https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks';
const region = (env) => env.DASHSCOPE_REGION?.trim() || REGIONS[0];
const workspace = (env) => env.DASHSCOPE_WORKSPACE_ID?.trim() || '';

export function videoProviders(env = process.env) {
  const validWorkspace = /^[a-z0-9][a-z0-9-]{0,62}$/i.test(workspace(env)) && REGIONS.includes(region(env));
  return [
    { id: 'happywan', env: 'DASHSCOPE_API_KEY', ready: Boolean(env.DASHSCOPE_API_KEY?.trim() && validWorkspace),
      termsUrl: 'https://www.alibabacloud.com/help/en/legal/latest/alibaba-cloud-international-website-product-terms-of-service-v-3-8-0' },
    { id: 'seedance', env: 'ARK_API_KEY', ready: Boolean(env.ARK_API_KEY?.trim()),
      termsUrl: 'https://docs.byteplus.com/en/docs/legal/docs-service-specific-terms' },
  ];
}

function firstFrame(image) {
  if (image == null) return undefined;
  if (typeof image === 'string' && /^https:\/\//i.test(image)) {
    const url = new URL(image);
    if (url.username || url.password) throw new Error('use a public image URL without credentials');
    return url.href;
  }
  const size = Buffer.isBuffer(image) ? image.length : statSync(image).size;
  if (!size || size > 30_000_000) throw new Error('use a first frame up to 30 MB');
  const data = Buffer.isBuffer(image) ? image : readFileSync(image);
  const mime = data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'png'
    : data.readUIntBE(0, Math.min(3, data.length)) === 0xffd8ff ? 'jpeg'
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null;
  if (!mime) throw new Error('use a PNG, JPEG or WebP first frame');
  return `data:image/${mime};base64,${data.toString('base64')}`;
}

// Require a complete MP4 container, including the movie metadata and a nonempty media payload.
function checkClip(bytes) {
  const boxes = new Set();
  for (let offset = 0; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new Error('truncated MP4 header');
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    let size = bytes.readUInt32BE(offset) || bytes.length - offset;
    const header = size === 1 ? 16 : 8;
    if (header === 16 && offset + 16 <= bytes.length) size = Number(bytes.readBigUInt64BE(offset + 8));
    if (size < header || offset + size > bytes.length) throw new Error('invalid MP4 box size');
    if (size > header) boxes.add(type);
    offset += size;
  }
  if (!['ftyp', 'moov', 'mdat'].every((tag) => boxes.has(tag))) throw new Error('incomplete MP4 clip');
}

async function download(url, fetchImpl, signal) {
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('missing HTTPS video URL');
  const parsed = new URL(url);
  if (parsed.username || parsed.password) throw new Error('unexpected video credentials');
  const response = await fetchImpl(url, { redirect: 'error', signal });
  if (!response.ok || !response.body) throw new Error(`video download HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > FILE_LIMIT) {
    await response.body.cancel();
    throw new Error('clip exceeds 64 MiB');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > FILE_LIMIT) throw new Error('clip exceeds 64 MiB');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, total);
  checkClip(bytes);
  return bytes;
}

export async function generateVideo({ provider, prompt, image, out, yes, env = process.env,
  fetchImpl = globalThis.fetch, seconds = 5, model, poll = {} }) {
  const config = videoProviders(env).find((item) => item.id === provider);
  if (!config) throw new Error('choose happywan or seedance');
  if (yes !== true) throw new Error(`${provider} is paid and requires --yes`);
  if (!env[config.env]?.trim()) throw new Error(`set ${config.env}`);
  if (!config.ready) throw new Error('set DASHSCOPE_WORKSPACE_ID and a matching DASHSCOPE_REGION');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('video needs a prompt');
  const wan = provider === 'happywan';
  const [min, max] = wan ? [2, 45] : [4, 30];
  if (!Number.isInteger(seconds) || seconds < min || seconds > max) throw new Error(`use ${min}–${max} whole seconds`);
  if (out !== undefined) {
    if (!path.isAbsolute(out) || !/\.mp4$/i.test(out)) throw new Error('use an absolute .mp4 output path');
    if (existsSync(out)) throw new Error('video output already exists');
    mkdirSync(path.dirname(out), { recursive: true });
  }
  const url = firstFrame(image);
  model ??= wan ? (region(env) === 'us-east-1' ? 'happywan-prime-us' : 'happywan-prime') : 'dreamina-seedance-2-5-260628';
  const base = `https://${workspace(env)}.${region(env)}.maas.aliyuncs.com/api/v1`;
  const create = wan ? `${base}/services/aigc/video-generation/video-synthesis` : ARK;
  const body = wan ? {
    model, input: { prompt, ...(url && { media: [{ type: 'first_frame', url }] }) },
    parameters: { reference_task_type: 'auto', resolution: '720P', ratio: 'adaptive', duration: seconds, audio: false },
  } : {
    model, content: [{ type: 'text', text: prompt }, ...(url ? [{ type: 'image_url', image_url: { url }, role: 'first_frame' }] : [])],
    ratio: 'adaptive', duration: seconds, generate_audio: false,
  };
  const { intervalMs = 5000, timeoutMs = 1_800_000 } = poll;
  const signal = AbortSignal.timeout(timeoutMs);
  async function request(endpoint, payload) {
    const headers = { authorization: `Bearer ${env[config.env].trim()}` };
    if (payload) headers['content-type'] = 'application/json';
    if (wan && payload) headers['X-DashScope-Async'] = 'enable';
    const response = await fetchImpl(endpoint, { method: payload ? 'POST' : 'GET', headers, redirect: 'error',
      signal, body: payload && JSON.stringify(payload) });
    if (!response.ok) throw new Error(`${provider} HTTP ${response.status}`);
    return response.json();
  }
  const created = await request(create, body);
  const taskId = wan ? created.output?.task_id : created.id;
  if (typeof taskId !== 'string' || !/^[\w-]+$/.test(taskId)) throw new Error(`${provider} returned no valid task ID`);
  const query = `${wan ? base + '/tasks' : ARK}/${taskId}`;
  try {
    for (;;) {
      signal.throwIfAborted();
      const result = await request(query);
      const status = wan ? result.output?.task_status : result.status;
      if (wan ? status === 'SUCCEEDED' : status === 'succeeded') {
        const bytes = await download(wan ? result.output.video_url : result.content?.video_url, fetchImpl, signal);
        const provenance = { kind: 'generated', provider, prompt, model, seconds, taskId,
          termsUrl: config.termsUrl, license: `${provider} terms`, at: new Date().toISOString() };
        if (out === undefined) return { body: bytes, prompt, provenance };
        writeFileSync(out, bytes, { flag: 'wx' });
        return { file: out, format: 'mp4', provenance };
      }
      if (!(wan ? ['PENDING', 'RUNNING'] : ['queued', 'running']).includes(status)) {
        throw new Error(`unexpected or terminal status ${status}`);
      }
      await sleep(intervalMs, undefined, { signal });
    }
  } catch (error) {
    const reason = signal.aborted ? 'timed out' : error.message;
    throw new Error(`${provider} task ${taskId}: ${reason}. Check the existing task before resubmitting.`);
  }
}
