export const painterStates = {
  background: { 'site-distance': [], 'site-air': [] },
  surface: { 'site-board': [], 'site-notebook': [], 'site-result': ['won', 'lost'] },
  tile: { 'site-tile': ['floor', 'pad', 'low', 'high'] },
  link: { 'site-track': [], 'site-bearing': ['clear', 'narrow', 'blocked'] },
  hint: { 'site-landing': ['clear', 'blocked', 'guided'], 'site-sweep': [] },
  meter: { 'site-log': ['pending', 'current', 'recorded', 'missed'] },
  entity: { 'site-rover': ['idle', 'walk', 'react', 'celebrate', 'fail'],
    'site-marker': ['idle', 'active'], 'site-screen': [] },
  effect: { presentation: ['contact', 'rejected-action', 'state-change', 'terminal-payoff'] },
};

export function adaptLook(base, painters) {
  const adapted = { ...base };
  for (const [method, requirements] of Object.entries(painterStates)) {
    const roles = { ...base[method].roles };
    for (const [role, states] of Object.entries(requirements)) {
      const paint = painters[role] ?? (role === 'presentation' ? roles[role]?.paint : undefined);
      if (!paint) throw new Error('Missing grid-tactics look painter: ' + role);
      roles[role] = { paint, states };
    }
    adapted[method] = { ...base[method], roles };
  }
  return adapted;
}
