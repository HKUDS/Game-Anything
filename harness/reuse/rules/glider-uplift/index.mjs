function ground(T, x) {
    let g = T.base + T.a1 * Math.sin(x / 2300 + T.p1) + T.a2 * Math.sin(x / 970 + T.p2) + T.a3 * Math.sin(x / 5100 + T.p3);
    if (T.ridgeH) {
      const d = (x - T.ridgeX) / 700;
      g += T.ridgeH * Math.exp(-d * d);
    }
    // Both airfields sit on flat ground; the home field lies in a broad valley.
    const reachOut = [[0, 600, 500], [T.goal, 900, 2600]];
    for (const [fx, flat, ramp] of reachOut) {
      const d = Math.abs(x - fx);
      if (d < flat + ramp) {
        const k = d < flat ? 1 : 1 - (d - flat) / ramp;
        g = g * (1 - k) + T.field * k;
      }
    }
    return g;
  }
function strength(S, th, t) {
    const age = t - th.tb;
    if (age < 0 || age > th.L) return 0;
    const u = age / th.L;
    const env = u < 0.25 ? u / 0.25 : u < 0.7 ? 1 : (1 - u) / 0.3;
    // Thermals fade over the last 30% of the day's light; on a short day the deadline comes first.
    const late = (S.tDusk - t) / S.tDusk;
    const dayF = late < 0.3 ? 0.35 + 0.65 * (late / 0.3) : 1;
    return th.W * env * dayF;
  }
export function create(){return {ground,strength,dispose(){}}}
