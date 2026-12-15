import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkParallelRule, replayBenchJob } from '../../../modes/guided/skills/ga-domain/examples/electronics/checks.mjs';
import { loadEnv } from '../lib/env.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { groundTruth } from '../../evaluation/suites.mjs';

const example = new URL('../../../modes/guided/skills/ga-domain/examples/electronics/', import.meta.url);
const kernel = new URL('../../../modes/guided/starters/browser/game/ga-kernel.js', import.meta.url);
const rules = readFileSync(new URL('rules.js', example), 'utf8');

async function bench(t, source = rules) {
  const dir = mkdtempSync(join(tmpdir(), 'ga-domain-'));
  mkdirSync(join(dir, 'game'));
  mkdirSync(join(dir, 'design'));
  cpSync(kernel, join(dir, 'game/ga-kernel.js'));
  cpSync(new URL('knowledge.json', example), join(dir, 'design/knowledge.json'));
  writeFileSync(join(dir, 'game/rules.js'), source);
  writeFileSync(join(dir, 'ga.json'), JSON.stringify({
    id: 'bench', title: 'Bench', version: '1', genre: 'sandbox',
    entry: 'game/index.html', knowledgeGoal: 'Wire to the job range.',
  }));
  let env;
  t.after(() => {
    env?.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const pkg = loadPackage(dir);
  env = await loadEnv(pkg.root);
  return { env, pkg, knowledge: pkg.knowledge };
}

test('the domain table reaches the real loader and K1 governs current and the job result', async (t) => {
  const { env, knowledge } = await bench(t);
  assert.equal(knowledge.rules[0].id, 'K1');
  assert.ok(knowledge.player);
  env.reset({ seed: 1 });
  const idle = env.step({ action: 'wait' });
  assert.equal(idle.terminated, false);
  assert.deepEqual(idle.tags.player, []);
  checkParallelRule(env);
});

test('the same legal action and seed lose when the simulation ignores K1', async (t) => {
  const { env: original } = await bench(t);
  const mutatedRules = rules.replace('return 1 / (1 / first + 1 / second);', 'return first + second;');
  assert.notEqual(mutatedRules, rules, 'the test must change the parallel calculation');
  const { env: mutated } = await bench(t, mutatedRules);
  assert.deepEqual(replayBenchJob(original, 1, 'parallel'), {
    currentMa: 200, outcome: 'won', tags: ['K1:follow'],
  });
  assert.deepEqual(replayBenchJob(mutated, 1, 'parallel'), {
    currentMa: 50, outcome: 'lost', tags: ['K1:violate'],
  });
  assert.throws(() => checkParallelRule(mutated), /K1, seed 1, parallel: expected 200 mA/);
});

test('the stock browser checks independently worked K1 cases and recomputes synthetic learning traces', async (t) => {
  const mutableRules = rules.replace('const voltage = 6;', `const voltage = 6;
    let parallelMode = 'parallel';
    let actionBudget = 4;`)
    .replace('return 1 / (1 / first + 1 / second);', `if (parallelMode === 'series') return first + second;
    if (parallelMode === 'first') return first;
    return 1 / (1 / first + 1 / second);`)
    .replace('if (!action.idle) state.currentMa = currentFor(state, action.id);',
      'if (!action.idle) state.currentMa = currentFor(state, action.id); else state.actionBudget = actionBudget;')
    .replace(/\}\)\(\);\s*$/, `
      const api = window.GAKernel(window.GAME_RULES).api;
      const reset = api.reset;
      api.reset = (seed) => { parallelMode = 'parallel'; actionBudget = 4; reset(seed); };
      api.structureParameters = () => ({ K1: { parallelMode } });
      api.setStructureParameter = (id, key, value) => {
        if (id !== 'K1' || key !== 'parallelMode') throw new Error('unexpected rule input');
        parallelMode = value;
      };
      window.__GA__ = api;
      api.reset(1);
    })();`);
  assert.ok(mutableRules.includes('window.__GA__ = api;'));
  const { pkg } = await bench(t);
  const write = (file, json) => writeFileSync(pkg.path(file), JSON.stringify(json));
  writeFileSync(pkg.path('game/index.html'),
    '<!doctype html><title>XXX</title><script src="ga-kernel.js"></script><script src="rules.js"></script>');
  const gameplay = (source = mutableRules) => writeFileSync(pkg.path('game/rules.js'), source);
  gameplay();
  mkdirSync(pkg.path('qa'));
  const knowledge = structuredClone(pkg.knowledge);
  const source = 'design/bench-boundary.md';
  const sourceText = 'Six volt supply, two positive resistors and inclusive, fixed fictional job limits.';
  writeFileSync(pkg.path(source), sourceText);
  delete knowledge.rules[0].source;
  Object.assign(knowledge.rules[0], { role: 'deciding', sourceId: 'bench-source', section: 'Two branches' });
  knowledge.rules.push({ id: 'K2', kind: 'fact', role: 'fixed', fixedReason: 'Each job ticket states its allowed range.',
    statement: 'Current outside the ticket limits is rejected.', misconception: '', boundary: 'exact', dependsOn: [],
    sourceId: 'bench-source', section: 'Ticket range' });
  const goal = { path: ['$status'], equals: 'won', accepted: true };
  const deciding = (id, seed, expected, counterfactual, boundary) => ({
    id, ruleId: 'K1', seed, actions: ['parallel'], control: ['wait'], goal, boundary,
    observe: { path: ['currentMa'], expected, counterfactual }, flip: { key: 'parallelMode', value: 'series' },
  });
  knowledge.ruleCases = [
    deciding('ordinary', 1, 200, 50, 'Six volts over two 60-ohm parallel branches. The 150–250 mA job passes.'),
    deciding('upper-bound', 2, 100, 25, 'Two 120-ohm branches reach the inclusive 100 mA upper limit.'),
    deciding('lower-bound', 4, 150, 100 / 3, '60 and 120 ohms in parallel make 40 ohms, at the inclusive 150 mA lower limit.'),
    { id: 'outside-range', ruleId: 'K2', seed: 3, actions: ['parallel'], goal: { ...goal, accepted: false },
      boundary: 'Two 30-ohm branches yield 400 mA, outside the 50–100 mA ticket.',
      observe: { path: ['currentMa'], expected: 400 } },
  ];
  const requirements = {
    ruleSources: [{ id: 'bench-source', publisher: 'Fixture', file: source, version: '1',
      summary: 'Bench model assumptions and ticket limits', scope: 'public' }],
    learningClaim: 'Choose a wiring layout that fits the requested current range.',
  };
  knowledge.learningAssessment = {
    preparedAt: '2026-01-01T00:00:00Z', seed: 1, scorePath: ['$status'], mistakeRules: ['K1'],
    randomizationSeed: 1729,
    ablation: ['ordinary', 'lower-bound'].map((caseId) => ({
      caseId, comparison: ['series'], alternatives: ['series', 'first'],
    })),
    transfer: { caseId: 'upper-bound', questionId: 'current', conditionPath: ['maxMa'],
      question: 'How many milliamps flow in a 6 V circuit with two 120 ohm branches in parallel?' },
  };
  write('design/knowledge.json', knowledge);
  write('requirements.json', requirements);
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(pkg.root);
  t.after(server.close);
  const run = () => {
    const loaded = loadPackage(pkg.root);
    return groundTruth({ pkg: loaded, browser, base: server.base, thresholds: loaded.thresholds, fullVerification: true });
  };
  const pending = await run();
  assert.equal(pending.status, 'NOT_RUN', pending.summary);
  assert.match(pending.summary, /Missing qa\/ground-truth\.json/);
  assert.equal(pending.details.ruleEvidence.status, 'PASS');
  assert.equal(pending.details.informedWin, 1);
  assert.equal(pending.details.rules[0].winWithMisconception, 0);
  const [ordinary, boundary, lower, fixed] = pending.details.ruleEvidence.details.rows;
  assert.deepEqual([ordinary.normal.effect, ordinary.normal.status], [200, 'won']);
  assert.deepEqual([ordinary.counterfactual.effect, ordinary.counterfactual.status], [50, 'lost']);
  assert.deepEqual([boundary.normal.effect, lower.normal.effect], [100, 150]);
  assert.deepEqual([fixed.normal.effect, fixed.normal.accepted], [400, false]);

  const reportPath = 'qa/ground-truth.json';
  const report = {
    version: 2, ...pending.details.ruleEvidence.details.identity, origin: 'synthetic',
    player: 'fixture-player', domainReviewer: 'fixture-reviewer',
    runs: ['series', 'series', 'parallel', 'series', 'parallel'].map((action, i) => ({
      attempt: i + 1, player: 'fixture-player', seed: 1, at: `2026-01-0${i + 2}T00:00:00Z`, actions: [action],
    })),
    transfer: { player: 'fixture-player', questionId: 'current', attempt: 1, at: '2026-01-07T00:00:00Z', answer: 100 },
  };
  await t.test('positive transfer and ablation format reproduce, with synthetic origin unmeasured', async () => {
    write(reportPath, report);
    const verdict = await run();
    assert.equal(verdict.status, 'NOT_RUN', verdict.summary);
    assert.match(verdict.summary, /Synthetic replays validated\. Current human learning evidence is missing/);
    const { attempts, ablation, transfer } = verdict.details.evidence.details;
    assert.deepEqual(attempts.map(({ score, mistakes }) => [score, mistakes]), [[0, 1], [0, 1], [1, 0], [0, 1], [1, 0]]);
    assert.deepEqual([ablation.normalGap, ablation.randomizedGap, ablation.pairs.length], [1, 0, 2]);
    assert.deepEqual(ablation.pairs.map(({ seed, value }) => [seed, value]), [[1, 'series'], [4, 'first']]);
    assert.equal(transfer.correct, true);
  });

  await t.test('stale source bytes invalidate an otherwise current record', async () => {
    writeFileSync(pkg.path(source), sourceText + '\nUpdated uncertainty boundary.');
    try {
      const verdict = await run();
      assert.equal(verdict.status, 'FAIL', verdict.summary);
      assert.match(verdict.summary, /Stale learning evidence/);
    } finally { writeFileSync(pkg.path(source), sourceText); }
  });

  await t.test('the fixed play condition needs its own public result', async () => {
    const fixed = knowledge.ruleCases.at(-1);
    fixed.goal.accepted = true;
    write('design/knowledge.json', knowledge);
    try {
      const verdict = await run();
      assert.equal(verdict.status, 'FAIL', verdict.summary);
      assert.match(verdict.summary, /K2\/outside-range: stock reading or local acceptance differs/);
    } finally {
      fixed.goal.accepted = false;
      write('design/knowledge.json', knowledge);
    }
  });

  await t.test('a wrong first answer fails even when the record claims success', async () => {
    write(reportPath, { ...report, transfer: { ...report.transfer, answer: 25, success: true } });
    const verdict = await run();
    assert.equal(verdict.status, 'FAIL', verdict.summary);
    assert.match(verdict.summary, /first held-out transfer answer was incorrect/i);
  });

  await t.test('arbitrary files and incomplete traces do not certify a learning claim', async () => {
    write(reportPath, { arbitrary: 'content' });
    const invalid = await run();
    assert.equal(invalid.status, 'FAIL', invalid.summary);
    assert.match(invalid.summary, /version 2/);
    write(reportPath, { ...report, runs: report.runs.slice(0, 4) });
    const incomplete = await run();
    assert.equal(incomplete.status, 'NOT_RUN', incomplete.summary);
    assert.match(incomplete.summary, /Missing practice attempts 5/);
    write(reportPath, { ...report, runs: report.runs.map((item) => ({ ...item, actions: ['series'] })) });
    const flat = await run();
    assert.equal(flat.status, 'FAIL', flat.summary);
    assert.match(flat.summary, /higher score and fewer mistakes/);
  });

  await t.test('a rule knob that changes only labels fails the same-action replay', async () => {
    gameplay(mutableRules
      .replace("if (parallelMode === 'series') return first + second;", '')
      .replace("if (parallelMode === 'first') return first;", '')
      .replace('if (action.idle) return [];', "if (action.idle) return []; if (parallelMode !== 'parallel') return ['K1:violate'];"));
    try {
      const verdict = await run();
      assert.equal(verdict.status, 'FAIL', verdict.summary);
      assert.match(verdict.summary, /did not change the observed world value/);
      assert.equal(verdict.details.rules[0].ok, true, 'stock tag policy still shows a difference');
    } finally { gameplay(); }
  });

  await t.test('a real effect confounded by the action budget fails the independent control', async () => {
    gameplay(mutableRules.replace('parallelMode = value;', 'parallelMode = value; actionBudget = 2;'));
    try {
      const verdict = await run();
      assert.equal(verdict.status, 'FAIL', verdict.summary);
      assert.match(verdict.summary, /independent control transition/);
    } finally { gameplay(); }
  });
});
