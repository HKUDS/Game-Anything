// Informed baseline: forecast-based Taylor rule (Taylor 1993) with consistent guidance.
// Sees only the public observation: projects core inflation and unemployment two meetings out
// from the visible numbers and the rate moves already in the pipe, then moves toward the rule.
const TARGET = 2, RSTAR = 2, USTAR = 4.5;
export function reset() {}
function prescription(o) {
  let gap = (USTAR - o.unemployment) / 0.5;
  let core = o.core;
  // Reconstruct past nominal rates from the visible move history. Use
  // today's expectations as an estimate of the earlier real-rate deflator.
  const rates = [o.rate];
  for (const delta of [...o.pipe].reverse()) rates.unshift(rates[0] - delta);
  while (rates.length < 4) rates.unshift(rates[0]);
  const shock = o.news === 'crash' ? -1.1 : o.news === 'boom' || o.news === 'minister' ? 0.95 : 0;
  for (let i = 0; i < 2; i++) {
    const lag = (rates[i] + rates[i + 1]) / 2 - o.expectations;
    core = 0.68 * core + 0.32 * o.expectations + 0.28 * gap;
    gap = 0.75 * gap - 0.8 * (lag - RSTAR) + (i ? 0 : shock);
  }
  return RSTAR + core + 0.5 * (core - TARGET) + 0.5 * gap;
}
export function act({ observation: o, legal }) {
  const ids = legal.map((a) => a.id);
  const need = prescription(o) - o.rate;
  if (o.stage === 'press') return need >= 0.25 ? 'say-tighten' : need <= -0.25 ? 'say-ease' : 'say-steady';
  let pick = need >= 0.375 ? 'hike-50' : need >= 0.125 ? 'hike-25' : need <= -0.375 ? 'cut-50' : need <= -0.125 ? 'cut-25' : 'hold';
  // Never break last month's word.
  if (o.promise === 'tighten' && pick.startsWith('cut')) pick = 'hold';
  if (o.promise === 'ease' && pick.startsWith('hike')) pick = 'hold';
  if (!ids.includes(pick)) pick = ids.includes(pick.replace('50', '25')) ? pick.replace('50', '25') : 'hold';
  return pick;
}
