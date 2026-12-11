import { runInNewContext } from 'node:vm';
import { chooseAction } from './agents/policy.mjs';

// Compare one craft or fuel decision with waiting from the same stock state.
// The shipped six-night preview uses this diagnostic independently of the campaign blueprint.
export function nightWitnesses(config, kernel, rules) {
  const window = {};
  runInNewContext(kernel + '\n' + rules, { window });
  const definition = window.GAME_RULES;
  const game = window.GAKernel(definition).api;
  const cases = new Map();

  function resolve(day, action) {
    const inputs = [action];
    game.step(action);
    while (game.state().round === day) {
      game.step('wait');
      inputs.push('wait');
    }
    return { inputs, ...game.state().nights[day] };
  }
  for (let seed = 1; seed <= 12 && cases.size < config.rounds; seed++) {
    game.reset(seed);
    const prefix = [];
    while (game.status() === 'playing') {
      const saved = game.snapshot();
      const { round: day } = saved;
      const legal = game.legalActions();
      if (!cases.has(day)) {
        const phase = game.phase();
        const misconception = resolve(day, 'wait');
        game.restore(saved);
        if (misconception.margin < 0) {
          for (const { id } of legal.filter(({ id }) => ['screen', 'mat', 'stoke'].includes(id))) {
            const correct = resolve(day, id);
            game.restore(saved);
            if (correct.margin < 0) continue;
            cases.set(day, { day, phase, seed, prefix: [...prefix], correct, misconception });
            break;
          }
        }
      }
      const action = chooseAction(config, { observation: definition.env.observe(saved), legal });
      game.step(action);
      prefix.push(action);
    }
  }
  return [...cases.values()].sort((a, b) => a.day - b.day);
}
