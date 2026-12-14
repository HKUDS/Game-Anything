import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { playableIdentity } from '../lib/blind.mjs';
import { previewRuntime } from '../lib/preview-runtime.mjs';
import { serve } from '../../core/runtime.mjs';

function get(base, url, encoding, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request(base + url, { method, headers: { 'accept-encoding': encoding } }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

test('engine sidecars negotiate encoding and preserve native MIME, HEAD and identity fallback', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-engine-serve-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const raw = Buffer.alloc(2048);
  const br = brotliCompressSync(raw), gzip = gzipSync(raw);
  await writeFile(path.join(root, 'index.wasm'), raw);
  await writeFile(path.join(root, 'index.wasm.br'), br);
  await writeFile(path.join(root, 'index.wasm.gz'), gzip);
  await writeFile(path.join(root, 'index.pck'), raw);
  await writeFile(path.join(root, 'index.pck.br'), br);
  const server = await serve(root);
  t.after(() => server.close());

  const wasm = await get(server.base, '/index.wasm', 'gzip, br');
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers['content-type'], 'application/wasm');
  assert.equal(wasm.headers['content-encoding'], 'br');
  assert.equal(wasm.headers.vary, 'Accept-Encoding');
  assert.equal(wasm.headers['content-length'], String(br.length));
  assert.deepEqual(wasm.body, br);

  const head = await get(server.base, '/index.wasm', 'br;q=0.3, gzip', 'HEAD');
  assert.equal(head.headers['content-encoding'], 'gzip');
  assert.equal(head.headers['content-length'], String(gzip.length));
  assert.equal(head.body.length, 0);

  const disabled = await get(server.base, '/index.wasm', 'br;q=0,gzip;q=0');
  assert.equal(disabled.headers['content-encoding'], undefined);
  assert.deepEqual(disabled.body, raw);

  const pck = await get(server.base, '/index.pck', 'br');
  assert.equal(pck.headers['content-type'], 'application/octet-stream');
  assert.deepEqual(pck.body, br);

  await utimes(path.join(root, 'index.wasm.br'), 0, 0);
  const stale = await get(server.base, '/index.wasm', 'br');
  assert.equal(stale.headers['content-encoding'], undefined);
  assert.deepEqual(stale.body, raw);
});

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const manifest = { id: 'engine-preview', title: 'XXX', version: '1', genre: 'puzzle', entry: 'game/index.html',
  i18n: { default: 'zh-CN', locales: ['zh-CN', 'en'] }, claims: { knowledge: false },
  playtest: { policy: 'agents/informed.mjs' } };

async function packageFixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-engine-serve-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'game'));
  await mkdir(path.join(root, 'agents'));
  const write = (file, data) => writeFile(path.join(root, file), data);
  await write('ga.json', JSON.stringify(manifest));
  await write(manifest.entry, '<html lang="zh-CN"><title>XXX</title></html>');
  await write('requirements.json', '{"notes":"private requirements"}');
  await write('agents/informed.mjs', 'export const answer = 42;');
  return { root, write };
}

async function startPreview(t, root, ...flags) {
  const env = { ...process.env, XDG_STATE_HOME: path.join(root, 'state') };
  delete env.GA_CHECKPOINT_PREVIEW_ADAPTER;
  const child = spawn(process.execPath, [cli, 'serve', root, ...flags], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (data) => { errors += data; });
  const exited = once(child, 'close');
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await exited;
  };
  t.after(stop);
  const lines = createInterface({ input: child.stdout });
  try {
    const [line] = await Promise.race([
      once(lines, 'line', { signal: t.signal }),
      exited.then(([code]) => { throw new Error(`ga serve exited ${code}: ${errors}`); }),
    ]);
    return { line, stop };
  } finally { lines.close(); }
}

test('normal browser delivery preserves the address and serves frozen runtime and engine assets', { timeout: 30000 }, async (t) => {
  const { root, write } = await packageFixture(t);
  const bytes = Buffer.alloc(2048);
  const br = brotliCompressSync(bytes);
  for (const name of ['fresh', 'stale']) {
    await write(`game/${name}.wasm`, bytes);
    await write(`game/${name}.wasm.br`, br);
  }
  await utimes(path.join(root, 'game/stale.wasm.br'), 0, 0);
  const first = await startPreview(t, root, '--json', '--lang', 'en');
  const link = JSON.parse(first.line);
  const url = new URL(link.url);
  assert.equal(url.pathname, '/game/index.html');
  assert.equal(url.search, '?lang=en');
  assert.equal(link.locale, 'en');
  assert.equal(link.access, 'this-device');
  assert.equal(link.localUrl, link.url);
  assert.equal(link.separateDevice, 'unavailable');
  assert.match(link.reachability, /This device.*Separate-device preview unavailable/);
  assert.equal(link.buildDigest, playableIdentity(root, manifest).digest);
  assert.deepEqual(await fetch(new URL('/ga.json', url)).then((r) => r.json()), previewRuntime(manifest));
  assert.deepEqual((await get(url.origin, '/game/fresh.wasm', 'br')).body, br);
  assert.deepEqual((await get(url.origin, '/game/stale.wasm', 'br')).body, bytes);
  await write(manifest.entry, '<title>Updated build</title>');
  assert.match(await fetch(url).then((r) => r.text()), /<title>XXX<\/title>/);
  await first.stop();
  const reopened = await startPreview(t, root, '--json');
  const next = JSON.parse(reopened.line);
  assert.equal(new URL(next.url).origin, url.origin);
  assert.equal(next.locale, 'zh-CN');
  assert.notEqual(next.buildDigest, link.buildDigest);
  assert.match(await fetch(next.url).then((r) => r.text()), /Updated build/);
});

test('private files fail on the scoped address and only explicit raw serving exposes the root', { timeout: 30000 }, async (t) => {
  const { root } = await packageFixture(t);
  const scoped = JSON.parse((await startPreview(t, root, '--json')).line);
  for (const relative of ['/requirements.json', '/agents/informed.mjs', '/_ga-review/', '/state/']) {
    assert.equal((await fetch(new URL(relative, scoped.url))).status, 404, relative);
  }
  assert.equal((await get(new URL(scoped.url).origin, '/game/%2e%2e/requirements.json', 'identity')).status, 404);
  const raw = (await startPreview(t, root, '--raw')).line;
  assert.notEqual(new URL(raw).origin, new URL(scoped.url).origin);
  assert.equal((await fetch(new URL('/requirements.json', raw))).status, 200);
  assert.equal((await fetch(new URL('/requirements.json', scoped.url))).status, 404);
});
