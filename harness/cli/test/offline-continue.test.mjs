import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildBrowserKernel } from '../../agent-api/js/build-browser-kernel.mjs';
import { serve } from '../../core/runtime.mjs';
import { workerBrowser } from './worker-browser.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const getBrowser = workerBrowser();
const storageKey = (id, version = 1) => `ga-continue:${id}:${version}`;

async function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-continue-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [template, valid] of [
    ['logic-puzzle', 'Array.isArray(s.pieces) && Array.isArray(s.receipts) && Array.isArray(s.boards[s.round]?.slots)'],
    ['room-management', 'Array.isArray(s.queue) && Array.isArray(s.future) && Number.isFinite(s.time)'],
  ]) {
    const dir = path.join(root, template);
    execFileSync(process.execPath, [cli, 'init', dir, '--id', template, '--title', 'XXX', '--template', template], { cwd: root });
    appendFileSync(path.join(dir, 'game/rules.js'), `
      window.GAME_RULES.save = { id: ${JSON.stringify(template)}, version: 1,
        level: (s) => s.round, validate: (s) => Number.isInteger(s.round) && ${valid} };
    `);
    if (template === 'logic-puzzle') {
      const manifest = JSON.parse(readFileSync(path.join(dir, 'ga.json'), 'utf8'));
      writeFileSync(path.join(dir, 'game/ga-kernel.js'), await buildBrowserKernel(manifest));
    }
  }
  const server = await serve(root);
  t.after(server.close);
  const context = await (await getBrowser()).newContext({
    hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  return { page, context, base: server.base };
}

const startButton = (page) => page.locator('[data-ga-ui="start"]:visible');
const freshRestart = (page) => page.locator('[data-ga-continue-start] + [data-ga-ui="reset"]:visible');
const entry = (base, template) => `${base}/${template}/game/index.html?lang=en`;

async function ready(page, url) {
  if (url) await page.goto(url);
  else await page.reload();
  await page.waitForFunction(() => window.__GA_READY__ && document.documentElement.dataset.gaState === 'ready');
  await startButton(page).waitFor();
}

const state = (page) => page.evaluate(() => ({ snapshot: __GA__.snapshot(), actions: __GA__.legalActions() }));
const keys = (page, prefix) => page.evaluate((prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)), prefix);
const read = (page, key) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);

async function playThree(page, template) {
  assert.equal(await startButton(page).innerText(), 'Start');
  await startButton(page).tap();
  await page.evaluate(() => __GA__.reset(37));
  for (let turn = 0; turn < 3; turn++) {
    const id = template === 'logic-puzzle'
      ? await page.evaluate(() => __GA__.legalActions().find(({ type }) => type === 'wire')?.id ?? 'wait')
      : 'station-' + turn;
    await page.locator(`[data-ga-action="${id}"]:visible`).tap();
  }
  const played = await state(page);
  assert.deepEqual([played.snapshot.seed, played.snapshot.turn], [37, 3]);
  return played;
}

test('three physical moves resume with the same seed, level and legal actions in both template flows', async (t) => {
  const { page, base } = await fixture(t);
  for (const template of ['logic-puzzle', 'room-management']) {
    await ready(page, entry(base, template));
    const history = await keys(page, 'ga-history:');
    const saved = await playThree(page, template);
    assert.deepEqual(await read(page, storageKey(template)), {
      id: template, version: 1, level: saved.snapshot.round, seed: 37, snapshot: saved.snapshot,
    });
    assert.equal(await page.evaluate(() => __GA__.step('unknown-action')), false);
    assert.deepEqual(await keys(page, 'ga-history:'), history);
    if (template === 'room-management') {
      const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.gaAction);
      await page.locator('[data-ga-action="station-1"]').focus();
      await page.keyboard.press('Escape');
      assert.equal(await active(), 'resume');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await active(), 'reset');
      await page.keyboard.press('Tab');
      assert.equal(await active(), 'resume');
      await page.keyboard.press('Enter');
      assert.equal(await active(), 'station-1');
    }

    // An uninterrupted move provides the continuation witness. Quiet probes cannot advance a save.
    const expected = await page.evaluate(() => __GA__.withoutNotifications(() => {
      const checkpoint = __GA__.snapshot();
      if (!__GA__.step('wait')) throw new Error('wait was not accepted');
      const next = __GA__.snapshot();
      __GA__.restore(checkpoint);
      return next;
    }));
    assert.deepEqual((await read(page, storageKey(template))).snapshot, saved.snapshot);
    await ready(page);
    assert.equal(await startButton(page).innerText(), 'Continue');
    assert.equal(await freshRestart(page).innerText(), 'Restart');
    assert.equal(await page.locator('[data-ga-start-instruction]:visible, #ready #rules:visible').count(), 0);
    assert.equal((await state(page)).snapshot.turn, 0);
    await startButton(page).tap();
    assert.deepEqual(await state(page), saved);
    await page.locator('[data-ga-action="wait"]:visible').tap();
    assert.deepEqual((await state(page)).snapshot, expected);

    await page.evaluate(() => {
      for (let i = 0; i < 250 && __GA__.status() === 'playing'; i++) __GA__.step('wait');
    });
    assert.match(await page.evaluate(() => __GA__.status()), /^(won|lost|draw)$/);
    assert.deepEqual(await read(page, storageKey(template)), null);
    await page.locator('[data-ga-history] li:visible').first().waitFor();
    assert.equal(await page.locator('[data-ga-history] li:visible').count(), 1);
    await page.locator('[data-ga-ui="reset"]:visible').first().tap();
    assert.equal((await state(page)).snapshot.turn, 0);
    assert.equal(await startButton(page).innerText(), 'Start');
    t.diagnostic(`${template}: seed 37, turn 3, level ${saved.snapshot.round}, same snapshot and legal moves; finished and restarted`);
  }
});

test('corrupt, mismatched and future snapshots offer a new playable game with an explanation', async (t) => {
  const { page, base } = await fixture(t);
  const template = 'logic-puzzle';
  await ready(page, entry(base, template));
  await playThree(page, template);
  const key = storageKey(template);
  const record = await read(page, key);
  for (const [badKey, raw, message] of [
    [key, '{', /damaged/],
    [key, JSON.stringify({ ...record, level: record.level + 1 }), /damaged/],
    [key, JSON.stringify({ ...record, snapshot: { ...record.snapshot, pieces: null } }), /damaged/],
    [key, JSON.stringify({ ...record, id: 'different-game' }), /damaged/],
    [key, JSON.stringify({ ...record, version: 2 }), /version cannot open/],
    [storageKey(template, 2), JSON.stringify({ ...record, version: 2 }), /version cannot open/],
  ]) {
    await page.evaluate(({ key, badKey, raw }) => {
      localStorage.removeItem(key);
      localStorage.setItem(badKey, raw);
    }, { key, badKey, raw });
    await ready(page);
    assert.equal(await startButton(page).innerText(), 'Start');
    assert.equal(await freshRestart(page).count(), 0);
    assert.match(await page.locator('[data-ga-save-notice]:visible').innerText(), message);
    await startButton(page).tap();
    const [action] = (await state(page)).actions;
    await page.locator(`[data-ga-action="${action.id}"]:visible`).tap();
    assert.equal((await state(page)).snapshot.turn, 1);
  }
  assert.equal((await read(page, storageKey(template, 2))).version, 2);
});

test('unreadable or unwritable storage keeps Start and a real move available', async (t) => {
  const { page, context, base } = await fixture(t);
  for (const blocked of ['read', 'write']) {
    const denied = blocked === 'read' ? page : await context.newPage();
    await denied.addInitScript((blocked) => {
      if (blocked === 'read') {
        Object.defineProperty(window, 'localStorage', {
          get() { throw new DOMException('Storage blocked', 'SecurityError'); },
        });
      } else Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
    }, blocked);
    await ready(denied, entry(base, 'room-management'));
    assert.equal(await startButton(denied).innerText(), 'Start');
    assert.equal(await freshRestart(denied).count(), 0);
    assert.match(await denied.locator('[data-ga-save-notice]:visible').innerText(), /cannot be saved/);
    await startButton(denied).tap();
    await denied.locator('[data-ga-action="station-0"]').tap();
    assert.equal((await state(denied)).snapshot.turn, 1);
  }
});

test('game ids isolate saves on a shared origin and seeded QA or training leaves player progress alone', async (t) => {
  const { page, base } = await fixture(t);
  const template = 'logic-puzzle';
  const key = storageKey(template);
  await ready(page, entry(base, template));
  await playThree(page, template);
  const record = await read(page, key);
  await ready(page, entry(base, 'room-management'));
  assert.equal(await startButton(page).innerText(), 'Start');
  assert.equal(await freshRestart(page).count(), 0);

  for (const [query, seed] of [['&seed=73', 73], ['&fast=1', 1]]) {
    await ready(page, entry(base, template) + query);
    assert.equal(await startButton(page).innerText(), 'Start');
    await startButton(page).tap();
    assert.equal((await state(page)).snapshot.seed, seed);
    await page.locator('[data-ga-action="wait"]:visible').tap();
    assert.deepEqual(await read(page, key), record);
  }

  await ready(page, entry(base, template));
  await page.evaluate(() => {
    __GA__.reset({ seed: 100001, difficulty: 0, split: 'train', scenario: 'solo' });
    __GA__.step('wait');
  });
  assert.deepEqual([await read(page, key), (await state(page)).snapshot.seed], [record, 100001]);

  await ready(page);
  await freshRestart(page).tap();
  assert.equal(await page.locator('html').getAttribute('data-ga-state'), 'playing');
  assert.deepEqual(await read(page, key), null);
  assert.deepEqual(await page.evaluate(() => [__GA__.state().seed, __GA__.state().turn]), [1, 0]);
  await page.evaluate(() => {
    __GA__.step('wait');
    __GA__.reset(81);
  });
  assert.deepEqual(await read(page, key), null);
  assert.deepEqual(await page.evaluate(() => [__GA__.state().seed, __GA__.state().turn]), [81, 0]);
});

test('a second tab with an older view of the slot leaves the newer checkpoint alone', async (t) => {
  const { page, context, base } = await fixture(t);
  const url = entry(base, 'logic-puzzle');
  const stale = await context.newPage();
  await ready(stale, url);
  await ready(page, url);
  await playThree(page, 'logic-puzzle');
  const key = storageKey('logic-puzzle');
  const recent = await read(page, key);
  await startButton(stale).tap();
  await stale.locator('[data-ga-action="wait"]:visible').tap();
  assert.equal((await state(stale)).snapshot.turn, 1);
  assert.deepEqual(await read(stale, key), recent);
  await ready(stale);
  await startButton(stale).tap();
  assert.deepEqual((await state(stale)).snapshot, recent.snapshot);
});
