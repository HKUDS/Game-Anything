import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const circuits = new URL('../../../games/circuits/', import.meta.url).pathname;

test('Light the Town: a blown line keeps the amp chips of the loads that blew it', async (t) => {
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const server = await serve(circuits);
  t.after(() => server.close());
  const { page, context, errors } = await openGame(browser, loadPackage(circuits), server.base, { seed: 1, lang: 'en', injectAgent: false });
  t.after(() => context.close());
  // The chips are canvas text, so collect what one drawn frame writes.
  await page.evaluate(() => {
    const { fillText } = CanvasRenderingContext2D.prototype;
    let frame = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) { frame.push(text); return fillText.call(this, text, ...rest); };
    window.chips = async () => {
      const next = () => new Promise(requestAnimationFrame);
      await next(); await next();
      frame = [];
      await next();
      return frame.filter((text) => /^\d+(?:\.\d+)? A$/.test(text)).map(parseFloat);
    };
  });
  // Hang every shop on line A until its fuse blows.
  const blown = await page.evaluate(() => {
    const api = window.__GA__;
    while (api.status() === 'playing') {
      const ids = api.legalActions().map(({ id }) => id);
      api.step(ids.includes('hang-a') ? 'hang-a' : 'run');
      const event = api.state().events.find(({ kind, line }) => kind === 'blow' && line === 'a');
      if (event) return { amps: event.amps, canHang: api.legalActions().some(({ id }) => id === 'hang-a') };
    }
    return null;
  });
  assert.ok(blown?.canHang, 'line A blows while another shop waits');
  const before = await page.evaluate(() => window.chips());
  assert.ok(before.length > 1);
  assert.ok(Math.abs(before.reduce((sum, amps) => sum + amps, 0) - blown.amps) < before.length / 2 + 1, `${before} against ${blown.amps} A`);
  assert.equal(await page.evaluate(() => window.__GA__.step('hang-a')), true);
  assert.deepEqual(await page.evaluate(() => window.chips()), before);
  assert.deepEqual(errors, []);
});
