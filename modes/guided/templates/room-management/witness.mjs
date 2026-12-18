import { runInNewContext } from 'node:vm';

// These are the shipped three phase IDs. A canonical ten-level receipt would
// claim mechanics this run does not implement.
export function roomWitness(fill, kernel, rules) {
  const seed = 1;
  const window = {};
  runInNewContext(kernel + '\n' + rules, { window });
  const game = window.GAKernel(window.GAME_RULES).api;
  game.reset(seed);
  const actions = [];
  const cases = [];
  while (game.status() === 'playing') {
    const phase = game.phase();
    const { guest, part, queue } = game.state();
    const wanted = queue[guest][part];
    if (!cases.some((entry) => entry.phase === phase)) {
      cases.push({ phase, id: 'K1', at: actions.length, length: 1,
        misread: ['station-' + (wanted + 1) % 3], control: ['wait'],
        accept: { path: ['ok'], equals: true }, effectPath: ['part'],
        conditionPath: ['queue', guest, part], flip: { key: 'stationOffset', value: 1 } });
    }
    const action = 'station-' + wanted;
    if (!game.step(action)) throw new Error('Room witness lost its legal station');
    actions.push(action);
  }
  if (game.status() !== 'won' || cases.length !== 3) throw new Error('Room witness must reach all three phases and win');
  return { version: 1, fill, routes: [{ seed, actions, cases }] };
}
