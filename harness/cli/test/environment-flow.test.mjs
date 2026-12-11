import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { playableIdentity } from '../lib/blind.mjs';
import { openCheckpoint } from '../lib/checkpoint.mjs';
import { ENVIRONMENT_PLAN, ENVIRONMENT_REPORT, environmentInputDigest, environmentReplayEvidence, greyboxReviewProblems, handoverReview,
  inspectEnvironment, writeEnvironmentCard } from '../lib/flow.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, pendingEvidence, verificationDigest, verificationPlan } from '../lib/registry.mjs';

const hash = (text) => createHash('sha256').update(text).digest('hex');

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-environment-flow-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file, value) => {
    const dest = path.join(root, file);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, typeof value === 'string' ? value : JSON.stringify(value));
  };
  const win = { success: true, outcome: 'won', score: 5 };
  const loss = { success: false, outcome: 'lost', score: 0 };
  const flow = { version: 1, request: 'Route lanterns to the launch gates', lang: 'en' };
  const manifest = { id: 'route', title: 'Route', version: '1.0.0', entry: 'game/index.html',
    env: { capabilities: [{ id: 'load-sequencing' }] }, baselines: { informed: 'agents/informed.mjs' } };
  const policy = 'export default () => "advance";';
  const authored = {
    version: 1,
    capability: 'load-sequencing',
    task: 'Route a full set of lamps before the departure gate closes.',
    publicInputs: 'The lamps already loaded and the time until departure.',
    legalActions: 'Switch the active track or advance the current load.',
    shortcut: 'Always move the first load to the same gate.',
    terminalWitness: 'The verifier counts the delivered lamps at the closing bell.',
    limits: 'The model covers the single-departure yard',
    caseFamilies: [
      { id: 'crossing', case: 'The long crossing must be clear before loading.', sample: { seed: 17, split: 'train', difficulty: 0 }, expected: win },
      { id: 'waiting', case: 'Two incoming loads compete for one track.', sample: { seed: 31, split: 'heldout', difficulty: 2 }, expected: loss },
    ],
  };
  put('production/flow.json', flow);
  put('ga.json', manifest);
  put(manifest.entry, '<h1>Route</h1>');
  put(ENVIRONMENT_PLAN, authored);
  put(manifest.baselines.informed, policy);
  const buildDigest = playableIdentity(root, manifest).digest;
  const report = {
    version: 1, scope: 'subset', profile: 'default', game: manifest.id, gameVersion: manifest.version,
    at: '2026-12-11T03:00:00Z', buildDigest, runtimeDigest: runtimeDigest(manifest),
    evidenceSet: evidenceSet(verificationPlan(manifest), buildDigest), reportFile: ENVIRONMENT_REPORT,
    environmentInputDigest: environmentInputDigest(manifest), status: 'PASS',
    suites: { env: { status: 'PASS', summary: 'Fixture verifier and browser scope.',
      details: {
        tasks: authored.caseFamilies.map(({ sample, expected }) => ({ ...sample, result: expected })),
        leak: { pass: true, variants: 2 },
        equivalence: { mismatchAt: -1, steps: 8, scope: 'legacy-default-reset-and-step-hashes' },
        windows: [{ pass: true, heldoutEpisodesPerPolicyPerTier: 16, maxSteps: 40,
          witnesses: [{ policy: 'random', difficulty: 0, rate: 0.5 }], policySources: { random: 'legal-random' } }],
        taskFamilies: { support: { heldout: { episodes: 48, distinctTasks: 38 } }, sameDistributionOverlap: { distinctTasks: 2 } },
        trustedPolicies: [{ file: manifest.baselines.informed, hashes: { [manifest.baselines.informed]: hash(policy) } }],
      } } },
  };
  put(ENVIRONMENT_REPORT, report);
  return { root, flow, manifest, put, authored, report, win, loss, policy };
}

test('a complete current environment lets the greybox open and supplies measured handover scope', async (t) => {
  const { root, flow, authored, put } = fixture(t);
  assert.equal(writeEnvironmentCard(root), undefined);
  assert.deepEqual(greyboxReviewProblems(root, flow, { checkpoint: true }), []);
  const checkpoint = await openCheckpoint(root, 'greybox');
  t.after(checkpoint.close);
  assert.equal((await fetch(checkpoint.url)).status, 200);
  assert.deepEqual(handoverReview(root, flow).environment.parity,
    { steps: 8, scope: 'legacy-default-reset-and-step-hashes' });
  assert.match(handoverReview(root, flow).environment.pythonReset, /#agent-training$/);
  assert.equal(handoverReview(root, flow).environment.learning, 'not-measured');
  assert.doesNotMatch(readFileSync(path.join(root, 'env-card.md'), 'utf8'), /seed=|\b(?:17|31)\b/);
  put(ENVIRONMENT_PLAN, { ...authored, limits: 'The simulation contains a single yard and no rerouting after departure' });
  await assert.rejects(openCheckpoint(root, 'greybox'), /must be generated/);
  assert.equal(writeEnvironmentCard(root), undefined);
  const refreshed = await openCheckpoint(root, 'greybox');
  t.after(refreshed.close);
  assert.notEqual(refreshed.revision, checkpoint.revision);
});

test('a stale subset, changed policy or dummy Markdown cannot support agent approval', async (t) => {
  const { root, flow, report, put, policy, manifest } = fixture(t);
  assert.equal(writeEnvironmentCard(root), undefined);
  put(ENVIRONMENT_REPORT, { ...report, buildDigest: 'sha256:old' });
  await assert.rejects(openCheckpoint(root, 'greybox'), /no env subset result for the current build/);
  put(ENVIRONMENT_REPORT, report);
  put(manifest.baselines.informed, policy + '\n');
  assert.match(greyboxReviewProblems(root, flow)[0], /current build and policy inputs/);
  put(manifest.baselines.informed, policy);
  put('env-card.md', 'This card asserts that everything works.');
  await assert.rejects(openCheckpoint(root, 'greybox'), /env-card\.md must be generated/);
  const result = structuredClone(report);
  result.status = result.suites.env.status = 'FAIL';
  result.suites.env.summary = 'Opening replay solved the held-out tasks.';
  put(ENVIRONMENT_REPORT, result);
  await assert.rejects(openCheckpoint(root, 'greybox'), /the env subset FAIL.*Opening replay/);
});

test('different seed labels alone cannot witness two case settings', (t) => {
  const { root, put, authored, report, flow } = fixture(t);
  authored.caseFamilies[1].sample.difficulty = 0;
  report.suites.env.details.tasks[1].difficulty = 0;
  put(ENVIRONMENT_PLAN, authored);
  put(ENVIRONMENT_REPORT, report);
  assert.match(greyboxReviewProblems(root, flow)[0], /at least two scenario or difficulty settings/);
  authored.caseFamilies[1].sample.difficulty = 2;
  report.suites.env.details.tasks[1].difficulty = 2;
  put(ENVIRONMENT_PLAN, authored);
  put(ENVIRONMENT_REPORT, report);
  assert.equal(writeEnvironmentCard(root), undefined);
  assert.deepEqual(greyboxReviewProblems(root, flow, { checkpoint: true }), []);
});

test('a new guided flow requires a capability plan before the existing quick and experience checks', (t) => {
  const { root, flow, put, authored } = fixture(t);
  flow.version = 7;
  put('production/flow.json', flow);
  rmSync(path.join(root, ENVIRONMENT_PLAN));
  assert.match(greyboxReviewProblems(root, flow)[0], /qa\/environment\.json: record the selected capability/);
  put(ENVIRONMENT_PLAN, authored);
  put('design/concept-pick.json', { concept: 'paired' });
  put('design/concept-scores.json', { concepts: [{ id: 'paired', card: { agent: authored } }] });
  assert.equal(writeEnvironmentCard(root), undefined);
  assert.match(greyboxReviewProblems(root, flow)[0], /no quick check of the current build and runtime/);
});

test('handover reports only a positive measured mastery comparison from the current full result', (t) => {
  const { root, flow, report } = fixture(t);
  writeEnvironmentCard(root);
  const full = { ...report, scope: 'full', digest: verificationDigest(root), suites: { ...report.suites, mastery: {
    status: 'PASS', details: { comparison: { n: 2, interval: [0.1, 0.5] }, stages: [
      { policy: 'random', successRate: 0, runs: [{}, {}] },
      { policy: 'informed', successRate: 0.5, runs: [{}, {}] },
    ] },
  } } };
  assert.equal(handoverReview(root, flow, full).environment.mastery.pairs, 2);
  assert.equal(handoverReview(root, flow, full).environment.learning, 'not-measured');
  full.suites.mastery.details.comparison.interval[0] = -0.1;
  assert.equal(handoverReview(root, flow, full).environment.mastery, undefined);
});

test('family-holdout claims need positive family and terminal replay evidence', (t) => {
  const { root, report, authored, put, manifest, win, loss } = fixture(t);
  const familyFolds = { train: ['day'], heldout: ['night'], mechanics: [['lighting']] };
  const wonTask = authored.caseFamilies[0].sample;
  const lostTask = authored.caseFamilies[1].sample;
  manifest.env.benchmark = { familyFolds, parityRoutes: {
    won: { task: wonTask, actions: [{ action: 'deliver' }] },
    lost: { task: lostTask, actions: [{ action: 'wait' }] },
  } };
  authored.research = 'family-holdout';
  put(ENVIRONMENT_PLAN, authored);
  put('ga.json', manifest);
  report.runtimeDigest = runtimeDigest(manifest);
  put(ENVIRONMENT_REPORT, report);
  assert.match(inspectEnvironment(root).problems[0], /research family-holdout claim needs measured/);

  const details = report.suites.env.details;
  details.taskFamilies.familyFolds = familyFolds;
  details.taskFamilies.support.night = { episodes: 8, distinctTasks: 8 };
  details.taskFamilies.familyComparisons = [{ left: 'day', right: 'night', overlap: { distinctTasks: 0 }, sharedMechanicsSignatures: [] }];
  details.taskFamilies.cells = [{ openingReplay: { evaluation: { night: { reference: { completed: 8 } } } } }];
  details.equivalence = { mismatchAt: -1, steps: 2, scope: 'structured-winning-and-losing-routes', routes: {
    won: { terminal: true, descriptor: wonTask, steps: 1, mismatchAt: -1, restores: 1, outcome: win },
    lost: { terminal: true, descriptor: lostTask, steps: 1, mismatchAt: -1, restores: 1, outcome: loss },
  } };
  put(ENVIRONMENT_REPORT, report);
  assert.equal(writeEnvironmentCard(root), undefined);
  assert.deepEqual(inspectEnvironment(root).measured.benchmark, { status: 'family-holdout-evaluated', trainFamilies: 1, heldoutFamilies: 1 });
  details.equivalence.routes.lost.outcome = win;
  put(ENVIRONMENT_REPORT, report);
  assert.match(inspectEnvironment(root).problems[0], /research family-holdout claim needs measured/);
});

test('exact two-route evidence satisfies the existing v2 replay check only with a measured matching restoration', (t) => {
  const { manifest, report, authored, win, loss } = fixture(t);
  const wonTask = authored.caseFamilies[0].sample;
  const lostTask = authored.caseFamilies[1].sample;
  manifest.env = { ...manifest.env, version: 2, benchmark: { parityRoutes: {
    won: { task: wonTask, actions: [{ action: 'deliver' }] },
    lost: { task: lostTask, actions: [{ action: 'wait' }] },
  } } };
  const suite = report.suites.env;
  suite.details.equivalence = { mismatchAt: -1, steps: 2, scope: 'structured-winning-and-losing-routes', routes: {
    won: { terminal: true, descriptor: wonTask, steps: 1, mismatchAt: -1, restores: 1, outcome: win },
    lost: { terminal: true, descriptor: lostTask, steps: 1, mismatchAt: -1, restores: 1, outcome: loss },
  } };
  const plan = verificationPlan(manifest);
  const pending = () => pendingEvidence(plan, { env: environmentReplayEvidence(manifest, suite) });
  assert.deepEqual(pending(), {});
  suite.details.equivalence.routes.lost.restores = 0;
  assert.match(pending().env, /snapshot-continuation/);
  suite.details.equivalence.routes.lost.restores = 1;
  suite.details.equivalence.routes.lost.descriptor = { ...lostTask, seed: 62 };
  assert.match(pending().env, /snapshot-continuation/);
});
