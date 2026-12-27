import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { bindLaunchReadiness } from '../../../gamehub/launch-catalog.mjs';
import { gameHeaders } from '../../../gamehub/policy.mjs';

test('isolated player frame signals only after its first UI control is ready', async t => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const hubOrigin = 'https://hub.example.test';
  const gameOrigin = 'https://grid.play.example.net';
  const id = 'grid', buildDigest = 'sha256:' + '2'.repeat(64);
  const bind = play => bindLaunchReadiness('<!doctype html><body><button id="start" disabled>Start</button></body>',
    gameHeaders(hubOrigin), { id, buildDigest, hubOrigin, play });
  const bound = bind({ mode: 'open', steps: [{ click: '#start' }] });
  assert.ok(!bind({ steps: [{ click: '</script><img src=x>' }] }).html.includes('</script><img'));
  const page = await browser.newPage();
  await page.route(hubOrigin + '/', route => route.fulfill({ contentType: 'text/html',
    body: '<script>window.messages=[];onmessage=e=>messages.push(e.data)</script><iframe src="' + gameOrigin + '/game/"></iframe>' }));
  await page.route(gameOrigin + '/game/', route => route.fulfill({ headers: bound.headers,
    contentType: 'text/html', body: bound.html }));
  await page.goto(hubOrigin);
  const frame = page.frames().find(f => f.url().startsWith(gameOrigin));
  await frame.locator('#start').waitFor();
  await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => window.messages), []);
  await frame.evaluate(() => { window.__GA_READY__ = false; document.querySelector('button').disabled = false; });
  await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => window.messages), []);
  await frame.evaluate(() => { window.__GA_READY__ = true; });
  await page.waitForFunction(() => window.messages.length, null, { timeout: 3000 });
  assert.deepEqual(await page.evaluate(() => window.messages), [{ type: 'gamehub:ready', id, buildDigest }]);
});
