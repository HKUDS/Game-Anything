import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const monetary = new URL('../../../games/monetary/', import.meta.url).pathname;
const zh = JSON.parse(readFileSync(monetary + 'game/i18n/zh-CN.json', 'utf8'));

async function open(t) {
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const server = await serve(monetary);
  t.after(() => server.close());
  const session = await openGame(browser, loadPackage(monetary), server.base, { seed: 7, lang: 'en', injectAgent: false });
  t.after(() => session.context.close());
  return session;
}

async function switchLanguage(page, lang) {
  await page.locator('#lang').click();
  await page.waitForFunction((lang) => document.documentElement.lang === lang, lang, { timeout: 5000 });
}

test('monetary: switching language re-renders the feedback toast', async (t) => {
  const { page, errors } = await open(t);
  await page.evaluate(() => { window.__GA__.step('hold'); window.__GA__.step('no-comment'); });
  const english = await page.locator('#feedback').innerText();
  assert.match(english, /New figures are in/);
  await switchLanguage(page, 'zh-CN');
  assert.equal(await page.locator('#feedback').innerText(), `${zh['fb.month']} ${zh['fb.said']}`);
  await switchLanguage(page, 'en');
  assert.equal(await page.locator('#feedback').innerText(), english);
  assert.deepEqual(errors, []);
});

test('monetary: the first-hike confirmation keeps its marker in the new language', async (t) => {
  const { page } = await open(t);
  await page.evaluate(() => window.__GA__.step('hike-25'));
  const rate = await page.evaluate(() => window.__GA__.state().rate.toFixed(2));
  await switchLanguage(page, 'zh-CN');
  const span = page.locator('#feedback [data-ga-confirmed="hike-25"]');
  assert.equal(await span.innerText(), zh['confirm.hike-25'].replace('{rate}', rate));
});
