import { simulate } from './simulation.mjs';
export { start, step, run } from './simulation.mjs';
import { gameCommand } from './controller.mjs';
export { choose, playGame, replayGame, compareGames } from './controller.mjs';
export function execute(action, input, dir, packet, trusted, informed) {
  if (
    ['play', 'replay'].includes(action) &&
    ['ga.browser-controller/1', 'ga.browser-session/1'].includes(input.schema)
  )
    return import('./browser-games.mjs').then(({ browserCommand }) =>
      browserCommand(action, input, dir, trusted, informed),
    );
  if (action === 'compare' || action === 'play' || (action === 'replay' && input.schema === 'ga.session/1'))
    return gameCommand(action, input, dir, trusted, informed, packet);
  return simulate(action, input);
}
