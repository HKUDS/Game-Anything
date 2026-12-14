import { pairedInterval, playEpisode, sampleTasks } from './arena.mjs';
import { loadEnv, seededRandom } from './env.mjs';
import { trainWindowPolicies } from '../../evaluation/envgate.mjs';
import { resolvePolicyTrust, withVerifiedPolicies } from './policy-trust.mjs';

const PAIRS = 64;
const SAMPLE_SEED = 519381;
const TRAIN_EPISODES = 48;
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

export async function completedSample(env, task, policies, policySeed) {
  const episode = await playEpisode(env, task, policies, { policySeed });
  if (episode.truncated) {
    throw new Error(`Episode truncated at seed ${task.seed}, difficulty ${task.difficulty}`
      + (task.scenario === undefined ? '' : `, scenario ${task.scenario}`));
  }
  return episode;
}

/** Compare frozen early and late policies on identical held-out tasks and seat assignments. */
export async function mastery({ pkg, trustedPackage = false }) {
  let env;
  const ran = new Map();
  const details = { runner: 'headless', stages: [], attempts: [], trustedPolicies: [] };
  try {
    env = await loadEnv(pkg.root);
    const { manifest } = env;
    const declaration = manifest.env?.tasks;
    const declared = manifest.mastery?.checkpoints;
    const localInformed = manifest.baselines?.informed;
    const requested = declared ?? ['random', localInformed ? 'informed' : 'trained'];
    if (!Array.isArray(requested) || requested.length < 2 || requested.length > 5
      || !requested.every((name) => typeof name === 'string' && name.length)) {
      throw new Error('mastery.checkpoints must list two to five frozen policies in chronological order');
    }
    details.checkpoints = requested;
    const checkpoints = [...requested];
    const local = checkpoints.filter((name) => !['random', 'idle', 'trained'].includes(name));
    const trust = await resolvePolicyTrust(pkg, manifest, local, trustedPackage);
    const deferredPolicies = [...trust.deferred.values()];
    const deferred = deferredPolicies[0]?.file;
    Object.assign(details, { deferredPolicy: deferred ?? null, deferredPolicies });
    if (declared && deferredPolicies.length) {
      return { status: 'NOT_RUN', summary: trust.guidance, details };
    }
    if (deferredPolicies.length) checkpoints[1] = 'trained';
    const sample = (names, run) => withVerifiedPolicies(pkg, env, names, { allowed: trust.allowed, ran }, run);
    const scenario = manifest.mastery?.scenario ?? manifest.env?.capabilities?.[0]?.eval?.scenario
      ?? declaration?.scenarios?.[0];
    const difficulty = manifest.mastery?.difficulty ?? declaration?.defaultDifficulty;
    Object.assign(details, { scenario, difficulty });
    const tasks = sampleTasks(env, { split: 'heldout', n: PAIRS, sampleSeed: SAMPLE_SEED, scenario, difficulty });
    const opponentCount = (manifest.env?.seats?.ids?.length ?? 1) - 1;
    const { stages } = details;
    let trained;
    if (checkpoints.includes('trained')) {
      const { train, heldout } = declaration.splits;
      if (!train || (train.from <= heldout.to && heldout.from <= train.to)) {
        throw new Error('Mastery needs disjoint train and held-out seed ranges for the built-in trained policy');
      }
      const trainingTasks = sampleTasks(env, { split: 'train', n: Math.min(TRAIN_EPISODES, train.to - train.from + 1),
        sampleSeed: SAMPLE_SEED, scenario, difficulty });
      ({ informed: trained } = await trainWindowPolicies(env, trainingTasks, manifest.playtest?.maxSteps ?? 600));
    }

    await sample(Array(opponentCount).fill('random'), async (opponents) => {
      for (const name of checkpoints) {
        const approval = trust.allowed.get(name);
        const source = approval ? { kind: 'package', file: approval.receipt.file }
          : { kind: 'built-in', id: name };
        const attempt = { policy: name, source, completedTrials: 0 };
        details.attempts.push(attempt);
        const measure = async ([policy]) => {
          const runs = [];
          for (const [index, task] of tasks.entries()) {
            env.reset(task);
            const seats = env.seats();
            const outcomes = [];
            for (const [seatIndex, seat] of seats.entries()) {
              const lineup = opponents.slice(0, seats.length - 1);
              lineup.splice(seatIndex, 0, policy);
              const episode = await completedSample(env, task, lineup, (0xa8c39e18 + index * 47) >>> 0);
              const { success, outcome, score } = episode.outcomes[seat];
              outcomes.push({ seat, success, outcome, score, steps: episode.steps });
              attempt.completedTrials++;
            }
            runs.push({ ...task, success: mean(outcomes.map(({ success }) => Number(success))), outcomes,
              ...(seats.length > 1 && { opponentPolicy: 'random' }) });
          }
          stages.push({ policy: name, source, successRate: mean(runs.map(({ success }) => success)), runs });
        };
        if (name === 'trained') {
          let random;
          await measure([{
            reset(seed) { random = seededRandom(seed); },
            act({ legal, observation }) { return trained.act(legal, random, observation); },
          }]);
        } else await sample([name], measure);
      }
    });

    const comparison = pairedInterval(stages.at(-1).runs.map((run, index) => run.success - stages[0].runs[index].success));
    details.comparison = comparison;
    const improved = comparison.interval[0] > 0;
    const format = (value) => (value * 100).toFixed(1);
    // Name the policies measured, so a built-in stand-in is never read as the game's own player.
    const who = stages.map(({ policy, source }) => {
      if (policy === 'trained') return 'built-in trained policy';
      return source.kind === 'package' && source.file !== policy ? `${policy} (${source.file})` : policy;
    }).join(' → ');
    const summary = `${who}: ${format(stages[0].successRate)}% → ${format(stages.at(-1).successRate)}% verified success, `
      + `${comparison.n} held-out seeds, paired 95% interval [${comparison.interval.map(format).join(', ')}] pp`;
    return { status: improved ? 'PASS' : deferred ? 'NOT_RUN' : 'FAIL',
      summary: summary + (deferred ? `; package policy ${deferred} was deferred${improved ? '' : `. ${trust.guidance}`}` : ''),
      details };
  } catch (error) {
    if (details.attempts.length) details.attempts.at(-1).error = error.message;
    return { status: 'FAIL', summary: error.message, details };
  } finally {
    details.trustedPolicies = [...ran.values()];
    env?.close();
  }
}
