export const yardRoles = {
  background: { yard: [] },
  link: { belt: ['idle', 'running'], coverage: ['installed', 'guide'] },
  tile: { pad: ['idle', 'ready'] },
  entity: {
    intake: [], receiver: ['playing', 'won', 'lost'], machine: ['installed', 'upgraded'],
    worker: ['idle', 'work', 'fail', 'celebrate'], portrait: ['idle'], cargo: ['moving', 'caught'],
  },
  hint: { focus: ['ready'] },
  effect: { spill: ['leaked'], trace: ['caught'] },
};

export const presentationStates = ['accepted', 'won', 'lost'];
export const requirements = [
  ...Object.entries(yardRoles).flatMap(([method, roles]) =>
    Object.entries(roles).map(([role, states]) => ({ method, role, states }))),
  ...['mast', 'panel', 'plate'].map((role) => ({ method: 'surface', role })),
  { method: 'meter', role: 'readout', states: ['normal', 'warning'] },
  { method: 'hint', role: 'control', states: ['ready', 'primary'] },
  { method: 'hint', role: 'label' },
  { method: 'hint', role: 'delta', states: ['gain', 'cost'] },
  { method: 'effect', role: 'presentation', states: presentationStates },
];
