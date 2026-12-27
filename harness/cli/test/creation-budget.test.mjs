import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { creationBudget, recordOutcome } from '../lib/flow/budget.mjs';
import { searchRoutes } from '../lib/experience/reachability.mjs';
import { fixture } from './fixtures/bound-campaign/package.mjs';
import { outcome } from '../../evaluation/suites.mjs';
import { openBrowser, serve } from '../../core/runtime.mjs';

function directory(t) {
  const root = mkdtempSync(join(tmpdir(), 'ga-budget-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  return root;
}

test('reserve, deadline and two consecutive non-improvements stop exploration', t => {
  const root = directory(t);
  const env = { GA_DEADLINE_MS: String(Date.now()+60000), GA_RESERVE_MS:'5000' };
  assert.equal(creationBudget(root, {}), undefined);
  assert.equal(creationBudget(root, {GA_DEADLINE_MS:'1'}).phase, 'expired');
  assert.equal(creationBudget(root, {...env, GA_RESERVE_MS:'70000'}).reason, 'reserve');
  const initial = creationBudget(root, env);
  assert.equal(initial.remainingMs - initial.explorationMs, 5000);
  const record = deficits => recordOutcome(root, 'same', deficits, env);
  record([1,1]);
  record([1,1]);
  assert.equal(record([1,0]).phase, 'explore');
  assert.equal(record([0,1]).phase, 'explore');
  assert.equal(record([1,0]).reason, 'no_progress');
  assert.equal(creationBudget(root, env).explorationMs, 0);
  assert.equal(recordOutcome(root, 'different', [1,0], env).phase, 'explore');
});

test('an expired or hung replay never certifies an ending', async () => {
  const expired = await searchRoutes({ deadlineMs:1, replay:assert.fail });
  assert.equal(expired.runs, 0);
  let aborted = false;
  const result = await searchRoutes({ deadlineMs:Date.now()+150, endings:['A'],
    replay:(_, {signal}) => new Promise(() => signal.addEventListener('abort', () => { aborted = true; })) });
  assert.ok(aborted);
  assert.equal(result.stopReason, 'budget_exhausted');
  assert.equal(result.truncated, true);
  assert.deepEqual(result.uncovered, ['A']);
  assert.deepEqual(result.unreachable, []);
});

test('real CLI records failed seeds, stops retries, and leaves full verification independent', async t => {
  const root = directory(t);
  const pkg = await fixture({ root, mode:'search' });
  const env = { ...process.env, GA_DEADLINE_MS:String(Date.now()+600000), GA_RESERVE_MS:'10000' };
  const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  function run() {
    const r = spawnSync(process.execPath, [cli,'playtest',root,'--only','outcome','--json'],
      {env,encoding:'utf8',timeout:120000});
    assert.equal(r.status, 1, r.error?.message || r.stderr + r.stdout);
    return JSON.parse(r.stdout).suites.outcome;
  }
  const first = run();
  assert.equal(first.status, 'FAIL');
  assert.equal(first.details.failures.informed[0].seed,1000);
  assert.equal(first.details.contract.thresholds.informedWin,0.6);
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(root);
  t.after(server.close);
  const previous = process.env.GA_DEADLINE_MS;
  try {
    process.env.GA_DEADLINE_MS = env.GA_DEADLINE_MS;
    const ctx = { pkg, browser, base:server.base, thresholds:pkg.thresholds, fullVerification:true };
    const retry = () => outcome({ ...ctx, fullVerification:false });
    assert.equal((await retry()).status, 'FAIL');
    assert.equal((await retry()).details.budget.reason,'no_progress');
    assert.equal((await retry()).status, 'NOT_RUN');
    const verdict = await outcome(ctx);
    assert.equal(verdict.status,'FAIL');
    assert.equal(verdict.details.sample.informed.completed,pkg.playtest.episodes);
    process.env.GA_DEADLINE_MS = '1';
    const expired = await outcome({...ctx, _runs:undefined});
    assert.equal(expired.status,'NOT_RUN');
    assert.equal(expired.details.corpus[0].completed,0);
  } finally {
    if (previous === undefined) delete process.env.GA_DEADLINE_MS;
    else process.env.GA_DEADLINE_MS = previous;
  }
});
