import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openBrowser, serve } from '../../core/runtime.mjs';
import { difficulty } from '../../evaluation/suites.mjs';
import { fixture } from './fixtures/bound-campaign/package.mjs';

test('difficulty reports actual campaign phases, changed rule effects and scoped human timing', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-gameplay-structure-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(root);
  t.after(server.close);
  const ctx = (pkg) => ({ pkg, browser, base: server.base, thresholds: pkg.thresholds });
  const pkg = await fixture({ root });
  const healthy = await difficulty(ctx(pkg));
  assert.equal(healthy.status, 'PASS', healthy.summary);
  const { routes, newElements, ruleEffects, matchedOutcomes, qualifiedDuration } = healthy.details.campaign;
  assert.equal(routes[0].reached, 10);
  assert.equal(new Set(routes[0].phases).size, 10);
  assert.equal(newElements.filter(({ passed }) => passed).length, 10);
  assert.equal(new Set(ruleEffects.map(({ id }) => id)).size, 4);
  assert.ok(ruleEffects.every(({ correct, changedRule }) =>
    correct.accepted && !changedRule.accepted && correct.effect !== changedRule.effect));
  assert.equal(new Set(matchedOutcomes.filter(({ changedStatus }) => changedStatus !== 'won').map(({ id }) => id)).size, 4);
  assert.equal(qualifiedDuration.status, 'unverified');
  assert.equal(qualifiedDuration.medianSeconds, null);

  const { buildDigest, planDigest } = healthy.details.structure;
  await mkdir(pkg.path('qa'));
  for (const [seconds, status, timing] of [[960, 'PASS', 'verified'], [840, 'FAIL', 'out-of-band'], [1260, 'FAIL', 'out-of-band']]) {
    await writeFile(pkg.path('qa/structure-pacing.json'), JSON.stringify({
      version: 2, buildDigest, planDigest,
      calibration: { reference: 'timing fixture', frozenAt: '2026-01-01', minimumQualifiedCompletions: 2 },
      runs: ['a', 'b'].map((player) => ({
        id: player, player, cohort: 'qualified', status: 'won', startedAt: '2026-01-02',
        entry: 'ordinary', wallSeconds: seconds + 60, pauseSeconds: 45, menuSeconds: 15,
      })),
    }));
    const verdict = await difficulty(ctx(pkg));
    assert.equal(verdict.status, status, verdict.summary);
    assert.equal(verdict.details.campaign.qualifiedDuration.status, timing);
    assert.equal(verdict.details.campaign.qualifiedDuration.medianSeconds, seconds);
  }

  for (const [mode, message] of [
    ['repeated', /ordered phases.*reached/],
    ['tags-only', /new parameter did not change both the world value and local acceptance/],
  ]) {
    const altered = await difficulty(ctx(await fixture({ root, mode })));
    assert.equal(altered.status, 'FAIL', altered.summary);
    assert.match(altered.summary, message);
  }

  const bypass = await fixture({ root });
  const rulesPath = bypass.path('game', 'rules.js');
  const original = await readFile(rulesPath, 'utf8');
  const canCommit = '(state.accepted || state.canBypass)';
  const modified = original
    .replace('if (state.accepted) return activeRest', `if ${canCommit} return activeRest`)
    .replaceAll('&& state.accepted', `&& ${canCommit}`)
    .replace('state.accepted = false;', 'state.accepted = false; state.canBypass = false;')
    .replace('if (!right && state.level >= 2)', 'state.canBypass = right && config.K2.contribution !== base;\n    if (!right && state.level >= 2)');
  assert.notEqual(original, modified);
  await writeFile(rulesPath, modified);
  const uncheckedWin = await difficulty(ctx(bypass));
  assert.equal(uncheckedWin.status, 'FAIL', uncheckedWin.summary);
  assert.match(uncheckedWin.summary, /matched campaign still wins.*K2/);
});
