import { boundedReplay, replayDeadline } from './flow/budget.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { fillClaimProblems, reviewedExample } from '../../../integrations/skills/ga-game-design/structures/fill-claims.mjs';
import { packageJSON, playableIdentity } from './blind.mjs';
import { launchBrowser, loadPackage, openGame, serve } from '../../core/runtime.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const cached = new WeakMap();
const file = 'design/levels.json';

function readPlan(pkg) {
  try {
    const bytes = readFileSync(pkg.path(file));
    return { plan: JSON.parse(bytes), planDigest: 'sha256:' + sha256(bytes) };
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function readStructure(plan, knowledge) {
  const { id, version, sha256: digest } = plan.structure ?? {};
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) ||
      !Number.isSafeInteger(version) || version < 1 || Object.keys(plan.structure).length !== 3 ||
      typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) {
    throw new Error(`${file}.structure needs id, version and a lowercase sha256 digest`);
  }
  let bytes;
  try { bytes = readFileSync(new URL(`../../../integrations/skills/ga-game-design/structures/${id}.json`, import.meta.url)); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    throw new Error(`${file}.structure names an unknown structure: ${id}`);
  }
  const structure = JSON.parse(bytes);
  if (id !== structure.template || version !== structure.version || digest !== sha256(bytes)) {
    throw new Error(`${file}.structure for ${id} is stale: expected version ${structure.version}, sha256 ${sha256(bytes)}`);
  }
  const { beats, sessionMinutes } = plan;
  const { levels, climax } = structure;
  if (plan.version !== 1 || !Array.isArray(beats) || levels.length < 8 || levels.length > 12 ||
      !Number.isFinite(sessionMinutes) || sessionMinutes < 15 || sessionMinutes > 20 ||
      new Set(structure.slots.map(({ id }) => id)).size < 4) {
    throw new Error(`${file}: bound plans need version 1, 8–12 beats, 15–20 planned minutes and at least four scheduled slots`);
  }
  const ids = beats.map((beat) => beat?.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${file}: duplicate beat ID`);
  if (!isDeepStrictEqual(ids, levels.map(({ id }) => id)) || ids.at(-1) !== climax ||
      beats.at(-1)?.kind !== 'climax') {
    throw new Error(`${file}: beat IDs must match the pinned order and end at the declared climax ${climax}`);
  }
  const rules = knowledge?.rules ?? [];
  if (!Array.isArray(rules) || rules.some((rule) => !rule || typeof rule.id !== 'string')) {
    throw new Error('design/knowledge.json needs a list of rules with string IDs');
  }
  for (const [index, level] of levels.entries()) {
    const beat = beats[index];
    const expected = level.rules.map(({ id }) => id).sort();
    if (!Array.isArray(beat.rules) || !isDeepStrictEqual([...beat.rules].sort(), expected)) {
      throw new Error(`${file}: ${level.id} must map the scheduled slots ${expected.join(', ')}`);
    }
    if (!Array.isArray(beat.newConcepts) || !beat.newConcepts.some((concept) => typeof concept === 'string' && concept.trim()) ||
        expected.some((id) => rules.filter((r) => r.id === id).length !== 1)) {
      throw new Error(`${file}: ${level.id} needs newConcepts and one knowledge entry per scheduled slot`);
    }
  }
  const example = reviewedExample(structure, knowledge);
  const claims = example ? fillClaimProblems(example, knowledge) : [];
  if (claims.length) throw new Error(claims.join('; '));
  return { ...structure, binding: { id, version, sha256: digest },
    topic: knowledge?.topic ?? null, reviewedTopic: Boolean(example) };
}

// Executed in the stock game page. The hook supplies inputs and assertions; only ga
// calls reset/legalActions/step/state/status/phase and decides whether they hold.
function replayStructure({ structure, maxSteps }) {
  const G = window.__GA__;
  const A = window.__GA_AGENTS__;
  const insist = (ok, message) => { if (!ok) throw new Error(message); };
  const json = (value) => JSON.parse(JSON.stringify(value));
  const canonical = (value) => Array.isArray(value) ? value.map(canonical) :
    value && typeof value === 'object' ?
      Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value;
  const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
  const get = (value, path) => path.reduce((node, key) => node != null && Object.hasOwn(node, key) ? node[key] : undefined, value);
  const field = (path) => Array.isArray(path) && path.length > 0 &&
    path.every((key) => typeof key === 'string' && key && !['__proto__', 'prototype', 'constructor'].includes(key));
  const scalar = (value) => value === null || ['boolean', 'string'].includes(typeof value) || Number.isFinite(value);
  const actionList = (actions) => Array.isArray(actions) && actions.length > 0 && actions.length <= maxSteps &&
    actions.every((id) => typeof id === 'string' && id);
  const legal = () => G.legalActions();
  const parameters = () => json(G.structureParameters());
  const observe = () => {
    const state = G.state();
    insist(!A.badNumbers(state).length, 'nonfinite state during structure replay');
    return { phase: G.phase(), status: G.status(), state: json(state) };
  };
  const advance = (id) => {
    insist(G.status() === 'playing', `action "${id}" follows an ending`);
    const options = legal();
    const action = options.find((a) => a.id === id);
    insist(action, `action "${id}" is unavailable in ${G.phase()}`);
    const tags = G.actionTags(action) ?? [];
    insist(Array.isArray(tags), `actionTags("${id}") must return an array`);
    insist(G.step(action) !== false, `step rejected "${id}" in ${G.phase()}`);
    return { tags, optionalActions: options.filter((a) => !a.idle).length };
  };

  const rows = [], routes = [], introduced = [], problems = [];
  try {
    insist(typeof G.phase === 'function' && typeof G.structureWitness === 'function' &&
      typeof G.structureParameters === 'function' && typeof G.setStructureParameter === 'function',
    'bound campaign needs phase(), structureWitness(), structureParameters() and setStructureParameter() in the stock entry');
    const plan = json(G.structureWitness());
    insist(plan.version === 1 && same(plan.structure, structure.binding) &&
      typeof plan.fill === 'string' && plan.fill.trim(), 'stock entry is missing the current structure receipt and fill ID');
    const seconds = plan.estimate?.secondsPerAction;
    insist(plan.estimate === undefined || (Number.isFinite(seconds) && seconds > 0 && typeof plan.estimate.model === 'string' &&
      plan.estimate.model.trim()), 'estimated pacing needs a named model and positive secondsPerAction');
    insist(Array.isArray(plan.routes) && plan.routes.length > 0, 'structureWitness needs successful routes');
    const seeds = new Set();
    for (const route of plan.routes) {
      const { seed, actions, cases, elements } = route;
      insist(Number.isSafeInteger(seed) && seed >= 1 && seed <= 0xffffffff && !seeds.has(seed),
        'structure routes need distinct uint32 seeds');
      seeds.add(seed);
      insist(actionList(actions), `seed ${seed}: route needs 1–${maxSteps} action IDs`);
      G.reset(seed);
      const trace = [], phases = [];
      let unchangedActions = 0, repeatedForcedActions = 0;
      const routeReport = { seed, phases, actions, status: 'invalid' };
      routes.push(routeReport);
      try {
        for (const [i, id] of actions.entries()) {
          const before = observe();
          if (phases.at(-1) !== before.phase) phases.push(before.phase);
          const { tags, optionalActions } = advance(id);
          trace.push({ ...before, tags });
          if (same(before.state, G.state())) unchangedActions++;
          if (optionalActions <= 1 && actions[i - 1] === id) repeatedForcedActions++;
        }
        const end = observe();
        const verification = typeof G.env?.verify === 'function' ? G.env.verify() : null;
        routeReport.status = end.status;
        Object.assign(routeReport, { finalPhase: G.phase(), unchangedActions, repeatedForcedActions });
        insist(same(phases, structure.levels.map(({ id }) => id)),
          `ordered phases expected ${structure.levels.map(({ id }) => id).join(' → ')}; reached ${phases.join(' → ')}`);
        insist(end.status === 'won' && end.phase === structure.climax, `route must win in climax ${structure.climax}`);
        insist(typeof G.env?.verify !== 'function' || (verification?.success && verification.outcome === end.status),
          'terminal verifier disagrees with the reported victory');
        routeReport.ending = { phase: end.phase, status: end.status, action: actions.at(-1),
          beforeHash: A.hash(trace.at(-1).state), afterHash: A.hash(end.state), verification };
        routeReport.completed = true;
        if (plan.estimate) routeReport.estimatedSeconds = seconds * actions.length;
      } catch (error) {
        problems.push(`seed ${seed}: ${error.message}`);
        continue;
      }

      const expected = structure.levels.flatMap(({ id, rules }) => rules.map((rule) => ({ phase: id, ...rule })));
      const key = ({ phase, id }) => `${phase}/${id}`;
      const authored = new Map();
      for (const probe of cases ?? []) {
        const name = key(probe);
        insist(!authored.has(name), `seed ${seed}: duplicate case ${name}`);
        authored.set(name, probe);
      }
      insist([...authored.keys()].every((name) => expected.some((entry) => key(entry) === name)),
        `seed ${seed}: case for an unscheduled slot`);

      const observed = new Map();
      const previous = new Map();
      for (const scheduled of expected) {
        const name = key(scheduled);
        const { phase, id, stage } = scheduled;
        const record = { seed, phase, id, stage, passed: false };
        rows.push(record);
        try {
          const probe = authored.get(name);
          insist(probe, 'missing scheduled boundary case');
          const { at, length, misread, control, accept, effectPath, conditionPath, flip, from } = probe;
          const first = trace[at];
          insist(Number.isSafeInteger(at) && first?.phase === phase && Number.isSafeInteger(length) && length > 0 &&
            at + length <= actions.length && trace[at + length - 1].phase === phase,
          'fork and correct actions must be in the scheduled phase');
          insist(actionList(misread) && actionList(control) && at + Math.max(misread.length, control.length) <= maxSteps,
            'misread and independent control must fit the same action budget');
          insist(new Set([actions[at], misread[0], control[0]]).size === 3, 'correct, misread and control must start with different actions');
          insist(field(accept?.path) && scalar(accept.equals) && field(effectPath) && !same(accept.path, effectPath) &&
            field(conditionPath), 'declare a local acceptance, a distinct world effect and a decision condition');
          insist(typeof flip?.key === 'string' && scalar(flip.value), 'flip must change one scalar parameter on the scheduled slot');
          const condition = get(first.state, conditionPath);
          insist(scalar(condition) && get(first.state, accept.path) !== accept.equals, 'fork needs a decision condition and an unresolved objective');

          G.reset(seed);
          for (const action of actions.slice(0, at)) advance(action);
          const start = observe(), snapshot = json(G.snapshot()), original = parameters();
          insist(same(start, { phase: first.phase, status: first.status, state: first.state }), 'prefix did not reproduce the campaign state');
          const slot = original[id];
          insist(slot && Object.hasOwn(slot, flip.key) && scalar(slot[flip.key]) && slot[flip.key] !== flip.value,
            `parameter ${id}.${flip.key} must exist and change`);
          const changed = json(original);
          changed[id][flip.key] = flip.value;
          const available = () => legal().map(({ id }) => id).sort();
          const originalActions = available();
          const restore = () => {
            G.restore(json(snapshot));
            insist(same(observe(), start) && same(available(), originalActions) && same(parameters(), original), 'restore changed the fork');
          };
          const applyFlip = () => {
            G.setStructureParameter(id, flip.key, flip.value);
            insist(same(parameters(), changed) && same(observe(), start), 'parameter flip changed another rule or the starting state');
          };
          const branch = (moves, allowIllegal = false) => {
            const legalAtStart = available();
            let tags, blocked = null;
            for (const [i, move] of moves.entries()) {
              insist(G.phase() === phase && G.status() === 'playing', 'branch left the phase before its scored action');
              if (allowIllegal && !available().includes(move)) { blocked = move; break; }
              const step = advance(move);
              if (i === 0) tags = step.tags;
            }
            const end = observe(), effect = get(end.state, effectPath);
            insist(scalar(effect), 'world effect path is missing at the boundary');
            return { end, tags, effect, accepted: get(end.state, accept.path) === accept.equals, legalAtStart, blocked };
          };
          const correctMoves = actions.slice(at, at + length);
          const correct = branch(correctMoves);
          restore();
          const wrong = branch(misread);
          restore();
          const neutral = branch(control);
          restore();
          try {
            applyFlip();
            const counterfactual = branch(correctMoves, true);
            const testedActions = new Set([correctMoves[0], misread[0]]);
            insist(same(counterfactual.legalAtStart.filter((id) => !testedActions.has(id)),
              originalActions.filter((id) => !testedActions.has(id))), 'parameter flip changes unrelated action legality');
            G.setStructureParameter(id, flip.key, slot[flip.key]);
            restore();
            applyFlip();
            const neutralFlip = branch(control);
            insist(same(neutral.end, neutralFlip.end), 'parameter flip changes the independent control transition');
            Object.assign(record, { at, condition, startHash: A.hash(start.state), correct: correctMoves, misread, control,
              previousParameter: slot[flip.key], flip,
              pairedDifference: Number(correct.accepted) - Number(wrong.accepted),
              branches: Object.fromEntries(Object.entries({ correct, wrong, counterfactual }).map(([name, branch]) =>
                [name, { effect: branch.effect, accepted: branch.accepted, status: branch.end.status,
                  phase: branch.end.phase, legalAtStart: branch.legalAtStart, blocked: branch.blocked,
                  stateHash: A.hash(branch.end.state) }])) });
            insist(correct.tags?.includes(`${id}:follow`) && !correct.tags.includes(`${id}:violate`) &&
              wrong.tags?.includes(`${id}:violate`) && !wrong.tags.includes(`${id}:follow`),
            'follow/violate tags disagree with the paired choices');
            insist(!neutral.tags?.some((tag) => tag === `${id}:follow` || tag === `${id}:violate`), 'independent control is tagged for the target rule');
            insist(correct.accepted && !wrong.accepted && correct.effect !== wrong.effect,
              'correct vs misread did not change both the world value and local acceptance');
            insist(!counterfactual.accepted && correct.effect !== counterfactual.effect,
              'same actions under the new parameter did not change both the world value and local acceptance');
          } finally {
            G.setStructureParameter(id, flip.key, slot[flip.key]);
            restore();
          }
          const earlier = from === undefined ? previous.get(id) : observed.get(key({ phase: from, id }));
          if (stage === 'practise' || stage === 'transfer') {
            insist(earlier && scalar(get(earlier.state, conditionPath)) && get(earlier.state, conditionPath) !== condition,
              `${stage} must change a rule condition observed at the earlier fork`);
          }
          if (stage === 'transfer') {
            insist(misread[0] === earlier.action, 'transfer misread must try the earlier correct first action under the changed condition');
            record.transferFrom = { phase: trace[earlier.at].phase, action: earlier.action,
              condition: get(earlier.state, conditionPath) };
          }
          const observation = { at, length, correct: correct.end.state, wrong: wrong.end.state,
            state: first.state, action: correctMoves[0] };
          observed.set(name, observation);
          previous.set(id, observation);
          record.passed = true;
        } catch (error) {
          record.problem = error.message;
          problems.push(`seed ${seed}, ${name} (${stage}): ${error.message}`);
        }
      }

      for (const { id: phase, newElement, rest, rules } of structure.levels) {
        const record = { seed, phase, id: newElement.id, kind: newElement.kind, passed: false };
        introduced.push(record);
        try {
          const element = elements?.[phase];
          const observation = element && observed.get(key({ phase, id: element.slot }));
          insist(element?.id === newElement.id && newElement.slots.includes(element.slot) && observation &&
            field(element.conditionPath) && scalar(element.present) && field(element.effectPath),
          `missing current case for authored element ${newElement.id}`);
          const present = (state) => get(state, element.conditionPath) === element.present;
          const { at, correct, wrong } = observation;
          const changed = get(correct, element.effectPath), alternate = get(wrong, element.effectPath);
          insist(present(trace[at].state) && !trace.some((step, i) => i < at && step.phase !== phase && present(step.state)) &&
            scalar(changed) && scalar(alternate) && changed !== alternate,
          `element ${newElement.id} needs a new decision condition and a changed world effect`);
          const combined = rules.filter(({ stage }) => stage === 'combine')
            .map(({ id }) => observed.get(key({ phase, id })));
          if (combined.length > 1) {
            const joint = combined[0];
            insist(joint && combined.every((witness) => witness?.at === joint.at && witness.length === joint.length),
              'combination needs a joint choice and separate parameter flips at the same fork');
          }
          Object.assign(record, { at, condition: element.present, effect: changed, alternate });
          if (rest.active) {
            insist(Number.isSafeInteger(element.restAt) && trace[element.restAt]?.phase === phase &&
              field(element.restPath), 'active rest needs a reachable reversible or restorative action');
            const before = get(trace[element.restAt].state, element.restPath);
            const after = get(trace[element.restAt + 1]?.state, element.restPath);
            insist(trace[element.restAt + 1]?.phase === phase && scalar(before) && scalar(after) && before !== after,
              'active rest action must have an observed effect inside the phase');
            record.rest = { at: element.restAt, action: actions[element.restAt], before, after };
          }
          record.passed = true;
        } catch (error) {
          record.problem = error.message;
          problems.push(`seed ${seed}, ${phase}: ${error.message}`);
        }
      }
    }
    return { fill: plan.fill, routes, cases: rows, introduced, problems, ...(plan.estimate && { estimate: plan.estimate }) };
  } catch (error) {
    return { routes, cases: rows, introduced, problems: [...problems, error.message] };
  }
}

const targetSeconds = [900, 1200];
const cohorts = ['first-play', 'qualified'];
const outcomes = ['won', 'lost', 'draw', 'unfinished'];
const validText = (value) => typeof value === 'string' && Boolean(value.trim());
const emptyPacing = (status, reason) => ({ status, reason, targetSeconds });

async function humanPacing(pkg, { buildDigest, planDigest }) {
  let report;
  try { report = await packageJSON(pkg.evidenceRoot ?? pkg.root, 'qa/structure-pacing.json'); }
  catch (error) {
    return emptyPacing(error.code === 'ENOENT' ? 'unmeasured' : 'invalid', 'No readable human pacing record');
  }
  if (report?.buildDigest !== buildDigest || report.planDigest !== planDigest) {
    return emptyPacing('stale', 'Human pacing requires the current build and level plan');
  }
  const { version, runs, calibration } = report;
  const invalid = (reason) => emptyPacing('invalid', reason);
  if (![1, 2].includes(version) || !Array.isArray(runs) || !runs.length || runs.some((run) => !run ||
      !cohorts.includes(run.cohort) || !outcomes.includes(run.status))) {
    return invalid('Human pacing needs a supported version and a cohort and outcome for every attempt');
  }
  let attempts = runs;
  if (version === 1 && runs.some(({ elapsedSeconds }) => !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0)) {
    return invalid('Version 1 attempts need positive active elapsed seconds');
  }
  if (version === 2) {
    const starts = runs.map(({ startedAt }) => Date.parse(startedAt));
    if (new Set(runs.map(({ id }) => id)).size !== runs.length || runs.some((run, index) =>
      !validText(run.id) || !validText(run.player) || run.entry !== 'ordinary' || !Number.isFinite(starts[index]) ||
      ![run.wallSeconds, run.pauseSeconds, run.menuSeconds].every((value) => Number.isFinite(value) && value >= 0) ||
      run.wallSeconds <= run.pauseSeconds + run.menuSeconds)) {
      return invalid('Version 2 needs unique attempts, anonymous player IDs, ordinary entry and valid wall, pause and menu times');
    }
    attempts = runs.map((run) => ({ ...run, elapsedSeconds: run.wallSeconds - run.pauseSeconds - run.menuSeconds }))
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  }
  const distribution = Object.fromEntries(cohorts.map((cohort) => {
    const group = attempts.filter((attempt) => attempt.cohort === cohort);
    return [cohort, { attempts: group.length,
      outcomes: Object.fromEntries(outcomes.map((status) => [status, group.filter((run) => run.status === status).length])) }];
  }));
  const wins = attempts.filter((run) => run.cohort === 'qualified' && run.status === 'won');
  const completions = new Map();
  for (const [index, run] of wins.entries()) {
    const player = version === 2 ? run.player : index;
    if (!completions.has(player)) completions.set(player, run.elapsedSeconds);
  }
  const times = [...completions.values()].sort((a, b) => a - b);
  const n = times.length;
  const median = n ? (times[Math.floor((n - 1) / 2)] + times[Math.floor(n / 2)]) / 2 : null;
  const started = Date.parse(attempts[0].startedAt);
  const frozen = Date.parse(calibration?.frozenAt);
  const minimum = calibration?.minimumQualifiedCompletions;
  const calibrated = version === 2 && validText(calibration?.reference) && frozen <= started &&
    Number.isSafeInteger(minimum) && minimum > 0;
  let status = 'uncalibrated', reason = 'Needs an active-human timing protocol frozen before the first attempt';
  if (calibrated && n < minimum) {
    status = 'insufficient';
    reason = `Only ${n}/${minimum} qualified players completed the campaign`;
  } else if (calibrated) {
    status = median >= targetSeconds[0] && median <= targetSeconds[1] ? 'paced' : 'out-of-band';
    reason = `Qualified median ${median} seconds (target ${targetSeconds.join('–')})`;
  }
  return { status, reason, targetSeconds, buildDigest, planDigest, distribution, runs: attempts,
    qualifiedAttempts: distribution.qualified.attempts, qualifiedWins: wins.length,
    qualifiedPlayersCompleted: version === 2 ? n : null, qualifiedMedianSeconds: median,
    ...(n && { qualifiedCompletedRangeSeconds: [times[0], times.at(-1)] }),
    ...(calibrated && { calibration }) };
}

function identityFor(pkg, planDigest) {
  const manifestBytes = readFileSync(pkg.path('ga.json'));
  return { planDigest, manifestDigest: 'sha256:' + sha256(manifestBytes),
    buildDigest: playableIdentity(pkg.root, JSON.parse(manifestBytes)).digest };
}

function evidenceResult(status, problems, details = {}, summary = problems.slice(0, 4).join('; ')) {
  return { status, summary, problems, phases: details.routes ?? [], witnesses: details.cases ?? [],
    timing: details.humanPacing ?? emptyPacing('unmeasured', 'No campaign pacing was evaluated'), details };
}

export async function structureEvidence(ctx, levels, informedEpisodes = []) {
  const { pkg } = ctx;
  let ownedBrowser, server, game;
  try {
    const { plan, planDigest } = readPlan(pkg);
    if (!plan || !Object.hasOwn(plan, 'structure')) return null;
    if (levels && !isDeepStrictEqual(levels, plan)) throw new Error('Supplied level plan differs from the current package');
    const currentIdentity = () => {
      const knowledge = readFileSync(pkg.path('design/knowledge.json'));
      return { knowledge, identity: { ...identityFor(pkg, readPlan(pkg).planDigest), knowledgeDigest: 'sha256:' + sha256(knowledge) } };
    };
    const { knowledge, identity } = currentIdentity();
    const structure = readStructure(plan, JSON.parse(knowledge));
    if (identity.planDigest !== planDigest) throw new Error('Level plan changed while loading the structure witness');
    const previous = cached.get(ctx);
    let replay = previous?.replay;
    if (!isDeepStrictEqual(previous?.identity, identity)) {
      const deadline = replayDeadline(pkg.root, ctx.fullVerification);
      if (deadline <= Date.now()) return evidenceResult('NOT_RUN', ['Structure replay budget exhausted']);
      if (!ctx.browser) {
        const launch = await launchBrowser(undefined, { manifest: pkg.manifest });
        if (!launch.browser) return evidenceResult('NOT_RUN', [launch.message]);
        ownedBrowser = launch.browser;
        server = await serve(pkg.root);
      }
      game = await openGame(ctx.browser ?? ownedBrowser, pkg, ctx.base ?? server.base);
      if (!game.agentReady) return evidenceResult('NOT_RUN',
        [game.readinessError ?? 'Browser agent unavailable for the current structure witness']);
      replay = await boundedReplay(() => game.page.evaluate(replayStructure, { structure, maxSteps: pkg.playtest.maxSteps }), deadline);
    }
    const pacing = await humanPacing(pkg, identity);
    if (!isDeepStrictEqual(identity, currentIdentity().identity)) {
      return evidenceResult('NOT_RUN', ['Playable build, knowledge or level plan changed during the structure replay']);
    }
    cached.set(ctx, { identity, replay });
    const expectedPhases = structure.levels.map(({ id }) => id);
    const problems = [...replay.problems];
    for (const { status, seed, phases } of informedEpisodes) {
      if (status !== 'won') continue;
      const ids = Object.keys(phases ?? {});
      if (!isDeepStrictEqual(ids, expectedPhases) || ids.some((id) => phases[id].entered !== 1)) {
        problems.push(`informed seed ${seed} won without completing the ordered phases: ${ids.join(' → ')}`);
      }
    }
    const details = { version: 1, ...identity, structure: structure.binding, topic: structure.topic,
      reviewedTopic: structure.reviewedTopic, ...replay, problems, humanPacing: pacing };
    return problems.length ? evidenceResult('FAIL', problems, details) : evidenceResult('PASS', [], details,
      `${replay.routes.length} complete routes and ${replay.cases.length} paired slot cases for ${replay.fill}; campaign pacing ${pacing.status}`);
  } catch (error) {
    return evidenceResult(error.gateStatus === 'NOT_RUN' ? 'NOT_RUN' : 'FAIL', [String(error.message).split('\n')[0]]);
  } finally {
    await game?.context.close();
    await ownedBrowser?.close();
    await server?.close();
  }
}

export function compareCampaignFills(first, second) {
  const evidence = [first, second];
  const fills = evidence.map((record) => record?.details ?? {});
  const [a, b] = fills;
  const problems = evidence.flatMap((record, index) => record?.status === 'PASS' ? [] :
    [`Fill ${index + 1}: ${record?.summary ?? 'no bound structure replay'}`]);
  if (problems.length) return { status: 'FAIL', problems, transfers: [], fills };
  if (!isDeepStrictEqual(a.structure, b.structure) || a.buildDigest === b.buildDigest ||
      a.fill === b.fill || a.topic === b.topic || !fills.every(({ reviewedTopic }) => reviewedTopic)) {
    problems.push('Campaign acceptance needs two distinct reviewed topic builds of the same pinned structure');
  }
  const decisionKey = ({ seed, phase, id }) => `${seed}/${phase}/${id}`;
  const effects = ({ branches }) => [branches.correct.effect, branches.wrong.effect, branches.counterfactual.effect];
  const other = new Map(b.cases.filter(({ transferFrom }) => transferFrom).map((row) => [decisionKey(row), row]));
  const transfers = [];
  for (const left of a.cases.filter(({ transferFrom }) => transferFrom)) {
    const right = other.get(decisionKey(left));
    if (right && !isDeepStrictEqual(effects(left), effects(right))) {
      transfers.push({ seed: left.seed, phase: left.phase, id: left.id, from: left, to: right });
    }
  }
  if (!transfers.length) problems.push('No common transfer slot showed a changed live decision on a matched seed across the two fills');
  const timingProblems = fills.filter(({ humanPacing }) => humanPacing.status !== 'paced')
    .map(({ fill, humanPacing }) => `${fill}: campaign pacing ${humanPacing.status} (${humanPacing.reason})`);
  const status = problems.length || fills.some(({ humanPacing }) => humanPacing.status === 'out-of-band') ? 'FAIL' :
    timingProblems.length ? 'NOT_RUN' : 'PASS';
  return { status, problems: [...problems, ...timingProblems], transfers, fills };
}

export function searchWitness(episodes, structure, maxSteps) {
  const missed = new Set(episodes.filter((episode) => episode.status !== 'won').map(({ seed }) => seed));
  const routes = structure?.details.routes ?? [];
  const sameSeedWins = routes.filter((route) => route.completed && route.actions.length <= maxSteps && missed.has(route.seed))
    .map(({ seed, actions }) => ({ seed, steps: actions.length }));
  return { sameSeedWins, summary: sameSeedWins.length
    ? `a legal same-seed replay won within budget (seed ${sameSeedWins[0].seed}); search missed a feasible route`
    : 'no successful replay on a missed seed; feasibility remains undetermined' };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [first, second, ...extra] = process.argv.slice(2);
  if (!first || !second || extra.length) {
    console.error('Usage: node harness/cli/lib/structure-witness.mjs <first-fill-dir> <second-fill-dir>');
    process.exitCode = 2;
  } else {
    try {
      const a = await structureEvidence({ pkg: loadPackage(first) });
      const b = await structureEvidence({ pkg: loadPackage(second) });
      const result = compareCampaignFills(a, b);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.status === 'PASS' ? 0 : 1;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
