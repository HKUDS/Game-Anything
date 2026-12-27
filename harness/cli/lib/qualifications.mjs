// A requested capability adds evidence. Absence never earns a badge.
export const capabilityGates = Object.freeze({
  agents: ['agent'],
  environment: ['env'],
  determinism: ['determinism'],
  training: ['env', 'coverage', 'mastery'],
  harness: ['launch', 'render', 'input', 'controls', 'restart', 'coreLoop'],
  teaching: ['groundTruth', 'spec'],
  audio: ['audio'],
});

export function nativePlayer(m) {
  return m.play !== undefined || (!!m.entry && m.env === undefined && !m.inputWitness &&
    m.claims?.harness !== true && !m.workflow && (m.claims?.agents === false || (!m.playtest && m.pipeline !== 2)));
}

export function requestedCapabilities(m) {
  const c = m.claims ?? {};
  const implicit = !nativePlayer(m);
  return {
    agents: c.agents === true || (implicit && !!m.env && c.agents !== false),
    environment: m.env !== undefined || c.environment === true,
    determinism: c.determinism === true || (implicit && !!m.env && c.agents !== false),
    training: c.training === true || !!m.mastery || (implicit && !!m.env && c.agents !== false),
    harness: c.harness === true || implicit,
    teaching: c.knowledge === true || (implicit && !!m.knowledgeGoal && c.knowledge !== false),
    audio: c.audio === true || !!m.audio,
  };
}

export function playerSuites(m) {
  const requested = requestedCapabilities(m);
  const names = new Set(['packageSafety', 'assets', 'player']);
  for (const [key, gates] of Object.entries(capabilityGates)) {
    if (requested[key]) for (const gate of gates) names.add(gate);
  }
  if (m.inputWitness) names.add('input');
  if (m.style?.pack) names.add('art');
  if (m.workflow) names.add('production');
  return [...names];
}

/** Distribution-safe checks of the ordinary player path, without extra capability claims. */
export function basicSuites(manifest) {
  return ['packageSafety', 'assets', ...(nativePlayer(manifest) ? ['player']
    : ['launch', 'render', 'input', 'controls', 'restart', 'coreLoop'])];
}

export function verdict(suites, names) {
  const rows = names.map(name => suites?.[name]);
  if (rows.some(row => row?.status === 'FAIL')) return 'FAIL';
  if (rows.some(row => row?.status === 'NOT_RUN' &&
    ['startup_timeout', 'launch_failed', 'not_installed', 'unknown_engine'].includes(
      row.details?.reason ?? row.details?.browser?.reason))) return 'ENVIRONMENT_ERROR';
  if (rows.some(row => row?.status === 'PENDING')) return 'PENDING';
  return rows.length && rows.every(row => row?.status === 'PASS') ? 'PASS' : 'NOT_RUN';
}

export function qualifications(manifest, report) {
  const suites = report.suites;
  const requested = requestedCapabilities(manifest);
  const capabilities = Object.fromEntries(Object.entries(capabilityGates).map(([key, gates]) =>
    [key, requested[key] ? verdict(suites, key === 'agents' && !nativePlayer(manifest) ? ['coreLoop'] : gates) : 'NOT_APPLICABLE']));
  const player = nativePlayer(manifest);
  return {
    safety: verdict(suites, ['packageSafety', 'assets']),
    playability: verdict(suites, player ? ['player'] : ['launch', 'render', 'input', 'controls', 'restart', 'coreLoop']),
    // Only the registry has all the external approvals, including the maintainer.
    review: 'PENDING',
    capabilities,
  };
}

export function basicQualifications(manifest, report) {
  const measured = qualifications(manifest, report);
  const requested = requestedCapabilities(manifest);
  return { safety: measured.safety, playability: measured.playability, review: 'PENDING',
    capabilities: Object.fromEntries(Object.keys(capabilityGates).map((name) =>
      [name, requested[name] ? 'NOT_RUN' : 'NOT_APPLICABLE'])) };
}

export function requiredCapabilities(entry) {
  return [...new Set([...(entry.capabilities?.length ? ['environment', 'determinism', 'training'] : []),
    ...(entry.verification.targets ?? [])])];
}

export function downgradeProblems(previous, next) {
  if (!previous) return [];
  const problems = [];
  if (previous.verification.level === 'reviewed' && next.verification.level !== 'reviewed') {
    problems.push('cannot downgrade a reviewed listing');
  }
  if (previous.verification.level === 'auto' && next.verification.level === 'basic') problems.push('cannot downgrade an auto listing to basic');
  for (const target of requiredCapabilities(previous)) {
    if (!requiredCapabilities(next).includes(target)) problems.push('cannot remove required verification target ' + target);
  }
  for (const id of previous.capabilities) {
    if (!next.capabilities.includes(id)) problems.push('cannot remove published capability ' + id);
  }
  return problems;
}
