import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPackage, openGame, serve } from '../../core/runtime.mjs';
import { workerBrowser } from './worker-browser.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const getBrowser = workerBrowser();

function generate(t, options = []) {
  const workspace = mkdtempSync(path.join(tmpdir(), 'ga-settlement-history-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const game = path.join(workspace, 'history-fixture');
  execFileSync(process.execPath, [cli, 'init', game, '--id', 'history-fixture', '--title', 'History Fixture', ...options],
    { cwd: workspace });
  return { workspace, game, pkg: loadPackage(game) };
}

function waitForGame(page) {
  return page.waitForFunction(() => window.__GA__ && window.__GA_READY__ !== false &&
    window.__GA__.status() === 'playing');
}

function finish(page, pkg, silent = false) {
  return page.evaluate(({ maxSteps, silent }) => {
    const api = window.__GA__;
    const run = () => {
      api.reset(37);
      for (let turn = 0; turn < maxSteps && api.status() === 'playing'; turn++) {
        if (!api.step(api.legalActions().find((action) => action.idle))) break;
      }
      return api.status();
    };
    if (!silent) return run();
    return api.withoutNotifications(() => {
      const snapshot = api.snapshot();
      const status = run();
      api.restore(snapshot);
      return status;
    });
  }, { maxSteps: pkg.playtest.maxSteps, silent });
}

const historyRows = (page) => page.locator('[data-ga-history] li:visible');
const readRows = (page) => historyRows(page).evaluateAll((items) => items.map((item) =>
  [item.dataset.outcome, Date.parse(item.querySelector('time').dateTime)]));
const readStorage = (page) => page.evaluate(() => Object.keys(localStorage)
  .filter((key) => key.startsWith('ga-history:'))
  .map((key) => JSON.parse(localStorage.getItem(key)))
  .sort((a, b) => (b.rank ?? b.at) - (a.rank ?? a.at) || b.order - a.order)
  .map(({ outcome, at }) => [outcome, at]));

async function startServer(t, workspace, ...args) {
  const child = spawn(process.execPath, [cli, ...args], {
    cwd: workspace, env: { ...process.env, XDG_STATE_HOME: path.join(workspace, 'state') },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exited = once(child, 'close');
  const stop = async () => { child.kill(); await exited; };
  t.after(stop);
  const lines = createInterface({ input: child.stdout });
  try {
    const [line] = await Promise.race([
      once(lines, 'line', { signal: t.signal }),
      exited.then(([code]) => { throw new Error(`ga ${args[0]} exited with status ${code}`); }),
    ]);
    return { url: new URL(line), stop };
  } finally {
    lines.close();
  }
}

const startPreview = (t, { workspace, game }) => startServer(t, workspace, 'serve', game);

for (const [name, options] of [
  ['default browser game', []],
  ['room management game', ['--template', 'room-management']],
]) {
  test(`a new ${name} shows the five most recent results and keeps them on reload`, async (t) => {
    const { game, pkg } = generate(t, options);
    const server = await serve(game);
    t.after(server.close);
    const opened = await openGame(await getBrowser(), pkg, server.base, {
      start: false, injectAgent: false, lang: 'zh-CN', viewport: { width: 390, height: 844 },
    });
    const { page, context, errors } = opened;
    try {
      assert.ok(opened.apiReady, opened.readinessError);
      assert.deepEqual(await readRows(page), []);
      assert.equal(await finish(page, pkg, true), 'lost');
      assert.deepEqual(await readStorage(page), []);
      assert.deepEqual(await readRows(page), []);

      const expected = [];
      for (let run = 0; run < 7; run++) {
        if (run === 6) {
          await page.reload();
          await waitForGame(page);
          assert.deepEqual(await readStorage(page), expected.slice(0, 5));
          assert.deepEqual(await readRows(page), []);
        }
        const at = Date.UTC(2025, 0, 1, 10, run);
        await page.clock.setFixedTime(new Date(at));
        const outcome = await finish(page, pkg);
        assert.equal(outcome, 'lost');
        expected.unshift([outcome, at]);
        await historyRows(page).first().waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-ga-history-label]:visible').innerText(), '最近五局');
        assert.deepEqual(await readRows(page), expected.slice(0, 5));
        assert.deepEqual(await readStorage(page), expected.slice(0, 5));
        await page.evaluate(() => window.__GA__.restore(window.__GA__.snapshot()));
        assert.deepEqual(await readStorage(page), expected.slice(0, 5));
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
}

test('a generated game keeps results after restarting ga serve', { timeout: 20000 }, async (t) => {
  const fixture = generate(t);
  const initial = await startPreview(t, fixture);
  const context = await (await getBrowser()).newContext();
  try {
    const page = await context.newPage();
    await page.goto(initial.url.href);
    await waitForGame(page);
    await page.goto(new URL('./', initial.url).href);
    await waitForGame(page);
    await page.clock.setFixedTime(new Date(3000));
    assert.equal(await finish(page, fixture.pkg), 'lost');
    await historyRows(page).first().waitFor({ state: 'visible' });
    assert.deepEqual(await readRows(page), [['lost', 3000]]);

    await initial.stop();
    const sibling = path.join(fixture.workspace, 'another-game');
    execFileSync(process.execPath, [cli, 'init', sibling, '--id', 'another-game', '--title', 'Another Game'],
      { cwd: fixture.workspace });
    const isolated = await startPreview(t, { ...fixture, game: sibling });
    assert.notEqual(isolated.url.origin, initial.url.origin);
    const restarted = await startPreview(t, fixture);
    assert.equal(restarted.url.href, initial.url.href);
    await page.goto(restarted.url.href);
    await waitForGame(page);
    await page.clock.setFixedTime(new Date(4000));
    assert.equal(await finish(page, fixture.pkg), 'lost');
    await historyRows(page).first().waitFor({ state: 'visible' });
    assert.deepEqual(await readRows(page), [['lost', 4000], ['lost', 3000]]);
  } finally {
    await context.close();
  }
});

test('two tabs retain both results when they settle concurrently', async (t) => {
  const { game, pkg } = generate(t);
  const server = await serve(game);
  t.after(server.close);
  const context = await (await getBrowser()).newContext();
  try {
    const pages = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all(pages.map(async (page) => {
      await page.goto(server.base + '/' + pkg.manifest.entry);
      await waitForGame(page);
    }));
    for (let run = 0; run < 8; run++) {
      const at = Date.UTC(2025, 0, 1, 10, run);
      // Playwright's virtual clock is shared by the two pages in this context.
      await Promise.all(pages.map((page) => page.evaluate((time) => { Date.now = () => time; }, at)));
      assert.deepEqual(await Promise.all(pages.map((page) => finish(page, pkg))), ['lost', 'lost']);
      const expected = Array.from({ length: run + 1 }, (_, index) => at - index * 60_000)
        .flatMap((time) => [['lost', time], ['lost', time]]).slice(0, 5);
      for (const page of pages) {
        await page.waitForFunction((times) => {
          const rows = [...document.querySelectorAll('[data-ga-history] time')];
          return rows.length === times.length && rows.every((row, index) => row.dateTime === times[index]);
        }, expected.map(([, time]) => new Date(time).toISOString()));
        assert.deepEqual(await readRows(page), expected);
        assert.deepEqual(await readStorage(page), expected);
      }
    }
  } finally {
    await context.close();
  }
});

test('results completed after a clock rollback are newest even across reloads', async (t) => {
  const { game, pkg } = generate(t);
  const server = await serve(game);
  t.after(server.close);
  const { page, context, apiReady, readinessError } = await openGame(await getBrowser(), pkg, server.base,
    { start: false, injectAgent: false });
  try {
    assert.ok(apiReady, readinessError);
    const start = Date.UTC(2025, 0, 1, 10);
    let expected = [];
    for (let run = 0; run < 5; run++) {
      const at = start + run * 60_000;
      await page.clock.setFixedTime(new Date(at));
      assert.equal(await finish(page, pkg), 'lost');
      expected.unshift(['lost', at]);
    }
    assert.deepEqual(await readStorage(page), expected);
    // Rows previously written by the kernel had timestamps and no persistent rank.
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage).filter((key) => key.startsWith('ga-history:'))) {
        const entry = JSON.parse(localStorage.getItem(key));
        delete entry.rank;
        localStorage.setItem(key, JSON.stringify(entry));
      }
    });

    for (const at of [start - 60_000, start - 120_000]) {
      await page.reload();
      await waitForGame(page);
      await page.clock.setFixedTime(new Date(at));
      assert.equal(await finish(page, pkg), 'lost');
      expected = [['lost', at], ...expected.slice(0, 4)];
      await historyRows(page).last().waitFor({ state: 'visible' });
      assert.deepEqual(await readRows(page), expected);
      assert.deepEqual(await readStorage(page), expected);
    }
  } finally {
    await context.close();
  }
});

test('a newly generated game retains its isolated origin and history across ga hub restarts', { timeout: 20000 }, async (t) => {
  const { workspace, game, pkg } = generate(t);
  const neighbor = path.join(workspace, 'hub-neighbor');
  execFileSync(process.execPath, [cli, 'init', neighbor, '--id', 'hub-neighbor', '--title', 'Hub Neighbor'], { cwd: workspace });
  for (const dir of [game, neighbor]) {
    execFileSync(process.execPath, [cli, 'publish', dir, '--preview'], { cwd: workspace });
  }
  const context = await (await getBrowser()).newContext();
  const first = await startServer(t, workspace, 'hub', '--root', workspace);
  async function neighborOrigin(hub) {
    const response = await fetch(new URL('play/hub-neighbor/launch.json', hub.url));
    assert.equal(response.status, 200);
    return new URL((await response.json()).entry).origin;
  }
  async function play(hub) {
    const page = await context.newPage();
    await page.goto(new URL('play/history-fixture/', hub.url).href);
    const frame = await (await page.locator('iframe').elementHandle()).contentFrame();
    assert.ok(frame);
    await waitForGame(frame);
    assert.equal(await finish(frame, pkg), 'lost');
    await historyRows(frame).first().waitFor({ state: 'visible' });
    const result = { origin: new URL(frame.url()).origin, rows: await historyRows(frame).count() };
    await page.close();
    return result;
  }

  try {
    const previous = await play(first);
    const neighborBefore = await neighborOrigin(first);
    assert.notEqual(previous.origin, first.url.origin);
    assert.notEqual(previous.origin, neighborBefore);
    assert.equal(previous.rows, 1);
    await first.stop();
    const restarted = await startServer(t, workspace, 'hub', '--root', workspace);
    assert.equal(restarted.url.href, first.url.href);
    assert.equal(await neighborOrigin(restarted), neighborBefore);
    assert.deepEqual(await play(restarted), { ...previous, rows: 2 });
  } finally {
    await context.close();
  }
});
