import { readFileSync } from 'node:fs';
import { openBrowser } from '../../../core/runtime.mjs';
import { regularFile, sha256 } from '../reuse-files.mjs';
import { scan, select } from './mechanics.mjs';
import { fail, identityKey, sourceLocation } from './source-map.mjs';
import { adapt } from '../../../../gamehub/capabilities/adapter.mjs';

// No eval/import of contributor code in the CLI. One offline, disposable
// worker per call, no network or persistent browser profile.
async function replay(actions, initial) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
    await page.route('**/*', route => route.abort());
    await page.setContent('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; worker-src blob:; script-src blob:">');
    const steps = [];
    let before = initial;
    for (const { code, action, location } of actions) {
      const result = await page.evaluate(({ code, before, args }) => new Promise((resolve, reject) => {
        const url = URL.createObjectURL(new Blob([code.replace(/^export /, ''), '\nself.onmessage = async e => {try {postMessage(JSON.stringify(await invoke(...e.data)))} catch (error) {postMessage(JSON.stringify({error:error.message}))}}'], { type: 'text/javascript' }));
        const worker = new Worker(url);
        const timer = setTimeout(() => { worker.terminate(); reject(Error('Rule timeout')); }, 2000);
        worker.onmessage = e => {
          clearTimeout(timer);
          worker.terminate();
          try { resolve(JSON.parse(e.data)); } catch { reject(Error('Invalid result')); }
        };
        worker.onerror = e => { clearTimeout(timer); reject(Error(e.message)); };
        worker.postMessage([before, args]);
      }), { code, before, args: action.args ?? [] });
      if (result.error) throw Error(result.error);
      steps.push({ before, action, ...result, location });
      before = result.after;
    }
    return steps;
  } finally { await browser.close(); }
}

export async function previewCapability(resource, { initial = {}, actions = [], muted = true } = {}) {
  const rows = await scan(resource);
  const { mechanic, root, capability } = resource;
  if (mechanic) {
    const row = rows.find(x => identityKey(x.rule.identity) === identityKey(mechanic.identity) &&
      (!mechanic.symbol || mechanic.symbol === x.rule.symbol));
    if (!row || mechanic.file && mechanic.file !== row.rule.file || mechanic.digest && mechanic.digest !== row.rule.digest) fail('INVALID_SOURCE', 'Wrong preview version');
    if (mechanic.derivedDigest && mechanic.derivedDigest !== sha256(adapt(row.part, row.rule.symbol))) fail('INVALID_SOURCE', 'Edited preview');
  }
  const diagnostics = [], steps = [];
  for (const file of capability?.previews ?? []) {
    const type = /\.(png|webp|jpe?g)$/i.test(file) ? 'image' : /\.(wav|mp3|ogg)$/i.test(file) ? 'audio' : null;
    if (!type || type === 'audio' && muted) continue;
    if (capability.kind === 'game' || capability.source.entry.includes('/')) {
      diagnostics.push('Preview asset outside a verified component root');
      continue;
    }
    const bytes = readFileSync(regularFile(root, file));
    steps.push({ type, file, digest: sha256(bytes), status: 'asset-only' });
  }
  if (capability?.domain === 'audio') diagnostics.push(muted ? 'Muted, audio unverified' : 'Playback unverified');
  const calls = [];
  for (const action of actions) {
    if (capability && ['canvas','audio'].includes(action.host)) {
      if (action.host === 'audio' && muted) {
        diagnostics.push('Muted, skipped audio');
        continue;
      }
      try { calls.push(await mediaPreview(resource, action)); }
      catch (error) {
        if (error.code) throw error;
        diagnostics.push(error.message);
      }
      continue;
    }
    const row = select(rows, action.symbol ?? mechanic?.symbol);
    if (!row?.rule.portable) return { steps, diagnostics: [...diagnostics, ...(row?.rule.diagnostics ?? ['Missing rule or host'])] };
    calls.push({ action, code: adapt(row.part, row.rule.symbol), location: sourceLocation(root, row.rule) });
  }
  if (calls.length) {
    try { steps.push(...await replay(calls, initial)); }
    catch (error) { diagnostics.push(error.message); }
  }
  if (!steps.length && !diagnostics.length) diagnostics.push('Provide actions with symbol and args or versioned preview assets');
  return { steps, diagnostics };
}

// Worker hosts support a draw(ctx) factory and a buffer-producing function.
// PCM is an offline sample, never a claim of audible playback.
async function mediaPreview(resource, action) {
  const { transformSync } = await import('esbuild');
  const { root, capability: c } = resource;
  const file = c.source.entry;
  const bytes = readFileSync(regularFile(root, file));
  if (!c.source.fileDigest || sha256(bytes) !== c.source.fileDigest) fail('INVALID_SOURCE', 'Unbound media entry');
  const module = transformSync(bytes.toString(), { format: 'iife', globalName: 'media', logLevel: 'silent' }).code;
  const code = module + '\n' + mediaHost.toString() + '\nconst invoke = mediaHost;';
  return { code, action: { ...action, args: [action] }, location: { file, digest: c.source.fileDigest, symbol: action.symbol } };
}

async function mediaHost(after, [action]) {
  const fn = media[action.symbol];
  if (typeof fn !== 'function') throw Error('Missing media export');
  if (action.host === 'canvas') {
    const canvas = new OffscreenCanvas(512, 512);
    const ctx = canvas.getContext('2d');
    const actor = fn(...(action.args ?? []));
    actor.update?.(action.time ?? 0);
    actor.draw(ctx);
    actor.dispose?.();
    const blob = await canvas.convertToBlob();
    const reader = new FileReaderSync();
    return { value: reader.readAsDataURL(blob), after, type: 'image' };
  }
  const audio = { sampleRate: 44100, createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { sampleRate, getChannelData: i => data[i] };
  } };
  const buffer = fn(audio, ...(action.args ?? []));
  const pcm = Array.from(buffer.getChannelData(0));
  return { after, type: 'audio', value: { sampleRate: buffer.sampleRate, pcm, silent: pcm.every(x => x === 0) } };
}
