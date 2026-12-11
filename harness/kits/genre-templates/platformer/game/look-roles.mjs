// Roles requested by the scene and its DOM overlays, independent of any pack.
export const customRoles = {
  background: { courtyard: [], 'near-field': [] },
  entity: { courier: ['idle', 'walk', 'work', 'react', 'celebrate', 'fail'],
    'pickup-dock': ['waiting', 'secured'], checkpoint: [] },
  tile: { gap: [], 'runway-deck': ['launch', 'landing'] },
  link: { 'fall-line': [], 'control-tether': [] },
};
const overlays = {
  surface: { mast: [], plate: [], panel: [] },
  meter: { readout: ['normal', 'warning'] },
  hint: { control: ['ready', 'primary'], label: ['normal', 'warning'], delta: ['gain', 'cost'] },
  effect: { presentation: [] },
};
const list = (definitions) => Object.entries(definitions).flatMap(([method, roles]) =>
  Object.entries(roles).map(([role, states]) => ({ method, role, states })));
export const requirements = list({ ...customRoles, ...overlays });

export function withPlatformerRoles(base, painters, declare) {
  const pack = { ...base };
  for (const { method, role, states } of list(customRoles)) {
    const paint = painters[role];
    if (typeof paint !== 'function') throw new Error('Missing platformer painter: ' + role);
    pack[method] = { ...pack[method], roles: { ...pack[method].roles, [role]: declare(paint, states) } };
  }
  return pack;
}
