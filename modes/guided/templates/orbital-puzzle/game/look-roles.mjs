export const requirements = [
  ['background', 'orbit-landscape', ['basin', 'greenhouse', 'archive']],
  ['tile', 'orbit-field', ['basin', 'greenhouse', 'archive']],
  ['link', 'orbit-track', ['guide', 'flight', 'preview', 'receiver', 'dock']],
  ['entity', 'orbit-station', ['remote', 'target', 'ready']],
  ['entity', 'orbit-skiff', ['idle', 'work', 'walk', 'celebrate', 'fail', 'react']],
  ['effect', 'orbit-heat'],
  ['effect', 'orbit-move', ['thrust', 'wake', 'handoff', 'pulse']],
  ['effect', 'presentation', ['contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff']],
  ['hint', 'orbit-tag'],
  ['hint', 'orbit-prediction'],
  ['surface', 'mast'],
  ['surface', 'control'],
  ['surface', 'panel'],
  ['surface', 'label'],
  ['meter', 'plate'],
  ['hint', 'label'],
].map(([method, role, states = []]) => ({ method, role, states }));

function chartTag(paint) {
  return (host, descriptor) => {
    const { ctx } = host;
    const { box: { left, top, right, size, subSize }, fontFamily, fontWeight, text, sub } = descriptor;
    ctx.fillStyle = paint(host, descriptor);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    const x = (left + right) / 2;
    ctx.fillText(text, x, top + 4 + size / 2);
    if (sub) {
      ctx.font = `${fontWeight} ${subSize}px ${fontFamily}`;
      ctx.fillText(sub, x, top + 8 + size + subSize / 2);
    }
  };
}

export function withOrbitalRoles(base, painters, declare) {
  const pack = { ...base, resolution: 1 };
  for (const { method, role, states } of requirements) {
    const paint = painters[role];
    if (typeof paint !== 'function') throw new Error('Missing orbital look role: ' + role);
    const entry = pack[method];
    const handler = role === 'orbit-tag' ? chartTag(paint) : paint;
    pack[method] = { ...entry, roles: { ...entry.roles, [role]: declare(handler, states) } };
  }
  return pack;
}
