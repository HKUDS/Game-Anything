// https://platform.minimax.io/docs/api-reference/text-openai-api.md
// https://platform.minimaxi.com/docs/api-reference/text-openai-api.md
import { lstatSync, readFileSync } from 'node:fs';

const MODEL = 'MiniMax-M4';
const REGIONS = { global: 'https://api.minimax.io', cn: 'https://api.minimax.cn' };
const BODY_LIMIT = 128_000_000;

function screenshot(file, index) {
  const invalid = new Error(`MiniMax image ${index + 1} must be a regular local PNG up to 10 MB`);
  if (typeof file !== 'string' || !file || file.includes('\0')) throw invalid;
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (!entry?.isFile() || entry.size > 10_000_000) throw invalid;
  const bytes = readFileSync(file);
  if (bytes.length !== entry.size || bytes.length < 57 ||
      bytes.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452' ||
      bytes.toString('hex', bytes.length - 12) !== '0000000049454e44ae426082') throw invalid;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || Math.max(width,height) > 200 * Math.min(width,height)) {
    throw new Error(`MiniMax image ${index + 1} needs positive dimensions and an aspect ratio no wider or taller than 200:1`);
  }
  return { type: 'image_url', image_url: { url: 'data:image/png;base64,' + bytes.toString('base64') } };
}

function failed(status, code) {
  const hint = status === 401 || status === 403 ? 'Check the API key, region and M4 access.'
    : status === 429 ? 'Check quota and wait before retrying.'
    : 'Check M4 access, input size and the request in the MiniMax console.';
  // Provider messages and network exceptions may include signed URLs, headers or prompt text.
  const id = Number.isSafeInteger(code) ? `, code ${code}` : '';
  return new Error(`MiniMax failed (HTTP ${status}${id}). ${hint}`);
}

/** Make one opted-in request. Never retry a charge or return private reasoning. */
export async function askMiniMax({ prompt, images = [], yes, env = process.env, fetchImpl = globalThis.fetch }) {
  if (yes !== true) throw new Error('MiniMax sends the prompt and selected images to a paid API. Confirm with --yes.');
  const key = env.MINIMAX_API_KEY?.trim();
  if (!key) throw new Error('Set MINIMAX_API_KEY to a MiniMax API key.');
  const region = env.MINIMAX_REGION?.trim() || 'global';
  if (!Object.hasOwn(REGIONS, region)) throw new Error('MINIMAX_REGION must be global or cn.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('MiniMax needs a non-empty prompt.');
  if (!Array.isArray(images) || images.length > 200) throw new Error('MiniMax takes up to 200 PNG images.');
  const content = [{ type:'text', text:prompt }];
  let size = Buffer.byteLength(prompt);
  for (const [i,file] of images.entries()) {
    const image = screenshot(file,i);
    size += image.image_url.url.length;
    if (size > BODY_LIMIT) throw new Error('MiniMax request exceeds 128 MB. Send fewer or smaller frames.');
    content.push(image);
  }
  const body = JSON.stringify({ model:MODEL, stream:false, reasoning_split:true, messages:[{ role:'user', content }] });
  if (Buffer.byteLength(body) > BODY_LIMIT) throw new Error('MiniMax request exceeds 128 MB. Shorten the prompt or reduce the frames.');
  let response;
  try {
    response = await fetchImpl(REGIONS[region] + '/v1/chat/completions', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(300_000), body,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type':'application/json' },
    });
  } catch {
    throw new Error('MiniMax connection failed or timed out. Check the request in the MiniMax console before retrying.');
  }
  if (!response.ok) throw failed(response.status);
  let data;
  try { data = await response.json(); }
  catch { throw new Error('MiniMax returned invalid JSON. Check the request in the MiniMax console.'); }
  if (data?.error || data?.base_resp?.status_code) throw failed(response.status, data.error?.code ?? data.base_resp?.status_code);
  if (data?.model && data.model !== MODEL) throw new Error('MiniMax returned a different model. Check M4 availability.');
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') throw new Error('MiniMax truncated its answer. Shorten the request or split the review.');
  const text = choice?.message?.content;
  if ((choice?.finish_reason && choice.finish_reason !== 'stop') || typeof text !== 'string' || !text.trim() || /<\/?think>/i.test(text)) {
    throw new Error('MiniMax returned no complete final answer. Check the request in the MiniMax console.');
  }
  return { model: MODEL, text:text.trim() };
}
