const V_MAX = 180;
const V_STEP = 20;
const POLAR = { a: 1.583e-4, v0: 78, s0: 0.62 };
const MC = 1.0;
const sink = (V) => POLAR.a * (V - POLAR.v0) ** 2 + POLAR.s0;
function speedToFly(S, w) {
    let best = 100;
    let bestCost = Infinity;
    for (let V = 80; V <= V_MAX; V += V_STEP) {
      const ground = V / 3.6 + S.wind;
      if (ground <= 1) continue;
      const cost = (sink(V) - w + MC) / ground;
      if (cost < bestCost) {
        bestCost = cost;
        best = V;
      }
    }
    return best;
  }
export { speedToFly };
