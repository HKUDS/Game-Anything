export const conveyorRoles = {
  background: { 'conveyor-floor': [] },
  entity: {
    'conveyor-worker': ['idle', 'celebrate', 'fail', 'react'],
    'conveyor-bin': ['back', 'front'],
    'conveyor-gate': ['idle', 'ready', 'moving', 'locked'],
    'conveyor-hopper': [],
    'conveyor-payload': ['live', 'sorted', 'missed', 'transfer'],
  },
  link: { 'conveyor-belt': [], 'conveyor-chute': ['idle', 'queued', 'active'] },
  meter: { 'conveyor-dial': [], 'conveyor-quota': ['ok', 'caution', 'danger'] },
  hint: { 'conveyor-cutoff': ['ready', 'warning'], 'conveyor-readout': [], 'conveyor-prompt': [] },
  surface: { 'conveyor-control': ['idle', 'active', 'queued'], 'conveyor-panel': [] },
  effect: { 'conveyor-feedback': ['sorted', 'missed', 'won', 'lost'] },
};

export const requiredRoles = Object.entries(conveyorRoles).flatMap(([method, roles]) =>
  Object.entries(roles).map(([role, states]) => ({ method, role, states })));
