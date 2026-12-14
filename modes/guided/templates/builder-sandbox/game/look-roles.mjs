export const roles = {
  background: { 'site-landscape': [], 'site-weather': [], 'site-portrait': [] },
  entity: { 'site-prop': ['idle', 'live', 'failed'], 'site-crew': ['idle', 'work', 'react', 'celebrate', 'fail'] },
  tile: { 'site-joint': ['idle', 'next', 'used', 'weak', 'failed'] },
  link: { 'site-route': ['planned', 'open', 'built', 'live', 'failed'] },
  surface: { 'site-panel': [], 'site-piece': ['light', 'heavy', 'undo'] },
  meter: { 'site-counter': ['normal', 'warning'] },
  hint: { 'site-note': ['normal', 'warning', 'pass', 'fail'], 'site-control': [] },
  effect: { 'site-flow': [], presentation: ['contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff'] },
};

export const requirements = Object.entries(roles).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));
