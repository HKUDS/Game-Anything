import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));

// Substitute the exporter entry fields and a fake engine loader. the component-editor engine's real jslib
// runs with a mock WASM heap. the scene-editor engine's fake player performs the same interface calls
// as the GDScript. Neither fake paints or supplies evidence for a native game.
function mockExport(root, authoring, engine) {
  const output = path.join(root, 'game', 'web');
  mkdirSync(output);
  const unity = engine === 'unity';
  const shell = unity ? 'engine/Assets/WebGLTemplates/GA/index.html' : 'engine/shell.html';
  let html = readFileSync(path.join(authoring, shell), 'utf8');
  const boot = `
    function connect(frame, paint, now) {
      window.mockEngineClock = now;
      window.mockEngine = (revisionOffset = 0) => {
        const view = JSON.parse(frame(-1));
        paint(view.revision + revisionOffset, 500, 424, 153, 232, 847, 235);
        return view;
      };
    }`;
  if (unity) {
    html = html.replace(/\{\{\{ (\w+)_FILENAME \}\}\}/g, (_, key) => key.toLowerCase() + '.js');
    mkdirSync(path.join(output, 'Build'));
    const plugin = readFileSync(path.join(authoring, 'engine/Assets/Plugins/WebGL/GaBridge.jslib'), 'utf8');
    writeFileSync(path.join(output, 'Build/loader.js'), `
      ${boot}
      const LibraryManager = { library: {} };
      const mergeInto = Object.assign;
      let heap = '';
      function lengthBytesUTF8(s) { return new TextEncoder().encode(s).length; }
      function _malloc() { return 1; }
      function stringToUTF8(s) { heap = s; }
      ${plugin}
      window.createUnityInstance = async () => {
        const bridge = LibraryManager.library;
        connect((revision) => bridge.GA_Frame(revision) ? heap : '', bridge.GA_Paint, bridge.GA_Now);
      };
    `);
  } else {
    html = html.replace('$GODOT_URL', 'index.js').replace('$GODOT_CONFIG', '{}');
    writeFileSync(path.join(output, 'index.js'), `
      ${boot}
      window.Engine = class { async startGame() { connect(GAEngine.frame, GAEngine.paint, GAEngine.now); } };
    `);
  }
  writeFileSync(path.join(output, 'index.html'), html);
}

test('both generated shells boot the v1 rules before the first native paint and share the real click path', async (t) => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const workspace = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'ga-engine-bridge-')));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  for (const engine of ['unity', 'godot']) {
    const root = path.join(workspace, engine);
    execFileSync(process.execPath, [cli, 'init', root, '--id', engine, '--title', 'Bridge fixture', '--engine', engine]);
    mockExport(root, path.join(workspace, '.ga-tmp', 'engine-source', engine), engine);
    const server = await serve(root);
    const env = await loadEnv(root);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    try {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const lang = engine === 'unity' ? 'en' : 'zh-CN';
      const response = await page.goto(`${server.base}/game/web/index.html?seed=17&lang=${lang}`);
      assert.equal(response.status(), 200);
      await page.waitForFunction(() => typeof window.mockEngine === 'function');
      const early = await page.evaluate(() => ({
        version: window.__GA__.version, ready: window.__GA_READY__, state: window.__GA__.state(),
        visibleActions: document.querySelectorAll('[data-ga-action]:not([hidden])').length,
        life: window.__GA_LIFE__(),
      }));
      env.reset(17);
      assert.deepEqual(early, { version: 1, ready: false, state: env.api.state(), visibleActions: 0, life: null });
      assert.equal(await page.evaluate(() => window.mockEngine().reduced), true);
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.match(await page.locator('[data-ga-action="left"]').innerText(), lang === 'en' ? /^Left\b/ : /^左侧/);
      assert.equal(await page.locator('[data-ga-action]:visible').count(), 3);
      await page.evaluate(() => document.querySelector('[data-ga-action="left"]').click());
      assert.deepEqual(await page.evaluate(() => window.__GA__.state()), env.api.state());
      await page.locator('[data-ga-ui="start"]').click();

      await page.locator('[data-ga-ui="pause"]').click();
      const pausedAt = await page.evaluate(() => window.mockEngineClock());
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.mockEngineClock()), pausedAt);
      await page.locator('[data-ga-ui="resume"]').click();

      for (const id of ['left', 'right', 'wait']) {
        await page.locator(`[data-ga-action="${id}"]`).click();
        env.step({ action: id });
        const drawn = await page.evaluate(() => window.mockEngine());
        assert.equal(drawn.lastAction, id);
        assert.deepEqual(await page.evaluate(() => window.__GA__.state()), env.api.state());
      }
      const snapshot = await page.evaluate(() => window.__GA__.snapshot());
      await page.evaluate((saved) => {
        window.__GA__.reset(17);
        window.__GA__.restore(saved);
      }, snapshot);
      assert.deepEqual(await page.evaluate(() => window.__GA__.state()), snapshot);
      assert.deepEqual(errors, []);

      const delayedPaint = { async newContext(options) {
        const context = await browser.newContext(options);
        await context.addInitScript(() => {
          Object.defineProperty(window, 'mockEngine', {
            set(paint) {
              setTimeout(() => {
                window.sawEarlyAPI = window.__GA__?.version === 1 && window.__GA_READY__ === false;
                paint();
              }, 160);
            },
          });
        });
        return context;
      } };
      const game = await openGame(delayedPaint, loadPackage(root), server.base);
      try {
        assert.equal(game.agentReady, true, game.readinessError);
        assert.deepEqual(await game.page.evaluate(() => [window.sawEarlyAPI, window.__GA_READY__]), [true, true]);
        assert.equal(await game.page.locator('[data-ga-action]:visible').count(), 3);
      } finally {
        await game.context.close();
      }
    } finally {
      await page.close();
      env.close();
      await server.close();
    }
  }
});

test('the browser refuses native readiness with a missing loader or a stale paint revision', async (t) => {
  const workspace = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'ga-engine-unready-')));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const browser = await openBrowser();
  t.after(() => browser.close());
  for (const [engine, loader] of [['unity', 'Build/loader.js'], ['godot', 'index.js']]) {
    const root = path.join(workspace, engine);
    execFileSync(process.execPath, [cli, 'init', root, '--id', engine, '--title', 'XXX', '--engine', engine]);
    mockExport(root, path.join(workspace, '.ga-tmp', 'engine-source', engine), engine);
    const pkg = loadPackage(root);
    const server = await serve(root);
    const readiness = { timeout: 1500, retryTimeout: false };
    try {
      const stalePaint = await openGame(browser, pkg, server.base, {
        ...readiness,
        configureContext: (context) => context.addInitScript(() => {
          Object.defineProperty(window, 'mockEngine', {
            set(paint) { window.stalePaint = paint(-1).revision - 1; },
          });
        }),
      });
      try {
        assert.equal(stalePaint.agentReady, false, engine);
        assert.match(stalePaint.readinessError, /waiting for window\.__GA__ and first paint/);
        assert.equal(await stalePaint.page.evaluate(() => Number.isInteger(window.stalePaint)), true, engine);
        assert.deepEqual(await stalePaint.page.evaluate(() => [
          window.__GA__.version, window.__GA_READY__, performance.getEntriesByName('ga:first-paint').length,
        ]), [1, false, 0], engine);
        assert.equal(await stalePaint.page.locator('[data-ga-action]:visible').count(), 0, engine);
      } finally {
        await stalePaint.context.close();
      }

      unlinkSync(path.join(root, 'game/web', loader));
      const missingLoader = await openGame(browser, pkg, server.base, readiness);
      try {
        assert.equal(missingLoader.agentReady, false, engine);
        assert.match(missingLoader.errors.join('\n'), /GA engine did not start/);
      } finally {
        await missingLoader.context.close();
      }
    } finally {
      await server.close();
    }
  }
});
