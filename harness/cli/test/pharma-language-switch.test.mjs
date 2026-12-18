import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

test('Pharma names the patient in the new language after a language switch', async (t) => {
  const dir = fileURLToPath(new URL('../../../games/pharma/', import.meta.url));
  const server = await serve(dir);
  t.after(() => server.close());
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const session = await openGame(browser, loadPackage(dir), server.base, { seed: 42, lang: 'en', injectAgent: false });
  t.after(() => session.context.close());
  const { page } = session;

  // Let hours pass until the second patient arrives; by then the coach line names a patient.
  for (let i = 0; i < 6 && !(await page.evaluate(() => window.__GA__.state().beds[1])); i++) {
    await page.click('[data-ga-action="wait"]');
  }
  const read = () => page.evaluate(() => ({
    line: document.querySelector('#coach-line').textContent,
    cards: [...document.querySelectorAll('.bedcard .name')].map((card) => card.textContent),
  }));
  const en = await read();
  const bed = en.cards.findIndex((name) => name && en.line.includes(name));
  assert.notEqual(bed, -1, `coach line "${en.line}" names no patient`);

  await page.click('#lang');
  await page.waitForFunction(() => /[\u4e00-\u9fff]/.test(document.querySelector('#coach-line').textContent));
  const zh = await read();
  assert.ok(zh.line.includes(zh.cards[bed]), `coach line "${zh.line}" should name "${zh.cards[bed]}"`);
  assert.doesNotMatch(zh.line, /[A-Za-z]{3,}/);
  assert.deepEqual(session.errors, []);
});
