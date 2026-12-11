export const roles = {
  background: { 'breeding-house': [], 'breeding-air': [] },
  entity: { 'breeding-specimen': ['resting', 'selected', 'sample', 'in-transit'],
    'breeding-patron': ['idle', 'react', 'celebrate', 'fail'] },
  tile: { 'breeding-cradle': ['empty', 'occupied', 'selected'] },
  link: { 'breeding-pair': ['crossing'] },
  surface: { 'breeding-rail': [], 'breeding-order': ['normal', 'warning'],
    'breeding-layout': [], mast: [], panel: [], plate: [] },
  meter: { readout: ['normal', 'warning'] },
  hint: { control: ['ready', 'primary'], label: ['normal', 'warning'], delta: ['gain', 'cost'] },
  effect: { presentation: [], 'breeding-hatch': ['matching', 'other'] },
};

export const requirements = Object.entries(roles).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));
