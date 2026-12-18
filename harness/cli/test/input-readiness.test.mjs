import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { input } from '../../evaluation/suites.mjs';

test('input waits for `phaser` controls and rejects a missing legal control', async (t) => {
  const pkg = loadPackage(fileURLToPath(new URL('../../../modes/guided/starters/scene/', import.meta.url)));
  const server = await serve(pkg.root);
  t.after(server.close);
  const chromium = await openBrowser();
  t.after(() => chromium.close());

  const browserWith = (setup) => ({
    async newContext(options) {
      const context = await chromium.newContext(options);
      await setup(context);
      return context;
    },
  });
  let controlsReleased = false;
  const delayed = browserWith(async (context) => {
    await context.exposeBinding('gaControlsReleased', () => { controlsReleased = true; });
    await context.addInitScript(() => {
      Object.defineProperty(window, '__GA_AGENTS__', {
        configurable: true,
        set(value) {
          Object.defineProperty(window, '__GA_AGENTS__', { value, writable: true, configurable: true });
          // Agent injection follows first paint. Delay only the actionable targets.
          const controls = document.getElementById('hotspots');
          controls.style.display = 'none';
          setTimeout(() => {
            controls.style.removeProperty('display');
            void window.gaControlsReleased();
          }, 1200);
        },
      });
    });
  });
  const healthy = await input({ pkg, browser: delayed, base: server.base });
  assert.equal(healthy.status, 'PASS', JSON.stringify(healthy));
  assert.equal(controlsReleased, true);
  assert.deepEqual(healthy.details.ids, ['upper', 'lower', 'talk', 'wait']);
  assert.match(healthy.summary, /state changed/);

  const missingControl = browserWith((context) => context.route('**/style.css', async (route) => {
    const response = await route.fetch();
    const css = await response.text();
    await route.fulfill({ response, body: css + '\n[data-ga-action="lower"] { display: none !important; }' });
  }));
  const broken = await input({ pkg, browser: missingControl, base: server.base });
  assert.equal(broken.status, 'FAIL', JSON.stringify(broken));
  assert.deepEqual(broken.details.missing, ['lower']);
  assert.match(broken.summary, /actions with no clickable element: lower/);
});
