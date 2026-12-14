import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

test('Orbit keeps the run in progress when the player switches language', async (t) => {
  const dir = fileURLToPath(new URL('../../../games/orbit/', import.meta.url));
  const server = await serve(dir);
  t.after(() => server.close());
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const session = await openGame(browser, loadPackage(dir), server.base, { seed: 42, lang: 'en', injectAgent: false });
  t.after(() => session.context.close());
  const { page } = session;

  await page.click('[data-ga-action="burn-pro-200"]');
  for (let i = 0; i < 3; i++) await page.click('[data-ga-action="coast"]');
  const hash = () => page.evaluate(() => JSON.stringify(window.__GA__.snapshot()));
  const before = await hash();
  assert.notEqual(JSON.parse(before).turn, 0);

  await Promise.all([page.waitForURL(/lang=zh-CN/), page.click('#lang')]);
  await page.waitForFunction(() => window.__GA__);
  assert.equal(await hash(), before);
  assert.deepEqual(session.errors, []);
});
