import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const games = {
  hanzi: new URL('../../../games/hanzi/', import.meta.url).pathname,
  harmony: new URL('../../../games/harmony/', import.meta.url).pathname,
  bridge: new URL('../../../games/bridge/', import.meta.url).pathname,
};

let browser;
before(async () => { browser = await openBrowser('chromium'); });
after(() => browser?.close());

async function open(t, game) {
  const server = await serve(games[game]);
  t.after(() => server.close());
  const session = await openGame(browser, loadPackage(games[game]), server.base, { seed: 7, lang: 'en', injectAgent: false });
  t.after(() => session.context.close());
  return session;
}

const turn = (page) => page.evaluate(() => window.__GA__.state().turn);

for (const [game, button, key] of [['hanzi', '#langBtn', 'Space'], ['harmony', '#lang', 'Space'], ['bridge', '#lang', 'Enter']]) {
  test(`${game}: ${key} on the focused language button switches language without a game move`, async (t) => {
    const { page, errors } = await open(t, game);
    await page.locator(button).focus();
    await page.keyboard.press(key);
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN', null, { timeout: 5000 });
    assert.equal(await turn(page), 0);
    assert.deepEqual(errors, []);
  });
}

test('hanzi: Space on the focused Again button starts a new day', async (t) => {
  const { page } = await open(t, 'hanzi');
  await page.evaluate(() => { const api = window.__GA__; while (api.status() === 'playing') api.step('wait'); });
  await page.locator('#againBtn').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__GA__.status() === 'playing', null, { timeout: 5000 });
});

test('hanzi: Space with no button focused still waits', async (t) => {
  const { page } = await open(t, 'hanzi');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Space');
  assert.equal(await turn(page), 1);
});

test('harmony: Space after clicking a chord pad still plays Hold', async (t) => {
  const { page } = await open(t, 'harmony');
  await page.evaluate(() => {
    const api = window.__GA__, step = api.step;
    window.steps = [];
    api.step = (id) => { window.steps.push(id); return step(id); };
  });
  const pad = page.locator('#pads button[data-ga-action]').first();
  const id = await pad.getAttribute('data-ga-action');
  await pad.click();
  await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(() => window.steps), [id, 'vamp']);
});
