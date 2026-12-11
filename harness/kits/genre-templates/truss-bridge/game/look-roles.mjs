import { role } from './look-packs/_shared/look/index.mjs';

export const roles = {
  background: { 'bridge-valley': [], 'bridge-weather': [] },
  tile: { 'bridge-support': ['bank', 'pier'], 'bridge-joint': [] },
  link: { 'bridge-member': ['fitted', 'empty', 'broken'] },
  entity: { 'bridge-cart': ['rolling', 'falling'], 'bridge-crew': [] },
  hint: { 'bridge-force': ['pull', 'push'], 'bridge-flag': ['ready', 'cleared'], 'bridge-axle': [],
    control: ['ready', 'primary'], label: ['normal', 'warning'], delta: ['gain', 'cost'] },
  effect: { 'bridge-failure': [], presentation: [] },
  surface: { panel: [], plate: [], mast: [] },
  meter: { readout: ['normal', 'warning'] },
};

export function withBridgeRoles(base, painters) {
  const pack = { ...base };
  for (const [method, entries] of Object.entries(roles)) {
    const painted = { ...base[method].roles };
    for (const [name, states] of Object.entries(entries)) {
      if (!name.startsWith('bridge-')) continue;
      if (!Object.hasOwn(painters, name)) throw new Error('Missing truss-bridge look role: ' + name);
      painted[name] = role(painters[name], states);
    }
    pack[method] = { ...base[method], roles: painted };
  }
  return pack;
}
