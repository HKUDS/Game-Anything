export const roomRoles = {
  background: { room: [], 'room-wall': [], 'room-stock': [], ambient: [] },
  tile: { 'room-deck': ['playing', 'won', 'lost'], 'room-counter': ['active', 'idle'] },
  link: { 'room-counter-edge': ['active', 'idle'] },
  entity: {
    'room-person': ['idle', 'walk', 'work', 'react', 'celebrate', 'fail'],
    'room-tool': ['active', 'idle'],
    'room-parcel': ['ready', 'handed-over'],
  },
  surface: { mast: [], plate: [], panel: [] },
  meter: { 'room-readout': ['warning', 'normal'] },
  hint: { 'room-marker': ['active', 'good', 'bad'], 'room-label': ['active', 'idle'] },
  effect: { presentation: ['good', 'bad', 'won', 'lost'] },
};
export const roomLookRequirements = Object.entries(roomRoles).flatMap(([method, roles]) =>
  Object.entries(roles).map(([role, states]) => ({ method, role, states })));
