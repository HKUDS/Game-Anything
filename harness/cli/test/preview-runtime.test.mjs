import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { importBlindPack, makeBlindPack } from '../lib/blind.mjs';
import { openCheckpoint, recordCheckpoint } from '../lib/checkpoint.mjs';
import { previewRuntime, runtimeDigest } from '../lib/preview-runtime.mjs';
import { openBrowser, openGame, serve } from '../../core/runtime.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const entry = 'game/index.html';
const manifest = { id: 'preview-fixture', title: 'XXX', version: '1', entry, platforms: ['tablet'],
  i18n: { locales: ['en'], default: 'en' }, playtest: { policy: 'private' }, secrets: 'never export' };
const tap = (target) => ({ kind: 'click', target });
const move = (id, target, equals) => ({
  id, events: [tap(target)], expect: { source: 'state', path: ['position'], equals },
});

async function setup(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-exported-preview-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'game'));
  await mkdir(path.join(root, 'design'));
  const write = (file, value) => writeFile(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
  const html = ({ covered = false, inert = false, broken = false, keyboardOnly = false } = {}) => `<!doctype html><html lang="en" data-ga-state="ready">
    <meta name="viewport" content="width=device-width"><title>XXX</title><link rel="icon" href="data:,">
    <style>body{background:#f2e5c0;color:#141e25;font:26px system-ui;padding:18px}
    button{padding:16px;font:inherit} #screen{position:fixed;inset:0;background:#fff2}</style>
    <main><h1>Cross the basin</h1><button data-ga-ui="start"${keyboardOnly ? ' hidden' : ''}>Start</button>
    <button id="object" hidden>Lift the gate</button><button id="leave" hidden>Cross</button>
    <p role="status">Water behind the gate</p><button data-ga-ui="retry" hidden>Retry</button>
    ${covered ? '<div id="screen"></div>' : ''}</main><script>
    fetch('/${broken ? 'missing.json' : 'ga.json'}').then(async (response) => {
      if (!response.ok) throw Error('runtime fetch ' + response.status);
      const manifest = await response.json();
      if (manifest.i18n.default !== 'en' || new URLSearchParams(location.search).has('fast')) throw Error('wrong runtime');
      const root = document.documentElement;
      const start = document.querySelector('[data-ga-ui="start"]');
      const retry = document.querySelector('[data-ga-ui="retry"]');
      const cue = document.querySelector('[role="status"]');
      let position = 'closed', status = 'playing';
      start.onpointerdown = (event) => {
        if (!event.isTrusted || event.pointerType !== 'touch') return;
        root.dataset.gaState = 'playing'; start.hidden = true; object.hidden = false;
      };
      if (${keyboardOnly}) window.addEventListener('keydown', ({ key }) => {
        if (key === 'Enter') { root.dataset.gaState = 'playing'; object.hidden = false; }
      });
      object.onpointerdown = (event) => {
        if (!event.isTrusted || event.pointerType !== 'touch' || ${inert}) return;
        position = 'open'; cue.textContent = 'The gate is open'; object.hidden = true; leave.hidden = false;
      };
      leave.onpointerdown = (event) => {
        if (!event.isTrusted || event.pointerType !== 'touch') return;
        position = 'across'; status = 'won'; leave.hidden = true; retry.hidden = false; cue.textContent = 'You crossed the basin';
      };
      retry.onpointerdown = (event) => {
        if (!event.isTrusted || event.pointerType !== 'touch') return;
        status = 'playing'; position = 'closed'; retry.hidden = true; object.hidden = false; cue.textContent = 'Water behind the gate';
      };
      window.__GA__ = { version: 1, state: () => ({ position }), status: () => status };
    });
    </script></html>`;
  await write('ga.json', manifest);
  await write(entry, html());
  await write('design/art-play.json', { version: 1, seed: 31, firstMove: { tablet: move('gate', '#object', 'open') },
    outcomes: { platform: 'tablet', locale: 'en', success: { ...move('cross', '#leave', 'across'),
      events: [tap('#object'), tap('#leave')] } } });
  return { root, write, html };
}

test('checkpoint freezes a normal tablet link, reaches a result and retries, and reports same-host limits', async (t) => {
  const { root } = await setup(t);
  const checkpoint = await openCheckpoint(root, 'greybox');
  t.after(checkpoint.close);
  assert.equal(checkpoint.access, 'this-device');
  assert.equal(checkpoint.separateDevice, 'unavailable');
  assert.match(checkpoint.reachability, /separate-device preview unavailable/i);
  const receipt = JSON.parse(await readFile(path.join(root, checkpoint.handoffCapture), 'utf8'));
  assert.deepEqual(receipt.views.map(({ width, height }) => [width, height]), [[820, 1180], [1180, 820]]);
  for (const view of receipt.views) {
    assert.equal(view.start, true);
    assert.equal(view.input, 'touch');
    assert.deepEqual(view.cue, ['The gate is open']);
    const link = new URL(view.url);
    assert.equal(link.search, '?seed=31&lang=en');
    assert.deepEqual(await fetch(new URL('/ga.json', link)).then((r) => r.json()), previewRuntime(manifest));
  }
  assert.equal(receipt.result.status, 'won');
  assert.equal(receipt.retry.status, 'playing');
  const approval = { revision: checkpoint.revision, verdict: 'approve' };
  await assert.rejects(recordCheckpoint(root, 'greybox', { ...approval, note: 'I reached the basin.',
    'owner-play': 'result', 'owner-device': 'tablet' }), /target-device reachability is pending/);
  const { decision } = await recordCheckpoint(root, 'greybox', { ...approval, note: 'You decide.' });
  assert.equal(decision.participation.kind, 'owner-delegated');
  if (process.env.GA_HANDOFF_VISUAL_DIR) {
    const { cp } = await import('node:fs/promises');
    const folder = path.join(process.env.GA_HANDOFF_VISUAL_DIR, 'tablet-handoff');
    await cp(path.join(root, path.dirname(checkpoint.handoffCapture)), folder, { recursive: true });
    await writeFile(path.join(folder, 'review.html'), await fetch(checkpoint.url).then((r) => r.text()));
  }
  await writeFile(path.resolve(root, path.dirname(checkpoint.handoffCapture), receipt.retry.frame), 'changed');
  await assert.rejects(recordCheckpoint(root, 'greybox', { ...approval, note: 'You decide.' }), /handoff frame retry.png is missing or changed/);
});

test('same-host desktop play is recorded separately from delegation', async (t) => {
  const { root, write, html } = await setup(t);
  await write('ga.json', { ...manifest, platforms: ['desktop'] });
  await write(entry, html().replaceAll(" || event.pointerType !== 'touch'", ''));
  const planFile = 'design/art-play.json';
  const plan = JSON.parse(await readFile(path.join(root, planFile)));
  await write(planFile, { ...plan, firstMove: { desktop: plan.firstMove.tablet }, outcomes: { ...plan.outcomes, platform: 'desktop' } });
  const checkpoint = await openCheckpoint(root, 'greybox');
  t.after(checkpoint.close);
  const note = ' I played to the first result. The bridge appeared. ';
  const { decision } = await recordCheckpoint(root, 'greybox',
    { revision: checkpoint.revision, verdict: 'approve', note, 'owner-play': 'result' });
  assert.equal(decision.note, note);
  assert.deepEqual(decision.participation,
    { kind: 'owner-played', stoppedAt: 'result', device: 'desktop', reachability: 'same-host' });
});

test('a host adapter cannot advertise loopback as a private route', async (t) => {
  const { root, write } = await setup(t);
  const before = process.env.GA_CHECKPOINT_PREVIEW_ADAPTER;
  t.after(() => {
    if (before === undefined) delete process.env.GA_CHECKPOINT_PREVIEW_ADAPTER;
    else process.env.GA_CHECKPOINT_PREVIEW_ADAPTER = before;
  });
  await write('adapter.mjs', `
    export async function openPreview({ origin, reviewPath, playPath }) {
      if (!reviewPath || !playPath) throw Error('both routes are required');
      return { id: 'bad-route', origin };
    }
  `);
  process.env.GA_CHECKPOINT_PREVIEW_ADAPTER = path.join(root, 'adapter.mjs');
  await assert.rejects(openCheckpoint(root, 'greybox'), /non-loopback HTTPS origin/);
});

test('a covered Start or inert action blocks the frozen review', async (t) => {
  const { root, write, html } = await setup(t);
  await write(entry, html({ keyboardOnly: true }));
  await assert.rejects(openCheckpoint(root, 'greybox'), /Touch Start must be visible/);
  await write(entry, html({ covered: true }));
  await assert.rejects(openCheckpoint(root, 'greybox'), /tablet 820×1180.*seed 31.*physical Start.*Timeout/);
  await write(entry, html({ inert: true }));
  await assert.rejects(openCheckpoint(root, 'greybox'), /first purposeful action gate.*did not change the declared state/);
  await assert.rejects(readFile(path.join(root, 'production/checkpoints.json')), { code: 'ENOENT' });
});

test('blind export supplies exactly the runtime projection and refuses a changed copy', async (t) => {
  const { root } = await setup(t);
  const pkg = { root, manifest };
  const pack = makeBlindPack(pkg, repo, path.join(root, 'pack'));
  const readJSON = async (file) => JSON.parse(await readFile(path.join(pack, file)));
  const declaration = await readJSON('ga.json');
  assert.deepEqual(declaration, previewRuntime(manifest));
  assert.equal((await readJSON('.ga-blind.json')).runtimeDigest, runtimeDigest(declaration));
  const server = await serve(pack, { scope: 'game', publicFiles: ['ga.json'] });
  const browser = await openBrowser();
  t.after(async () => { await browser.close(); await server.close(); });
  const url = server.base + '/' + entry;
  const opened = await openGame(browser, { manifest }, server.base, { entryURL: url, start: false, injectAgent: false });
  assert.equal(opened.apiReady, true, opened.readinessError);
  assert.equal(opened.page.url(), url);
  assert.deepEqual(opened.errors, []);
  await opened.context.close();
  await writeFile(path.join(pack, 'ga.json'), JSON.stringify({ ...declaration, orientation: 'landscape' }));
  await assert.rejects(importBlindPack(pkg, pack), /does not match the current playable build/);
});

test('export startup failures show both attempts and the underlying request failure', async (t) => {
  const { root, write, html } = await setup(t);
  const server = await serve(root);
  const browser = await openBrowser();
  t.after(async () => { await browser.close(); await server.close(); });
  await write(entry, html({ broken: true }));
  const url = server.base + '/' + entry + '?seed=31';
  const opened = await openGame(browser, { manifest }, server.base, { entryURL: url, injectAgent: false,
    viewport: { width: 820, height: 1180 }, timeout: 800 });
  assert.equal(opened.apiReady, false);
  assert.match(opened.readinessError, /attempt 1:.*startup.*first paint.*820×1180.*seed 31.*missing\.json: HTTP 404.*attempt 2:/);
  await opened.context.close();
});
