import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { packageBytes, packageJSON, playableIdentity } from './blind.mjs';
import { openGame } from '../../core/runtime.mjs';

const result = (status, summary, details = {}) => ({ status, summary, details });
const reportPath = 'qa/ground-truth.json';
const text = (value) => typeof value === 'string' && Boolean(value.trim());
const record = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const scalar = (value) => value === null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value);
const seed = (value) => Number.isInteger(value) && value >= 1 && value <= 0xffffffff;
const field = (value) => Array.isArray(value) && value.length > 0 &&
  value.every((key) => text(key) && !['__proto__', 'prototype', 'constructor'].includes(key));
const moves = (value) => Array.isArray(value) && value.every(text);
const insist = (ok, reason) => { if (!ok) throw new Error(reason); };
const reason = (error) => String(error.message).split('\n')[0];
const sha = (value) => 'sha256:' + createHash('sha256').update(value).digest('hex');

async function evidenceIdentity(pkg) {
  const [manifest, knowledge, requirements, levels] = await Promise.all(
    ['ga.json', 'design/knowledge.json', 'requirements.json', 'design/levels.json'].map((file) =>
      packageBytes(pkg.root, file).catch((error) => {
        if (error.code === 'ENOENT' && ['requirements.json', 'design/levels.json'].includes(file)) return null;
        throw error;
      })));
  const sources = JSON.parse(requirements ?? 'null')?.ruleSources ?? [];
  insist(isDeepStrictEqual(JSON.parse(knowledge), pkg.knowledge) &&
    isDeepStrictEqual(JSON.parse(manifest), pkg.manifest) &&
    isDeepStrictEqual(JSON.parse(requirements ?? 'null'), pkg.requirements), 'Reload the package: rule evidence inputs changed');
  const sourceFiles = [];
  for (const { file } of sources) {
    if (file === undefined) continue;
    insist(!file.startsWith('qa/'), 'Rule source inputs cannot be QA evidence');
    sourceFiles.push([file, sha(await packageBytes(pkg.root, file))]);
  }
  const buildDigest = playableIdentity(pkg.root, pkg.manifest).digest;
  return { buildDigest, inputDigest: sha(JSON.stringify([buildDigest, sha(manifest), sha(knowledge),
    requirements && sha(requirements), levels && sha(levels), sourceFiles])) };
}

function casesFor(knowledge, maxSteps, structure) {
  const { ruleCases } = knowledge;
  insist(Array.isArray(knowledge.rules) && Array.isArray(ruleCases) && ruleCases.length,
    'ruleCases must contain structured public rule replays');
  const roles = new Map();
  for (const rule of knowledge.rules) {
    const { id, kind, role, fixedReason } = rule;
    insist(/^K[0-9]+$/.test(id) && !roles.has(id), 'Every rule needs a unique stable K ID');
    insist(['deciding', 'fixed', 'background'].includes(role) && (kind !== 'skill' || role === 'deciding'),
      `${id}: declare a deciding, fixed or background role (skills are deciding)`);
    insist(role !== 'fixed' || text(fixedReason), `${id}: explain why the rule is a fixed play condition`);
    roles.set(id, role);
  }
  const ids = new Set();
  for (const probe of ruleCases) {
    const { id, ruleId, boundary, witness, seed: startSeed, prefix = [], actions, control, observe, goal, flip } = probe ?? {};
    const role = roles.get(ruleId);
    insist(text(id) && !ids.has(id) && role && role !== 'background' && text(boundary),
      'Every rule case needs a unique ID, a deciding or fixed K ID, and its applicability boundary');
    ids.add(id);
    if (witness !== undefined) {
      insist(role === 'deciding' && structure && seed(witness?.seed) && text(witness.phase) &&
        scalar(observe?.expected) && scalar(observe?.counterfactual) && observe.expected !== observe.counterfactual &&
        [startSeed, actions, probe.prefix, control, goal, flip, observe.path].every((value) => value === undefined),
      `${id}: reference a current campaign witness with independent expected values for both branches`);
      continue;
    }
    insist(seed(startSeed) && moves(prefix) && moves(actions) && actions.length && prefix.length + actions.length <= maxSteps,
      `${id}: replay needs a public seed and legal action IDs within the playtest budget`);
    insist(field(observe?.path) && field(goal?.path) && !isDeepStrictEqual(observe.path, goal.path) &&
      scalar(observe.expected) && scalar(goal.equals) && typeof goal.accepted === 'boolean',
    `${id}: declare a world field and its independent expected value, plus a distinct local acceptance predicate`);
    if (role === 'deciding') {
      insist(goal.accepted && text(flip?.key) && field([flip.key]) && scalar(flip.value) &&
        scalar(observe.counterfactual) && observe.expected !== observe.counterfactual && moves(control) &&
        control.length && control[0] !== actions[0] && prefix.length + control.length <= maxSteps,
      `${id}: deciding case needs a single rule input change, a distinct expected effect and an independent legal control`);
    } else insist(flip === undefined && control === undefined && observe.counterfactual === undefined,
      `${id}: fixed condition needs a stock replay with its expected result`);
  }
  for (const [id, role] of roles) {
    const bound = role === 'deciding' && structure?.witnesses.some((row) => row.id === id && row.passed);
    insist(role === 'background' || bound || ruleCases.some((probe) => probe.ruleId === id),
      `${id}: ${role} rule is missing a public replay`);
  }
  return ruleCases;
}

// Runs in the stock browser entry. The intervention uses the same live slot API
// as campaign witnesses, while standalone cases can start outside a campaign.
function replayRuleCases({ cases, runs = [], ablation = [], assessment, transfer }) {
  const game = window.__GA__;
  const agent = window.__GA_AGENTS__;
  const require = (ok, message) => { if (!ok) throw new Error(message); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const read = ({ state, status }, path) => path[0] === '$status' && path.length === 1 ? status :
    path.reduce((value, key) => value != null && Object.hasOwn(value, key) ? value[key] : undefined, state);
  const isScalar = (value) => value === null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value);
  const capture = () => {
    const state = game.state();
    require(!agent.badNumbers(state).length, 'nonfinite replay state');
    return { state: structuredClone(state), status: game.status(), legal: game.legalActions().map(({ id }) => id).sort() };
  };
  const parameters = () => structuredClone(game.structureParameters());
  const open = (seed, prefix) => {
    game.reset(seed);
    let here = capture();
    for (const id of prefix) here = advance(id);
    require(here.status === 'playing', 'prefix must reach a playable decision');
    return here;
  };
  const advance = (id) => {
    require(game.status() === 'playing', `action "${id}" follows an ending`);
    const action = game.legalActions().find((item) => item.id === id);
    require(action, `action "${id}" is not legal`);
    require(game.step(action) !== false, `step rejected "${id}"`);
    return capture();
  };
  const branch = (probe, actions, value, { allowBlocked = false } = {}) => {
    const start = open(probe.seed, probe.prefix ?? []);
    let current = start, original, changed, blocked = null;
    if (probe.flip) {
      require(typeof game.structureParameters === 'function' && typeof game.setStructureParameter === 'function',
        'a deciding rule needs the live structureParameters and setStructureParameter hooks');
      original = parameters();
      const { key } = probe.flip;
      const slot = original[probe.ruleId];
      require(slot && Object.hasOwn(slot, key) && isScalar(slot[key]), 'target rule parameter is missing');
      if (value !== undefined) {
        require(slot[key] !== value, 'target rule parameter must change');
        changed = structuredClone(original);
        changed[probe.ruleId][key] = value;
        game.setStructureParameter(probe.ruleId, key, value);
        const configured = capture();
        require(same(parameters(), changed) && same(configured.state, start.state) && configured.status === start.status,
          'intervention changed another parameter or the starting state');
        current = configured;
      }
    }
    const frames = [current];
    for (const id of actions) {
      if (allowBlocked && current.status === 'playing' && !current.legal.includes(id)) { blocked = id; break; }
      current = advance(id);
      frames.push(current);
    }
    if (changed) require(same(parameters(), changed), 'intervention changed during the replay');
    const effect = read(current, probe.observe.path);
    const goal = read(current, probe.goal.path);
    require(isScalar(effect) && isScalar(goal), 'replay must expose the world value and local goal');
    return { start, original, frames, effect, accepted: goal === probe.goal.equals, blocked };
  };
  const matched = (probe, value, comparison) => {
    const normal = branch(probe, probe.actions);
    const neutral = branch(probe, probe.control);
    const changed = branch(probe, probe.actions, value, { allowBlocked: true });
    const neutralChanged = branch(probe, probe.control, value);
    const stockAgain = branch(probe, probe.actions);
    const targets = new Set([...probe.actions, ...(comparison ?? [])]);
    const unrelated = (ids) => ids.filter((id) => !targets.has(id));
    const controlFrames = ({ frames }) => frames.map(({ legal, ...frame }) => ({ ...frame, legal: unrelated(legal) }));
    require(same(normal, stockAgain) && [changed, neutral, neutralChanged].every(({ start, original }) =>
      same(normal.start, start) && same(normal.original, original)),
      'seed or stock configuration did not reproduce');
    require(same(unrelated(normal.start.legal), unrelated(changed.frames[0].legal)) &&
      same(controlFrames(neutral), controlFrames(neutralChanged)),
      'intervention changed unrelated actions or the independent control transition');
    require(normal.effect !== changed.effect, 'same seed and actions did not change the observed world value');
    require(comparison || (normal.accepted && !changed.accepted), 'rule change did not change local acceptance');
    return { normal, changed, neutral, neutralChanged };
  };
  const summarize = ({ frames, effect, accepted, blocked }) => ({
    effect, accepted, blocked, status: frames.at(-1).status, steps: frames.length - 1,
    stateHashes: frames.map(({ state }) => agent.hash(state)),
  });
  const measure = (input, fn) => {
    try { return { pass: true, ...fn(input) }; }
    catch (error) { return { pass: false, problem: error.message }; }
  };
  const rows = cases.map((probe) => ({ id: probe.id, ruleId: probe.ruleId, seed: probe.seed,
    actions: probe.actions, prefix: probe.prefix ?? [], control: probe.control, boundary: probe.boundary,
    ...measure(probe, () => {
      const pair = probe.flip ? matched(probe, probe.flip.value) : null;
      const normal = pair?.normal ?? branch(probe, probe.actions);
      const startedAccepted = read(normal.start, probe.goal.path) === probe.goal.equals;
      require(pair ? !startedAccepted : read(normal.start, probe.observe.path) !== normal.effect ||
        startedAccepted !== normal.accepted, 'public replay must reach a new reading or local result');
      require(normal.effect === probe.observe.expected && normal.accepted === probe.goal.accepted,
        'stock reading or local acceptance differs from the independent expected result');
      require(!pair || pair.changed.effect === probe.observe.counterfactual, 'counterfactual reading differs from the independent expected value');
      return { normal: summarize(normal), ...(pair && { counterfactual: summarize(pair.changed), flip: probe.flip,
        controlResult: [summarize(pair.neutral), summarize(pair.neutralChanged)] }) };
    }) }));
  const transferCondition = transfer && read(open(transfer.seed, transfer.prefix ?? []), assessment.transfer.conditionPath);
  const measuredRuns = runs.map((run) => measure(run, ({ actions }) => {
    const mistakeTags = new Set(assessment.mistakeRules.map((id) => `${id}:violate`));
    let end = open(assessment.seed, []);
    let mistakes = 0;
    let exposed = false, observedConditions = 0;
    for (const id of actions) {
      const condition = read(end, assessment.transfer.conditionPath);
      if (isScalar(condition)) observedConditions++;
      if (condition === transferCondition) exposed = true;
      const action = game.legalActions().find((item) => item.id === id);
      require(action, `action "${id}" is not legal`);
      const tags = game.actionTags(action);
      require(Array.isArray(tags), 'mistakes need the registered rule action tags');
      if (tags.some((tag) => mistakeTags.has(tag))) mistakes++;
      end = advance(id);
    }
    require(['won', 'lost', 'draw'].includes(end.status), 'learning run must replay to an ending');
    require(isScalar(transferCondition) && observedConditions && !exposed,
      'transfer decision condition must be observable and held out from practice');
    const score = assessment.scorePath[0] === '$status'
      ? Number(end.status === 'won') : read(end, assessment.scorePath);
    require(Number.isFinite(score), 'learning run lacks the declared score field');
    return { score, mistakes, status: end.status, stateHash: agent.hash(end.state), steps: actions.length };
  }));
  const randomized = ablation.map((row) => ({ id: row.probe.id, seed: row.probe.seed, value: row.value,
    ...measure(row, ({ probe, comparison, value }) => {
      const { normal, changed } = matched(probe, value, comparison);
      const baseline = branch(probe, comparison);
      const randomizedComparison = branch(probe, comparison, value);
      require(same(baseline.frames[0], normal.frames[0]) && same(randomizedComparison.frames[0], changed.frames[0]),
        'ablation choices did not share the same stock and randomized decision states');
      return { normal: [summarize(normal), summarize(baseline)], randomized: [summarize(changed), summarize(randomizedComparison)] };
    }) }));
  game.reset(cases[0]?.seed ?? assessment?.seed ?? 1);
  return { rows, measuredRuns, randomized, transferCondition };
}

async function replay(ctx, inputs) {
  const game = await openGame(ctx.browser, ctx.pkg, ctx.base);
  try {
    if (!game.agentReady) return { unavailable: game.readinessError ?? 'Current playable entry is unavailable' };
    return await game.page.evaluate(replayRuleCases, inputs);
  } finally { await game.context.close(); }
}

export async function ruleEvidence(ctx, structure) {
  const { pkg } = ctx;
  if (pkg.knowledge.ruleCases === undefined && !pkg.knowledge.rules.some((rule) => rule.role !== undefined)) return null;
  try {
    const cases = casesFor(pkg.knowledge, pkg.playtest.maxSteps, structure);
    const identity = await evidenceIdentity(pkg);
    const live = cases.filter((probe) => !probe.witness);
    const measured = live.length ? await replay(ctx, { cases: live }) : { rows: [] };
    if (measured.unavailable) return result('NOT_RUN', measured.unavailable, { identity });
    const rows = [...measured.rows, ...cases.filter((probe) => probe.witness).map((probe) => {
      const { seed, phase } = probe.witness;
      const row = structure.witnesses.find((entry) => entry.id === probe.ruleId && entry.seed === seed && entry.phase === phase);
      const pass = Boolean(row?.passed && row.branches.correct.effect === probe.observe.expected &&
        row.branches.counterfactual.effect === probe.observe.counterfactual);
      return { id: probe.id, ruleId: probe.ruleId, seed, phase, boundary: probe.boundary, pass, witness: row,
        ...(!pass && { problem: 'current campaign witness does not match the independently expected branch readings' }) };
    })];
    if (!isDeepStrictEqual(identity, await evidenceIdentity(pkg))) return result('NOT_RUN', 'Rule evidence inputs changed during replay');
    const failure = rows.find((row) => !row.pass);
    return failure ? result('FAIL', `${failure.ruleId}/${failure.id}: ${failure.problem}`, { identity, rows })
      : result('PASS', `${rows.length} public rule cases reproduced the declared readings and local results`, { identity, rows });
  } catch (error) { return result('FAIL', reason(error)); }
}

function assessmentInputs(pkg, verified) {
  const plan = pkg.knowledge.learningAssessment;
  const date = (value) => {
    if (!text(value) || !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return false;
    const time = new Date(value);
    return Number.isFinite(+time) && time.toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z');
  };
  insist(record(plan) && date(plan.preparedAt) && seed(plan.seed) && field(plan.scorePath) &&
    (plan.scorePath[0] !== '$status' || plan.scorePath.length === 1) && Array.isArray(plan.mistakeRules) &&
    plan.mistakeRules.length && new Set(plan.mistakeRules).size === plan.mistakeRules.length &&
    plan.mistakeRules.every((id) => pkg.knowledge.rules.some((rule) => rule.id === id && rule.role === 'deciding')),
  'learningAssessment needs a preparation time, common practice seed, score field and deciding mistake rules');
  const getCase = (id) => pkg.knowledge.ruleCases.find((probe) =>
    probe.id === id && probe.flip && verified.details.rows.some((row) => row.id === id && row.pass));
  const transfer = getCase(plan.transfer?.caseId);
  insist(transfer && text(plan.transfer.question) && transfer.seed !== plan.seed && field(plan.transfer.conditionPath) &&
    plan.mistakeRules.includes(transfer.ruleId) && text(plan.transfer.questionId),
  'learningAssessment needs a predeclared transfer question mapped to a verified deciding case on a held-out seed');
  insist(seed(plan.randomizationSeed) && Array.isArray(plan.ablation) && plan.ablation.length >= 2,
    'learningAssessment needs a randomization seed and matched intervention cases on at least two seeds');
  const seeds = new Set();
  const ablation = plan.ablation.map(({ caseId, comparison, alternatives }) => {
    const probe = getCase(caseId);
    insist(probe && probe.seed !== transfer.seed && !seeds.has(probe.seed) && moves(comparison) &&
      comparison.length === probe.actions.length && comparison[0] !== probe.actions[0] &&
      Array.isArray(alternatives) && alternatives.length >= 2 && alternatives.every(scalar) &&
      new Set(alternatives).size === alternatives.length && alternatives.includes(probe.flip.value),
    'ablation needs distinct seeds, a matched comparison replay and distinct target-rule values including the verified flip');
    seeds.add(probe.seed);
    const roll = createHash('sha256').update(JSON.stringify([plan.randomizationSeed, probe.seed, probe.id])).digest().readUInt32BE();
    return { probe, comparison, value: alternatives[roll % alternatives.length] };
  });
  return { plan, transfer, ablation, date };
}

export async function reviewedLearning(ctx, verified) {
  const { pkg } = ctx;
  if (pkg.requirements?.learningClaim === undefined) return undefined;
  let review;
  try { review = await packageJSON(pkg.evidenceRoot ?? pkg.root, reportPath); }
  catch (error) {
    return error.code === 'ENOENT'
      ? result('NOT_RUN', `Missing ${reportPath}: record the first five attempts, rule ablation and first held-out transfer answer`)
      : result('FAIL', `Cannot read structured learning evidence in ${reportPath}`);
  }
  try {
    insist(review?.version === 2 && ['human', 'synthetic'].includes(review.origin),
      `${reportPath} needs a version 2 learning record with an explicit origin`);
    const identity = await evidenceIdentity(pkg);
    insist(review.buildDigest === identity.buildDigest && review.inputDigest === identity.inputDigest,
      'Stale learning evidence: playable build, rule sources or case inputs changed');
    const missing = ['player', 'domainReviewer', 'runs', 'transfer'].filter((key) => review[key] === undefined);
    if (pkg.knowledge.learningAssessment === undefined) missing.push('predeclared learningAssessment');
    if (missing.length) return result('NOT_RUN', `Missing learning evidence: ${missing.join(', ')}`, { identity });
    insist(verified?.status === 'PASS' && isDeepStrictEqual(identity, verified.details.identity),
      'Learning evidence needs verified rule cases for the current inputs');
    const { plan, transfer, ablation, date } = assessmentInputs(pkg, verified);
    const anonymous = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value);
    insist(anonymous(review.player) && text(review.domainReviewer) && review.domainReviewer !== review.player && Array.isArray(review.runs),
      'Learning evidence needs one anonymous player, an independent domain reviewer and ordered attempt traces');
    insist(review.runs.length <= 5, 'Supply exactly the first five practice attempts');
    let previous = Date.parse(plan.preparedAt);
    for (const [index, run] of review.runs.entries()) {
      insist(run?.attempt === index + 1 && run.player === review.player && run.seed === plan.seed &&
        date(run.at) && Date.parse(run.at) > previous && moves(run.actions) &&
        run.actions.length && run.actions.length <= pkg.playtest.maxSteps,
      `Practice attempt ${index + 1} needs the same player and seed, ordered time and public actions within the budget`);
      previous = Date.parse(run.at);
    }
    if (review.runs.length < 5) return result('NOT_RUN', `Missing practice attempts ${review.runs.length + 1}–5`, { identity });
    const answer = review.transfer;
    insist(record(answer), 'Transfer evidence needs the actual first answer');
    if (!Object.hasOwn(answer, 'answer')) return result('NOT_RUN', 'Missing first held-out transfer answer', { identity });
    insist(answer.attempt === 1 && answer.player === review.player && answer.questionId === plan.transfer.questionId &&
      date(answer.at) && Date.parse(answer.at) > previous && scalar(answer.answer),
    'Transfer must be the predeclared question and the same player’s first answer after practice');
    insist(answer.answer === transfer.observe.expected, 'First held-out transfer answer was incorrect');
    const measured = await replay(ctx, { cases: [], runs: review.runs, ablation, assessment: plan, transfer });
    if (measured.unavailable) return result('NOT_RUN', measured.unavailable, { identity });
    const failure = measured.measuredRuns.find((row) => !row.pass) ?? measured.randomized.find((row) => !row.pass);
    insist(!failure, failure?.problem);
    const [first, , , , fifth] = measured.measuredRuns;
    const gap = (key) => measured.randomized.reduce((sum, row) =>
      sum + Number(row[key][0].accepted) - Number(row[key][1].accepted), 0) / measured.randomized.length;
    const normalGap = gap('normal'), randomizedGap = gap('randomized');
    const details = { identity, origin: review.origin, attempts: measured.measuredRuns,
      ablation: { normalGap, randomizedGap, pairs: measured.randomized },
      transfer: { questionId: answer.questionId, ruleId: transfer.ruleId, seed: transfer.seed,
        condition: measured.transferCondition, correct: true } };
    if (!isDeepStrictEqual(identity, await evidenceIdentity(pkg))) return result('NOT_RUN', 'Learning inputs changed during replay');
    if (fifth.score <= first.score || fifth.mistakes >= first.mistakes || normalGap <= 0 || randomizedGap > 0) {
      return result('FAIL', 'Replays must show higher score and fewer mistakes by attempt five, with the matched advantage disappearing under randomization', details);
    }
    return review.origin === 'synthetic'
      ? result('NOT_RUN', 'Synthetic replays validated. Current human learning evidence is missing.', details)
      : result('PASS', 'Recorded attempts, matched ablations and first held-out answer meet the learning criteria', details);
  } catch (error) { return result('FAIL', reason(error)); }
}
