// Canvas roles and DOM treatments used by the forecast stage and the settlement ledger.
export const requirements = [
  ['background', 'forecast-yard'], ['background', 'forecast-air'],
  ['entity', 'forecast-instrument', ['playing', 'won', 'lost']],
  ['entity', 'forecast-bench'], ['entity', 'forecast-mast'],
  ['entity', 'forecast-keeper', ['idle', 'work', 'celebrate', 'fail']],
  ['entity', 'forecast-flag'], ['entity', 'forecast-sample'], ['link', 'forecast-cord'],
  ['surface', 'forecast-stock'], ['surface', 'forecast-decision', ['ready']],
  ['surface', 'panel'], ['surface', 'mast'],
  ['meter', 'forecast-trace'], ['meter', 'forecast-record'], ['meter', 'forecast-trust', ['ok', 'danger']],
  ['hint', 'label', ['online', 'offline']], ['hint', 'plate', ['neutral', 'success', 'danger']],
  ['hint', 'forecast-stamp', ['success', 'danger']],
  ['effect', 'presentation', ['filed', 'success', 'danger', 'won', 'lost']],
].map(([method, role, states = []]) => ({ method, role, states }));

export function withForecastRoles(base, painters, declare) {
  const pack = { ...base };
  for (const { method, role, states } of requirements) {
    const paint = painters[role];
    if (!paint) throw new Error('Missing forecast look role: ' + role);
    const layer = pack[method];
    pack[method] = { ...layer, roles: { ...layer.roles, [role]: declare(paint, states) } };
  }
  return pack;
}
