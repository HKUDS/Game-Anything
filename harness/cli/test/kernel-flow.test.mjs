import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const kernel = fileURLToPath(new URL('../../kits/genre-templates/_shared/ga-kernel.js', import.meta.url));

test('the shared run controls gate input, frame time and the published API', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<h1 data-ga-copy="title">Garden</h1><p data-ga-goal>Grow herbs</p><button id="move">Plant</button>');
  // Drive native frame batches explicitly, including long gaps with no callbacks.
  await page.evaluate(() => {
    let next = 0;
    const pending = new Map();
    window.requestAnimationFrame = (fn) => { pending.set(++next, fn); return next; };
    window.cancelAnimationFrame = (id) => pending.delete(id);
    window.frame = (now) => {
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
  assert.deepEqual(await page.evaluate(() => [tick(100), tick(600)]), [100, 100]);
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(() => __GA__.state().turn), 0);
  await page.keyboard.press('Space');
  assert.equal(await state(), 'playing');
  assert.deepEqual(await page.evaluate(() => [tick(1600), tick(1620)]), [100, 120]);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __GA__.step('plant')), false);
  assert.equal(await page.evaluate(() => tick(2620)), 120);
  await page.evaluate(() => { document.documentElement.lang = 'zh-CN'; });
  assert.equal(await page.locator('[data-ga-ui="resume"]').innerText(), '继续');
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => {
    const seen = [];
    for (const id of ['first', 'cancelled', 'last']) {
      const handle = requestAnimationFrame((stamp) => seen.push([id, stamp]));
      if (id === 'cancelled') cancelAnimationFrame(handle);
    }
    frame(10000);
    return seen;
  }), [['first', 120], ['last', 120]]);
  await page.evaluate(() => __GA__.reset(23));
  assert.equal(await state(), 'ready');
  await page.evaluate(() => __GA__.step('plant'));
  assert.equal(await state(), 'playing');
  await page.evaluate(() => __GA__.step('plant'));
  assert.equal(await state(), 'ended');
  assert.equal(await page.evaluate(() => tick(11000)), 120);
  await page.keyboard.press('r');
  assert.equal(await state(), 'ready');
  assert.deepEqual(await page.evaluate(() => [__GA__.state().seed, __GA__.state().turn]), [23, 0]);
});
