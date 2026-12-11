import { createContext, runInContext } from 'node:vm';

// These branches describe the shipped six cases. The canonical ten-level structure needs
// two further mechanics before its receipt can be attached.
export function investigationWitness(fill, kernelSource, rules) {
  const context = createContext({ window: {} });
  runInContext(kernelSource + '\n' + rules, context);
  const { GAKernel, GAME_RULES } = context.window;
  const { api } = GAKernel(GAME_RULES);
  const seed = 1, actions = [], cases = [];
  api.reset(seed);
  const play = (moves) => {
    for (const id of moves) {
      if (!api.step(id)) throw new Error('Illegal investigation witness action ' + id);
      actions.push(id);
    }
  };
  const [lower, upper] = GAME_RULES.config.window;
  while (api.status() === 'playing') {
    const { round, record: { primary, event, offset, field } } = api.state();
    const correctIndex = field.findIndex((stamp) => event - stamp + offset >= lower && event - stamp + offset <= upper);
    const rawIndex = field.findIndex((stamp) => event - stamp >= lower && event - stamp <= upper);
    const correct = 'accuse-' + correctIndex;
    const phase = 'case-' + (round + 1);
    const accept = { path: ['verdict'], equals: correctIndex };
    const effectPath = ['ruling'];
    play(['inspect-0', 'inspect-1', 'inspect-2', 'inspect-3']);
    cases.push({ phase, id: 'K1', at: actions.length, length: 2, misread: ['link-' + (3 - primary), correct],
      control: ['wait'], accept, effectPath, conditionPath: ['record', 'primary'],
      flip: { key: 'invertSource', value: true } });
    play(['link-' + primary]);
    cases.push({ phase, id: 'K2', at: actions.length, length: 1, misread: ['accuse-' + rawIndex],
      control: ['wait'], accept, effectPath, conditionPath: ['record', 'offset'],
      flip: { key: 'offsetScale', value: 0 } });
    play([correct, 'next']);
  }
  if (api.status() !== 'won') throw new Error('Investigation witness does not reach a win');
  return { version: 1, fill, routes: [{ seed, actions, cases }] };
}
