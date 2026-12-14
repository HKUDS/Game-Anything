import { describeTasks, evaluatePolicy, foldRole, pairedMatch, policyIdentity, sampleTasks } from './arena.mjs';
import { loadEnv } from './env.mjs';
import { UsageError } from '../../core/runtime.mjs';

export async function runWindow(dir, {
  policy = 'informed', opponent = 'informed', split = 'train', n = 48, scenario, serveCount = 8, rating,
} = {}) {
  if (!Number.isSafeInteger(serveCount) || serveCount < 0) {
    throw new UsageError('--serve-count needs a nonnegative integer');
  }
  const env = await loadEnv(dir);
  try { return await measureWindow(dir, env, { policy, opponent, split, n, scenario, serveCount, rating }); }
  finally { env.close(); }
}

async function measureWindow(dir, env, { policy, opponent, split, n, scenario, serveCount, rating }) {
  const difficulties = env.manifest.env?.tasks?.difficulties;
  if (!difficulties?.length) throw new Error('Environment declares no difficulty scale');
  const familyHoldout = foldRole(env, split) === 'family-holdout';
  const selectionSplit = familyHoldout
    ? (env.manifest.env.tasks.splits.validation ? 'validation' : 'train') : split;
  const focal = await policyIdentity(policy, dir, env.manifest);
  let rival;
  const foldUsage = [];
  function checkPolicy(actual, expected) {
    if (actual !== expected) throw new Error('Policy changed during window evaluation');
  }
  async function measure(tasks) {
    env.reset(tasks[0]);
    const { difficulty } = tasks[0];
    if (env.seats().length === 1) {
      const { wins, rate, interval, policyId } = await evaluatePolicy(dir, env, policy, tasks);
      checkPolicy(policyId, focal.policyId);
      return { difficulty, n, wins, rate, interval };
    }
    rival ??= await policyIdentity(opponent, dir, env.manifest);
    const { episodes, policyIds } = await pairedMatch(dir, env, policy, opponent, tasks);
    checkPolicy(policyIds[policy], focal.policyId);
    checkPolicy(policyIds[opponent], rival.policyId);
    const wins = episodes.reduce((sum, { forward, reverse }) => sum
      + Number(Object.values(forward.outcomes)[0].success)
      + Number(Object.values(reverse.outcomes)[1].success), 0);
    const rate = wins / (2 * n);
    const width = Math.sqrt(Math.log(40) / (2 * n));
    const interval = [Math.max(0, rate - width), Math.min(1, rate + width)];
    return { difficulty, n, games: 2 * n, wins, rate, interval };
  }
  const curve = [];
  for (const difficulty of difficulties) {
    const tasks = describeTasks(env, sampleTasks(env, { split: selectionSplit, difficulty, scenario, n }));
    foldUsage.push({ purpose: 'tier-selection', split: selectionSplit, tasks,
      status: foldRole(env, selectionSplit) === 'seed-holdout' ? 'spent' : 'used' });
    curve.push(await measure(tasks));
  }
  const window = curve.filter(({ rate }) => rate >= 0.2 && rate <= 0.8);
  // Within the success window prefer tasks on which the policy still loses more often.
  const selected = [...window].sort((a, b) => Math.abs(a.rate - 0.4) - Math.abs(b.rate - 0.4))[0];
  let holdout;
  if (familyHoldout && selected) {
    const tasks = describeTasks(env, sampleTasks(env, { split, difficulty: selected.difficulty, scenario, n }));
    const signatures = new Set(foldUsage.flatMap(({ tasks }) => tasks.map(({ familySignature }) => familySignature)));
    const testSignatures = new Set(tasks.map(({ familySignature }) => familySignature));
    const usedSeeds = new Set(foldUsage.flatMap(({ tasks }) => tasks.map(({ seed }) => seed)));
    if (testSignatures.size !== 1 || tasks.some((task) =>
      !task.familySignature || signatures.has(task.familySignature) || usedSeeds.has(task.seed))) {
      throw new Error('Family holdout overlaps window selection or has unstable mechanics');
    }
    holdout = { split, familyId: tasks[0].familyId, tasks, ...await measure(tasks) };
  }
  const tasks = selected && serveCount ? describeTasks(env, sampleTasks(env, {
    split: selectionSplit, difficulty: selected.difficulty, scenario, n: serveCount, offset: n,
  })) : [];
  const bots = env.manifest.env?.ladder ?? [];
  const bot = rating === undefined ? undefined : bots.map((entry) => ({
    ...entry, expectedHumanScore: 1 / (1 + 10 ** ((entry.rating - rating) / 400)),
  })).filter(({ expectedHumanScore }) => expectedHumanScore >= 0.2 && expectedHumanScore <= 0.8)
    .sort((a, b) => Math.abs(a.expectedHumanScore - 0.4) - Math.abs(b.expectedHumanScore - 0.4))[0];
  return { game: env.identity, policy, policyId: focal.policyId, split: selectionSplit, curve, window,
    selected: selected?.difficulty ?? null, tasks, foldUsage,
    ...(familyHoldout && { holdout: holdout ?? { split, familyId: split, status: 'no-selected-tier' } }),
    ...(curve.some((entry) => entry.games) ? { opponent, opponentPolicyId: rival.policyId } : {}),
    ...(bot ? { bot } : {}) };
}
