import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';

// The presenter batches steps and replays them against the final state. An agent (or any caller
// that steps synchronously) can cross a site change inside one batch; the earlier site's events
// must not be replayed against the site now on screen.
test('Bridge presents a synchronous step batch that crosses a site change', async (t) => {
  const dir = fileURLToPath(new URL('../../../games/bridge/', import.meta.url));
  const pkg = loadPackage(dir);
  const server = await serve(dir);
  t.after(() => server.close());
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const session = await openGame(browser, pkg, server.base, { seed: 1000, fast: false });
  t.after(() => session.context.close());
  const { page, errors } = session;
  assert.ok(session.agentReady, session.readinessError ?? 'browser agent unavailable');

  // The life gate samples this exact episode shape: one informed run, then a synchronous replay.
  const episode = await page.evaluate((options) => window.__GA_AGENTS__.episode('informed', 1000, { ...options, keepTrace: true }),
    pkg.playtest);
  assert.equal(episode.status, 'won');
  assert.ok(episode.trace.length > 4);

  const replay = await page.evaluate((trace) => {
    window.__GA__.reset(1000);
    let rejected = null;
    for (const id of trace) {
      if (window.__GA__.step(id) === false) { rejected = id; break; }
    }
    return { rejected, status: window.__GA__.status(), site: window.__GA__.state().site.id };
  }, episode.trace);
  // Let the presentation microtask flush.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  assert.deepEqual(errors, []);
  assert.equal(replay.rejected, null);
  assert.equal(replay.status, 'won');
});