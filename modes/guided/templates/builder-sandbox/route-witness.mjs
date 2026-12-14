import { runInNewContext } from 'node:vm';
import { chooseAction } from '../_shared/policy.mjs';

export function routeWitness(config, rules, kernel, fill) {
  const window = {};
  runInNewContext(kernel, { window });
  runInNewContext(rules, { window });
  const api = window.GAKernel(window.GAME_RULES).api;
  const seed = 1;
  const actions = [], cases = [];
  const add = (row) => {
    if (!cases.some(({ id, phase }) => id === row.id && phase === row.phase)) cases.push({ at: actions.length, ...row });
  };
  api.reset(seed);
  while (api.status() === 'playing' && actions.length < config.rounds * (config.moves[config.browserTier] + 1)) {
    const s = api.state(), legal = api.legalActions(), phase = api.phase();
    const correct = chooseAction(config, { observation: s, legal });
    if (correct === 'test') {
      add({ phase, id: 'K2', correct: ['test'], misread: ['undo', 'test'], control: ['wait'],
        accept: { path: ['ok'], equals: true }, effectPath: ['lastGrade', 'stars'],
        flip: { key: 'budgetAdjustment', value: s.cost - s.budget - 1 } });
    }
    const marked = legal.find(({ row, kind }) =>
      kind === 1 && s.board[s.path.length][row] && legal.some((other) => other.row === row && other.kind === 0));
    if (marked) {
      add({ phase, id: 'K1', correct: [marked.id], misread: [`place-${marked.row}-0`], control: ['wait'],
        accept: { path: ['ok'], equals: true }, effectPath: ['weak'], flip: { key: 'markedStrength', value: 2 } });
    }
    if (!api.step(correct)) throw new Error('Builder witness could not follow the informed route');
    actions.push(correct);
  }
  return { version: 1, fill, seed, actions, cases };
}
