import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import { lifeSuite } from '../lib/life.mjs';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';
import { buildDialogueRules } from '../../../modes/guided/skills/ga-narrative/tools/compile-dialogue.mjs';
import { setupBakery } from './fixtures/dialogue-bakery/setup.mjs';

test('life checks actual character decisions only for declared forks', { timeout: 90000 }, async (t) => {
  const dir = await setupBakery();
  t.after(() => rm(dir, { force: true, recursive: true }));
  const server = await serve(dir);
  t.after(() => server.close());
  const browser = await openBrowser();
  t.after(() => browser.close());
  const pkg = loadPackage(dir);
  const run = () => lifeSuite({ pkg, browser, base: server.base });

  await t.test('one ticket, two legal holders and recaps, with a saved recovery', async (t) => {
    const result = await run();
    assert.equal(result.status, 'PASS', result.summary);
    const { decisions } = result.details;
    assert.equal(decisions.privateFactChecked, true);
    assert.equal(decisions.opening.intent.actor, 'ben');
    assert.deepEqual(decisions.forks.map(({ handoff, legal, status, outcomeKey }) =>
      ({ handoff, legal, status, outcomeKey })), [
      { handoff: 'check-nell', legal: ['check-nell', 'wait'], status: 'won', outcomeKey: 'recap.ticket_nell' },
      { handoff: 'check-ben', legal: ['check-ben', 'wait'], status: 'won', outcomeKey: 'recap.ticket_ben' },
    ]);
    const recovery = decisions.forks[1].events;
    assert.deepEqual(recovery, [
      { actor: 'ben', subject: 'ticket', at: 3, type: 'promise', due: 5 },
      { actor: 'ben', subject: 'ticket', at: 5, type: 'block', action: 'wait', due: 6, key: 'dialogue.line.mia_grace' },
      { actor: 'ben', subject: 'ticket', at: 6, type: 'rechoice', action: 'check-ben' },
    ]);
    t.diagnostic(`seed ${decisions.seed}: ${decisions.forks.map(({ handoff, outcomeKey }) => `${handoff} → ${outcomeKey}`).join(', ')}`);
    t.diagnostic(`Ben's promise due on turn ${recovery[0].due}, blocked on turn ${recovery[1].at}, re-chosen on turn ${recovery[2].at}`);

    const shots = process.env.GA_DIALOGUE_SHOTS_DIR;
    const { page, context, apiReady, readinessError } = await openGame(browser, pkg, server.base, { seed: 2, lang: 'en', fast: false });
    try {
      assert.equal(apiReady, true, readinessError);
      for (const action of pkg.manifest.life.decisions.forks[1].approach.concat(['wait', 'wait'])) {
        await page.locator(`[data-ga-action="${action}"]`).click();
      }
      const block = page.locator('[data-ga-decision-block]');
      assert.equal(await block.textContent(), 'I can hold the hatch a little longer.');
      if (shots) {
        await mkdir(shots, { recursive: true });
        await page.screenshot({ path: path.join(shots, 'desktop-en-blocked.png') });
      }
      const handoff = page.locator('[data-ga-action="check-ben"]');
      const recap = page.locator('[data-ga-decision-outcome]');
      await page.locator('#save').click();
      await handoff.click();
      assert.equal(await recap.getAttribute('data-ga-decision-outcome'), 'recap.ticket_ben');
      await page.locator('#load').click();
      assert.equal(await block.isVisible(), true);
      await handoff.click();
      assert.equal(await recap.getAttribute('data-ga-decision-outcome'), 'recap.ticket_ben');
    } finally {
      await context.close();
    }
  });

  async function mutate(relative, from, to, check) {
    const file = pkg.path(relative);
    const source = await readFile(file, 'utf8');
    const edited = source.replace(from, to);
    assert.notEqual(edited, source);
    const rebuild = relative.startsWith('game/data/');
    try {
      await writeFile(file, edited);
      if (rebuild) await buildDialogueRules(dir);
      await check();
    } finally {
      await writeFile(file, source);
      if (rebuild) await buildDialogueRules(dir);
    }
  }

  async function failsDespiteMotion(t, message) {
    const result = await run();
    assert.equal(result.details.pass, true, 'existing scene-motion check should pass');
    assert.equal(result.status, 'FAIL');
    assert.equal(result.details.decisions.status, 'FAIL');
    assert.match(result.details.decisions.summary, message);
    t.diagnostic(`activity PASS; decisions FAIL: ${result.details.decisions.summary}`);
  }

  await t.test('expressive dialogue with a handoff that ignores the actual holder fails', async (t) => {
    await mutate('game/data/dialogue.ink', /\{ticket_owner == "(nell|ben|mia)"\} (?=\[dialogue\.choice\.check)/g, '', async () => {
      await failsDespiteMotion(t, /exclusive legal handoff/);
      const plan = pkg.manifest.life.decisions;
      try {
        delete pkg.manifest.life.decisions;
        const decorative = await run();
        assert.equal(decorative.status, 'PASS', decorative.summary);
        assert.equal(decorative.details.decisions, undefined);
      } finally {
        pkg.manifest.life.decisions = plan;
      }
    });
  });

  await t.test('a valid-looking cue cannot disclose a private decision', async (t) => {
    await mutate('game/data/rules.source.js', '    journal.intent = publicIntent(story);',
      `    if (at === 1 && !state.courtesyHold) story.lines[0].key = 'dialogue.line.mia_grace';
    journal.intent = publicIntent(story);`,
      () => failsDespiteMotion(t, /private fact changed the public cue/));
  });

  await t.test('a re-choice off the declared beat fails', async (t) => {
    await mutate('game/data/rules.source.js', 'due: at + 1, key:', 'due: at + 2, key:',
      () => failsDespiteMotion(t, /re-choice must be accepted on the turn declared by its block/));
  });

  await t.test('different legal handoffs with the same recap fail', async (t) => {
    await mutate('game/data/rules.source.js', '`recap.ticket_${story.inventory.ticket}`', "'recap.ticket_nell'",
      () => failsDespiteMotion(t, /different outcome keys and visible recaps/));
  });
});
