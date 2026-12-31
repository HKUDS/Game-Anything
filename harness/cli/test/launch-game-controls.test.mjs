import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openGame, serve } from '../../core/runtime.mjs';
import { workerBrowser } from './worker-browser.mjs';

const getBrowser = workerBrowser();
for (const [id, first, next] of [
  ['ecology', 'cull-deer', 'restore-meadow'],
  ['circuits', 'hang-a', 'hang-b'],
]) {
  test(`${id}: Start, choice, pause and reset preserve keyboard access on a phone`, async (t) => {
    const pkg = loadPackage(fileURLToPath(new URL(`../../../games/${id}/`, import.meta.url)));
    const server = await serve(pkg.root);
    t.after(() => server.close());
    const { context, page, errors } = await openGame(await getBrowser(), pkg, server.base, {
      viewport: { width: 390, height: 844 }, lang: 'en', hasTouch: true, start: false, injectAgent: false,
    });
    t.after(() => context.close());
    const focus = () => page.evaluate(() => document.activeElement.dataset.gaAction);
    const state = () => page.evaluate(() => window.__GA__.state());
    const initial = await state();
    await page.keyboard.press('Enter');
    assert.equal(await focus(), first);
    if (id === 'circuits') {
      const hang = page.locator('[data-ga-action="hang-a"]');
      assert.equal(await hang.locator('[data-ga-preview]').innerText(), '+3A');
      assert.equal(await hang.locator('[data-ga-limit]').innerText(), '2/2');
      assert.deepEqual(await state(), initial, 'preview leaves the circuit untouched');
    }
    await page.keyboard.press('Enter');
    assert.equal(await focus(), next);
    const played = await state();
    assert.notDeepEqual(played, initial);
    if (id === 'circuits') {
      assert.equal(played.totalAmps, 3);
      assert.equal(await page.locator('[data-ga-action="hang-b"] [data-ga-limit]').innerText(), '1/2');
      assert.match(await page.locator('[data-ga-action="swap-a"] [data-ga-preview]').innerText(), /⚠.*20A/);
      const labels = await page.locator('.fuse-tag').evaluateAll((tags) => tags.map((tag) => tag.getBoundingClientRect()));
      assert.ok(labels[1].left - labels[0].right >= 8, 'fuse labels leave room for a finger');
    }
    await page.locator('[data-ga-ui="pause"]').tap();
    assert.equal(await page.locator('html').getAttribute('data-ga-state'), 'paused');
    if (id === 'circuits') {
      // Chromium used to retarget the touch just above Restart to the button itself.
      await page.touchscreen.tap(167, 416);
      assert.deepEqual(await state(), played);
      assert.equal(await page.locator('html').getAttribute('data-ga-state'), 'paused');
    }
    await page.locator('[data-ga-ui="reset"]:visible').tap();
    assert.deepEqual(await state(), initial);
    await page.keyboard.press('Enter');
    assert.equal(await focus(), first);
    assert.deepEqual(errors, []);
  });
}
