// Canvas and DOM share role names. Geometry and affordances belong to the scene.
export const requirements = [
  ['background', 'expedition'],
  ['entity', 'crew', ['idle', 'walk', 'work', 'fail', 'celebrate']],
  ['entity', 'lead'],
  ['entity', 'hazard', ['wind', 'stone', 'dark', 'ledge']],
  ['tile', 'terrain'],
  ['link', 'route-line', ['trail', 'cleared', 'safe', 'risky']],
  ['surface', 'table'],
  ['surface', 'route-map'],
  ['surface', 'card-stack'],
  ['surface', 'card-art'],
  ['surface', 'card', ['available', 'coached']],
  ['meter', 'condition'],
  ['hint', 'route-stop'],
  ['hint', 'intent'],
  ['effect', 'presentation', ['contact', 'transfer', 'state-change', 'terminal-payoff']],
].map(([method, role, states = []]) => ({ method, role, states }));

export function withRogueliteRoles(base, painters, declare) {
  const pack = { ...base };
  for (const { method, role, states } of requirements) {
    const paint = painters[role];
    if (typeof paint !== 'function') throw new Error('Missing card-roguelite look role: ' + role);
    pack[method] = { ...pack[method], roles: { ...pack[method].roles, [role]: declare(paint, states) } };
  }
  return pack;
}
