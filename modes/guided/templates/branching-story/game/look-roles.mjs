import { role } from './look-packs/_shared/look/index.mjs';

const roles = {
  background: { 'story-room': [], 'story-light': [] },
  entity: {
    'story-person': ['idle', 'work', 'celebrate', 'fail', 'absent', 'portrait'],
    'story-work': ['playing', 'won', 'lost'],
  },
  tile: { 'story-desk': [] },
  link: { 'story-promise': ['bound'] },
  surface: { 'story-proof': ['playing', 'won', 'lost'], mast: [], panel: [] },
  meter: { 'story-reach': [], readout: ['ok', 'danger'] },
  hint: { 'story-target': ['ready', 'available'], control: [], label: [], delta: ['cost'] },
  effect: { presentation: ['contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff'] },
};

export const requirements = Object.entries(roles).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));

export function withStoryRoles(base, painters) {
  const pack = { ...base };
  for (const [method, entries] of Object.entries(roles)) {
    const specialized = Object.entries(entries).map(([name, states]) => {
      const paint = painters[name] ?? base[method].roles[name]?.paint;
      if (!paint) throw new Error('Missing branching story look role: ' + name);
      return [name, role(paint, states)];
    });
    pack[method] = { ...base[method], roles: { ...base[method].roles, ...Object.fromEntries(specialized) } };
  }
  return pack;
}
