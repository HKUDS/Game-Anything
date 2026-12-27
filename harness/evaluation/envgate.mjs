// A game passes the `env` gate only when its rules run headless with the
// same hashes as the browser, it declares what agent capability it trains, it generates tasks across
// difficulties with disjoint train / held-out seeds, later observations improve decisions, every
// task ends in a verifier result, and observations do not leak hidden state (counterfactual check).
import { heldoutParity } from './legacy-parity.mjs';
import { isDeepStrictEqual } from 'node:util';
import { candidates, randomMove, selectCandidate, valueKey } from '../agent-api/baselines/policy.mjs';
import { sampleTasks, winInterval } from '../cli/lib/arena.mjs';
import { sha256 } from '../cli/lib/encoding.mjs';
import { loadEnv, seededRandom } from '../cli/lib/env.mjs';
import { openGame } from '../core/runtime.mjs';
import { parityDifference, saveReplay } from '../cli/lib/replay.mjs';
import { resolvePolicyTrust, withVerifiedPolicies } from '../cli/lib/policy-trust.mjs';

const MIN_DIFFICULTIES = 3;
const WINDOW_BAND = [0.2, 0.8];
const WINDOW_SEEDS = 16;
const TRAIN_SEEDS = 48;
const WINDOW_POLICIES = ['random', 'greedy', 'informed'];
const FAMILY_FORMAT = 'ga.env.task-families.v1';
const FAMILY_SAMPLE_SEED = 349129;
const MIN_DISTINCT_HELDOUT_TASKS = 8;
const OPENING_REPLAY_MARGIN = 0.125;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const distinctStrings = (values) => Array.isArray(values) && values.length > 0
  && values.every((value) => typeof value === 'string' && value.trim()) && new Set(values).size === values.length;
const statePath = (path) => Array.isArray(path) && path.length > 0
  && path.every((key) => typeof key === 'string' && key.trim());

function declarationProblems(decl) {
  const p = [];
  if (!decl) return ['ga.json has no "env" block (observation and action spaces, capabilities, tasks): see integrations/skills/ga-environment'];
  if (![1, 2].includes(decl.version)) p.push('env.version must be 1 or 2');
  if (!decl.observationSpace) p.push('env.observationSpace is missing');
  if (!decl.actionSpace || typeof decl.actionSpace !== 'object') p.push('env.actionSpace is missing');
  const caps = decl.capabilities || [];
  if (!caps.length) p.push('env.capabilities is empty: name the agent capability this environment trains');
  for (const c of caps) {
    if (!c.id || !c.description) p.push('each capability needs an id and a description');
    if (c.eval?.split !== 'heldout') p.push(`capability ${c.id || '?'}: its eval must run on the heldout split`);
  }
  const t = decl.tasks;
  if (!t) p.push('env.tasks is missing: a seeded task generator with difficulties and train/heldout splits');
  else {
    if (!t.splits?.train || !t.splits?.heldout) p.push('env.tasks.splits needs train and heldout');
    if (!Array.isArray(t.difficulties) || t.difficulties.some((difficulty) => !Number.isSafeInteger(difficulty)) ||
      new Set(t.difficulties).size < MIN_DIFFICULTIES || new Set(t.difficulties).size !== t.difficulties.length) p.push(`env.tasks.difficulties needs at least ${MIN_DIFFICULTIES} levels (the difficulty window)`);
  }
  if (decl.benchmark !== undefined) p.push(...benchmarkProblems(decl));
  return p;
}

function benchmarkProblems({ benchmark, tasks, actionSpace, seats }) {
  if (!record(benchmark)) return ['env.benchmark must be an object'];
  const p = [];
  const { familyFolds, hiddenState, parityRoutes } = benchmark;
  if (familyFolds !== undefined) {
    const groups = [familyFolds?.train, familyFolds?.heldout];
    if (!groups.every(distinctStrings) || new Set(groups.flat()).size !== groups.flat().length ||
      groups.flat().some((name) => ['train', 'heldout'].includes(name) || !Object.hasOwn(tasks?.splits ?? {}, name))) {
      p.push('env.benchmark.familyFolds needs distinct named train and heldout families from env.tasks.splits (separate from train/heldout seeds)');
    }
    const mechanics = familyFolds?.mechanics;
    if (!Array.isArray(mechanics) || !mechanics.length || mechanics.some((path) =>
      !statePath(path) || path[0] === 'log' || path.some((key) => taskMetadata.has(key))) ||
      new Set(mechanics.map((path) => JSON.stringify(path))).size !== mechanics.length) {
      p.push('env.benchmark.familyFolds.mechanics needs unique paths to stable, rule-relevant setup values');
    }
  }
  if (familyFolds !== undefined || hiddenState !== undefined) {
    if (!Array.isArray(hiddenState) || hiddenState.some((probe) => !distinctStrings(probe?.traceActions)
      || probe.traceActions.some((id) => !Object.hasOwn(actionSpace ?? {}, id))
      || !statePath(probe.path)
      || ['seed', '_rng', 'turn', 'log'].includes(probe.path[0])
      || (probe.privateTo !== undefined && (!distinctStrings(probe.privateTo)
        || probe.privateTo.some((seat) => !(seats?.ids ?? ['player']).includes(seat)))))
      || new Set(hiddenState.map(({ path }) => JSON.stringify(path))).size !== hiddenState.length) {
      p.push('env.benchmark.hiddenState needs unique state paths and legal non-revealing traceActions, or [] for a fully observed task');
    }
  }
  if (parityRoutes !== undefined && (!record(parityRoutes) || ['won', 'lost'].some((kind) => {
    const route = parityRoutes[kind];
    return !record(route?.task) || !Object.hasOwn(tasks?.splits ?? {}, route.task.split) ||
      !Number.isSafeInteger(route.task.seed) || !tasks?.difficulties?.includes(route.task.difficulty) ||
      !Array.isArray(route.actions) || !route.actions.length || !route.actions.every(record) ||
      (route.seat !== undefined && !(seats?.ids ?? ['player']).includes(route.seat));
  }))) p.push('env.benchmark.parityRoutes needs won and lost routes with structured split tasks and step envelopes');
  return p;
}

// Labels echoed from the task descriptor do not count as scenario inputs.
const descriptor = new Set(['seed', 'split', 'difficulty', 'scenario']);
function effectiveState(value) {
  if (Array.isArray(value)) return value.map(effectiveState);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !descriptor.has(key))
    .map(([key, child]) => [key, effectiveState(child)]));
}

// A scenario's initialized reducer inputs survive descriptor and presentation labels.
const taskMetadata = new Set([...descriptor, '_rng', 'family', 'familyId', 'familyLabel', 'taskId', 'taskLabel',
  'scenarioId', 'splitId', 'difficultyId', 'label', 'title', 'name', 'description']);
function canonical(value, omit) {
  if (Array.isArray(value)) return value.map((child) => canonical(child, omit));
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().filter((key) => !omit.has(key))
    .map((key) => [key, canonical(value[key], omit)]));
}

export function canonicalTaskFingerprint(snapshot) {
  const { log, ...state } = snapshot.state;
  return 'sha256:' + sha256(JSON.stringify(canonical(state, taskMetadata)));
}

// The same seed and focal seat face the same legal-random opponents across the ladder.
async function playTask(env, task, maxSteps, {
  policy, declaredPolicy, seed = task.seed, collectInputs = false, position = 0,
  captureOpening = false, openingTable, onSnapshot,
} = {}) {
  let view = env.reset(task);
  const inputs = collectInputs
    ? effectiveState({ state: env.snapshot().state, active: view.active, legal: view.legal }) : undefined;
  const seats = env.seats();
  const seat = seats[position % seats.length];
  const opening = (captureOpening || openingTable) && JSON.stringify(canonical({
    seat, active: view.active, observation: env.observe(seat), legal: env.legal(seat),
  }, descriptor));
  const script = openingTable?.get(opening)?.actions;
  const actions = [];
  let fallbackSteps = 0, steps = 0;
  const random = seededRandom(seed);
  const opponent = seededRandom(seed ^ 0xef2c170b);
  if (declaredPolicy) await declaredPolicy.reset?.(seed);
  let result = view.status === 'playing' ? null : env.verify(seat);
  for (let i = 0; i < maxSteps && view.status === 'playing'; i++) {
    if (!view.active.length) break;
    if (onSnapshot && i > 0 && (i & (i - 1)) === 0) onSnapshot(i, env.snapshot());
    const moves = {};
    for (const id of view.active) {
      const legal = id === view.seat ? view.legal : env.legal(id);
      if (id === seat && openingTable) {
        const move = script?.[i];
        if (move && legal.some(({ id }) => id === (move.id ?? move))) moves[id] = move;
        else {
          fallbackSteps++;
          moves[id] = candidates([legal.find((action) => action.idle) ?? legal[0]])[0].move;
        }
      } else if (id === seat && declaredPolicy) {
        const observation = id === view.seat ? view.observation : env.observe(id);
        moves[id] = await declaredPolicy.act({ observation, legal });
      } else {
        moves[id] = id === seat && policy
          ? policy.act(legal, random, id === view.seat ? view.observation : env.observe(id))
          : randomMove(legal, id === seat ? random : opponent);
      }
    }
    if (captureOpening) actions[i] = moves[seat];
    view = env.mode === 'simultaneous' ? env.step({ moves })
      : env.step({ seat: view.seat, action: moves[view.seat] });
    if (Object.hasOwn(moves, seat)) policy?.record?.(view.rewards[seat]);
    result = view.outcomes[seat];
    steps++;
  }
  return { result, inputs, seat, opening, actions, lookupHit: Boolean(script), fallbackSteps, steps };
}

// Freeze two small action-value tables from train-only play. Both key on what the player can see (the
// declared enum, boolean and small-integer observation fields) plus the legal moves, so a policy can
// answer the state in front of it. Training runs a few rounds of Monte-Carlo control: the first round
// plays at random, later rounds follow the informed table with shrinking exploration.
const ROUNDS = 5;
export function observationFeatures(observationSpace) {
  return Object.entries(observationSpace?.properties ?? {}).filter(([, s]) => s && (Array.isArray(s.enum) || s.type === 'boolean'
    || (s.type === 'integer' && Number.isFinite(s.minimum) && Number.isFinite(s.maximum) && s.maximum - s.minimum <= 12)))
    .map(([field]) => field);
}
export async function trainWindowPolicies(env, tasks, maxSteps) {
  const values = new Map();
  const features = observationFeatures(env.manifest.env?.observationSpace);
  const stateOf = (legal, observation) => JSON.stringify(features.map((f) => observation?.[f] ?? null))
    + JSON.stringify(legal.map(({ id }) => id).sort());
  const choose = (name, choices, state, random) =>
    selectCandidate(choices, (choice) => values.get(state + valueKey(choice))?.[name] ?? 0, random);
  for (let round = 0; round < ROUNDS; round++) {
    const explore = round === 0 ? 1 : Math.max(0.1, 0.5 - 0.1 * round);
    for (const [index, task] of tasks.entries()) {
      const history = [];
      let key;
      const { result } = await playTask(env, task, maxSteps, { position: index, seed: 0x17f3b0 + (round * tasks.length + index) * 47, policy: {
        act(legal, random, observation) {
          const choices = candidates(legal);
          const state = stateOf(legal, observation);
          const choice = random() < explore ? choices[Math.floor(random() * choices.length)] : choose('informed', choices, state, random);
          key = state + valueKey(choice);
          return choice.move;
        },
        record(reward) { history.push({ key, reward }); },
      } });
      if (!result) throw new Error(`training seed ${task.seed} exceeded ${maxSteps} steps or lacked a verifier result`);
      let outcome = result.success ? 1 : result.outcome === 'draw' ? 0 : -1;
      for (const { key, reward } of history.reverse()) {
        const sample = values.get(key) ?? { count: 0, greedy: 0, informed: 0 };
        sample.count++;
        sample.greedy += (reward - sample.greedy) / sample.count;
        sample.informed += (outcome - sample.informed) / sample.count;
        values.set(key, sample);
        outcome *= 0.95;
      }
    }
  }
  return Object.fromEntries(WINDOW_POLICIES.slice(1).map((name) => [name, {
    act(legal, random, observation) {
      return choose(name, candidates(legal), stateOf(legal, observation), random).move;
    },
  }]));
}

// Exact two-sided paired sign test on the seeds whose outcomes disagree.
function pairedDecline(easierOnly, harderOnly) {
  const n = easierOnly + harderOnly;
  let mass = 2 ** -n;
  let tail = mass;
  for (let k = 1; k <= harderOnly; k++) {
    mass *= (n - k + 1) / k;
    tail += mass;
  }
  return 2 * tail;
}

// Every tier reuses the same held-out seed permutation and policy RNG seeds.
// Compare total wins within each seed, so each contributes at most one sign.
export function baselineCompetence(informed, random) {
  const margins = informed[0].map((_, i) => informed.reduce((sum, wins, tier) =>
    sum + Number(wins[i]) - Number(random[tier][i]), 0));
  const informedOnly = margins.filter((margin) => margin > 0).length;
  const randomOnly = margins.filter((margin) => margin < 0).length;
  const pValue = informedOnly > randomOnly ? pairedDecline(informedOnly, randomOnly) : 1;
  return { informedOnly, randomOnly, pValue };
}

function assessWindow(curves, outcomes, problems) {
  const witnesses = [];
  for (const [name, curve] of Object.entries(curves)) {
    // Check every ordered pair for inversions so a staircase of overlapping
    // adjacent intervals cannot hide a clear reversal.
    let lowestUpper = curve[0];
    for (const harder of curve.slice(1)) {
      if (lowestUpper.interval[1] < harder.interval[0]) {
        problems.push(`window: ${name} wins more at difficulty ${harder.difficulty} than ${lowestUpper.difficulty} (disjoint 95% intervals)`);
        break;
      }
      if (harder.interval[1] < lowestUpper.interval[1]) lowestUpper = harder;
    }
    if (name !== 'random' && name !== 'greedy') continue;
    const easy = outcomes[name][0], hard = outcomes[name].at(-1);
    const easierOnly = easy.filter((win, i) => win && !hard[i]).length;
    const harderOnly = hard.filter((win, i) => win && !easy[i]).length;
    if (easierOnly <= harderOnly) continue;
    const pValue = pairedDecline(easierOnly, harderOnly);
    // The two candidate witness policies share a 5% false-positive budget.
    if (pValue >= 0.05 / 2) continue;
    const decline = { easier: curve[0].difficulty, harder: curve.at(-1).difficulty, easierOnly, harderOnly, pValue };
    for (const { difficulty, rate } of curve) {
      if (rate >= WINDOW_BAND[0] && rate <= WINDOW_BAND[1]) witnesses.push({ policy: name, difficulty, rate, decline });
    }
  }
  if (!witnesses.length) problems.push('window: no random or greedy curve has both a 20–80% win tier and a measurable decline');
  return witnesses;
}

async function checkWindow(env, difficulties, maxSteps, scenario, problems, { pkg, trust, ran, onTrained, routes, main = true }) {
  const start = performance.now();
  const { splits } = env.manifest.env.tasks;
  const count = (split, cap) => Math.min(cap, splits[split].to - splits[split].from + 1);
  const n = count('heldout', WINDOW_SEEDS);
  const train = count('train', TRAIN_SEEDS);
  const file = env.manifest.baselines?.informed;
  const useDeclared = trust.allowed.has('informed');
  const names = useDeclared ? [...WINDOW_POLICIES, 'trainedInformed'] : WINDOW_POLICIES;
  const curves = Object.fromEntries(names.map((name) => [name, []]));
  const outcomes = Object.fromEntries(names.map((name) => [name, []]));
  const seats = new Set();
  const initialProblemCount = problems.length;
  let witnesses = [];
  let competence = null;
  async function measure([declaredPolicy]) {
    const trainingTasks = sampleTasks(env, { split: 'train', n: train, scenario, difficulty: difficulties[0] });
    // Compare frozen policies, not separately fitted policies with different skills.
    // Spread the bounded training budget across the ladder on distinct train seeds.
    for (const [index, task] of trainingTasks.entries()) {
      task.difficulty = difficulties[Math.floor(index * difficulties.length / trainingTasks.length)];
    }
    const policies = await trainWindowPolicies(env, trainingTasks, maxSteps);
    onTrained(policies.informed);
    for (const difficulty of difficulties) {
      const tasks = sampleTasks(env, { split: 'heldout', n, difficulty, scenario });
      for (const [name, curve] of Object.entries(curves)) {
        const results = [], bySeat = {};
        for (const [index, task] of tasks.entries()) {
          const { result, seat, actions } = await playTask(env, task, maxSteps, {
            captureOpening: Boolean(routes),
            policy: policies[name === 'trainedInformed' ? 'informed' : name],
            declaredPolicy: name === 'informed' ? declaredPolicy : undefined,
            position: index, seed: 0x73291a00 + index * 47,
          });
          if (!result) throw new Error(`${name} seed ${task.seed} difficulty ${difficulty} exceeded ${maxSteps} steps or lacked a verifier result`);
          if (routes && env.seats().length === 1) {
            const key = JSON.stringify([scenario, difficulty, result.success]);
            if (!routes.has(key)) routes.set(key, { descriptor: task, actions });
          }
          seats.add(seat);
          results.push(result.success);
          bySeat[seat] ??= { n: 0, wins: 0 };
          bySeat[seat].n++;
          bySeat[seat].wins += Number(result.success);
        }
        outcomes[name].push(results);
        const wins = results.filter(Boolean).length;
        curve.push({ difficulty, n, wins, rate: wins / n, interval: winInterval(wins, n), bySeat });
      }
    }
    witnesses = assessWindow(curves, outcomes, problems);
    // The declared informed policy is the game's competent player: other checks lean on it, so it must
    // beat legal-random play on the same seeds across the ladder (paired sign test, p < 0.05). Only on the
    // main (first) scenario: later scenarios may be ablations, such as shuffled rules, where it should not.
    if (useDeclared && main) {
      competence = baselineCompetence(outcomes.informed, outcomes.random);
      const { informedOnly, randomOnly, pValue } = competence;
      if (pValue >= 0.05) problems.push(`baseline: the declared informed policy does not beat random play on the same seeds (${informedOnly} seeds favor it, ${randomOnly} favor random, p=${pValue.toFixed(3)}); fix the policy or the rules before trusting checks that use it`);
    }
  }
  try {
    await withVerifiedPolicies(pkg, env, useDeclared ? ['informed'] : [], { allowed: trust.allowed, ran }, measure);
  } catch (error) {
    problems.push(`window: ${String(error.message || error).split('\n')[0]}`);
  }
  return { pass: problems.length === initialProblemCount, scenario: scenario ?? null, split: 'heldout', seats: [...seats], curves, witnesses, competence,
    policySources: { random: 'legal-random', greedy: 'train-only immediate rewards',
      informed: useDeclared ? file : 'train-only verifier outcomes',
      ...(useDeclared && { trainedInformed: 'train-only verifier outcomes' }) },
    declaredInformed: file ? {
      file, measurement: useDeclared ? 'curves.informed' : trust.guidance,
    } : null,
    band: WINDOW_BAND, trainEpisodes: train, heldoutEpisodesPerPolicyPerTier: n, maxSteps,
    elapsedMs: Math.round(performance.now() - start) };
}

function supportOf(episodes) {
  const fingerprints = new Set(episodes.map(({ fingerprint }) => fingerprint));
  const signatures = [...new Set(episodes.map(({ signature }) => signature).filter(Boolean))].sort();
  return { episodes: episodes.length, distinctTasks: fingerprints.size, fingerprints: [...fingerprints].sort(),
    ...(signatures.length && { signatures }) };
}

function overlapOf(left, right) {
  const seen = new Set(left.fingerprints);
  const fingerprints = right.fingerprints.filter((value) => seen.has(value));
  return { distinctTasks: fingerprints.length, fingerprints };
}

const atPath = (state, path) => path.reduce((value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined, state);

function privateView(env, privateTo) {
  const seats = env.seats();
  return { seats, active: env.active(), players: Object.fromEntries((privateTo ?? seats).filter((seat) => seats.includes(seat))
    .map((seat) => [seat, { observation: env.observe(seat), text: env.observe(seat, 'text'), mask: env.legal(seat) }])) };
}

function nonRevealingMoves(env, active, actionId) {
  const legal = active.map((seat) => env.legal(seat));
  const target = legal.findIndex((actions) => actions.some(({ id }) => id === actionId));
  if (target === -1) return null;
  const moves = Object.fromEntries(active.map((seat, i) => [
    seat, candidates(i === target ? legal[i].filter(({ id }) => id === actionId) : legal[i])[0].move,
  ]));
  return env.mode === 'simultaneous' ? { moves } : { seat: active[0], action: moves[active[0]] };
}

function probePrivacy(env, groups, definitions, problems) {
  return definitions.map(({ path, privateTo, traceActions }) => {
    const evidence = { path, sampled: 0, variations: 0, traceComparisons: 0, checkedTraceActions: [],
      missing: 0, leaks: [] };
    const checked = new Set();
    for (const samples of groups.values()) {
      for (const { snapshot, step, task } of samples) {
        evidence.sampled++;
        const value = atPath(snapshot.state, path);
        if (value === undefined) { evidence.missing++; continue; }
        const donor = samples.find((other) => {
          const candidate = atPath(other.snapshot.state, path);
          return other.task.seed !== task.seed && candidate !== undefined && !isDeepStrictEqual(value, candidate);
        });
        if (!donor) continue;
        const variant = structuredClone(snapshot);
        Object.defineProperty(atPath(variant.state, path.slice(0, -1)), path.at(-1), {
          value: structuredClone(atPath(donor.snapshot.state, path)), enumerable: true, writable: true, configurable: true,
        });
        const restore = (state) => { env.restore(state); return privateView(env, privateTo); };
        const report = (channel) => evidence.leaks.push({ task, donor: donor.task, step, channel });
        try {
          const before = restore(snapshot);
          if (!Object.keys(before.players).length) continue;
          const changed = restore(variant);
          evidence.variations++;
          if (!isDeepStrictEqual(before.seats, changed.seats)) report('seats');
          if (!isDeepStrictEqual(before.active, changed.active)) report('active');
          for (const [seat, fields] of Object.entries(before.players)) {
            for (const [key, value] of Object.entries(fields)) {
              if (!isDeepStrictEqual(value, changed.players[seat]?.[key])) report(`${seat}.${key}`);
            }
          }
          if (!isDeepStrictEqual(before, changed)) continue;
          for (const id of traceActions) {
            env.restore(snapshot);
            const envelope = nonRevealingMoves(env, before.active, id);
            if (!envelope) continue;
            const take = () => {
              const { rewards, outcomes, tags, status, terminated, truncated } = env.step(envelope);
              return { public: privateView(env, privateTo), rewards, outcomes, tags, status, terminated, truncated };
            };
            const expected = take();
            env.restore(variant);
            const actual = take();
            evidence.traceComparisons++;
            checked.add(id);
            for (const key of Object.keys(expected)) {
              if (!isDeepStrictEqual(expected[key], actual[key])) report(`trace.${id}.${key}`);
            }
          }
        } finally { env.restore(snapshot); }
      }
    }
    evidence.checkedTraceActions = [...checked].sort();
    const pathName = path.join('.');
    if (evidence.leaks.length) problems.push(`privacy: ${pathName} changes public data at a later snapshot (${evidence.leaks[0].channel})`);
    if (!evidence.variations || checked.size !== traceActions.length) {
      problems.push(`privacy: ${pathName} lacks a later real-value substitution or a non-revealing trace witness for every declared action`);
    }
    return evidence;
  });
}

function policyScore(runs) {
  const wins = runs.filter(({ result }) => result?.success).length;
  const completed = runs.filter(({ result }) => result).length;
  return { episodes: runs.length, completed, wins, winRate: wins / runs.length,
    meanScore: completed === runs.length ? runs.reduce((sum, { result }) => sum + result.score, 0) / completed : null };
}

async function checkTaskFamilies(env, difficulties, scenarios, maxSteps, problems, { pkg, trust, ran, trained, replayTiers }) {
  const { tasks: { splits }, benchmark } = env.manifest.env;
  const folds = benchmark?.familyFolds;
  const named = folds ? [...folds.train, ...folds.heldout] : [];
  const names = ['train', 'heldout', ...named];
  const cap = 48;
  const all = Object.fromEntries(names.map((name) => [name, []]));
  const evidence = { format: FAMILY_FORMAT, familyFolds: folds ?? null, sampleSeed: FAMILY_SAMPLE_SEED,
    maxEpisodesPerSplitPerCell: cap, cells: [], support: {}, familyComparisons: [] };
  const probes = new Map();
  const useDeclared = trust.allowed.has('informed');
  // Separate processes keep an evaluating package policy from updating the policy used to fit later cells.
  await withVerifiedPolicies(pkg, env, useDeclared ? ['informed', 'informed'] : [],
    { allowed: trust.allowed, ran }, async ([fitPolicy, evalPolicy]) => {
    for (const scenario of scenarios) for (const difficulty of difficulties) {
      const sampled = Object.fromEntries(names.map((split) => [split, sampleTasks(env, {
        split, difficulty, scenario, sampleSeed: FAMILY_SAMPLE_SEED, n: Math.min(cap, splits[split].to - splits[split].from + 1),
      }).map((task) => {
        env.reset(task);
        const snapshot = env.snapshot();
        const episode = { task, fingerprint: canonicalTaskFingerprint(snapshot) };
        if (folds) {
          const mechanics = folds.mechanics.map((path) => atPath(snapshot.state, path));
          if (mechanics.includes(undefined)) throw new Error(`family mechanics absent at seed ${task.seed} in ${split}`);
          episode.signature = 'sha256:' + sha256(JSON.stringify(canonical(mechanics, taskMetadata)));
        }
        all[split].push(episode);
        return episode;
      })]));
      const support = Object.fromEntries(names.map((name) => [name, supportOf(sampled[name])]));
      for (const name of named) {
        if (support[name].signatures.length !== 1) {
          problems.push(`task families: "${name}" has no stable mechanics signature in scenario ${scenario ?? 'default'} at difficulty ${difficulty}`);
        }
      }
      const cell = { scenario: scenario ?? null, difficulty, seeds: Object.fromEntries(names.map((name) =>
        [name, sampled[name].map(({ task }) => task.seed)])), support,
      sameDistributionOverlap: overlapOf(support.train, support.heldout) };
      evidence.cells.push(cell);
      if (!folds && !benchmark?.hiddenState?.length && !replayTiers.has(difficulty)) continue;
      const policy = trained.get(scenario);
      if (!evalPolicy && !policy) {
        if (folds || benchmark?.hiddenState?.length) problems.push('task families: opening replay needs a measured reference policy');
        continue;
      }
      const openingTable = new Map();
      const reference = ({ task }, index, captureOpening = false) => playTask(env, task, maxSteps, {
        declaredPolicy: captureOpening ? fitPolicy : evalPolicy,
        policy, captureOpening, position: index, seed: 0x73291a00 + index * 47,
        onSnapshot: benchmark?.hiddenState?.length && index < 4 ? (step, snapshot) => {
          const key = JSON.stringify([scenario, difficulty, step]);
          if (!probes.has(key)) probes.set(key, []);
          probes.get(key).push({ task, step, snapshot });
        } : undefined,
      });
      for (const split of ['train', ...(folds?.train ?? [])]) {
        for (const [index, episode] of sampled[split].entries()) {
          const run = await reference(episode, index, true);
          if (!run.result) continue;
          const previous = openingTable.get(run.opening)?.result;
          if (!previous || Number(run.result.success) > Number(previous.success) ||
            (run.result.success === previous.success && run.result.score > previous.score)) openingTable.set(run.opening, run);
        }
      }
      cell.openingReplay = { reference: evalPolicy ? env.manifest.baselines.informed : 'train-only verifier policy',
        trainingSplits: ['train', ...(folds?.train ?? [])], openings: openingTable.size, evaluation: {} };
      if (folds && !openingTable.size) problems.push(`task families: no completed train route at difficulty ${difficulty}`);
      for (const split of ['heldout', ...(folds?.heldout ?? [])]) {
        const baseline = [], replays = [];
        for (const [index, episode] of sampled[split].entries()) {
          baseline.push(await reference(episode, index));
          replays.push(await playTask(env, episode.task, maxSteps, {
            openingTable, position: index, seed: 0x73291a00 + index * 47,
          }));
        }
        const ref = policyScore(baseline), replay = policyScore(replays);
        if (folds && ref.completed !== ref.episodes) problems.push(`task families: reference route did not complete on ${split} at difficulty ${difficulty}`);
        cell.openingReplay.evaluation[split] = { reference: ref, replay, memorizerGap: ref.winRate - replay.winRate,
          scoreGap: ref.meanScore === null || replay.meanScore === null ? null : ref.meanScore - replay.meanScore,
          lookupHits: replays.filter(({ lookupHit }) => lookupHit).length,
          fullyScripted: replays.filter(({ lookupHit, fallbackSteps, result }) => lookupHit && !fallbackSteps && result).length,
          fallbackSteps: replays.reduce((sum, run) => sum + run.fallbackSteps, 0) };
      }
    }
  });
  evidence.support = Object.fromEntries(names.map((name) => [name, supportOf(all[name])]));
  evidence.sameDistributionOverlap = overlapOf(evidence.support.train, evidence.support.heldout);
  for (const [index, right] of named.entries()) {
    const compare = [...named.slice(0, index), ...(folds.heldout.includes(right) ? ['train', 'heldout'] : [])];
    for (const left of compare) {
      const overlap = overlapOf(evidence.support[left], evidence.support[right]);
      const signatures = evidence.support[right].signatures.filter((signature) => evidence.support[left].signatures.includes(signature));
      evidence.familyComparisons.push({ left, right, overlap, sharedMechanicsSignatures: signatures });
      if (overlap.distinctTasks) problems.push(`task families: "${right}" shares ${overlap.distinctTasks} canonical tasks with "${left}"`);
      else if (signatures.length) problems.push(`task families: "${right}" shares a mechanics signature with "${left}"`);
    }
  }
  if (benchmark?.hiddenState) evidence.privacy = probePrivacy(env, probes, benchmark.hiddenState, problems);
  return evidence;
}

function trainingQualityProblems(evidence, replayTiers) {
  const replayProblems = [], supportProblems = [], overlapProblems = [];
  const taskCount = (n) => `${n} distinct ${n === 1 ? 'task' : 'tasks'}`;
  for (const cell of evidence.cells) {
    const { difficulty, scenario, support: { train, heldout }, sameDistributionOverlap, openingReplay } = cell;
    const where = `${scenario === null ? '' : `scenario ${scenario}, `}difficulty ${difficulty}`;
    if (heldout.distinctTasks < MIN_DISTINCT_HELDOUT_TASKS) {
      supportProblems.push(`${where}: ${taskCount(heldout.distinctTasks)} from ${heldout.episodes} held-out seeds ` +
        `(need at least ${MIN_DISTINCT_HELDOUT_TASKS}). Widen the generator so more seeds change the task rules or setup.`);
    }
    if (sameDistributionOverlap.distinctTasks === heldout.distinctTasks) {
      overlapProblems.push(`${where}: training included every distinct held-out task ` +
        `(${sameDistributionOverlap.distinctTasks}/${heldout.distinctTasks}, ${taskCount(train.distinctTasks)} in training). ` +
        'Widen the generator so held-out seeds produce tasks absent from training.');
    }
    if (!replayTiers.has(difficulty)) continue;
    const measured = openingReplay?.evaluation.heldout;
    if (!measured) {
      replayProblems.push(`${where}: opening-only replay could not be compared with an informed policy. ` +
        'Supply a working informed policy or make the task learnable by the train-only baseline.');
      continue;
    }
    const { reference, replay, memorizerGap } = measured;
    if (reference.completed !== reference.episodes) {
      replayProblems.push(`${where}: the informed policy finished ${reference.completed}/${reference.episodes} held-out tasks. ` +
        'Make the policy and verifier finish within the playtest budget to compare opening-only replay.');
    }
    if (reference.wins - replay.wins <= OPENING_REPLAY_MARGIN * reference.episodes) {
      replayProblems.push(`${where}: informed policy won ${reference.wins}/${reference.episodes} and opening-only replay won ${replay.wins}/${replay.episodes} ` +
        `(gap ${(memorizerGap * 100).toFixed(1)} percentage points, need more than ${OPENING_REPLAY_MARGIN * 100}). ` +
        'Vary the task after reset so later observations change what the agent should do.');
    }
  }
  return [replayProblems, supportProblems, overlapProblems];
}

async function structuredRouteParity(page, env, maxSteps, ctx, kind, route) {
  const { task: descriptor, actions } = route;
  const proof = { descriptor, steps: 0, mismatchAt: -1, restores: 0, terminal: false };
  if (actions.length > maxSteps) throw new Error(`route exceeds the ${maxSteps}-step playtest budget`);
  const call = (op, arg) => page.evaluate(([operation, value]) => {
    const api = window.__GA__.env;
    const result = api[operation](value);
    const seats = api.seats();
    return { result, snapshot: api.snapshot(), hash: api.hash(), active: api.active(),
      players: seats.map((seat) => ({ seat, observation: api.observe(seat), text: api.observe(seat, 'text'),
        legal: api.legal(seat), outcome: api.verify(seat) })) };
  }, [op, arg]);
  const local = (result) => ({ result, snapshot: env.snapshot(), hash: env.hash(), active: env.active(),
    players: env.seats().map((seat) => ({ seat, observation: env.observe(seat), text: env.observe(seat, 'text'),
      legal: env.legal(seat), outcome: env.verify(seat) })) });
  // Each transport restores its own snapshot. The worker's source digest guards imports in that transport.
  const wire = ({ snapshot, ...view }) => {
    const { digest, ...game } = snapshot.game;
    return { ...view, snapshot: { ...snapshot, game } };
  };
  const same = (left, right) => isDeepStrictEqual(wire(left), wire(right));
  const mismatch = async (phase, observed, expected) => {
    const difference = await parityDifference(page, env, { extended: true, observed: wire(observed), expected: wire(expected) });
    const replayFile = ctx && await saveReplay(ctx, `env-${kind}`, { mode: 'structured', descriptor,
      actions: actions.slice(0, proof.steps), phase, difference });
    return { ...proof, mismatchAt: proof.steps, phase, difference, replayFile };
  };
  let view = env.reset(descriptor);
  const seat = route.seat ?? env.seats()[0];
  const initial = local(view);
  let browserView = await call('reset', descriptor);
  if (!same(initial, browserView)) return mismatch('reset', browserView, initial);
  for (const [index, action] of actions.entries()) {
    const step = index + 1;
    const saved = env.snapshot();
    const browserSaved = browserView.snapshot;
    const { rewards, outcomes, tags, ...prior } = view;
    if (env.manifest.env.version === 1) delete prior.terminated;
    view = env.step(action);
    proof.steps = step;
    const transition = local(view);
    browserView = await call('step', action);
    if (!same(transition, browserView)) return mismatch('step', browserView, transition);
    if (step === 1 || step === actions.length) {
      const restored = local(env.restore(saved));
      const browserRestored = await call('restore', browserSaved);
      if (!isDeepStrictEqual(restored.result, prior) || !isDeepStrictEqual(restored.snapshot, saved) ||
        !isDeepStrictEqual(browserRestored.snapshot, browserSaved) || !same(restored, browserRestored)) {
        return mismatch('restore', browserRestored, { ...restored, result: prior, snapshot: saved });
      }
      view = env.step(action);
      const continued = local(view);
      browserView = await call('step', action);
      if (!isDeepStrictEqual(continued, transition) || !same(continued, browserView)) {
        return mismatch('continuation', browserView, transition);
      }
      proof.restores++;
    }
  }
  const expectedSuccess = kind === 'won';
  const outcome = env.verify(seat);
  const actualStatus = view.statuses?.[seat]?.status ?? view.status;
  if (view.terminated !== true || view.truncated || view.active.length || actualStatus !== kind ||
    outcome?.outcome !== kind || outcome.success !== expectedSuccess || !isDeepStrictEqual(outcome, view.outcomes[seat])) {
    return { ...proof, phase: 'terminal-witness', mismatchAt: proof.steps, seat, status: actualStatus, outcome,
      problem: `expected a natural ${kind} terminal with a consistent verifier outcome` };
  }
  return { ...proof, seat, terminal: true, outcome, hash: env.hash() };
}

export async function browserParity(page, env, maxSteps, ctx, witnesses) {
  const declaration = env.manifest.env;
  const extended = await page.evaluate(() => Boolean(window.__GA__.env));
  const routes = declaration.benchmark?.parityRoutes;
  const needsEnvelope = routes || declaration.version === 2 || env.mode === 'simultaneous'
    || (declaration.seats?.ids?.length ?? 1) > 1
    || Object.values(declaration.actionSpace).some((action) => action.params);
  if (!extended && needsEnvelope) throw new Error('Browser must expose window.__GA__.env for structured, multi-seat or v2 replay');

  if (routes) {
    const evidence = { scope: 'structured-winning-and-losing-routes', routes: {}, steps: 0, mismatchAt: -1 };
    for (const kind of ['won', 'lost']) {
      let proof;
      try { proof = await structuredRouteParity(page, env, maxSteps, ctx, kind, routes[kind]); }
      catch (error) { proof = { steps: 0, mismatchAt: 0, phase: 'route', problem: String(error.message || error).split('\n')[0] }; }
      evidence.routes[kind] = proof;
      evidence.steps += proof.steps;
      if (evidence.mismatchAt === -1 && proof.mismatchAt >= 0) Object.assign(evidence, {
        mismatchAt: proof.mismatchAt, phase: `${kind}/${proof.phase}`, difference: proof.difference,
        replayFile: proof.replayFile, problem: proof.problem,
      });
    }
    return evidence;
  }

  if (!extended) {
    const trace = await page.evaluate(() => {
      const api = window.__GA__, hash = window.__GA_AGENTS__.hash;
      api.reset(17);
      const initial = hash(api.state()), frames = [];
      for (let i = 0; i < 40 && api.status() === 'playing'; i++) {
        const acts = api.legalActions();
        const { id } = acts[i % 3 === 2 ? acts.length - 1 : i % acts.length];
        if (!api.step(id)) throw new Error('Browser rejected a legacy action');
        frames.push({ id, hash: hash(api.state()) });
      }
      return { initial, frames };
    });
    env.reset(17);
    const mismatch = async (steps) => {
      const actions = trace.frames.slice(0, steps).map(({ id }) => id);
      await page.evaluate((moves) => window.__GA_AGENTS__.runScript(17, moves), actions);
      const difference = await parityDifference(page, env);
      const replayFile = ctx && await saveReplay(ctx, 'env', { mode: 'legacy', descriptor: 17, actions, difference });
      return { descriptor: 17, steps, mismatchAt: steps, phase: steps ? 'step' : 'reset', difference, replayFile };
    };
    if (env.hash() !== trace.initial) return mismatch(0);
    for (const [i, frame] of trace.frames.entries()) {
      env.step({ action: frame.id });
      if (env.hash() !== frame.hash) return mismatch(i + 1);
    }
    const extra = declaration.tasks ? await heldoutParity(page, env, maxSteps, ctx, witnesses) : {};
    return { steps: trace.frames.length, mismatchAt: -1,
      ...(extra.samples && { scope: 'legacy-default-and-heldout-terminal' }), ...extra };
  }

  const browserCall = (operation, value) => page.evaluate(([op, arg]) => {
    const api = window.__GA__.env;
    const result = api[op](arg);
    return { result, hash: api.hash() };
  }, [operation, value]);
  const task = declaration.tasks;
  const descriptor = task ? {
    seed: task.splits.heldout.from, split: 'heldout',
    difficulty: task.difficulties.find((difficulty) => difficulty !== task.defaultDifficulty) ?? task.defaultDifficulty,
    ...(task.scenarios?.length && { scenario: task.scenarios.at(-1) }),
  } : { seed: 17 };
  let view = env.reset(descriptor);
  const same = (browser, expected) => browser.hash === env.hash() && isDeepStrictEqual(browser.result, expected);
  const evidence = { scope: 'structured-sampled-route', descriptor, steps: 0, mismatchAt: -1, joint: false, structured: false,
    restored: false, continuedAfterRestore: false, terminal: false, truncated: false, clocked: false, timed: false };
  const actions = [];
  const mismatch = async (phase, observed, expected) => {
    const difference = await parityDifference(page, env, { extended: true, observed, expected });
    const replayFile = ctx && await saveReplay(ctx, 'env', { mode: 'structured', descriptor, actions, phase, difference });
    return { ...evidence, mismatchAt: evidence.steps, phase, difference, replayFile };
  };
  const initial = await browserCall('reset', descriptor);
  if (!same(initial, view)) return mismatch('reset', initial.result, view);
  const random = seededRandom(17);
  while (view.active.length && evidence.steps < maxSteps) {
    const moves = Object.fromEntries(view.active.map((seat) => {
      const legal = env.legal(seat);
      const structured = legal.filter((action) => action.params);
      const firstStructured = structured.length && !evidence.structured;
      const choices = candidates(firstStructured ? structured : legal);
      const choice = firstStructured ? choices[0] : choices[Math.floor(random() * choices.length)];
      return [seat, choice.move];
    }));
    const envelope = env.mode === 'simultaneous' ? { moves } : { seat: view.seat, action: moves[view.seat] };
    if (view.tick !== undefined) {
      // Exercise an offset event when the declared clock has room for two ticks.
      const count = !evidence.timed && view.tick + 2 <= (declaration.clock.maxTicks ?? Infinity) ? 2 : 1;
      envelope.tick = view.tick + count - 1;
      envelope.advanceTicks = count;
      evidence.clocked = true;
      evidence.timed ||= count > 1;
    }
    const probeRestore = evidence.steps < 2;
    const saved = probeRestore ? env.snapshot() : null;
    const browserSaved = probeRestore ? (await browserCall('snapshot')).result : null;
    const { rewards, outcomes, tags, ...prior } = view;
    if (declaration.version === 1) delete prior.terminated;
    view = env.step(envelope);
    evidence.steps++;
    evidence.joint ||= Object.keys(moves).length > 1;
    evidence.structured ||= Object.values(moves).some((move) => typeof move === 'object');
    actions.push(envelope);
    const stepped = await browserCall('step', envelope);
    if (!same(stepped, view)) return mismatch('step', stepped.result, view);
    if (probeRestore) {
      const expected = view;
      const expectedHash = env.hash();
      const restored = env.restore(saved);
      const browserRestored = await browserCall('restore', browserSaved);
      if (!isDeepStrictEqual(restored, prior) || !same(browserRestored, restored)) {
        return mismatch('restore', browserRestored.result, restored);
      }
      evidence.restored = true;
      view = env.step(envelope);
      const browserContinued = await browserCall('step', envelope);
      if (env.hash() !== expectedHash || !isDeepStrictEqual(view, expected) || !same(browserContinued, view)) {
        return mismatch('continuation', browserContinued.result, view);
      }
      evidence.continuedAfterRestore = true;
    }
  }
  evidence.terminal = view.terminated === true;
  evidence.truncated = view.truncated === true;
  return evidence;
}

export async function envSuite(ctx) {
  const { pkg, browser, base } = ctx;
  const problems = [];
  const details = {};
  let env;
  try { env = await loadEnv(pkg.root); }
  catch (e) {
    return { status: 'FAIL', summary: `rules do not run headless: ${String(e.message || e).split('\n')[0]} (keep game/ga-kernel.js + game/rules.js from the template, and if the rules object was renamed, set ga.json env.rulesGlobal to its new name)`, details: { problems: [String(e.message || e)] } };
  }
  try {
    problems.push(...declarationProblems(pkg.manifest.env));
    if (problems.length) return { status: 'FAIL', summary: problems.slice(0, 2).join('; '), details: { problems } };

    // 1. Observations do not leak hidden state.
    try {
      env.reset(17);
      const leak = env.leakCheck();
      details.leak = leak;
      if (!leak.pass) problems.push(`observations leak hidden state in ${leak.leaks.length} of ${leak.variants} counterfactuals`);
    } catch (e) { problems.push(`leak check could not run: ${String(e.message || e).split('\n')[0]} (add env.counterfactual to the rules)`); }

    // 2. Tasks across the difficulty window, on both splits, end in a verifier result; difficulty changes the task.
    const t = pkg.manifest.env.tasks;
    const difficulties = [...t.difficulties].sort((a, b) => a - b);
    const lo = difficulties[0], hi = difficulties.at(-1);
    const maxSteps = pkg.playtest.maxSteps || 600;
    details.tasks = [];
    const scenarios = t.scenarios?.length ? t.scenarios : [undefined];
    for (const scenario of scenarios) for (const split of ['train', 'heldout']) {
      const { from, to } = t.splits[split];
      for (let seed = from; seed <= Math.min(from + 1, to); seed++) {
        let prior;
        for (const difficulty of difficulties) {
          try {
            const descriptor = { seed, split, difficulty, ...(scenario === undefined ? {} : { scenario }) };
            env.reset(descriptor);
            const leak = env.leakCheck();
            if (!leak.pass) problems.push(`${split} seed ${seed} scenario ${scenario ?? 'default'} difficulty ${difficulty}: observations leak hidden state`);
            const { result, inputs } = await playTask(env, descriptor, maxSteps, { collectInputs: true });
            details.tasks.push({ ...descriptor, result });
            if (!result) problems.push(`${split} task seed ${seed} difficulty ${difficulty} did not end within ${maxSteps} steps (no verifier result)`);
            if (prior && isDeepStrictEqual(prior.inputs, inputs)) {
              problems.push(`${split} seed ${seed}: difficulties ${prior.difficulty} and ${difficulty} have identical effective scenario inputs after setup`);
            }
            prior = { inputs, difficulty };
          } catch (error) {
            problems.push(`${split} task seed ${seed} difficulty ${difficulty}: ${String(error.message || error).split('\n')[0]}`);
          }
        }
      }
    }

    details.windows = [];
    const trained = new Map();
    const trust = await resolvePolicyTrust(pkg, env.manifest, env.manifest.baselines?.informed ? ['informed'] : [], ctx.trustedPackage === true);
    const ran = new Map();
    const witnesses = new Map();
    for (const scenario of scenarios) {
      const issues = [];
      const window = await checkWindow(env, difficulties, maxSteps, scenario, issues, {
        pkg, trust, ran, routes: witnesses, onTrained: (policy) => trained.set(scenario, policy), main: scenario === scenarios[0],
      });
      problems.push(...issues.map((issue) => scenario === undefined ? issue : `scenario ${scenario}: ${issue}`));
      details.windows.push(window);
    }
    details.window = details.windows[0];
    const replayTiers = new Set([t.defaultDifficulty, hi]);
    let qualityProblems = [];
    try {
      details.taskFamilies = await checkTaskFamilies(env, difficulties, scenarios, maxSteps, problems, { pkg, trust, ran, trained, replayTiers });
      qualityProblems = trainingQualityProblems(details.taskFamilies, replayTiers);
    } catch (error) {
      const issue = `task family checks could not run: ${String(error.message || error).split('\n')[0]}`;
      details.taskFamilies = { format: FAMILY_FORMAT, error: issue };
      problems.push(issue);
    }
    details.trustedPolicies = [...ran.values()];

    // 3. Headless and browser agree hash for hash.
    if (browser && base) {
      const { page, context, agentReady, readinessError, errors, httpStatus } = await openGame(browser, pkg, base, { seed: 17 });
      try {
        if (!agentReady) problems.push(`browser environment unavailable (HTTP ${httpStatus}): ${[readinessError, ...errors].filter(Boolean).join('; ')}`);
        else {
          try {
            const proof = await browserParity(page, env, maxSteps, ctx, witnesses);
            details.equivalence = { scope: 'legacy-default-reset-and-step-hashes', ...proof };
            if (proof.mismatchAt >= 0) {
              details.replayFile = proof.replayFile;
              problems.push(`headless and browser parity failed at step ${proof.mismatchAt} (${proof.phase}${proof.difference?.path ? `, ${proof.difference.path}` : ''})${proof.problem ? `: ${proof.problem}` : ''}`);
            }
            else if (proof.descriptor && (!proof.steps || (!proof.terminal && !proof.truncated))) {
              problems.push('browser environment parity did not reach a terminal or truncated transition');
            }
          } catch (error) {
            problems.push(`browser environment parity failed: ${String(error.message || error).split('\n')[0]}`);
          }
        }
      } finally { await context.close(); }
      // A view listener can crash after a successful state transition.
      // Check after closing so the last step's queued errors are included.
      if (agentReady) {
        const uncaught = [...new Set(errors.filter(message => message.startsWith('pageerror:')))];
        if (uncaught.length) {
          details.browserErrors = uncaught;
          problems.push(`browser environment replay raised ${uncaught[0]}`);
        }
      }
    }

    const failureSummary = [...problems.slice(0, 2), ...qualityProblems.flatMap((group) => group.slice(0, 1))].join(' · ');
    problems.push(...qualityProblems.flat());
    const caps = pkg.manifest.env.capabilities.map((c) => c.id).join(', ');
    if (ctx.browserUnavailable || (env.manifest.env.benchmark?.parityRoutes && !details.equivalence && !problems.length)) {
      const availability = ctx.browserUnavailable ?? { reason: 'structured-parity-pending', message: 'Replay the declared winning and losing routes in the browser.' };
      details.browser = { status: 'NOT_RUN', reason: availability.reason, engine: availability.engine, channel: availability.channel };
      if (!problems.length) return { status: 'NOT_RUN',
        summary: `Headless task, leak and difficulty checks passed (${details.tasks.length} tasks). Browser parity pending. ${availability.message}`,
        details: { problems, ...details } };
    }
    const proof = details.equivalence;
    const parity = proof?.samples
      ? `, matched ${proof.steps} default steps and ${proof.samples.length} held-out terminal routes (${proof.gaps.length} outcome gaps)`
      : proof ? `, headless = browser over ${proof.steps} steps` : '';
    return {
      status: problems.length ? 'FAIL' : 'PASS',
      summary: problems.length ? failureSummary
        : `RL environment: trains ${caps}; ${details.tasks.length} tasks verified across difficulty ${lo}–${hi}, difficulty window passed, no leaks${parity}`,
      details: { problems, ...details },
    };
  } finally { env.close(); }
}
