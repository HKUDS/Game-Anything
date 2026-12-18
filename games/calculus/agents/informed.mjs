// Informed driver: from the public observation alone, search the speed line column by column for
// the earliest clean stop on the chalk mark (distance = area under the line, braking at the
// service slope, no speeding in the zone, no passing the red signal), then take its first node.
const DT = 4, ACC = 4, BRAKE = 4;
const area = (v0, v1) => (v0 + v1) * DT / 2;
const posAt = (s0, v0, v1, tau) => s0 + v0 * tau + (v1 - v0) * tau * tau / (2 * DT);
const speedAt = (v0, v1, tau) => v0 + (v1 - v0) * tau / DT;
function reach(s0, v0, v1, x) {
  if (x <= s0) return 0;
  let lo = 0, hi = DT;
  for (let i = 0; i < 48; i += 1) { const mid = (lo + hi) / 2; if (posAt(s0, v0, v1, mid) >= x) hi = mid; else lo = mid; }
  return hi;
}
function clean(o, t0, s0, v0, v1) {
  const s1 = s0 + area(v0, v1);
  if (s1 > o.mark + o.tolGold) return null;
  if (o.hasSignal && s0 <= o.signalAt && s1 > o.signalAt && t0 + reach(s0, v0, v1, o.signalAt) < o.signalClear) return null;
  if (o.hasZone && s1 >= o.zoneFrom && s0 <= o.zoneTo) {
    const ta = reach(s0, v0, v1, o.zoneFrom), tb = s1 <= o.zoneTo ? DT : reach(s0, v0, v1, o.zoneTo);
    if (Math.max(speedAt(v0, v1, ta), speedAt(v0, v1, tb)) > o.zoneLimit + 1e-9) return null;
  }
  return s1;
}
function plan(o) {
  const clearCol = o.hasSignal ? Math.ceil(o.signalClear / DT) : 0;
  const t0col = Math.round(o.time / DT);
  const seen = new Set();
  let layer = [{ s: o.position, v: o.speed, first: null }];
  for (let c = 0; c < 80 && layer.length; c += 1) {
    const col = t0col + c, next = [];
    for (const node of layer) {
      for (let n = Math.max(0, node.v - BRAKE); n <= Math.min(o.vmax, node.v + ACC); n += 2) {
        const s1 = clean(o, col * DT, node.s, node.v, n);
        if (s1 === null) continue;
        const key = `${s1}|${n}|${col + 1 < clearCol ? col + 1 : -1}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const first = node.first ?? n;
        if (n === 0 && Math.abs(s1 - o.mark) <= o.tolGold && s1 !== o.position) return first;
        next.push({ s: s1, v: n, first });
      }
    }
    layer = next;
  }
  return null;
}
export function act({ observation, legal }) {
  const ids = new Set(legal.map((a) => (typeof a === 'string' ? a : a.id)));
  const n = plan(observation);
  if (n !== null && ids.has(`speed-${n}`)) return `speed-${n}`;
  // No clean stop left: shed speed as fast as the service brake allows.
  const lowest = Math.max(0, observation.speed - BRAKE);
  return ids.has(`speed-${lowest}`) ? `speed-${lowest}` : [...ids][0];
}
