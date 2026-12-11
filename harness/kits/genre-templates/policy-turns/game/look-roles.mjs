export const lookRoles = {
  background: { 'policy-landscape': [] },
  entity: { 'policy-site': ['normal', 'warning', 'won', 'lost'], 'policy-instrument': ['ready', 'queued', 'won', 'lost'],
    'policy-mast': ['ready', 'idle'], 'policy-crew': ['idle', 'work', 'react'] },
  link: { 'policy-duct': ['queued', 'settled'], 'policy-rail': ['ready', 'queued'] },
  meter: { 'policy-column': ['normal', 'warning'], 'policy-trace': [] },
  hint: { 'policy-glyph': [], 'policy-selection': ['queued', 'won', 'lost'] },
  effect: { 'policy-response': [] },
};
