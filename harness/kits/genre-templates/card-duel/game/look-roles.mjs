export const cardRole = (rule) => rule === 'K1' ? 'duel-card' : 'duel-card-' + rule.toLowerCase();

// These are the visual cues and states the duel supplies to each adapter.
export const requirements = [
  ['background', 'duel-hall'],
  ['entity', 'duel-terminal'],
  ['entity', 'duel-rival', ['idle', 'work', 'react']],

  ['link', 'duel-wire', ['series', 'parallel']],
  ['surface', 'duel-glyph', ['K1', 'K2', 'K3', 'K4']],
  ['surface', 'duel-certificate', ['won', 'lost', 'draw']],
  ['surface', 'duel-card', ['available', 'coached', 'unavailable', 'spent']],
  ['surface', 'duel-seal'],
  ['surface', 'duel-table'],
  ['surface', 'duel-dialog'],
  ['entity', 'duel-hands', ['idle', 'react']],
  ['meter', 'duel-scale'],
  ['meter', 'duel-readout'],
  ['hint', 'duel-prompt'],
  ['hint', 'duel-label'],
  ['effect', 'duel-lock'],
].map(([method, role, states = []]) => ({ method, role, states }));

export function withCardDuelRoles(base, painters, declare) {
  const pack = { ...base };
  for (const { method, role, states } of requirements) {
    if (!pack[method]) pack[method] = { fallback: () => {}, roles: {} };
    const paint = painters[role];
    if (typeof paint !== 'function') throw new Error('Missing Card Duel look role: ' + role);
    pack[method] = { ...pack[method], roles: { ...pack[method].roles, [role]: declare(paint, states) } };
  }
  return pack;
}
