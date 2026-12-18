import assert from 'node:assert/strict';
import { appendFile, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { a11ySuite, contrastByVision, contrastRatio, simulateRgb } from '../lib/a11y.mjs';
import { evidenceSet, evidenceSetProblems, playerCheckResults, suiteApplicability, verificationPlan } from '../lib/registry.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';

const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));

test('a11y uses the web accessibility contrast ratio and linear sRGB color vision projections', () => {
  assert.equal(contrastRatio([255, 255, 255], [0, 0, 0]), 21);
  assert.deepEqual(simulateRgb([255, 0, 0], 'protan'), [109, 95, 0]);
  assert.deepEqual(simulateRgb([255, 0, 0], 'deutan'), [163, 144, 0]);
  assert.deepEqual(simulateRgb([255, 0, 0], 'tritan'), [255, 0, 15]);
  const ratios = contrastByVision([215, 0, 0], [255, 255, 255]);
  assert.ok(ratios.normal > 4.5);
  assert.ok(ratios.deutan < 4.5);
});

test('a11y passes the playable fixture and detects a phone-only regression in both locales', async (t) => {
  const browser = await openBrowser();
  t.after(() => browser.close());
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ga-a11y-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const good = path.join(fixtures, 'a11y-good');
  const mutated = path.join(tmp, 'a11y-mutated');
  await cp(good, mutated, { recursive: true });
  await appendFile(path.join(mutated, 'game', 'style.css'),
    await readFile(path.join(fixtures, 'a11y-mutated', 'mutation.css')));

  async function run(dir) {
    const pkg = loadPackage(dir);
    const server = await serve(pkg.root);
    try {
      return await a11ySuite({ browser, pkg, base: server.base });
    } finally {
      await server.close();
    }
  }

  const baseline = await run(good);
  assert.equal(baseline.status, 'PASS', JSON.stringify(baseline));
  assert.equal(baseline.details.rows.length, 12);
  assert.ok(baseline.details.rows.every((row) => row.manualContrast.length === 1));
  const { keyboard, manual } = baseline.details;
  assert.deepEqual(keyboard.map(({ lang, view, status }) => [lang, view, status]),
    [['en', 'desktop', 'PASS'], ['zh-CN', 'desktop', 'PASS']]);
  for (const { entry, events, steps, fast } of keyboard) {
    assert.equal(fast, false);
    assert.equal(entry.state.phase, 'ready');
    assert.deepEqual([steps.start.before.phase, steps.start.after.phase], ['ready', 'playing']);
    assert.equal(steps.choice.action, 'sort');
    assert.notEqual(steps.choice.before.stateHash, steps.choice.after.stateHash);
    assert.deepEqual([steps.pause.before.phase, steps.pause.paused.phase, steps.pause.resumed.phase],
      ['playing', 'paused', 'playing']);
    assert.equal(steps.pause.opener.id, 'pause');
    assert.equal(steps.pause.modalFocus.id, 'resume');
    assert.equal(steps.pause.returnedTo.target, steps.pause.opener.target);
    assert.ok(events.every(({ trusted }) => trusted));
    assert.ok(events.some(({ phase, key, to }) => phase === 'pause' && key === 'Shift+Tab' && to.id === 'reset'));
    assert.equal(steps.retry.route, 'result');
    assert.equal(steps.retry.before.status, 'won');
    assert.equal(steps.retry.after.stateHash, steps.choice.before.stateHash);
  }
  assert.equal(manual.status, 'PENDING');
  assert.deepEqual(manual.checks.map(({ id }) => id),
    ['assistive-technology', '200-percent-enlargement', 'composited-contrast', 'captions', 'canvas-equivalents']);
  assert.ok(manual.checks.every(({ status }) => status === 'PENDING'));
  t.diagnostic(baseline.summary);

  const regression = await run(mutated);
  assert.equal(regression.status, 'FAIL', JSON.stringify(regression));
  const { findings } = regression.details;
  assert.equal(findings.length, 12);
  assert.ok(findings.every(({ view }) => view === 'phone'));
  for (const lang of ['en', 'zh-CN']) {
    for (const phase of ['opening', 'after-action']) {
      const group = findings.filter((f) => f.lang === lang && f.phase === phase);
      assert.deepEqual(group.map(({ kind }) => kind).sort(), ['contrast', 'text-size', 'touch-target']);
    }
  }
  t.diagnostic(regression.summary);

  const main = await readFile(path.join(good, 'game/main.mjs'), 'utf8');
  const html = await readFile(path.join(good, 'game/index.html'), 'utf8');
  const paired = main.replace("const action = { id: 'sort' };", "const action = { id: 'sort' }, plate = { id: 'place' };")
    .replaceAll('sorted === 2', 'sorted === 3')
    .replace('[] : [action]', '[] : sorted === 1 ? [plate] : [action]')
    .replace('move.id === action.id', 'game.legalActions().includes(move)')
    .replace('words.progress[sorted]', 'String(sorted)')
    .replace("  el('pause').hidden", "  el('plate').hidden = phase !== 'playing' || sorted !== 1;\n  el('pause').hidden")
    .replace("el('pause').onclick", "el('plate').onclick = () => { game.step(plate); el('crate').focus(); };\nel('pause').onclick");
  const forced = paired.replace("plate = { id: 'place' }", "plate = { id: 'place', idle: true }");
  const plateButton = '<button id="plate" data-ga-action="place" hidden>Place</button>';
  const pairedHtml = html.replace('<button id="pause"', `${plateButton}<button id="pause"`);
  for (const variant of [
    { name: 'Pause leaks focus to the page', script: main.replace("if (event.key !== 'Tab') return;", 'return;'),
      phase: 'pause', message: /outside the Pause modal/ },
    { name: 'Resume loses the opener', script: main.replace("el('pause').focus();", "el('sound').focus();"),
      phase: 'resume', message: /did not return focus/ },
    { name: 'Pointer-only crate', script: main.replace("  el('crate').focus();", ''),
      markup: html.replace('id="crate"', 'id="crate" tabindex="-1"'),
      phase: 'choice', message: /could not reach a legal non-idle game action/ },
    { name: 'A forced reveal is reachable after a real choice', script: forced, markup: pairedHtml, forced: true },
    { name: 'A forced reveal still requires keyboard access', script: forced,
      markup: pairedHtml.replace('id="plate"', 'id="plate" tabindex="-1"'),
      phase: 'result', message: /could not reach mandatory action place/ },
    { name: 'Newly legal placement is reachable and changes state', script: paired, markup: pairedHtml, followUp: 'place' },
    { name: 'Newly legal placement is pointer only', script: paired,
      markup: pairedHtml.replace('id="plate"', 'id="plate" tabindex="-1"'),
      phase: 'follow-up', message: /could not reach a newly available game action/ },
    { name: 'Invisible focus indicator', css: '#pause:focus-visible { outline: none; }',
      phase: 'pause', message: /has no visible keyboard indicator/ },
    { name: 'Unchanging outline', css: '#pause, #pause:focus-visible { outline: 3px solid #4b362d; outline-offset: 3px; }',
      phase: 'pause', message: /has no visible keyboard indicator/ },
    { name: 'Auxiliary Sound target too small', css: '#sound { min-width: 0; width: 22px; min-height: 0; height: 22px; }',
      phase: 'opening', view: 'phone', message: /Sound/ },
    { name: 'Inert retry control', script: main.replace("el('retry').onclick = () => {", "el('retry').onclick = () => { return;"),
      phase: 'retry', message: /did not produce the expected change/ },
    { name: 'Long run verifies Reset and discloses pending result retry',
      script: main.replaceAll('sorted === 2', 'sorted === 20').replace('words.progress[sorted]', 'String(sorted)'),
      retry: 'pause-menu' },
    { name: 'Route without DOM action markers discloses the missing keyboard measurement',
      markup: html.replace(' data-ga-action="sort"', ''), pending: true },
  ]) {
    await t.test(variant.name, async () => {
      const dir = await mkdtemp(path.join(tmp, 'route-'));
      await cp(good, dir, { recursive: true });
      const manifest = JSON.parse(await readFile(path.join(dir, 'ga.json'), 'utf8'));
      manifest.i18n.locales = ['en'];
      manifest.platforms = [variant.view ?? 'desktop'];
      await writeFile(path.join(dir, 'ga.json'), JSON.stringify(manifest));
      if (variant.script) await writeFile(path.join(dir, 'game/main.mjs'), variant.script);
      if (variant.markup) await writeFile(path.join(dir, 'game/index.html'), variant.markup);
      if (variant.css) await appendFile(path.join(dir, 'game/style.css'), variant.css);
      const result = await run(dir);
      const [route] = result.details.keyboard;
      if (variant.forced) {
        assert.equal(result.status, 'PASS', result.summary);
        assert.equal(route.steps.choice.action, 'sort');
        assert.ok(route.events.some(e => e.trusted && e.from?.action === 'place' && e.stateChanged));
        assert.equal(route.steps.retry.route, 'result');
        return;
      }
      if (variant.followUp) {
        assert.equal(result.status, 'PASS', JSON.stringify(result));
        assert.equal(route.steps.followUp.action, variant.followUp);
        assert.equal(route.steps.choice.after.stateHash, route.steps.followUp.before.stateHash);
        assert.notEqual(route.steps.followUp.before.stateHash, route.steps.followUp.after.stateHash);
        return;
      }
      if (variant.retry || variant.pending) {
        assert.equal(result.status, 'PASS', JSON.stringify(result));
        const manualIds = result.details.manual.checks.filter(({ status }) => status === 'PENDING').map(({ id }) => id);
        assert.ok(manualIds.includes('result-keyboard-retry'));
        if (variant.retry) {
          assert.equal(route.steps.retry.route, variant.retry);
          assert.equal(route.steps.retry.after.stateHash, route.steps.choice.before.stateHash);
        } else {
          assert.equal(route.status, 'PENDING');
          assert.ok(manualIds.includes('keyboard-route'));
        }
        return;
      }
      assert.equal(result.status, 'FAIL', JSON.stringify(result));
      const finding = result.details.findings.find(({ kind, phase }) =>
        kind === (variant.view ? 'touch-target' : 'keyboard') && phase === variant.phase);
      assert.ok(finding, result.summary);
      assert.equal(finding.view, variant.view ?? 'desktop');
      assert.equal(finding.lang, 'en');
      assert.match(finding.label, variant.message);
      t.diagnostic(result.summary);
    });
  }
});

test('regular verification requires current a11y and reports Canvas manual evidence consistently', async () => {
  const plan = verificationPlan({});
  assert.ok(plan.machineNames.includes('a11y'));
  const suites = Object.fromEntries(plan.names.map((name) => [name, { status: 'PASS' }]));
  assert.equal(playerCheckResults(suites).find(({ id }) => id === 'plays').status, 'PASS');
  delete suites.a11y;
  assert.equal(playerCheckResults(suites).find(({ id }) => id === 'plays').status, 'NOT_RUN');
  const digest = 'same-build';
  const current = { evidenceSet: evidenceSet(plan, digest), suites };
  assert.deepEqual(evidenceSetProblems(plan, current, digest), []);
  assert.match(evidenceSetProblems(plan, { ...current, evidenceSet: { ...current.evidenceSet, version: 2 } }, digest)[0],
    /stale, incomplete or incompatible/);

  const manifest = { presentation: 'canvas' };
  const canvas = await a11ySuite({ pkg: { manifest } });
  assert.deepEqual(suiteApplicability(manifest, 'a11y', { portfolio: true }), canvas);
  assert.equal(suiteApplicability({ presentation: 'dom' }, 'a11y'), undefined);
  assert.equal(canvas.status, 'NOT_APPLICABLE');
  assert.equal(canvas.details.manual.status, 'PENDING');
  assert.ok(canvas.details.manual.checks.some(({ id, status }) => id === 'canvas-equivalents' && status === 'PENDING'));
});
