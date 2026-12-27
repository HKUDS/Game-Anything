import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openCheckpoint, recordCheckpoint, sliceArtProblems } from '../lib/checkpoint.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const run = (...args) => promisify(execFile)(process.execPath, [cli, ...args]);
const move = (id, target, equals) => ({ id, events: [{ kind: 'click', target }], expect: { source: 'state', path: ['placement'], equals } });
const first = move('plant-sun', '#sun', 'rooted');
const fail = move('plant-stone', '#stone', 'wilted');
const plan = { version: 1, seed: 7, firstMove: { desktop: first, phone: first },
  outcomes: { platform: 'desktop', locale: 'en', success: first, failure: fail } };

async function fixture(t, { route = 'open', unused = false, inert = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-art-play-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const write = async (name, value) => {
    const dest = path.join(root, name);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
  };
  const art = (color) => sharp({ create: { width: 96, height: 80, channels: 3, background: color } })
    .composite([{ input: Buffer.from('<svg width="34" height="30"><ellipse cx="17" cy="15" rx="16" ry="11" fill="#ded1ac"/></svg>'),
      gravity: 'centre' }]).png().toBuffer();
  const manifest = { id: 'planting', title: 'XXX', version: '1.0.0', entry: 'game/index.html',
    genre: 'puzzle', claims: { knowledge: false }, platforms: ['desktop', 'phone'],
    i18n: { default: 'en', locales: ['en', 'zh-CN'] }, art: { line: route } };
  await write('ga.json', manifest);
  await write('production/flow.json', { version: 9, lang: 'en' });
  await write('design/art-play.json', plan);
  await write('design/art-route.json', { route, family: route === 'open' ? 'beds' : undefined });
  const still = route === 'gen' ? 'game/assets/gen/keyart.png' : 'production/evidence/target.png';
  const picture = route === 'gen' ? 'gen/live.png' : 'family/beds/live.png';
  const dark = await art('#675029');
  const light = await art('#c57737');
  const assetLedger = 'game/assets/manifest.json';
  let ledger;
  if (route === 'gen') {
    await write('production/input-anchor.png', dark);
    await write('production/input-live.png', light);
    await write('design/art-prompts/keyart.txt', 'Two plots in a garden at dawn');
    await write('design/art-prompts/live.txt', 'One ochre plot at the same dawn');
    await run('art', 'add', root, path.join(root, 'production/input-anchor.png'), '--as', 'keyart', '--provider', 'host-image-tool');
    await run('art', 'add', root, path.join(root, 'production/input-live.png'), '--as', 'live', '--provider', 'host-image-tool');
    ledger = JSON.parse(await readFile(path.join(root, assetLedger)));
  } else {
    await write(still, dark);
    await write(`game/assets/${picture}`, light);
    ledger = { version: 1, assets: [{ path: picture, kind: 'background',
      source: { kind: 'reuse', author: 'Fixture artist', url: 'https://example.test/plots', license: 'CC0-1.0' } }] };
  }
  const bindings = [{ role: 'backdrop', path: picture, at: ['opening', 'contact'] }];
  await write(assetLedger, { ...ledger, artReview: { anchor: route === 'gen' ? 'gen/keyart.png' : undefined, bindings } });
  const html = `<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0;background:#ebdfc6;color:#344421;font:1.5rem system-ui}main{max-width:48rem;margin:auto;padding:1rem}
    #bed{height:11rem;background:#b48b5e center/cover ${unused ? '' : `url(assets/${picture})`};border:3px solid #625033}
    #plant{display:block;margin:3rem auto;text-align:center;color:#1d3231;font-size:3rem}
    button{min-height:3rem;margin:1rem .25rem;font:inherit}</style><main><h1>Planting beds</h1>
    <div id="bed"><span id="plant">◇</span></div>
    <button id="sun">Sunny bed</button><button id="stone">Rock bed</button></main>
    <script>document.documentElement.lang = new URLSearchParams(location.search).get('lang') || 'en';
    if (document.documentElement.lang === 'zh-CN') { document.querySelector('h1').textContent = '种植床'; sun.textContent = '向阳地'; stone.textContent = '石地'; }
    let placement = 'seed'; window.__GA__ = { version: 1, state: () => ({placement}),
      status: () => ({seed:'playing',rooted:'won',wilted:'lost'})[placement] };
    ${unused ? `new Image().src = 'assets/${picture}';` : ''}
    sun.onclick = () => { if (${inert} && navigator.maxTouchPoints) return; placement = 'rooted'; plant.textContent = '♣'; };
    stone.onclick = () => { placement = 'wilted'; plant.textContent = '×'; };</script></html>`;
  await write(manifest.entry, html);
  return { root, manifest, still, write };
}

test('the current open-family art capture shows actionable desktop and touch views and gates the two outcomes', async (t) => {
  const { root, manifest, still, write } = await fixture(t);
  await assert.rejects(openCheckpoint(root, 'target', { still }), /art\.json/);
  await assert.rejects(openCheckpoint(root, 'greybox', {quality:true}), /missing live art review/);
  const { stdout } = await run('shots', root, '--art');
  const [capture, ...images] = stdout.trim().split('\n');
  assert.equal(images.length, 10);
  const art = JSON.parse(await readFile(path.join(root, capture)));
  for (const view of art.firstMove) {
    assert.deepEqual([view.before, view.after], ['seed', 'rooted']);
    assert.equal(view.uses.length, 2);
    assert.ok(view.uses.every(({ pixels, noise }) => pixels > noise));
  }
  await assert.rejects(openCheckpoint(root, 'target', { still: art.firstMove[0].opening }), /alongside the captured playable frames/);
  const style = await openCheckpoint(root, 'target', { still });
  t.after(style.close);
  const html = await (await fetch(style.url)).text();
  assert.match(html, /Key art/);
  assert.match(html, /First move landed · 1280×800 · en/);
  assert.match(html, /First move landed · 390×844 · zh-CN/);
  assert.equal(style.keyArt.role, 'key-art');
  assert.match(html, /In-game · Ready to move/);
  const frozen = JSON.parse(await readFile(path.join(root, style.handoffCapture)));
  assert.match((await fetch(frozen.views[0].url)).headers.get('content-type'), /charset=utf-8/i);
  assert.ok(frozen.views.every((view) => view.cue.includes('♣')));
  const href = html.match(/href="([^"]+\?seed=\d+&amp;lang=en)"/u)[1].replaceAll('&amp;', '&');
  const link = new URL(href, style.url);
  if (process.env.GA_HANDOFF_VISUAL_DIR) {
    const { cp } = await import('node:fs/promises');
    const { openBrowser } = await import('../../core/runtime.mjs');
    const dest = path.join(process.env.GA_HANDOFF_VISUAL_DIR, 'style-review');
    await mkdir(dest, { recursive: true });
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto(style.url);
      await page.screenshot({ path: path.join(dest, 'review.png'), fullPage: true });
      await writeFile(path.join(dest, 'review.html'), html);
      const handoff = path.dirname(style.handoffCapture);
      await cp(path.join(root, handoff), path.join(dest, 'frozen'), { recursive: true });
      for (const source of [still, art.results.success.shot, art.results.failure.shot]) {
        await cp(path.join(root, source), path.join(dest, path.basename(source)));
      }
    } finally {
      await browser.close();
    }
  }
  const saved = await recordCheckpoint(root, 'target', { still, 'art-capture': capture,
    revision: style.revision, verdict: 'approve', note: 'I can see where to plant.' });
  assert.equal(saved.decision.artCapture, capture);

  const review = { capture, object: { shot: art.firstMove[0].contact, what: 'The seed in the sunny bed' },
    success: { shot: art.results.success.shot, because: 'The seed grew leaves in the sunny bed.' },
    failure: { shot: art.results.failure.shot, because: 'The seed wilted on the rocks.' } };
  const score = 'design/slice-scores.json';
  await write(score, { reviewer: 'Independent fixture observer', artReview: { ...review, failure: { ...review.failure, shot: review.success.shot } } });
  await assert.rejects(openCheckpoint(root, 'greybox', {quality:true}), /cite the failure result/);
  await write(score, { reviewer: 'Independent fixture observer', artReview: review });
  assert.deepEqual(sliceArtProblems(root, manifest), []);
  await assert.rejects(openCheckpoint(root, 'greybox', {quality:true}), /write design\/animation\.md/);
  await write(review.failure.shot, 'altered result');
  await assert.rejects(openCheckpoint(root, 'greybox', {quality:true}), /unchanged frames/);

  await write(manifest.entry, '<h1>Updated working tree</h1>');
  assert.match(await (await fetch(link)).text(), /Planting beds/);
  await assert.rejects(openCheckpoint(root, 'target', { still }), /older build/);
});

test('a preloaded but unused selected family fails the opening/contact binding measurement', async (t) => {
  const { root } = await fixture(t, { unused: true });
  await assert.rejects(run('shots', root, '--art'), /made no measured visible contribution/);
});

test('a visible inert touch action cannot pass via the working desktop route', async (t) => {
  const { root } = await fixture(t, { inert: true });
  await assert.rejects(run('shots', root, '--art'), /plant-sun: live input did not change the declared state/);
});

test('a locally imported host-generated anchor and derivative can be reviewed beside live art', async (t) => {
  const { root, still } = await fixture(t, { route: 'gen' });
  await run('shots', root, '--art');
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);
  assert.equal(review.source, still);
  await assert.rejects(openCheckpoint(root, 'target', { still: 'game/assets/gen/live.png' }), /ledger key-art anchor/);
});
