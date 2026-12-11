// Canvas roles and DOM treatments exercised by the stock story scene.
const storyRoles = [
  ['background', 'chamber', 'ward archive dome'],
  ['background', 'standards'],
  ['entity', 'delegate', 'idle work celebrate fail react walk'],
  ['entity', 'door', 'closed short'],
  ['entity', 'lantern', 'lit dark'],
  ['entity', 'lectern'],
  ['entity', 'petition', 'closed open won lost'],
  ['meter', 'seats', 'normal warning'],
  ['surface', 'story-seal', 'won lost'],
  ['surface', 'speech'],
  ['surface', 'story-panel'],
  ['hint', 'speech-mark'],
  ['effect', 'story-response', 'gain cost won lost'],
].map(([method, role, states]) => ({ method, role, states: states?.split(' ') ?? [] }));

export const requirements = [
  ...storyRoles,
  { method: 'surface', role: 'mast' },
  { method: 'surface', role: 'plate' },
  { method: 'meter', role: 'readout', states: ['normal', 'warning'] },
  { method: 'hint', role: 'control', states: ['ready', 'primary'] },
  { method: 'hint', role: 'delta', states: ['gain', 'cost'] },
];

export const criticalRoles = ['petition', 'delegate', 'door', 'lectern'];

export function withStoryRoles(base, painters) {
  const pack = { ...base };
  for (const { method, role, states } of storyRoles) {
    const paint = painters[role];
    if (typeof paint !== 'function') throw new TypeError('Missing Story RPG look role: ' + role);
    const prior = pack[method];
    pack[method] = { ...prior, roles: { ...prior.roles, [role]: { paint, states } } };
  }
  return pack;
}
