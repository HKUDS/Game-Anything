import { runInNewContext } from 'node:vm';

// The sample's three pickups have no campaign receipt. Replay each shipped
// pickup and record where accelerating the actual bottleneck moves more stock.
export function pickupWitness(kernel, source, fill) {
  const window = {};
  runInNewContext(kernel + source, { window });
  const rules = window.GAME_RULES;
  const game = window.GAKernel(rules).api;
  const seed = 1;
  game.reset(seed);
  const actions = [], cases = [];
  while (game.status() === 'playing') {
    const snapshot = game.snapshot();
    const legal = game.legalActions();
    const phase = game.phase();
    const correct = rules.recommend({ observation: rules.env.observe(snapshot), legal });
    if (!cases.some((witness) => witness.phase === phase) && legal.some(({ id }) => id === 'dock-boost')) {
      const sample = (id) => {
        game.step(id);
        const { flow } = game.state();
        game.restore(snapshot);
        return flow;
      };
      const press = sample('press-boost'), dock = sample('dock-boost'), ordinary = sample('wait');
      const setup = [
        ['press-boost', 'dock-boost', 'make', press, dock],
        ['dock-boost', 'press-boost', 'send', dock, press],
      ].find(([, , key, good, misread]) => good[key] > Math.max(misread[key], ordinary[key]));
      if (setup) {
        const [correct, misread, key, good, wrong] = setup;
        cases.push({ phase, id: 'K1', at: actions.length, correct: [correct], misread: [misread],
          control: ['wait'], effectPath: ['flow', key], expected: good[key], mistaken: wrong[key],
          flip: { key: 'boost', value: 0 } });
      }
    }
    if (!game.step(correct)) throw new Error('Production Chain recommendation was illegal');
    actions.push(correct);
  }
  return { version: 1, fill, seed, actions, result: game.status(), cases };
}
