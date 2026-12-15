import { runInNewContext } from 'node:vm';
import { act } from '../agents/policy.mjs';

export function storyWitness(fill, kernelSource, rulesSource) {
  const scope = { window: {} };
  runInNewContext(kernelSource + '\n' + rulesSource, scope);
  const { GAKernel, GAME_RULES } = scope.window;
  const seed = 17;
  const routes = ['witness', 'escort'].map((promise) => {
    const game = GAKernel(GAME_RULES);
    game.api.reset(seed);
    const actions = [], cases = [];
    while (game.api.status() === 'playing') {
      const S = game.S, { mode, round, rebuttal, intent } = S;
      const phase = GAME_RULES.phase(S), at = actions.length;
      const action = mode === 'pledge' ? promise : act({ observation: GAME_RULES.env.observe(S), legal: game.api.legalActions() });
      if (mode === 'debate' && rebuttal === 0) {
        cases.push({ id: 'K4', phase, at, actions: [action], misread: [['evidence','assure','bargain'][(intent + 1) % 3]],
          effectPath: ['yes'], flip: { key: 'matchedVote', value: 0 } });
      }
      if (mode === 'vote' && action === 'recall') {
        cases.push({ id: 'K1', phase, at, actions: ['recall','vote'], misread: ['vote'],
          effectPath: ['present'], flip: { key: 'quorumOffset', value: 2 } });
      }
      if (mode === 'vote' && action === 'vote') {
        cases.push({ id: 'K2', phase, at, actions: ['vote'], effectPath: ['record', round, 'passed'],
          flip: { key: 'numerator' + round, value: GAME_RULES.config.ballots[round].denominator } });
        if (round === 1 && promise === 'witness') cases.push({
          id: 'K3', phase, at, actions: ['vote'], effectPath: ['yes'],
          flip: { key: 'witnessEndorsement', value: 0 },
        });
      }
      if (!game.api.step(action) || actions.length >= 30) throw new Error('Invalid Story RPG witness route');
      actions.push(action);
    }
    if (game.api.status() !== 'won') throw new Error('Story RPG witness route did not win: ' + fill + '/' + promise);
    return { seed, promise, actions, cases };
  });
  // The live three-chapter game predates the ten-phase structure. It has no canonical receipt.
  return { version: 1, fill, routes };
}
