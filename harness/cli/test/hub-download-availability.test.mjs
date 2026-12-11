import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { checkLiveHub, playFirstStep } from '../../../gamehub/check-live.mjs';
import { bindLaunchReadiness } from '../../../gamehub/launch-catalog.mjs';
import { gameHeaders, hubHeaders } from '../../../gamehub/policy.mjs';

const lobby = new URL('https://lobby.example.org/hub/');
const launcherUrl = new URL('play/fixture/', lobby);
const entry = new URL('https://fixture.play.example.net/game/index.html');
const version = '1.0.0';
const buildDigest = 'sha256:' + '1'.repeat(64);
const config = {
  id: 'fixture', entry: entry.href, buildDigest, titles: { en: 'Orchard paths', 'zh-CN': '果园小径' },
  locales: ['en', 'zh-CN'], defaultLocale: 'en',
};
const html = '<!-- Fixture licence -->\n<!doctype html><html><title>Classroom fixture</title><p>Orchard paths</p></html>';
const pkg = { id: config.id, titles: config.titles, defaultLocale: 'en', playable: true, version, buildDigest };
const sha256 = (body) => createHash('sha256').update(body).digest('hex');
const receipt = (format, body, extra = {}) => ({
  game: pkg.id, gameVersion: version, format, buildDigest, sha256: sha256(body), bytes: Buffer.byteLength(body),
  tested: [{ device: 'desktop', locale: 'en' }, { device: 'desktop', locale: 'zh-CN' }], ...extra,
});
const downloadHtml = { url: './downloads/fixture.html', receipt: receipt('html', html) };
const source = (name) => readFileSync(new URL(`../../../gamehub/${name}`, import.meta.url));
const contentType = (type) => ({ 'Content-Type': type });
const launchHeaders = hubHeaders(entry.origin, null);
const frameHeaders = gameHeaders(lobby.origin);

test('the live preflight fetches both catalogue download URLs and rejects incorrect responses and receipts', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-hub-download-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'index.html'), html);
  execFileSync('zip', ['-q', 'game.zip', 'index.html'], { cwd: dir });
  const zip = readFileSync(path.join(dir, 'game.zip'));
  const altered = Buffer.from(zip);
  altered[50] ^= 1;
  const download = { url: './downloads/fixture.zip', receipt: receipt('zip', zip) };

  for (const example of [
    { name: 'current receipts and matching bytes', hits: ['fixture.zip', 'fixture.html'] },
    { name: 'browser-only', card: pkg, hits: [] },
    { name: 'missing ZIP', zip: () => new Response(null, { status: 404 }), fails: /HTTP 404/ },
    { name: 'HTML error served as HTML', zip: () => new Response(html, { headers: contentType('text/html') }), fails: /Content-Type text\/html/ },
    { name: 'HTML error served as ZIP', zip: () => new Response(html, { headers: contentType('application/zip') }),
      card: { ...pkg, download: { ...download, receipt: receipt('zip', html) } }, fails: /body is not ZIP/ },
    { name: 'same length, altered bytes', zip: () => new Response(altered, { headers: contentType('application/zip') }), fails: /SHA-256/ },
    { name: 'truncated ZIP', zip: () => new Response(zip.subarray(0, -1), { headers: contentType('application/zip') }), fails: /byte count/ },
    { name: 'unverified HTML', card: { ...pkg, downloadHtml: { url: downloadHtml.url } }, fails: /verification receipt/ },
    { name: 'wrong HTML response type', htmlType: 'application/json', fails: /html download returned unexpected Content-Type/ },
    { name: 'stale HTML receipt', card: { ...pkg, downloadHtml: { ...downloadHtml, receipt: receipt('html', html, {
      buildDigest: 'sha256:' + '2'.repeat(64),
    }) } }, fails: /verification receipt/ },
    { name: 'missing build binding on launcher', config: { ...config, buildDigest: undefined }, fails: /catalogue build digest/ },
  ]) {
    await t.test(example.name, async () => {
      const addresses = [];
      const fetcher = async (url) => {
        if (url.href === lobby.href) return new Response(html, { headers: contentType('text/html') });
        if (url.href === launcherUrl.href) return new Response(html, { headers: launchHeaders });
        if (url.href === entry.href) return new Response(html, { headers: { ...frameHeaders, ...contentType('text/html') } });
        if (url.pathname.endsWith('/catalog.json')) return Response.json({ games: [example.card ?? { ...pkg, download, downloadHtml }] });
        if (url.pathname.endsWith('/launch.json')) return Response.json(example.config ?? config);
        addresses.push(url.pathname.split('/').at(-1));
        assert.equal(url.origin, lobby.origin);
        if (url.pathname.endsWith('/fixture.zip')) {
          return example.zip?.() ?? new Response(zip, { headers: contentType('application/zip') });
        }
        assert.equal(url.pathname, '/hub/downloads/fixture.html');
        return new Response(html, { headers: contentType(example.htmlType ?? 'text/html; charset=utf-8') });
      };
      let checked = false;
      const browserCheck = async (items) => {
        assert.equal(items[0].launcherUrl.href, launcherUrl.href);
        assert.equal(items[0].entry.href, entry.href);
        checked = true;
      };
      const run = checkLiveHub(lobby.href, { fetcher, browserCheck });
      if (example.fails) await assert.rejects(run, example.fails);
      else {
        assert.deepEqual(await run, [pkg.id]);
        assert.deepEqual(addresses, example.hits);
      }
      assert.equal(checked, !example.fails);
    });
  }
});

test('browser renders the download choices and plays a real first step in the isolated frame', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const games = [
    { ...pkg, download: { url: './downloads/fixture.zip', bytes: 40_000 }, downloadHtml },
    { ...pkg, id: 'browser-only', titles: { en: 'Ridge walk', 'zh-CN': '山脊漫步' }, downloadHtml },
    { ...pkg, id: 'gallery-only', titles: { en: 'Seed bank', 'zh-CN': '种子库' }, playable: false },
  ];
  const gamesJson = JSON.stringify({ meta: { featured: pkg.id }, games });
  let frameMode = 'healthy';
  const assets = new Map([
    ['/hub/', ['index.html', 'text/html']],
    ['/hub/hub.css', ['hub.css', 'text/css']],
    ['/hub/hub.mjs', ['hub.mjs', 'text/javascript']],
    ['/hub/strings.mjs', ['strings.mjs', 'text/javascript']],
    ['/hub/play.mjs', ['play.mjs', 'text/javascript']],
    [launcherUrl.pathname, ['play.html', 'text/html', launchHeaders]],
  ]);
  const visualPath = process.env.GA_HUB_VISUAL_EVIDENCE_DIR;
  if (visualPath) mkdirSync(visualPath, { recursive: true });
  async function testContext(options) {
    const context = await browser.newContext(options);
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === entry.origin && url.pathname === entry.pathname) {
        if (frameMode === 'entry-error') {
          return route.fulfill({ contentType: 'text/html', headers: frameHeaders, body: '<h1>File missing</h1>' });
        }
        const game = `<!doctype html><meta name="viewport" content="width=device-width"><title>Orchard paths</title>
          <button data-ga-ui="start">Start</button><button data-ga-action="plant" hidden>Plant</button>
          <output>Ready</output><script src="game.js"></script>`;
        const bound = bindLaunchReadiness(game, frameHeaders, { id: config.id, buildDigest, hubOrigin: lobby.origin });
        return route.fulfill({ contentType: 'text/html', headers: bound.headers, body: bound.html });
      }
      if (url.origin === entry.origin && url.pathname === '/game/game.js') {
        const js = `let moves = 0;
          const start = document.querySelector('[data-ga-ui]');
          const plant = document.querySelector('[data-ga-action]');
          start.onclick = () => { start.hidden = true; plant.hidden = false; };
          plant.onclick = (event) => {
            if (event.isTrusted && ${['healthy', 'seed-sensitive'].includes(frameMode)}) {
              moves += ${frameMode === 'seed-sensitive'} ? Number(new URLSearchParams(location.search).get('seed')) : 1;
              document.querySelector('output').textContent = moves === 2 ? 'Finished' : 'A seed is planted';
            }
          };
          window.__GA__ = { version: 1, state: () => ({ moves }), legalActions: () => [{ id: 'plant' }] };`;
        return route.fulfill({ contentType: 'text/javascript', body: js });
      }
      if (url.origin !== lobby.origin) return route.abort();
      if (url.pathname.endsWith('/catalog.json')) return route.fulfill({ contentType: 'application/json', body: gamesJson });
      if (url.pathname.endsWith('/launch.json')) return route.fulfill({ json: config });
      if (url.pathname.endsWith('/assets/instrument-serif-latin-400-normal.woff2')) {
        return route.fulfill({ contentType: 'font/woff2', body: source('assets/instrument-serif-latin-400-normal.woff2') });
      }
      const asset = assets.get(url.pathname);
      if (!asset) return route.fulfill({ status: 404 });
      const [name, contentType, headers] = asset;
      return route.fulfill({ contentType, headers, body: source(name) });
    });
    return context;
  }

  await t.test('desktop and phone keep the full labels and show browser-only status', async () => {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      const context = await testContext({ viewport: { width, height }, hasTouch: width === 390 });
      try {
        const page = await context.newPage();
        for (const locale of ['en', 'zh-CN']) {
          await page.goto(new URL(`?lang=${locale}`, lobby).href);
          const featured = page.locator('.featured[data-game="fixture"]');
          await featured.locator('.download').first().waitFor();
          const labels = await featured.locator('.download').allTextContents();
          assert.match(labels[0], locale === 'en' ? /Desktop ZIP/ : /桌面版 ZIP/);
          assert.match(labels[1], locale === 'en' ? /Single HTML file/ : /单文件 HTML/);
          assert.match(await featured.innerText(), /index\.html/);
          const online = page.locator('[data-game="browser-only"]');
          assert.equal(await online.locator('a.play').count(), 1);
          assert.equal(await online.locator('.download').count(), 0);
          assert.match(await online.locator('.download-note').innerText(), locale === 'en' ? /No download available/ : /没有可下载/);
          assert.equal(await page.locator('[data-game="gallery-only"] a.play').count(), 0);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if (visualPath) {
            await page.screenshot({ path: path.join(visualPath, `opening-${width}x${height}-${locale}.png`) });
            await featured.screenshot({ path: path.join(visualPath, `download-card-${width}x${height}-${locale}.png`) });
          }
        }
        if (visualPath && width === 1280) {
          await page.goto(launcherUrl.href);
          await page.locator('#status[hidden]').waitFor({ state: 'attached' });
          const frame = page.frameLocator('iframe');
          await frame.getByRole('button', { name: 'Start' }).click();
          const move = frame.getByRole('button', { name: 'Plant' });
          await move.click();
          assert.equal(await frame.locator('output').innerText(), 'A seed is planted');
          await page.screenshot({ path: path.join(visualPath, 'mid-play.png') });
          await move.click();
          assert.equal(await frame.locator('output').innerText(), 'Finished');
          await page.screenshot({ path: path.join(visualPath, 'result.png') });
        }
      } finally {
        await context.close();
      }
    }
  });

  const routedBrowser = { newContext: testContext };
  for (const [mode, failure] of [
    ['healthy', null],
    ['first-step-no-op', /waitForFunction.*Timeout/],
    ['entry-error', /did not confirm readiness/],
  ]) {
    await t.test(mode, async () => {
      frameMode = mode;
      const run = playFirstStep(routedBrowser, { launcherUrl, entry, config });
      if (failure) await assert.rejects(run, failure);
      else await run;
    });
  }
  await t.test('published input witness uses live player gestures inside the frame', async () => {
    frameMode = 'seed-sensitive';
    const inputWitness = { version: 2, cases: [{
      id: 'plant-once', seed: 7,
      events: [{ kind: 'click', target: '[data-ga-ui]' }, { kind: 'click', target: '[data-ga-action]' }],
      expect: { source: 'state', path: ['moves'], equals: 7 },
    }] };
    await playFirstStep(routedBrowser, { launcherUrl, entry, config: { ...config, inputWitness } });
    inputWitness.cases[0].seed = 7.5;
    await assert.rejects(playFirstStep(routedBrowser, { launcherUrl, entry, config: { ...config, inputWitness } }),
      /invalid first input witness/);
  });
});
