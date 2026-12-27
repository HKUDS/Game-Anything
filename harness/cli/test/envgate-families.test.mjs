import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { coverage } from '../lib/coverage.mjs';
import { canonicalTaskFingerprint, envSuite } from '../../evaluation/envgate.mjs';
import { loadPackage, serve } from '../../core/runtime.mjs';
import { searchWitness, structureEvidence } from '../lib/structure-witness.mjs';
import { fixture as campaign } from './fixtures/bound-campaign/package.mjs';
import { workerBrowser } from './worker-browser.mjs';

const browserFor = workerBrowser();
const task = { seed: 2002, split: 'heldout', difficulty: 1 };
const route = (action) => ({ task, actions: ['enter', 'inspect', action].map((id) => ({ action: id })) });

async function fixture(t, mode = 'healthy', { parity = false, benchmark = true } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-env-families-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = (name) => path.join(root, name);
  for (const dir of ['game', 'agents', 'design']) await mkdir(file(dir));
  const manifest = {
    id: 'family-fixture', title: 'XXX', genre: 'test', version: '1', entry: 'game/index.html',
    knowledgeGoal: 'Read a changing signal.', playtest: { maxSteps: 8 },
    baselines: { informed: 'agents/informed.mjs' },
    coverage: { requiredPhases: { K1: ['inspection', 'decision'] } },
    env: {
      version: 1,
      observationSpace: { type: 'object', properties: {
        signal: { type: 'integer', minimum: -1, maximum: 1 }, clue: { type: 'integer' },
      } },
      actionSpace: Object.fromEntries(['enter', 'inspect', 'left', 'right', 'decoy'].map((id) => [id, {}])),
      capabilities: [{ id: 'read', description: 'Read the observed signal', eval: { split: 'heldout' } }],
      tasks: {
        difficulties: [0, 1, 2], defaultDifficulty: 1,
        splits: { train: { from: 1000, to: 1099 }, heldout: { from: 2000, to: 2099 },
          'family-source': { from: 3000, to: 3099 }, 'family-new': { from: 4000, to: 4099 } },
      },
      ...(benchmark && { benchmark: {
        familyFolds: { train: ['family-source'], heldout: ['family-new'], mechanics: [['layout', 'offset']] },
        hiddenState: [{ path: ['envelope', 'seal'], traceActions: ['inspect'] }],
        ...(parity && { parityRoutes: { won: route('left'), lost: route('right') } }),
      } }),
    },
  };
  const rules = `const mode = ${JSON.stringify(mode)};
    const layoutFor = (seed, split) => {
      if (mode === 'catalogue') return { switches: seed % 4, offset: 0 };
      const offset = mode === 'seed-only' ? 0 : ({ 'family-source': 1, 'family-new': 2 })[split] ?? 0;
      if (mode === 'support-only') return { switches: seed % 6 + (split === 'heldout' ? 8 : 0), offset };
      const switches = seed % 20;
      const novelPatterns = mode === 'overlap' ? 0 : mode.startsWith('shortcut-') ? 1 : 12;
      return { switches: split === 'heldout' && switches < novelPatterns ? switches + 20 : switches, offset };
    };
    const start = (layout, difficulty, label, seed) => ({
      layout: { ...layout, label },
      envelope: { seal: mode === 'seed-only' ? seed : layout.switches % 2 },
      cycles: [0, 1, 5][difficulty], round: 0, outcome: 'playing',
    });
    const signal = (s) => (s.layout.switches >> ((s.round - 2 + s.layout.offset) % 5)) & 1;
    window.GAME_RULES = {
      init: (seed) => start(layoutFor(seed), 1, 'default', seed),
      status: (s) => s.outcome,
      phase: (s) => ['entry', 'inspection'][s.round] ?? 'decision',
      progress: (s) => Number(s.outcome === 'won'),
      actions(s) {
        if (!s.round) return [{ id: 'enter' }];
        if (s.round === 1) return mode === 'mask-leak' && s.envelope.seal
          ? [{ id: 'inspect' }, { id: 'decoy' }] : [{ id: 'inspect' }];
        return [{ id: 'left' }, { id: 'right' }];
      },
      apply(s, { id }) {
        if (s.round >= 2) {
          if (s.cycles && Number(id === 'right') !== signal(s)) s.outcome = 'lost';
          else if (s.round >= s.cycles + 1) s.outcome = 'won';
        }
        s.round++;
      },
      tags(s, { id }) {
        if (id === 'inspect') return ['K1:follow', ...(mode === 'trace-leak' ? ['seal:' + s.envelope.seal] : [])];
        if (mode === 'phase-gap' || s.round < 2) return [];
        return [Number(id === 'right') === signal(s) ? 'K1:follow' : 'K1:violate'];
      },
      env: {
        task: ({ seed, split, difficulty }) => ({ layout: layoutFor(seed, split), difficulty, label: split + seed }),
        setup: (s, { seed, spec }) => Object.assign(s, start(spec.layout, spec.difficulty, spec.label, seed)),
        observe: (s) => ({ signal: s.round < 2 ? -1 : signal(s),
          clue: mode === 'catalogue' || (mode === 'shortcut-hard' && s.cycles === 5) ||
            (mode === 'shortcut-default' && s.cycles === 1) ? s.layout.switches : -1 }),
        verify(s) {
          const outcome = mode === 'fixed-verifier' ? 'won' : s.outcome;
          return { success: outcome === 'won', outcome, score: outcome === 'won' ? 10 + s.envelope.seal : 0 };
        },
        counterfactual: (s) => [{ ...s, _rng: s._rng ^ 1 }],
      },
    };`;
  const browserDefect = mode === 'browser-fixed-win' ? `const original = runtime.step;
    runtime.step = (action) => {
      const result = original(action);
      if (result.terminated) result.outcomes.player = { success: true, outcome: 'won', score: 10 };
      return result;
    };` : '';
  const html = `<!doctype html><meta charset="utf-8"><title>XXX</title>
    <script src="ga-kernel.js"></script><script src="rules.js"></script><script type="module">
    import { createRuntime } from './env-runtime.mjs';
    const manifest = ${JSON.stringify(manifest)};
    const runtime = createRuntime(manifest, { id: manifest.id, version: manifest.version }, window.GAKernel, window.GAME_RULES);
    runtime.reset(17);
    ${browserDefect}
    ${mode === 'browser-render-error' ? `const step = runtime.step;
      runtime.step = action => {
        const result = step(action);
        queueMicrotask(() => { throw new Error('feedback renderer crashed'); });
        return result;
      };` : ''}
    window.__GA__ = { ...runtime.api, env: runtime };
    </script>`;
  await Promise.all([
    writeFile(file('ga.json'), JSON.stringify(manifest)),
    writeFile(file('game/index.html'), html),
    writeFile(file('game/rules.js'), rules),
    writeFile(file('design/knowledge.json'), JSON.stringify({ rules: [{ id: 'K1', kind: 'skill' }] })),
    writeFile(file('agents/informed.mjs'), `export const act = ({ observation, legal }) =>
      legal.some(({ id }) => id === 'left') ? (observation.signal ? 'right' : 'left') : legal[0].id;`),
    copyFile(new URL('../../agent-api/js/env-runtime.mjs', import.meta.url), file('game/env-runtime.mjs')),
    copyFile(new URL('../../../modes/guided/starters/browser/game/ga-kernel.js', import.meta.url), file('game/ga-kernel.js')),
  ]);
  return loadPackage(root);
}

async function measure(t, mode, { browser: inBrowser = false, parity = inBrowser, benchmark, trustedPackage = true } = {}) {
  const pkg = await fixture(t, mode, { parity, benchmark });
  if (!inBrowser) return envSuite({ pkg, trustedPackage });
  const server = await serve(pkg.root);
  try {
    const browser = await browserFor();
    return await envSuite({ pkg, browser, base: server.base, trustedPackage });
  } finally { await server.close(); }
}

test('canonical task fingerprints ignore order, seed, RNG and scenario labels', () => {
  const first = { state: { seed: 1, _rng: 4, scenario: 'train', layout: { label: 'one', height: 3, path: [2, 3] } } };
  const second = { state: { layout: { path: [2, 3], height: 3, label: 'two' }, _rng: 9, seed: 90, scenario: 'test' } };
  assert.equal(canonicalTaskFingerprint(first), canonicalTaskFingerprint(second));
  second.state.layout.path.reverse();
  assert.notEqual(canonicalTaskFingerprint(first), canonicalTaskFingerprint(second));
});

test('unseen tasks, later privacy, a meaningful window and both browser terminal routes pass', async (t) => {
  const verdict = await measure(t, 'healthy', { browser: true });
  assert.equal(verdict.status, 'PASS', verdict.summary);
  assert.equal(verdict.details.window.pass, true);
  assert.ok(verdict.details.window.witnesses.some(({ rate }) => rate >= 0.2 && rate <= 0.8));
  const { taskFamilies, equivalence } = verdict.details;
  assert.equal(taskFamilies.support.train.episodes, 144);
  assert.ok(taskFamilies.cells.every(({ support, sameDistributionOverlap }) =>
    support.heldout.distinctTasks >= 16 && sameDistributionOverlap.distinctTasks < support.heldout.distinctTasks));
  assert.ok(taskFamilies.familyComparisons.every(({ overlap, sharedMechanicsSignatures }) =>
    !overlap.distinctTasks && !sharedMechanicsSignatures.length));
  const report = taskFamilies.cells.find(({ difficulty }) => difficulty === 1);
  const unseen = report.openingReplay.evaluation['family-new'];
  assert.equal(unseen.reference.wins, 48);
  assert.ok(unseen.memorizerGap > 0.25);
  assert.equal(unseen.lookupHits, 48);
  const ordinary = taskFamilies.cells.filter(({ difficulty }) => difficulty >= 1).map(({ difficulty, openingReplay, support, sameDistributionOverlap }) => ({
    difficulty, heldout: support.heldout.distinctTasks, overlap: sameDistributionOverlap.distinctTasks,
    replay: openingReplay.evaluation.heldout,
  }));
  assert.ok(ordinary.every(({ replay }) => replay.reference.wins === 48 && replay.memorizerGap > 0.25));
  assert.ok(taskFamilies.privacy[0].traceComparisons > 0);
  assert.deepEqual(taskFamilies.privacy[0].leaks, []);
  assert.equal(equivalence.scope, 'structured-winning-and-losing-routes');
  for (const [kind, proof] of Object.entries(equivalence.routes)) {
    assert.equal(proof.terminal, true);
    assert.equal(proof.outcome.outcome, kind);
    assert.equal(proof.restores, 2);
  }
  t.diagnostic(JSON.stringify({ window: verdict.details.window.witnesses, ordinary, unseen, routes: equivalence.routes }));
});

test('ordinary held-out tasks pass without benchmark declarations', async (t) => {
  for (const trustedPackage of [true, false]) {
    const verdict = await measure(t, 'healthy', { benchmark: false, trustedPackage });
    assert.equal(verdict.status, 'PASS', verdict.summary);
    const measured = verdict.details.taskFamilies.cells.filter((cell) => cell.openingReplay);
    assert.deepEqual(measured.map((cell) => cell.difficulty), [1, 2]);
    assert.ok(measured.every(({ openingReplay }) => openingReplay.reference === (trustedPackage
      ? 'agents/informed.mjs' : 'train-only verifier policy')));
  }
});

for (const [mode, tier] of [['shortcut-default', 1], ['shortcut-hard', 2]]) {
  test(`an opening-only shortcut at tier ${tier} fails even when the other tier passes`, async (t) => {
    const verdict = await measure(t, mode, { benchmark: false });
    assert.equal(verdict.status, 'FAIL');
    assert.equal(verdict.details.window.pass, true);
    assert.equal(verdict.details.problems.length, 1);
    assert.match(verdict.summary, new RegExp(`difficulty ${tier}: informed policy won 48/48 and opening-only replay won \\d+/48 .*Vary the task after reset`));
    const replay = verdict.details.taskFamilies.cells.find((cell) => cell.difficulty === tier).openingReplay.evaluation.heldout;
    assert.ok(replay.memorizerGap <= 0.125);
  });
}

test('few distinct tasks fail despite a gap and zero overlap', async (t) => {
  const verdict = await measure(t, 'support-only', { benchmark: false });
  assert.equal(verdict.status, 'FAIL');
  assert.equal(verdict.details.window.pass, true);
  assert.equal(verdict.details.problems.length, 3);
  assert.match(verdict.summary, /6 distinct tasks from 48 held-out seeds.*Widen the generator/);
  assert.ok(verdict.details.taskFamilies.cells.every((cell) => cell.sameDistributionOverlap.distinctTasks === 0));
});

test('total fit and evaluation overlap fails despite enough distinct tasks and a replay gap', async (t) => {
  const verdict = await measure(t, 'overlap', { benchmark: false });
  assert.equal(verdict.status, 'FAIL');
  assert.equal(verdict.details.window.pass, true);
  assert.equal(verdict.details.problems.length, 3);
  assert.match(verdict.summary, /training included every distinct held-out task \(\d+\/\d+, \d+ distinct tasks in training\).*Widen the generator/);
  assert.ok(verdict.details.taskFamilies.cells.every((cell) => cell.support.heldout.distinctTasks >= 16));
});

test('a four-entry catalogue fails the unseen claim despite 48 held-out seeds and perfect opening replay', async (t) => {
  const verdict = await measure(t, 'catalogue');
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  assert.match(verdict.summary, /shares .* canonical tasks/);
  const { cells } = verdict.details.taskFamilies;
  const report = cells.find(({ difficulty }) => difficulty === 1);
  assert.equal(report.support['family-new'].episodes, 48);
  assert.equal(report.support['family-new'].distinctTasks, 4);
  assert.equal(report.sameDistributionOverlap.distinctTasks, 4);
  const unseen = report.openingReplay.evaluation['family-new'];
  assert.equal(unseen.replay.wins, 48);
  assert.equal(unseen.reference.wins, 48);
  assert.equal(unseen.fullyScripted, 48);
  assert.equal(unseen.memorizerGap, 0);
  t.diagnostic(JSON.stringify({ episodes: 48, distinct: 4, overlap: 4, unseen }));
});

test('seed-specific task inputs alone cannot establish a distinct family', async (t) => {
  const verdict = await measure(t, 'seed-only');
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  assert.match(verdict.summary, /shares a mechanics signature/);
  assert.ok(verdict.details.taskFamilies.familyComparisons.every(({ overlap }) => !overlap.distinctTasks));
});

for (const [mode, channel] of [['mask-leak', 'player.mask'], ['trace-leak', 'trace.inspect.tags']]) {
  test(`a later ${channel} leak fails even when the reset counterfactual passes`, async (t) => {
    const verdict = await measure(t, mode);
    assert.equal(verdict.details.leak.pass, true);
    assert.equal(verdict.status, 'FAIL');
    assert.ok(verdict.details.taskFamilies.privacy[0].leaks.some((item) => item.step === 1 && item.channel === channel));
    assert.match(verdict.details.problems.join('\n'), /envelope.seal changes public data/);
  });
}

test('a structured parity claim stays pending without a browser', async (t) => {
  const verdict = await measure(t, 'healthy', { parity: true });
  assert.equal(verdict.status, 'NOT_RUN', verdict.summary);
  assert.equal(verdict.details.browser.reason, 'structured-parity-pending');
});

test('a browser-only success override fails the losing route even when state hashes match', async (t) => {
  const verdict = await measure(t, 'browser-fixed-win', { browser: true });
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  const { equivalence } = verdict.details;
  assert.equal(equivalence.phase, 'lost/step');
  assert.deepEqual(equivalence.difference.hashes.browser, equivalence.difference.hashes.headless);
});

test('identical but hard-coded success verifiers fail the independent losing outcome witness', async (t) => {
  const verdict = await measure(t, 'fixed-verifier', { browser: true });
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  assert.equal(verdict.details.equivalence.phase, 'lost/terminal-witness');
  assert.match(verdict.details.equivalence.problem, /natural lost terminal/);
});

test('rule coverage counts executed transitions in each required phase', async (t) => {
  const pkg = await fixture(t);
  const verdict = await coverage({ pkg, trustedPackage: true });
  assert.equal(verdict.status, 'PASS', verdict.summary);
  assert.deepEqual(verdict.details.missingPhases, []);
  assert.ok(verdict.details.phases.every(({ episodes, follow }) => episodes > 0 && follow > 0));
});

test('a globally covered tag fails when it never fires during a required phase', async (t) => {
  const pkg = await fixture(t, 'phase-gap');
  const verdict = await coverage({ pkg, trustedPackage: true });
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  assert.deepEqual(verdict.details.missing, []);
  assert.deepEqual(verdict.details.missingPhases, ['decision/K1']);
});

test('matched-domain evidence needs a measured intervention and an independent legal control', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-env-causal-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await browserFor();
  for (const mode of ['healthy', 'tags-only']) {
    const pkg = await campaign({ root: path.join(root, mode), mode });
    const { base, close } = await serve(pkg.root);
    try {
      const proof = await structureEvidence({ pkg, browser, base });
      if (mode === 'healthy') {
        assert.equal(proof.status, 'PASS', proof.summary);
        assert.ok(proof.witnesses.length > 0);
        assert.ok(proof.witnesses.every(({ branches, control, pairedDifference }) =>
          branches.correct.effect !== branches.counterfactual.effect && control.length && pairedDifference === 1));
        const replayed = searchWitness([{ seed: proof.phases[0].seed, status: 'lost' }], proof, pkg.playtest.maxSteps);
        assert.match(replayed.summary, /search missed a feasible route/);
        const missing = searchWitness([{ seed: proof.phases[0].seed + 1, status: 'lost' }], proof, pkg.playtest.maxSteps);
        assert.match(missing.summary, /feasibility remains undetermined/);
      } else {
        assert.equal(proof.status, 'FAIL', proof.summary);
        assert.match(proof.problems.join('\n'), /new parameter did not change/);
      }
    } finally { await close(); }
  }
});

test('env rejects uncaught feedback errors even when every state hash matches', async (t) => {
  const verdict = await measure(t, 'browser-render-error', { browser: true });
  assert.equal(verdict.details.equivalence.mismatchAt, -1, verdict.summary);
  assert.equal(verdict.status, 'FAIL', verdict.summary);
  assert.match(verdict.summary, /feedback renderer crashed/);
});
