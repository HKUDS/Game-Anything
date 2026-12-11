import { chooseAction } from './agents/policy.mjs';

// The five-room course predates the canonical ten-level structure. These stock
// branches are per room, including rooms that share the same public beat ID.
export function courseWitness(engine, fill, seed = 1) {
  const G = engine.api;
  const actions = [];
  const cases = [];
  G.reset(seed);
  while (G.status() === 'playing' && actions.length < 120) {
    const S = engine.S;
    const action = chooseAction({ observation: engine.def.env.observe(S), legal: G.legalActions() });
    const { round } = S;
    const at = actions.length;
    const phase = G.phase();
    if (S.ground === 1 && S.vx > 0 && !cases.some((row) => row.room === round && row.id === 'K2')) {
      cases.push({ id: 'K2', room: round, phase, at, length: 1, actions: ['wait'],
        misread: ['jump'], control: ['run'], effectPath: ['vx'], flip: { key: 'brake', value: 0 } });
    }
    const takeoff = action === 'jump' && G.actionTags(action).includes('K1:follow');
    G.step(action);
    actions.push(action);
    if (takeoff) cases.push({ id: 'K1', room: round, phase, at, length: 0,
      control: ['run'], effectPath: ['y'], aggregate: 'peak', flip: { key: 'jump', value: 0 } });
    if (engine.S.events.includes('land')) {
      const landing = cases.findLast((row) => row.room === round && row.id === 'K1');
      if (landing && !landing.length) {
        landing.actions = actions.slice(landing.at);
        landing.length = landing.actions.length;
        landing.misread = landing.actions.map(() => 'wait');
      }
    }
  }
  if (G.status() !== 'won' || cases.length !== engine.def.config.rounds * 2 || cases.some((row) => !row.length)) {
    throw new Error('The platformer witness needs a legal winning route and two completed cases per room');
  }
  return { version: 1, fill, routes: [{ seed, actions, cases }] };
}
