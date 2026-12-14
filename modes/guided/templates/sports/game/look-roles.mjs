const roles = {
  background: { 'sports-venue': [], 'sports-pennant': [] },
  tile: { 'sports-ice': [], 'sports-house': [] },
  entity: { 'sports-athlete': ['idle', 'work', 'walk', 'react', 'celebrate', 'fail'],
    'sports-stone': ['active', 'resting', 'counting'] },
  link: { 'sports-marking': ['center', 'tee', 'back', 'hog'], 'sports-path': ['forecast', 'trail'] },
  hint: { 'sports-stop': ['coast', 'sweep', 'hard'], label: ["normal", "warning"], control: ["ready", "primary"], delta: ["cost"] },
  meter: { readout: ["normal", "warning"] },
  surface: { mast: [], plate: [], panel: [] },
  effect: { 'sports-response': ['released', 'contact', 'success', 'mistake', 'won', 'lost', 'draw'],
    'sports-finale': ['won', 'lost', 'draw'] },
};

export const sportsLookRoles = Object.entries(roles).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));
