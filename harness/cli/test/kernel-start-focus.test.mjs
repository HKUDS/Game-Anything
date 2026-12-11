import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { workerBrowser } from './worker-browser.mjs';

const getBrowser = workerBrowser();
const active = (page) => page.evaluate(() => document.activeElement.dataset.gaUi || document.activeElement.id);
const flow = (page) => page.locator('html').getAttribute('data-ga-state');

for (const [name, source] of [
  ['shared genre kernel', 'genre-templates/_shared/ga-kernel.js'],
  ['browser starter', 'engine-templates/browser/game/ga-kernel.js'],
]) {
  test(`${name} opens with neutral localized copy and Pause contains and returns keyboard focus`, async (t) => {
    const context = await (await getBrowser()).newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
    t.after(() => context.close());
    const page = await context.newPage();
    const kernel = fileURLToPath(new URL('../../kits/' + source, import.meta.url));
    const profiles = [
      ['en', 'Choose Start to begin.', 'tap'],
      ['zh-CN', '选择「开始」进入游戏。', 'click'],
      ['en', 'Choose Start to begin.', 'keyboard'],
    ];
    for (const [lang, copy, input] of profiles) {
      await page.goto('about:blank');
      await page.setContent(`<html lang="${lang}"><title>XXX</title><button id="move">Move</button></html>`);
      await page.addScriptTag({ path: kernel });
      await page.evaluate(() => {
        const { api } = GAKernel({
          init: () => ({}), actions: () => [{ id: 'move' }], apply() {},
          status: () => 'playing',
        });
        api.reset(7);
        window.__GA__ = api;
        document.querySelector('#move').onclick = () => api.step('move');
      });
      const start = page.locator('[data-ga-ui="start"]:visible');
      assert.equal(await page.locator('dialog:visible p').last().innerText(), copy);
      assert.equal(await active(page), 'start');
      if (input === 'keyboard') await page.keyboard.press('Enter');
      else await start[input]();
      assert.equal(await flow(page), 'playing');
      await page.locator('#move').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => __GA__.state().turn), 1);

      await page.keyboard.press('Escape');
      assert.equal(await active(page), 'resume');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await active(page), 'reset');
      await page.keyboard.press('Tab');
      assert.equal(await active(page), 'resume');
      await page.keyboard.press('Tab');
      assert.equal(await active(page), 'reset');
      await page.evaluate(() => document.querySelector('#move').focus());
      assert.equal(await active(page), 'resume');
      await page.keyboard.press('Enter');
      assert.equal(await flow(page), 'playing');
      assert.equal(await active(page), 'move');
    }
  });
}
