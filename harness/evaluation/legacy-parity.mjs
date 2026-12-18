import { installRenovationTasks } from '../agent-api/js/renovation.mjs';
import { isDeepStrictEqual } from 'node:util';
import { randomMove } from '../agent-api/baselines/policy.mjs';
import { seededRandom } from '../agent-api/js/env-runtime.mjs';
import { saveReplay } from '../cli/lib/replay.mjs';

// Use the live browser API, including its real reset. Never install a second simulator in the page.
export async function replayLegacyTask(page, env, descriptor, maxSteps, replay, expectedSuccess) {
  if (env.renovation) await page.evaluate(installRenovationTasks);
  let view = env.reset(descriptor);
  const task = env.snapshot().task;
  const random = seededRandom(descriptor.seed);
  const actions = [];
  const frames = [];
  for (;;) {
    frames.push({ hash: env.hash(), status: view.status, observation: view.observation, legal: view.legal,
      reward: view.rewards?.[view.seat], outcome: view.status === 'playing' ? undefined : env.verify(view.seat) });
    if (view.status !== 'playing' || actions.length >= maxSteps) break;
    const action = replay ? replay[actions.length] : randomMove(view.legal, random);
    if (action === undefined) break;
    actions.push(action);
    view = env.step({ action });
  }
  const browser = await page.evaluate(({ descriptor, task, actions, name, seat }) => {
    const api = window.__GA__, hash = window.__GA_AGENTS__.hash;
    const extension = (name ? window[name] : window.GAME_RULES ?? window.Switchyard)?.env;
    if (!extension) throw new Error('Expose the browser rules via env.rulesGlobal or provide window.__GA__.env');
    api.reset(descriptor);
    const run = () => {
      const result = [];
      for (let i = 0; i <= actions.length; i++) {
        const state = api.state(), status = api.status();
        const outcome = status === 'playing' ? undefined : extension.verify(state, seat, task);
        const reward = !i ? undefined : extension.reward?.(state, seat) ??
          (outcome ? { won: 1, lost: -1, draw: 0 }[outcome.outcome] : 0);
        const legal = api.legalActions().map(({ id, idle }) => idle ? { id, idle: true } : { id });
        result.push({ hash: hash(state), status, legal, reward, outcome, observation: extension.observe(state, seat) });
        if (status !== 'playing' || i === actions.length) break;
        const snapshot = i === 0 && api.snapshot();
        if (!api.step(actions[i])) break;
        if (i === 0) {
          const advanced = hash(api.state());
          api.restore(snapshot);
          if (hash(api.state()) !== result[i].hash || !api.step(actions[i]) || hash(api.state()) !== advanced) {
            result[i].restoreFailed = true;
            break;
          }
        }
      }
      return JSON.parse(JSON.stringify(result));
    };
    return api.withoutNotifications ? api.withoutNotifications(run) : run();
  }, { descriptor, task, actions, name: env.manifest.env.rulesGlobal, seat: view.seat });
  const expected = JSON.parse(JSON.stringify(frames));
  const index = expected.findIndex((frame, i) => !isDeepStrictEqual(frame, browser[i]));
  const terminal = view.status !== 'playing';
  const incomplete = !terminal || (replay && replay.length !== actions.length) ||
    (expectedSuccess !== undefined && frames.at(-1).outcome?.success !== expectedSuccess);
  const mismatchAt = index >= 0 ? index : incomplete ? actions.length : -1;
  const field = browser[index]?.restoreFailed ? 'restore' : index < 0 ? 'terminal' : Object.keys(expected[index]).find(key =>
    !isDeepStrictEqual(expected[index][key], browser[index]?.[key]));
  return { descriptor, steps: actions.length, terminal, outcome: frames.at(-1).outcome?.outcome, mismatchAt, actions,
    ...(mismatchAt >= 0 && { phase: mismatchAt ? 'step' : 'reset', difference: { path: field } }) };
}

export async function heldoutParity(page, env, maxSteps, ctx, witnesses = new Map()) {
  const tasks = env.manifest.env.tasks;
  const samples = [], gaps = [];
  for (const scenario of tasks.scenarios?.length ? tasks.scenarios : [undefined]) {
    for (const difficulty of tasks.difficulties) {
      const descriptor = { seed: tasks.splits.heldout.from, split: 'heldout', difficulty,
        ...(scenario === undefined ? {} : { scenario }) };
      const routes = [{ descriptor }];
      for (const success of [true, false]) {
        const witness = witnesses.get(JSON.stringify([scenario, difficulty, success]));
        if (witness) routes.push({ ...witness, success });
        else gaps.push({ scenario, difficulty, missing: success ? 'success' : 'failure' });
      }
      for (const route of routes) {
        const { actions, ...proof } = await replayLegacyTask(page, env, route.descriptor, maxSteps, route.actions, route.success);
        if (proof.mismatchAt >= 0) {
          const replayFile = ctx && await saveReplay(ctx, 'env', {
            mode: 'legacy-task', descriptor: route.descriptor, actions: route.actions ?? actions, expectedSuccess: route.success, difference: proof.difference,
          });
          return { ...proof, replayFile, problem: 'heldout difficulty ' + difficulty + ', seed ' + route.descriptor.seed };
        }
        samples.push(proof);
      }
    }
  }
  return { samples, gaps };
}
