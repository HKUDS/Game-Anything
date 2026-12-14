import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const harmony = new URL('../../../games/harmony/', import.meta.url).pathname;

test('harmony: Play again clears the last bar\'s feedback chip', async (t) => {
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const server = await serve(harmony);
  t.after(() => server.close());
  const { page, context, errors } = await openGame(browser, loadPackage(harmony), server.base, { seed: 7, lang: 'en', injectAgent: false });
  t.after(() => context.close());
  assert.equal(await page.locator('#feedback').textContent(), '');
  await page.evaluate(() => { const api = window.__GA__; while (api.status() === 'playing') api.step(api.legalActions()[0].id); });
  assert.notEqual(await page.locator('#feedback').textContent(), '');
  await page.locator('#result button').click();
  assert.equal(await page.evaluate(() => window.__GA__.status()), 'playing');
  assert.equal(await page.locator('#feedback').textContent(), '');
  assert.equal(await page.locator('#feedback').isVisible(), false);
  assert.deepEqual(errors, []);
});
