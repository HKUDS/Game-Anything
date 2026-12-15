export const evidenceRoles = ['exhibit-strip', 'exhibit-log-a', 'exhibit-log-b', 'exhibit-clock'];
export const triggerRoles = ['trigger-a', 'trigger-b', 'trigger-c'];
export const contentRoles = [...evidenceRoles, ...triggerRoles];
const exhibitStates = ['available', 'coached', 'opened', 'locked'];
const triggerStates = ['available', 'locked', 'rejected'];
export const requirements = [
  ['background', 'inquiry-site', ['belfry', 'glasshouse', 'coldroom']],
  ['tile', 'evidence-bench'],
  ['entity', 'incident-signal', ['belfry', 'glasshouse', 'coldroom']],
  ['entity', 'keeper', ['idle', 'work', 'react', 'fail', 'celebrate']],
  ['surface', 'paper-feed'],
  ...evidenceRoles.map((role) => ['surface', role, exhibitStates]),
  ...triggerRoles.map((role) => ['surface', role, triggerStates]),
  ['surface', 'case-docket', ['solved', 'unsolved', 'won', 'lost']],
  ['surface', 'dialog'],
  ['meter', 'case-trace', ['solved', 'unsolved']],
  ['meter', 'readout'],
  ['link', 'evidence-cord'],
  ['hint', 'annotation', ['warning', 'neutral']],
  ['hint', 'control'],
  ['effect', 'presentation-event', ['contact', 'transfer', 'rejected-action', 'state-change', 'terminal-payoff']],
].map(([method, role, states = []]) => ({ method, role, states }));

const dom = new Set(['dialog', 'readout', 'annotation', 'control']);
export function withInvestigationRoles(base, painters, role) {
  const pack = { ...base };
  for (const { method, role: name, states } of requirements) {
    const paint = painters[name] ?? (dom.has(name) ? () => {} : undefined);
    if (typeof paint !== 'function') throw new Error('Missing investigation painter ' + name);
    pack[method] = { ...pack[method], roles: { ...pack[method].roles, [name]: role(paint, states) } };
  }
  return pack;
}
