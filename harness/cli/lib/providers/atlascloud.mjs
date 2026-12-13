// Atlas Cloud image provider for `ga assets gen --provider atlascloud`: one prompt becomes one image
// from an image model hosted on Atlas Cloud, with the person's own ATLASCLOUD_API_KEY.
// Atlas Cloud serves image models as tasks, not as OpenAI-style /v1/images: POST /model/generateImage
// returns a prediction, GET /model/prediction/{id} is read until it is completed or failed, and the
// image is downloaded from the link it returns. API reference: https://www.atlascloud.ai/docs
import { FILE_LIMIT } from './media.mjs';

export const ATLASCLOUD_API_BASE = 'https://api.atlascloud.ai/api/v1';
// Seedream v5.0 Flash: ByteDance's fast text-to-image model, one flat price per image at any listed size.
export const ATLASCLOUD_DEFAULT_MODEL = 'bytedance/seedream-v5.0-flash/text-to-image';
const DONE = new Set(['completed', 'succeeded']);
const FAILED = new Set(['failed', 'canceled', 'cancelled']);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Requests answer { code, message, data }; data is the prediction { id, status, outputs, error }.
async function atlasPrediction(fetchImpl, key, route, init = {}) {
  const res = await fetchImpl(`${ATLASCLOUD_API_BASE}${route}`, {
    ...init,
    headers: { authorization: `Bearer ${key}`, accept: 'application/json', ...init.headers },
  });
  const raw = await res.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 300) }; }
  const code = data?.code;
  if (!res.ok || (code !== undefined && code !== 200)) {
    const message = String(data?.message || data?.msg || '').slice(0, 300);
    const what = `Atlas Cloud returned HTTP ${res.ok ? code : res.status}${message ? `: ${message}` : ''}`;
    throw Object.assign(new Error(res.status === 401 ? `${what}. Check ATLASCLOUD_API_KEY.` : what), { status: res.ok ? code : res.status });
  }
  if (!data?.data || typeof data.data !== 'object') throw new Error('Atlas Cloud returned no prediction');
  return data.data;
}

/**
 * Start one Atlas Cloud image prediction, read it until it ends, then download the image.
 * Returns the image bytes and the prediction id.
 */
export async function atlasCloudImage({ model = ATLASCLOUD_DEFAULT_MODEL, prompt, size, format }, {
  key = process.env.ATLASCLOUD_API_KEY, fetchImpl = globalThis.fetch, sleep = wait, intervalMs = 2000,
  timeoutMs = 5 * 60 * 1000, now = Date.now, log = () => {},
} = {}) {
  if (!key?.trim()) throw new Error('ATLASCLOUD_API_KEY is not set: generation needs the person\'s own key');
  if (size !== undefined && !/^\d+\*\d+$/.test(size)) throw new Error('atlascloud parameter size is WIDTH*HEIGHT, such as 2048*2048');
  const body = { model, prompt, ...(size ? { size } : {}), ...(format ? { output_format: format } : {}) };
  let task = await atlasPrediction(fetchImpl, key, '/model/generateImage', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const id = task.id;
  if (typeof id !== 'string' || !id) throw new Error('Atlas Cloud did not return a prediction id');
  log(`Atlas Cloud prediction ${id} ${task.status ?? 'created'}`);
  const deadline = now() + timeoutMs;
  let networkErrors = 0;
  while (!DONE.has(task.status) && !FAILED.has(task.status)) {
    if (now() + intervalMs > deadline) {
      throw new Error(`Atlas Cloud prediction ${id} did not finish within ${Math.round(timeoutMs / 60000)} min; ` +
        `read it later at ${ATLASCLOUD_API_BASE}/model/prediction/${id}`);
    }
    await sleep(intervalMs);
    try {
      task = await atlasPrediction(fetchImpl, key, `/model/prediction/${encodeURIComponent(id)}`);
      networkErrors = 0;
    } catch (error) {
      // A dropped connection, a rate limit or a server error while waiting does not end the prediction.
      const transient = !error.status || error.status === 429 || error.status >= 500;
      if (!transient || ++networkErrors > 3) throw new Error(`${error.message} (Atlas Cloud prediction ${id})`);
    }
  }
  if (FAILED.has(task.status)) throw new Error(`Atlas Cloud prediction ${id} ${task.status}: ${task.error || 'no reason given'}`);
  const url = task.outputs?.[0];
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error(`Atlas Cloud prediction ${id} returned no image link`);
  let image;
  try {
    // The output link needs no key; the key stays on api.atlascloud.ai.
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`the image download returned HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > FILE_LIMIT) throw new Error('the image is larger than 64 MiB');
    image = Buffer.from(await res.arrayBuffer());
  } catch (error) {
    throw new Error(`Atlas Cloud prediction ${id} completed but ${error.message}; read it again at ${ATLASCLOUD_API_BASE}/model/prediction/${id}`);
  }
  return { body: image, id, model };
}

export default {
  id: 'atlascloud',
  name: 'Atlas Cloud',
  media: 'image',
  env: 'ATLASCLOUD_API_KEY',
  keyUrl: 'https://console.atlascloud.ai/api-keys',
  // Atlas Cloud's terms of use are published together with its privacy policy on this page.
  termsUrl: 'https://www.atlascloud.ai/privacy',
  inputs: ['prompt'],
  params: {
    model: { type: 'string', default: ATLASCLOUD_DEFAULT_MODEL, help: 'Atlas Cloud text-to-image model id' },
    size: { type: 'string', default: '2048*2048', help: 'WIDTH*HEIGHT from the model\'s size list' },
    format: { type: 'enum', values: ['png', 'jpeg'], default: 'png', help: 'output file type; match --out' },
  },
  async generate({ prompt, style, params, key, fetch, log }) {
    // Derive the style from the hero's own prompt so every asset shares one look.
    const full = `${style?.prompt ? `Match this established style exactly: ${style.prompt}. ` : ''}${prompt}`;
    const r = await atlasCloudImage({ model: params.model, prompt: full, size: params.size, format: params.format },
      { key, fetchImpl: fetch, log });
    return { body: r.body, prompt: full, provenance: { model: r.model, taskId: r.id }, summary: `prediction ${r.id}` };
  },
};
