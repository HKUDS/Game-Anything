// Training-only constraints for the original structural planner. Never loaded by
// the Hub. Both the sandbox and the live replay use the same permission mask.
export const renovationRulesHash = '24aa41508c37a81c92d34620984bd56b1ad92e09f2e67dfce58d324e185b85c9';

export function installRenovationTasks() {
  const rules = window.GAME_RULES;
  const { env, actions } = rules;
  const { observe, setup } = env;
  const api = window.__GA__;
  if (env.renovationTasks) return;
  env.renovationTasks = true;
  env.task = ({ difficulty, seed }) => {
    // Tier by contract length. Preserve enough working parts per quota,
    // including five posts on each upper floor in the library.
    const sites = [[1], [2, 3], [4, 5, 6], [7, 8]][difficulty - 1];
    const level = sites[seed % sites.length];
    const initial = rules.init(level - 1);
    const { parts, goals } = observe(initial);
    let rng = seed >>> 0;
    const reserved = [];
    for (const goal of [0, 1, 2]) {
      const pool = parts.filter(p => p.goal === goal);
      const need = goal ? goals[goal - 1].need : 0;
      const count = Math.min(Math.floor(pool.length * 0.3), pool.length - need);
      for (let i = 0; i < count; i++) {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        const [part] = pool.splice(Math.floor(rng / 4294967296 * pool.length), 1);
        if (level === 8 && goal === 2 && pool.filter(p => p.floor === part.floor).length < 5) continue;
        reserved.push(part.id);
      }
    }
    return { level, reserved: reserved.sort((a, b) => a - b) };
  };
  env.setup = (state, task) => {
    setup(state, task);
    state.reserved = task.spec.reserved;
  };
  env.observe = state => {
    const view = observe(state);
    if (state.reserved) view.parts = view.parts.filter(p => !state.reserved.includes(p.id));
    return view;
  };
  const allowed = (moves, reserved) => reserved
    ? moves.filter(a => !a.id.startsWith('remove-') || !reserved.includes(Number(a.id.slice(7))))
    : moves;
  rules.actions = state => allowed(actions(state), state.reserved);
  if (!api) return;
  // Keep the original browser physics and outcome. The wrapper only constrains
  // the agent's choices; normal numeric campaign resets remain unconstrained.
  const { reset, state, legalActions, step, snapshot, restore } = api;
  let reserved;
  api.reset = descriptor => {
    reserved = descriptor?.split ? env.task(descriptor).reserved : undefined;
    return reset(descriptor);
  };
  api.state = () => reserved ? { ...state(), reserved: reserved.slice() } : state();
  api.legalActions = () => allowed(legalActions(), reserved);
  api.step = move => allowed([{ id: move?.id ?? move }], reserved).length ? step(move) : false;
  api.snapshot = () => ({ ...snapshot(), reserved: reserved?.slice() });
  api.restore = snap => {
    reserved = snap.reserved?.slice();
    const { reserved: ignored, ...pose } = snap;
    return restore(pose);
  };
}
