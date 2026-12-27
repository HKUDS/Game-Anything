const PERIOD_S = 600;
const SAT = 1800;
const SPEED = 50 / 3.6;
const T_H = PERIOD_S / 3600;
const LANES = [2, 2, 1, 1];
const JUNCTIONS = [
    { id: 'oak', opens: 0, blocks: [260, 230, 100, 95], link: 0 },
    { id: 'elm', opens: 3, blocks: [190, 230, 95, 100], link: 190 },
    { id: 'pine', opens: 7, blocks: [200, 260, 100, 95], link: 200 },
  ];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mod = (x, m) => ((x % m) + m) % m;
const travel = (k) => JUNCTIONS[k].link / SPEED;
const idealOffset = (k, C) => mod(Math.round(travel(k)), C);
const circ = (a, b, C) => { const d = mod(a - b, C); return Math.min(d, C - d); };
function arrivalsOnGreen(S, k, lambda) {
    if (k === 0 || !S.junctions[k - 1].open) return lambda;
    const C = S.cycle;
    const a = Math.cos(2 * Math.PI * circ(S.junctions[k].offset, idealOffset(k, C), C) / C);
    return a >= 0 ? lambda + a * (0.92 - lambda) : lambda * (1 + 0.85 * a);
  }
function approach(S, k, i, v, g) {
    const C = S.cycle;
    const lambda = g / C;
    const cap = SAT * LANES[i] * lambda;
    const X = v / cap;
    const P = i === 0 ? arrivalsOnGreen(S, k, lambda) : lambda;
    const PF = clamp((1 - P) / (1 - lambda), 0.15, 1.8);
    const d1 = 0.5 * C * (1 - lambda) ** 2 / (1 - Math.min(1, X) * lambda);
    const d2 = 900 * T_H * ((X - 1) + Math.sqrt((X - 1) ** 2 + 4 * X / (cap * T_H)));
    const arrivals = v * T_H;
    const q1 = Math.max(0, S.junctions[k].queues[i] + arrivals - cap * T_H);
    const peak = (q1 + (1 - P) * v * C / 3600) / LANES[i];
    return { cap, X, P, PF, d1, d2, q1, peak, arrivals };
  }

// One cycle of the traffic model. Reuse the same capacity decision for two goals.
export function dispatch(theme, initial = 80) {
  if (!['harbour', 'rescue'].includes(theme) || !Number.isFinite(initial) || initial < 0) throw Error('Invalid dispatch');
  let waiting = initial;
  return {
    goal: theme === 'rescue' ? 'Clear the evacuation queue' : 'Keep peak per lane below 40 while saving dock time',
    step(seconds) {
      if (!Number.isFinite(seconds) || seconds <= 0 || seconds >= 90) throw RangeError('Allocate between 0 and 90 seconds, exclusive');
      const { q1, peak } = approach({ cycle: 90, junctions: [{ queues: [waiting] }] }, 0, 0, 1800, seconds);
      waiting = q1;
      return { waiting, peak, spare: 90 - seconds, success: theme === 'rescue' ? !waiting : peak < 40 && seconds <= 55 };
    },
  };
}
