import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { gameHeaders } from '../../../gamehub/policy.mjs';
import { inspectCanvasSurface } from '../lib/presentation.mjs';

const kernel = fileURLToPath(new URL('../../../modes/guided/templates/_shared/ga-kernel.js', import.meta.url));

test('the shared run controls gate input, frame time and the published API', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<h1 data-ga-copy="title">Garden</h1><p data-ga-goal>Grow herbs</p><button id="move" data-ga-action="plant">Plant</button>');
  // Drive native frame batches explicitly, including long gaps with no callbacks.
  await page.evaluate(() => {
    let next = 0;
    let now = 0;
    const pending = new Map();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.advanceWallTime = (stamp) => { now = stamp; };
    window.requestAnimationFrame = (fn) => { pending.set(++next, fn); return next; };
    window.cancelAnimationFrame = (id) => pending.delete(id);
    window.frame = (stamp) => {
      now = stamp;
      const batch = [...pending.values()];
      pending.clear();
      for (const callback of batch) callback(now);
    };
  });
  await page.addScriptTag({ path: kernel });
  await page.evaluate(() => {
    const { api } = GAKernel({
      init: () => ({}), actions: () => [{ id: 'plant' }], apply() {},
      status: (s) => s.turn >= 2 ? 'won' : 'playing',
    });
    api.reset(7);
    window.__GA__ = api;
    document.querySelector('#move').onclick = () => api.step('plant');
    window.addEventListener('keydown', (event) => { if (event.key === '1') api.step('plant'); });
    requestAnimationFrame(() => api.step('plant'));
    window.tick = (now) => {
      let time;
      requestAnimationFrame((stamp) => { time = stamp; });
      window.frame(now);
      return time;
    };
  });
  const state = () => page.locator('html').getAttribute('data-ga-state');
  assert.equal(await state(), 'ready');
  assert.equal(await page.locator('dialog:visible h2').innerText(), 'Garden');
  await page.evaluate(() => document.querySelector('#move').click());
  assert.equal(await page.evaluate(() => __GA__.state().turn), 0);
  assert.equal(await page.evaluate(() => __GA__.step('unknown')), false);
  assert.equal(await state(), 'ready');
  assert.deepEqual(await page.evaluate(() => [tick(100), tick(600)]), [0, 0]);
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(() => __GA__.state().turn), 0);
  await page.keyboard.press('Space');
  assert.equal(await state(), 'playing');
  assert.deepEqual(await page.evaluate(() => [tick(620), tick(640)]), [20, 40]);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __GA__.step('plant')), false);
  assert.equal(await page.evaluate(() => tick(2620)), 40);
  await page.evaluate(() => { document.documentElement.lang = 'zh-CN'; });
  assert.equal(await page.locator('[data-ga-ui="resume"]').innerText(), '继续');
  await page.evaluate(() => advanceWallTime(10000));
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => {
    const seen = [];
    for (const id of ['first', 'cancelled', 'last']) {
      const handle = requestAnimationFrame((stamp) => seen.push([id, stamp]));
      if (id === 'cancelled') cancelAnimationFrame(handle);
    }
    frame(10000);
    return seen;
  }), [['first', 40], ['last', 40]]);
  // A reset from the game or an agent starts a fresh round in place; only the flow's Reset returns to Ready.
  await page.evaluate(() => __GA__.reset(23));
  assert.equal(await state(), 'playing');
  await page.evaluate(() => __GA__.step('plant'));
  assert.equal(await state(), 'playing');
  await page.evaluate(() => __GA__.step('plant'));
  assert.equal(await state(), 'ended');
  assert.equal(await page.evaluate(() => tick(11000)), 1040);
  assert.equal(await page.evaluate(() => tick(11400)), 1440);
  await page.keyboard.press('r');
  assert.equal(await state(), 'ready');
  assert.deepEqual(await page.evaluate(() => [__GA__.state().seed, __GA__.state().turn]), [23, 0]);
  await page.evaluate(() => __GA__.reset(23));
  assert.equal(await state(), 'ready');
  await page.evaluate(() => { __GA__.step('plant'); __GA__.step('plant'); });
  assert.equal(await state(), 'ended');
  await page.evaluate(() => __GA__.reset(23));
  assert.equal(await state(), 'playing');
  await page.evaluate(() => {
    document.querySelectorAll('body > h1, body > p, #move').forEach((el) => el.remove());
    document.body.append(document.createElement('canvas'));
  });
  assert.equal(await page.evaluate(inspectCanvasSurface), null);
  await page.evaluate(() => { document.body.append('Unexpected game text'); });
  assert.match(await page.evaluate(inspectCanvasSurface), /no rendered DOM text/);
});

test('the shared run controls keep their layout under the GameHub game policy', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('http://game.test/**', (route) => {
    const file = new URL(route.request().url()).pathname;
    if (file === '/game/ga-kernel.js') return route.fulfill({ path: kernel, contentType: 'text/javascript' });
    if (file === '/game/main.js') return route.fulfill({ contentType: 'text/javascript', body: `
      const { api } = GAKernel({ init: () => ({}), actions: () => [{ id: 'plant' }], apply() {}, status: () => 'playing' });
      api.reset(7);
      window.__GA__ = api;` });
    return route.fulfill({ contentType: 'text/html', headers: gameHeaders('http://localhost'),
      body: '<!doctype html><title>Garden</title><script defer src="ga-kernel.js"></script><script defer src="main.js"></script>' });
  });
  await page.goto('http://game.test/game/index.html');
  const { x, y, width, height } = await page.locator('dialog:visible').boundingBox();
  const view = page.viewportSize();
  assert.deepEqual([Math.round(x + width / 2), Math.round(y + height / 2)], [view.width / 2, view.height / 2]);
});

test('the shared run history keeps its layout under the GameHub game policy', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  await page.route('http://game.test/**', (route) => {
    const file = new URL(route.request().url()).pathname;
    if (file === '/game/ga-kernel.js') return route.fulfill({ path: kernel, contentType: 'text/javascript' });
    if (file === '/game/main.js') return route.fulfill({ contentType: 'text/javascript', body: `
      const { api } = GAKernel({ init: () => ({}), actions: () => [{ id: 'plant' }], apply() {},
        status: (s) => s.turn >= 1 ? 'won' : 'playing' });
      api.reset(7);
      window.__GA__ = api;` });
    return route.fulfill({ contentType: 'text/html', headers: gameHeaders('http://localhost'),
      body: '<!doctype html><title>Garden</title><script defer src="ga-kernel.js"></script><script defer src="main.js"></script>' });
  });
  await page.goto('http://game.test/game/index.html');
  await page.locator('[data-ga-ui="start"]').click();
  await page.evaluate(() => window.__GA__.step('plant'));

  const panel = page.locator('[data-ga-run-history]');
  await panel.waitFor({ state: 'visible' });
  const styles = await page.evaluate(() => {
    const aside = document.querySelector('[data-ga-run-history]');
    const list = document.querySelector('[data-ga-history]');
    const row = document.querySelector('[data-ga-history] li');
    return {
      position: getComputedStyle(aside).position,
      listStyleType: getComputedStyle(list).listStyleType,
      rowDisplay: getComputedStyle(row).display,
    };
  });
  assert.deepEqual(styles, { position: 'fixed', listStyleType: 'none', rowDisplay: 'flex' });

  const box = await panel.boundingBox();
  const view = page.viewportSize();
  assert.equal(Math.round(box.x), 12);
  assert.equal(Math.round(box.y), Math.round(view.height * 0.24));

  await page.evaluate(() => window.__GA__.reset(7));
  assert.equal(await panel.evaluate((el) => getComputedStyle(el).display), 'none');
  assert.deepEqual(errors, []);
});
