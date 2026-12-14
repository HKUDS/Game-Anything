import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { difficulty, onboarding } from '../../evaluation/suites.mjs';

const source = fileURLToPath(new URL('./fixtures/diff-pressure/', import.meta.url));
const shape = /nonempty beats array/;

test('a levels plan without beats fails as an authoring problem, not a crash', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-levels-shape-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(source, root, { recursive: true });
  const pkg = loadPackage(root);
  const levelsPath = pkg.path('design', 'levels.json');
  const healthyPlan = await readFile(levelsPath, 'utf8');
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(root);
  t.after(() => server.close());
  const ctx = { pkg, browser, base: server.base };

  const healthyDifficulty = await difficulty(ctx);
  assert.equal(healthyDifficulty.status, 'PASS', healthyDifficulty.summary);
  const healthyOnboarding = await onboarding(ctx);
  assert.doesNotMatch(JSON.stringify(healthyOnboarding), shape);

  for (const plan of [{ version: 1, levels: [] }, { version: 1, beats: [] }, { version: 1, beats: {} }]) {
    await writeFile(levelsPath, JSON.stringify(plan));
    const d = await difficulty(ctx);
    assert.equal(d.status, 'FAIL');
    assert.match(d.summary, shape);
    const o = await onboarding(ctx);
    assert.equal(o.status, 'FAIL', JSON.stringify(plan));
    assert.match(JSON.stringify(o), shape);
  }
  await writeFile(levelsPath, healthyPlan);
});
