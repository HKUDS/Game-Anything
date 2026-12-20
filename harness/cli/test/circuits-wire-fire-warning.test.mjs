import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const circuits = new URL('../../../games/circuits/', import.meta.url).pathname;
const shops = ['hang-a', 'run', 'hang-a', 'run', 'hang-a', 'run'];
const evening = ['chain-c', 'run', 'hang-c', 'run', 'run'];
const fireWarning = /\bfire\b|\boverheat\w*\b|\bburn\w*\b/i;
const blowWarning = /\bblow\w*\b/i;

async function play(t, actions, clock, amps, fuse, lang = 'en') {
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const server = await serve(circuits);
  t.after(() => server.close());
  const { page, context, errors } = await openGame(browser, loadPackage(circuits), server.base,
    { seed: 1, lang, injectAgent: false });
  t.after(() => context.close());
  t.after(() => assert.deepEqual(errors, []));

  const click = (id) => page.locator(`[data-ga-action="${id}"]`).click();
  for (const id of actions) await click(id);
  assert.equal(await page.locator('#clockText').innerText(), clock);
  const meter = page.locator('[data-ga-meter="lines.0.amps"]');
  assert.equal(await meter.locator('.amps').innerText(), `${amps} / ${fuse} A`);
  assert.match(await meter.locator('.wire').innerText(), /15 A/);

  // Capture the prediction before Run replaces it, then verify the actual event even on RED.
  const coach = page.locator('#coach');
  const warning = await coach.isVisible() ? await coach.innerText() : '';
  async function run() {
    await click('run');
    return page.evaluate(() => window.__GA__.state());
  }
  return { warning, meter, run };
}

test('Light the Town: 30 A on a 15 A fuse warns of a fuse blow and blows Line A', async (t) => {
  const { warning, run } = await play(t, ['hang-a', ...shops, ...evening], '21:00', 30, 15);
  const state = await run();
  assert.ok(state.events.some((e) => e.kind === 'blow' && e.line === 'a' && e.amps === 30));
  assert.equal(state.fire, null);
  assert.match(warning, /Line A.*blow/i);
  assert.doesNotMatch(warning, fireWarning);
});

for (const [amps, clock, tail] of [[30, '21:00', evening], [16, '19:30', ['chain-a']]]) {
  test(`Light the Town: ${amps} A on a 15 A wire with a 20 A fuse warns of fire before Run`, async (t) => {
    const { warning, run } = await play(t, ['hang-a', 'swap-a', ...shops, ...tail], clock, amps, 20);
    const state = await run();
    assert.equal(state.cause, 'fire');
    assert.deepEqual(state.fire, { line: 'a', amps });
    assert.doesNotMatch(warning, blowWarning);
    assert.match(warning, fireWarning);
    assert.match(warning, /Line A/i);
  });
}

test('Light the Town: 3 A with a 20 A fuse marks Line A unsafe without predicting fire', async (t) => {
  const { warning, meter } = await play(t, ['hang-a', 'swap-a'], '18:00', 3, 20);
  assert.ok(await meter.isVisible());
  assert.match(await meter.getAttribute('class'), /\bunsafe\b/);
  assert.doesNotMatch(warning, fireWarning);
});

for (const [lang, risk] of [['pt-BR', /incêndio/], ['th', /ลุกไหม้/]]) {
  test(`Light the Town: ${lang} warns about the wire before a 16 A fire`, async (t) => {
    const { warning, run } = await play(t, ['hang-a', 'swap-a', ...shops, 'chain-a'], '19:30', 16, 20, lang);
    assert.match(warning, risk);
    assert.deepEqual((await run()).fire, { line: 'a', amps: 16 });
  });
}
