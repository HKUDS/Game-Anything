import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { generateAsset } from '../../tools/assets.mjs';
import { loadProviders, resolveParams } from '../lib/providers/index.mjs';

const provider = (await loadProviders({})).find(p => p.id === 'nano-banana-3');
const key = 'fixture-only';
const params = resolveParams(provider);
const art = sharp({ create: { width: 8, height: 6, channels: 3, background: '#bb8872' } });
const png = await art.clone().png().toBuffer();
const image = (body, mimeType = 'image/png') => ({ inlineData: { mimeType, data: body.toString('base64') } });
const reply = (...parts) => Response.json({ candidates: [{ content: { parts } }] });

test('Nano Banana 3 uses the ga art gen landscape hint and returns opaque JPEG as PNG', async () => {
  const jpeg = await art.clone().jpeg().toBuffer();
  const result = await provider.generate({
    prompt: 'Ancient port', kind: 'reference', key, params: resolveParams(provider, ['size=1536x1024', 'resolution=2K']),
    fetch: async (url, options) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent');
      assert.equal(options.headers['x-goog-api-key'], key);
      assert.equal(options.redirect, 'error');
      const payload = JSON.parse(options.body);
      assert.deepEqual(payload.generationConfig.imageConfig, { aspectRatio: '3:2', imageSize: '2K', background: 'OPAQUE' });
      assert.deepEqual(payload.contents[0].parts, [{ text: 'Ancient port' }]);
      return reply({ thought: true, ...image(png) }, { text: 'Here' }, image(jpeg, 'image/jpeg'));
    },
  });
  assert.equal((await sharp(result.body).metadata()).format, 'png');
  assert.notDeepEqual(result.body, png);
  assert.equal(result.provenance.model, 'gemini-nano-banana-3');
});

test('Nano Banana 3 records generated hero, transparent derivative and reference provenance', async t => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-banana-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pkg = { path: (...parts) => path.join(root, ...parts), manifest: { art: { line: 'gen' } } };
  const input = pkg.path('input.png');
  writeFileSync(input, png);
  const calls = [];
  const settings = { provider: provider.id, env: { GEMINI_API_KEY: key }, yes: true,
    fetchImpl: async (_, req) => { calls.push(JSON.parse(req.body)); return reply(image(png)); } };
  await generateAsset(pkg, { ...settings, out: 'hero.png', kind: 'reference', prompt: 'Blue hour' });
  const result = await generateAsset(pkg, { ...settings, out: 'boat.png', kind: 'sprite', image: input,
    derivedFrom: 'hero.png', prompt: 'Ferry', params: ['size=auto'] });
  assert.equal(calls.length, 2);
  const { contents, generationConfig } = calls[1];
  assert.deepEqual(contents[0].parts.slice(0, 2), [image(png), image(png)]);
  assert.match(contents[0].parts[2].text, /Blue hour.*\n.*Ferry/);
  assert.deepEqual(generationConfig.imageConfig, { imageSize: '1K', background: 'TRANSPARENT' });
  assert.deepEqual(result.size, { w: 8, h: 6 });
  const ledger = readFileSync(pkg.path('game', 'assets', 'manifest.json'), 'utf8');
  assert.ok(!ledger.includes(key));
  const entry = JSON.parse(ledger).assets[1];
  assert.equal(entry.source.input.path, 'input.png');
  assert.equal(entry.derivedFrom, 'hero.png');
  assert.equal(entry.source.model, 'gemini-nano-banana-3');
});

test('no alternate model call or error-body leakage on rejection, safety block or corrupt output', async () => {
  let calls = 0;
  for (const [response, reason] of [
    [new Response(key, { status: 403 }), /HTTP 403/],
    [Response.json({ promptFeedback: { blockReason: 'SAFETY' } }), /SAFETY/],
    [reply({ thought: true, ...image(png) }), /no final image/],
    [reply(image(png, 'image/jpeg')), /MIME type/],
  ]) {
    await assert.rejects(provider.generate({ prompt: 'Airship', key, params,
      fetch: async () => { calls++; return response; } }),
    err => reason.test(err.message) && !err.message.includes(key));
  }
  assert.equal(calls, 4);
  assert.throws(() => resolveParams(provider, ['resolution=bogus']), /resolution/);
});
