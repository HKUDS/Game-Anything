import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadPackage, serve } from '../../core/runtime.mjs';
import { groundTruth, outcome } from '../../evaluation/suites.mjs';
import { fixture as campaign } from './fixtures/bound-campaign/package.mjs';
import { workerBrowser } from './worker-browser.mjs';

const browserFor = workerBrowser();

test('independent default-browser replays diagnose a search miss only on a legal same-seed win', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-browser-reference-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const browser = await browserFor();
  for (const legal of [true, false]) {
    let pkg = await campaign({ root: path.join(root, String(legal)), mode: 'search' });
    const file = pkg.path('design/levels.json');
    const plan = JSON.parse(readFileSync(file));
    delete plan.structure;
    writeFileSync(file, JSON.stringify(plan));
    const actions = ['low', 'commit', 'low', 'commit', 'low', 'wait', 'commit', 'low', 'commit',
      'low', 'commit', 'low', 'wait', 'commit', 'high', 'commit', 'high', 'wait', 'commit', 'high',
      'commit', 'high', 'commit'];
    if (!legal) actions[0] = 'not-legal';
    pkg.manifest.env.benchmark = { browserReference: { seed: 1000, actions } };
    writeFileSync(pkg.path('ga.json'), JSON.stringify(pkg.manifest));
    pkg = loadPackage(pkg.root);
    const server = await serve(pkg.root);
    try {
      const verdict = await outcome({ pkg, browser, base: server.base, thresholds: pkg.thresholds });
      assert.equal(verdict.status, 'FAIL');
      assert.ok(verdict.details.winRates.informed < pkg.thresholds.informedWin);
      assert.match(verdict.summary, legal ? /inadequate search coverage/ : /feasibility remains undetermined/);
    } finally { await server.close(); }
  }
});

test('benchmark rule claims require the declared intervention effect with a negative control', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-explicit-causal-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const browser = await browserFor();
  for (const [mode, minChange, expected] of [['healthy', 1, 'PASS'], ['healthy', 2, 'FAIL'], ['tags-only', 1, 'FAIL']]) {
    let pkg = await campaign({ root: path.join(root, mode + minChange), mode });
    pkg.manifest.env.benchmark = { ruleClaims: { K2: { direction: 'decrease', minChange } } };
    writeFileSync(pkg.path('ga.json'), JSON.stringify(pkg.manifest));
    pkg = loadPackage(pkg.root);
    const server = await serve(pkg.root);
    try {
      const verdict = await groundTruth({ pkg, browser, base: server.base, thresholds: pkg.thresholds });
      assert.equal(verdict.status, expected, verdict.summary);
      if (expected === 'PASS') assert.equal(verdict.details.benchmarkRules.status, 'PASS');
      else assert.match(verdict.summary, /causal change|new parameter did not change/);
    } finally { await server.close(); }
  }
});
