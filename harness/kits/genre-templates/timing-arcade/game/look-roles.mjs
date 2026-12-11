export const requirements = [
  { method: 'background', role: 'timing-landscape' },
  { method: 'background', role: 'timing-station' },
  { method: 'background', role: 'timing-foreground', states: ['playing', 'won', 'lost'] },
  { method: 'entity', role: 'timing-instrument', states: ['open', 'ready', 'won', 'lost'] },
  { method: 'entity', role: 'timing-operator', states: ['idle', 'work', 'celebrate', 'fail'] },
  { method: 'entity', role: 'timing-receipt', states: ['open', 'hit', 'miss'] },
  { method: 'link', role: 'timing-link', states: ['track', 'band', 'ready', 'suspension', 'receipt'] },
  { method: 'meter', role: 'timing-meter', states: ['open', 'ready', 'won', 'lost'] },
  { method: 'hint', role: 'timing-marker', states: ['open', 'ready', 'won', 'lost'] },
  { method: 'surface', role: 'timing-tray' },
  { method: 'effect', role: 'timing-payoff', states: ['hit', 'miss', 'won', 'lost'] },
  { method: 'surface', role: 'panel' },
  { method: 'surface', role: 'mast' },
  { method: 'surface', role: 'plate' },
  { method: 'meter', role: 'readout', states: ['normal', 'warning'] },
  { method: 'hint', role: 'control', states: ['ready', 'primary'] },
  { method: 'hint', role: 'label', states: ['normal', 'warning'] },
  { method: 'hint', role: 'delta', states: ['gain'] },
];

export function withTimingRoles(base, painters, role) {
  const pack = { ...base };
  for (const { method, role: name, states = [] } of requirements) {
    const paint = painters[name] ?? base[method].roles[name]?.paint;
    if (!paint) throw new Error('Missing timing look role: ' + name);
    pack[method] = { ...pack[method], roles: { ...pack[method].roles, [name]: role(paint, states) } };
  }
  return pack;
}
