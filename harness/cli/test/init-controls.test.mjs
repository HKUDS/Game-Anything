import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openGame, serve } from '../../core/runtime.mjs';
import { workerBrowser } from './worker-browser.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const getBrowser = workerBrowser();

function generate(t, options) {
  const workspace = mkdtempSync(path.join(tmpdir(), 'ga-init-controls-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const game = path.join(workspace, 'garden');
  execFileSync(process.execPath, [cli, 'init', game, '--id', 'garden', '--title', 'Garden', ...options],
    { cwd: workspace });
  return { workspace, game };
}

for (const [name, options] of [
  ['default browser', []],
  ['room-management', ['--template', 'room-management']],
  ['action-rpg', ['--template', 'action-rpg']],
  ['city-builder', ['--template', 'city-builder']],
  ['soaring-race', ['--template', 'soaring-race']],
]) {
  test(`ga init with the ${name} template passes launch and controls`, (t) => {
    const { workspace, game } = generate(t, options);
    const result = spawnSync(process.execPath, [cli, 'verify', game, '--only', 'launch,controls', '--json'],
      { cwd: workspace, encoding: 'utf8' });
    assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
    const { launch, controls } = JSON.parse(result.stdout).suites;
    assert.equal(launch.status, 'PASS', launch.summary);
    assert.equal(controls.status, 'PASS', controls.summary);
  });
}

for (const [name, options] of [
  ['default browser', []],
  ['room-management', ['--template', 'room-management']],
]) {
  test(`the generated ${name} game gates play and offers replay and reset on its result screen`, async (t) => {
    const { game } = generate(t, options);
    const pkg = loadPackage(game);
    const server = await serve(game);
    t.after(server.close);
    const browser = await getBrowser();
    const opened = await openGame(browser, pkg, server.base, {
      start: false, seed: 37, lang: 'zh-CN', hasTouch: true, viewport: { width: 390, height: 844 },
    });
    const { page, context } = opened;
    try {
      assert.ok(opened.apiReady, opened.readinessError);
      const flow = () => page.locator('html').getAttribute('data-ga-state');
      const snapshot = () => page.evaluate(() => window.__GA__.snapshot());
      const ui = (id) => page.locator(`[data-ga-ui="${id}"]:visible`);
      const initial = await snapshot();
      assert.equal(await flow(), 'ready');
      if (name === 'room-management') assert.equal(await page.locator('.ga-tutorial__prompt').isVisible(), false);
      await page.evaluate(() => document.querySelector('[data-ga-action]')?.click());
      assert.equal(await flow(), 'ready');
      assert.deepEqual(await snapshot(), initial);
      if (!options.length) {
        const point = await page.locator('[data-ga-action="wait"]').evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
        });
        assert.ok(point, 'the fixture exposes a gameplay target outside the start panel');
        await page.touchscreen.tap(point.x, point.y);
        assert.equal(await flow(), 'ready');
        assert.deepEqual(await snapshot(), initial);
      }
      await ui('start').tap();
      assert.equal(await flow(), 'playing');
      // The prompt is placed on the next frame after play starts.
      if (name === 'room-management') await page.locator('.ga-tutorial__prompt').waitFor({ state: 'visible', timeout: 1000 });
      await ui('pause').tap();
      assert.equal(await flow(), 'paused');
      const accepted = await page.evaluate(() => window.__GA__.step(window.__GA__.legalActions()[0]));
      assert.equal(accepted, false);
      assert.deepEqual(await snapshot(), initial);
      await ui('resume').tap();

      const finish = () => page.evaluate((playtest) => window.__GA_AGENTS__.episode('random', 37, playtest).status, pkg.playtest);
      for (const action of ['restart', 'reset']) {
        assert.notEqual(await finish(), 'playing');
        await ui('restart').waitFor({ state: 'visible' });
        assert.equal(await flow(), 'ended');
        await ui(action).tap();
        await page.waitForFunction((state) => document.documentElement.dataset.gaState === state,
          action === 'restart' ? 'playing' : 'ready');
        assert.deepEqual(await snapshot(), initial);
      }
    } finally {
      await context.close();
    }
  });
}

test('the generated soaring game resets to the course selected in its pause menu', async (t) => {
  const { game } = generate(t, ['--template', 'soaring-race']);
  const pkg = loadPackage(game);
  const server = await serve(game);
  t.after(server.close);
  const browser = await getBrowser();
  const { page, context, apiReady, readinessError } = await openGame(browser, pkg, server.base);
  try {
    assert.ok(apiReady, readinessError);
    const pause = page.locator('[data-ga-ui="pause"]:visible');
    const reset = page.locator('[data-ga-ui="reset"]:visible');
    const initialCourse = await page.evaluate(() => window.__GA__.state().day);
    const course = (initialCourse + 1) % 4;
    await pause.click();
    await page.locator('#tier').selectOption(String(course));
    await reset.click();
    assert.equal(await page.locator('html').getAttribute('data-ga-state'), 'ready');
    assert.deepEqual(await page.evaluate(() => {
      const { day, turn } = window.__GA__.state();
      return { day, turn };
    }), { day: course, turn: 0 });
  } finally {
    await context.close();
  }
});
