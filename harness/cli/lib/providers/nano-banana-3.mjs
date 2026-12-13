// https://ai.google.dev/gemini-api/docs/models/gemini-nano-banana-3
// https://ai.google.dev/api/generate-content (ImageConfig, inlineData)
import { readFile, stat, realpath } from 'node:fs/promises';
import { FILE_LIMIT } from './media.mjs';

const MODEL = 'gemini-nano-banana-3';
const ASPECTS = { '1024x1024': '1:1', '1536x1024': '3:2', '1024x1536': '2:3',
  '16:9': '16:9', '9:16': '9:16', auto: undefined };
const INLINE_LIMIT = 100_000_000;
const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

export default {
  id: 'nano-banana-3',
  name: 'Google Gemini Nano Banana 3',
  media: 'image',
  pngOnly: true,
  env: 'GEMINI_API_KEY',
  keyUrl: 'https://aistudio.google.com/apikey',
  termsUrl: 'https://ai.google.dev/gemini-api/terms',
  inputs: ['prompt', 'image'],
  params: {
    size: { type: 'enum', values: Object.keys(ASPECTS), default: '1024x1024',
      help: 'aspect ratio hint, e.g. 1536x1024 selects 3:2. Google chooses exact dimensions' },
    resolution: { type: 'enum', values: ['1K', '2K', '4K', '8K'], default: '1K', help: 'image resolution tier' },
  },
  async generate({ prompt, kind, params, reference, style, key, fetch }) {
    const sharp = (await import('sharp')).default;
    const parts = [];
    const seen = new Set();
    for (const image of [reference?.file, style?.image]) {
      if (!image) continue;
      const file = await realpath(image);
      if (seen.has(file)) continue;
      seen.add(file);
      const info = await stat(file);
      if (!info.isFile() || info.size > INLINE_LIMIT * 0.75) {
        throw new Error('Nano Banana 3 needs a smaller local reference image');
      }
      const bytes = await readFile(file);
      const meta = await sharp(bytes).metadata();
      const mimeType = MIME[meta.format];
      if (!mimeType) throw new Error('Nano Banana 3 references must be PNG, JPEG or WebP');
      parts.push({ inlineData: { mimeType, data: bytes.toString('base64') } });
    }
    const request = prompt?.trim() || 'Create a game asset based on the supplied reference image.';
    const full = style?.prompt ? `Match the established visual style of this key art: ${style.prompt}\nNew asset: ${request}` : request;
    parts.push({ text: full });
    const imageConfig = {
      aspectRatio: ASPECTS[params.size],
      imageSize: params.resolution,
      background: kind === 'sprite' || kind === 'icon' ? 'TRANSPARENT' : 'OPAQUE',
    };
    const payload = JSON.stringify({ contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig } });
    if (Buffer.byteLength(payload) >= INLINE_LIMIT) throw new Error('Nano Banana 3 inline request exceeds 100 MB. Reduce the reference images.');
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: payload,
    });
    if (!response.ok) {
      const help = response.status === 429 ? 'Check the project quota before retrying.' :
        response.status === 403 || response.status === 404 ? 'Check access to gemini-nano-banana-3 in Google AI Studio.' :
        'Check the API key and image settings in Google AI Studio.';
      throw new Error(`Nano Banana 3 HTTP ${response.status}. ${help}`);
    }
    const output = await response.json();
    const candidate = output.candidates?.[0];
    const image = candidate?.content?.parts?.find(part => !part.thought && part.inlineData?.data)?.inlineData;
    if (!image) {
      const reason = output.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'empty response';
      throw new Error(`Nano Banana 3 returned no final image (${reason})`);
    }
    if (!Object.values(MIME).includes(image.mimeType) || typeof image.data !== 'string' ||
        image.data.length > Math.ceil(FILE_LIMIT / 3) * 4) {
      throw new Error('Nano Banana 3 returned an unsupported image or exceeded 64 MiB');
    }
    // Opaque results can be JPEG. Both ga art gen and the asset ledger expect a real PNG.
    const bytes = Buffer.from(image.data, 'base64');
    const result = sharp(bytes);
    if (MIME[(await result.metadata()).format] !== image.mimeType) throw new Error('Nano Banana 3 image does not match its MIME type');
    const body = image.mimeType === 'image/png' ? bytes : await result.png().toBuffer();
    if (body.length > FILE_LIMIT) throw new Error('Nano Banana 3 PNG exceeds 64 MiB');
    return { body, prompt: full, provenance: { model: MODEL } };
  },
};
