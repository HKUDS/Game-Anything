import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { coverage } from '../lib/coverage.mjs';
import { openBrowser, serve } from '../../core/runtime.mjs';
import { compareCampaignFills, searchWitness, structureEvidence } from '../lib/structure-witness.mjs';
import { difficulty, groundTruth, outcome } from '../../evaluation/suites.mjs';
import { fixture } from './fixtures/bound-campaign/package.mjs';

function activePacing({ buildDigest, planDigest }, median = 950) {
  const run = (id, player, cohort, status, seconds) => ({ id: String(id), player, cohort, status, entry: 'ordinary',
    startedAt: `2026-01-0${id}T10:00:00Z`, wallSeconds: seconds + 130, pauseSeconds: 100, menuSeconds: 30 });
  return { version: 2, buildDigest, planDigest,
    calibration: { reference: 'synthetic calibration control', frozenAt: '2026-01-01T00:00:00Z', minimumQualifiedCompletions: 2 },
    runs: [run(1, 'a', 'qualified', 'won', median - 30), run(2, 'b', 'qualified', 'won', median + 30),
      run(3, 'c', 'qualified', 'unfinished', 650), run(4, 'd', 'first-play', 'lost', 600),
      run(5, 'a', 'qualified', 'won', 300), run(6, 'e', 'qualified', 'draw', 750)],
  };
}

test('bound campaign replays both fills through the existing browser and headless suites', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-structure-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const server = await serve(root);
  t.after(server.close);
  const context = (pkg) => ({ pkg, browser, base: server.base, thresholds: pkg.thresholds });
  const first = await fixture({ root });
  const ctx = context(first);
  const checks = {};
  for (const [name, run] of Object.entries({ difficulty, groundTruth, coverage })) {
    const verdict = checks[name] = await run(ctx);
    assert.equal(verdict.status, 'PASS', verdict.summary);
    t.diagnostic(`${name}: ${verdict.summary}`);
  }
  const proof = checks.difficulty.details.structure;
  assert.equal(proof.routes[0].phases.length, 10);
  assert.equal(proof.routes[0].actions.length, 23);
  assert.equal(proof.routes[0].estimatedSeconds, 1012);
  assert.equal(proof.routes[0].ending.action, 'commit');
  assert.equal(proof.routes[0].ending.verification.success, true);
  assert.notEqual(proof.routes[0].ending.beforeHash, proof.routes[0].ending.afterHash);
  assert.equal(proof.cases.length, 16);
  assert.ok(proof.cases.every(({ pairedDifference, branches }) =>
    pairedDifference === 1 && branches.correct.accepted && !branches.counterfactual.accepted));
  assert.equal(proof.introduced.filter(({ rest }) => rest).length, 3);
  assert.equal(proof.humanPacing.status, 'unmeasured');
  assert.deepEqual(checks.coverage.details.structure, proof);
  assert.equal(checks.difficulty.details.need, 0.9);
  assert.equal(checks.coverage.details.episodes, 4);
  assert.equal(checks.groundTruth.details.rules.every((rule) => rule.winWithMisconception === 0), true);
  const plan = JSON.parse(await readFile(first.path('design/levels.json')));
  const replay = await structureEvidence(ctx, plan);
  assert.deepEqual(replay.phases, proof.routes);
  assert.deepEqual(replay.witnesses, proof.cases);
  assert.deepEqual(replay.timing, proof.humanPacing);
  const shortcut = await structureEvidence(ctx, plan, [{ seed: 860, status: 'won', phases: { l01: { entered: 1 } } }]);
  assert.equal(shortcut.status, 'FAIL');
  assert.match(shortcut.problems[0], /informed seed 860 won without completing the ordered phases/);

  const pacing = { version: 1, buildDigest: proof.buildDigest, planDigest: proof.planDigest, runs: [
    { cohort: 'qualified', status: 'won', elapsedSeconds: 920 },
    { cohort: 'qualified', status: 'won', elapsedSeconds: 980 },
    { cohort: 'qualified', status: 'unfinished', elapsedSeconds: 800 },
    { cohort: 'first-play', status: 'lost', elapsedSeconds: 620 },
  ] };
  await mkdir(first.path('qa'));
  await writeFile(first.path('qa/structure-pacing.json'), JSON.stringify(pacing));
  const legacyTiming = await structureEvidence(ctx);
  assert.equal(legacyTiming.timing.status, 'uncalibrated');
  assert.equal(legacyTiming.timing.qualifiedAttempts, 3);
  assert.equal(legacyTiming.timing.qualifiedMedianSeconds, 950);
  assert.equal(legacyTiming.phases[0].estimatedSeconds, 1012);
  const writePacing = (record) => writeFile(first.path('qa/structure-pacing.json'), JSON.stringify(record));
  const firstPacing = activePacing(proof);
  await writePacing(firstPacing);
  const measured = await structureEvidence(ctx);
  assert.equal(measured.timing.status, 'paced');
  assert.equal(measured.timing.qualifiedMedianSeconds, 950);
  assert.equal(measured.timing.qualifiedPlayersCompleted, 2);
  assert.deepEqual(measured.timing.distribution, {
    'first-play': { attempts: 1, outcomes: { won: 0, lost: 1, draw: 0, unfinished: 0 } },
    qualified: { attempts: 5, outcomes: { won: 3, lost: 0, draw: 1, unfinished: 1 } },
  });
  for (const [record, status] of [
    [activePacing(proof, 600), 'out-of-band'], [activePacing(proof, 1400), 'out-of-band'],
    [{ ...firstPacing, planDigest: 'old' }, 'stale'],
    [{ ...firstPacing, runs: [...firstPacing.runs, firstPacing.runs[0]] }, 'invalid'],
    [{ ...firstPacing, calibration: { ...firstPacing.calibration, frozenAt: '2026-02-01' } }, 'uncalibrated'],
    [{ ...firstPacing, calibration: { ...firstPacing.calibration, minimumQualifiedCompletions: 3 } }, 'insufficient'],
  ]) {
    await writePacing(record);
    const verdict = await structureEvidence(ctx);
    assert.equal(verdict.timing.status, status, verdict.timing.reason);
    assert.notEqual(compareCampaignFills(verdict, measured).status, 'PASS');
  }
  await writePacing(firstPacing);

  const second = await fixture({ root, fill: 'second' });
  const secondContext = context(second);
  const alternate = await structureEvidence(secondContext);
  assert.equal(alternate.status, 'PASS', alternate.summary);
  assert.equal(alternate.details.fill, 'second');
  assert.deepEqual(alternate.details.structure, proof.structure);
  assert.notEqual(alternate.details.buildDigest, proof.buildDigest);
  assert.equal(alternate.details.humanPacing.status, 'stale');
  assert.notDeepEqual(alternate.details.routes[0].actions, proof.routes[0].actions);
  assert.notEqual(alternate.details.cases.find(({ id }) => id === 'K2').previousParameter,
    proof.cases.find(({ id }) => id === 'K2').previousParameter);
  t.diagnostic(alternate.summary);
  assert.equal(compareCampaignFills(replay, alternate).status, 'NOT_RUN');
  await writePacing(activePacing(alternate.details));
  const secondMeasured = await structureEvidence(secondContext);
  const acceptance = compareCampaignFills(measured, secondMeasured);
  assert.equal(acceptance.status, 'PASS', acceptance.problems.join('; '));
  assert.ok(acceptance.transfers.some(({ id, from, to }) => id === 'K1' && from.condition !== to.condition));
  for (const median of [600, 1400]) {
    await writePacing(activePacing(alternate.details, median));
    assert.equal(compareCampaignFills(measured, await structureEvidence(secondContext)).status, 'FAIL');
  }
  const renamed = await fixture({ root, fill: 'second', mode: 'renamed' });
  const renamedReplay = await structureEvidence(context(renamed));
  assert.equal(renamedReplay.status, 'PASS', renamedReplay.summary);
  const copied = compareCampaignFills(measured, renamedReplay);
  assert.equal(copied.status, 'FAIL');
  assert.match(copied.problems.join('\n'), /No common transfer slot showed a changed live decision/);

  const search = searchWitness([{ seed: 1000, status: 'lost' }], { details: proof }, first.playtest.maxSteps);
  assert.deepEqual(search.sameSeedWins, [{ seed: 1000, steps: 23 }]);
  assert.match(search.summary, /search missed a feasible route/);
  for (const [seed, budget] of [[1000, 22], [1002, 45]]) {
    const missing = searchWitness([{ seed, status: 'lost' }], { details: proof }, budget);
    assert.deepEqual(missing.sameSeedWins, []);
    assert.match(missing.summary, /feasibility remains undetermined/);
  }

  await t.test('same-seed legal win diagnoses a search miss without raising the informed win rate', async () => {
    const pkg = await fixture({ root, mode: 'search' });
    const verdict = await outcome(context(pkg));
    assert.equal(verdict.status, 'FAIL', verdict.summary);
    assert.match(verdict.summary, /seed 1000.*search missed a feasible route/);
    assert.equal(verdict.details.contract.thresholds.informedWin, 0.6);
    assert.equal(verdict.details.contract.minWinSteps, 20);
    assert.ok(verdict.details.winRates.informed < 0.6);
    t.diagnostic(verdict.summary);
  });

  await t.test('the ordinary three-minute plan still passes difficulty', async () => {
    const pkg = await fixture({ root, mode: 'unbound' });
    assert.equal(await structureEvidence(context(pkg)), null);
    const verdict = await difficulty(context(pkg));
    assert.equal(verdict.status, 'PASS', verdict.summary);
  });

  for (const [mode, failure, run] of [
    ['stale', /structure for card-duel is stale/, difficulty],
    ['duplicate', /duplicate beat ID/, difficulty],
    ['wrong-order', /beat IDs must match the pinned order/, difficulty],
    ['short-plan', /15–20 planned minutes/, difficulty],
    ['wrong-claim', /K4: knowledge statement disagrees with the reviewed claim/, groundTruth],
    ['early', /ordered phases.*reached l01.*l05$/, difficulty],
    ['wrong-ending', /terminal verifier disagrees with the reported victory/, difficulty],
    ['skip', /ordered phases.*reached .*l05 → l07/, difficulty],
    ['repeated', /ordered phases.*reached .*l04 → l06/, difficulty],
    ['relabelled', /ordered phases.*reached .*side-room/, difficulty],
    ['shortcut', /informed seed .* won without completing the ordered phases/, difficulty],
    ['missing', /l04\/K4.*missing scheduled boundary case/, groundTruth],
    ['optional', /correct vs misread did not change both the world value and local acceptance/, groundTruth],
    ['reversed', /follow\/violate tags disagree/, groundTruth],
    ['tags-only', /l02\/K2.*new parameter did not change/, coverage],
    ['copied', /correct vs misread did not change both the world value and local acceptance/, coverage],
    ['global', /parameter flip changes unrelated action legality/, groundTruth],
    ['transfer', /l07\/K1.*transfer must change a rule condition/, groundTruth],
    ['element', /l05: element n05 needs a new decision condition/, coverage],
    ['rest-label', /l03: active rest action must have an observed effect/, coverage],
  ]) {
    await t.test(`rejects ${mode}`, async (caseTest) => {
      const pkg = await fixture({ root, mode });
      const verdict = await run(context(pkg));
      assert.equal(verdict.status, 'FAIL', verdict.summary);
      assert.match(verdict.summary, failure);
      caseTest.diagnostic(verdict.summary);
    });
  }
});

test('the level schema makes binding explicit while preserving ordinary v1 plans', async () => {
  const schema = JSON.parse(await readFile(new URL('../../core/schemas/levels.schema.json', import.meta.url)));
  assert.deepEqual(schema.required, ['version', 'beats']);
  assert.equal(schema.properties.beats.minItems, 3);
  assert.deepEqual(schema.properties.structure.required, ['id', 'version', 'sha256']);
  assert.deepEqual(schema.if.required, ['structure']);
  assert.deepEqual(schema.then.properties, {
    sessionMinutes: { minimum: 15, maximum: 20 }, beats: { minItems: 8, maxItems: 12 },
  });
});
