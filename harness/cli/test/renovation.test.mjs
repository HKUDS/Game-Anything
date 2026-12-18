import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { loadPackage } from '../../core/runtime.mjs';
import { isCafe, checkCafeHit } from '../lib/renovation-input.mjs';

const root = fileURLToPath(new URL('../../../games/wreck-it/', import.meta.url));

test('training contracts vary real permitted actions without affecting numeric campaign resets', async t => {
  const env = await loadEnv(root);
  t.after(() => env.close());
  assert.equal(env.renovation, true);
  const normal = env.reset(8);
  const all = normal.legal.map(a => a.id);
  const setups = new Set();
  for (let seed = 400000; seed < 400048; seed++) {
    const descriptor = { seed, split: 'heldout', difficulty: 1 };
    const view = env.reset(descriptor);
    const ids = view.legal.map(a => a.id);
    assert.ok(ids.length < all.length);
    assert.ok(ids.every(id => all.includes(id)));
    const blocked = all.find(id => !ids.includes(id));
    assert.ok(!view.observation.parts.some(p => 'remove-' + p.id === blocked));
    assert.throws(() => env.step({ action: blocked }));
    setups.add(JSON.stringify(ids));
    assert.deepEqual(env.reset(descriptor).legal, view.legal);
  }
  assert.ok(setups.size >= 8);
  assert.deepEqual(env.reset(8).legal, normal.legal);
});

test('gesture adapter verifies actual removals and only runs on the pinned café', async () => {
  const pkg = loadPackage(root);
  assert.equal(isCafe(pkg, { seed: 8 }), true);
  assert.equal(isCafe(pkg, { seed: 9 }), false);
  assert.equal(isCafe({ manifest: { id: 'other' } }, { seed: 8 }), false);
  const page = { evaluate: async () => 25 };
  await checkCafeHit(page, { partId: 25 });
  await assert.rejects(checkCafeHit(page, { partId: 27 }), /Expected removal/);
});

test('café gestures remove the named window and the native Restart restores the original building', async t => {
  const { openBrowser, serve, gameReady } = await import('../../core/runtime.mjs');
  const { cafePoint, startCafe, touchGesture } = await import('../lib/renovation-input.mjs');
  const server = await serve(root);
  t.after(() => server.close());
  const browser = await openBrowser('chromium', { manifest: loadPackage(root).manifest });
  t.after(() => browser.close());
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const phone = viewport.width === 390;
    const page = await browser.newPage({ viewport, hasTouch: phone });
    try {
      await page.goto(server.base + '/game/launch.html?seed=8');
      await page.waitForFunction(gameReady, null, { timeout: 15000 });
      await startCafe(page);
      const initial = await page.evaluate(() => window.__GA__.state());
      const touch = phone ? await touchGesture(page) : null;
      const point = await cafePoint(page, 'remove-25', ms => page.waitForTimeout(ms), touch);
      if (touch) await touch.start(point.x, point.y);
      else {
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
      }
      await page.waitForFunction(() => window.__GA__.state().out.length > 0, null, { timeout: 5000 });
      if (touch) await touch.end();
      else await page.mouse.up();
      await checkCafeHit(page, point);
      const restart = page.locator('button#restart[aria-keyshortcuts="R"]');
      if (phone) await restart.tap();
      else await restart.click();
      assert.equal(await page.evaluate(() => window.__GA__.status()), 'playing');
      assert.deepEqual(await page.evaluate(() => window.__GA__.state()), initial);
    } finally { await page.close(); }
  }
});

test('informed search previews alternatives but commits one live physics move per turn', async t => {
  const { openBrowser, openGame, serve } = await import('../../core/runtime.mjs');
  const pkg = loadPackage(root);
  const server = await serve(root);
  t.after(() => server.close());
  const browser = await openBrowser('chromium', { manifest: pkg.manifest });
  t.after(() => browser.close());
  const { page, agentReady, readinessError } = await openGame(browser, pkg, server.base, { seed: 1000 });
  assert.ok(agentReady, readinessError);
  const result = await page.evaluate(opts => {
    const live = window.__GA__, rules = window.GAME_RULES;
    const step = live.step.bind(live), apply = rules.apply.bind(rules);
    let previews = 0, commits = 0;
    live.step = action => {
      if (++commits > 1) throw Error('speculation ran on the live building');
      return step(action);
    };
    rules.apply = (...args) => { previews++; return apply(...args); };
    const rec = window.__GA_AGENTS__.episode('informed', 1000, { ...opts, keepTrace: true, maxSteps: 1 });
    return { rec, previews, commits, out: live.state().out, status: live.status() };
  }, pkg.playtest);
  assert.equal(result.rec.error, null);
  assert.ok(result.previews > 1);
  assert.equal(result.commits, 1);
  assert.equal(result.rec.status, result.status);
  assert.match(result.rec.trace[0], /^remove-\d+$/);
  assert.ok(result.out.includes(Number(result.rec.trace[0].slice(7))));
});
