// Compare timings using only the last counts, public forecast and queue readings.
// Estimate each block's peak occupancy over the next ten minutes.
const LANES = [2, 2, 1, 1];

function cost(j, k, cycle, share, offset) {
  const wave = Math.cos(2 * Math.PI * (offset - j.travel) / cycle);
  let loss = 0;
  for (let i = 0; i < LANES.length; i++) {
    const green = (1 - 8 / cycle) * (i < 2 ? share : 100 - share) / 100;
    const cap = 1800 * LANES[i] * green;
    const flow = i < 2 ? j.forecast[i] : Math.max(j.forecast[i], j.flows[i]);
    const residual = Math.max(0, j.queues[i] + (flow - cap) / 6);
    let arrivals = green;
    if (i === 0 && k > 0) arrivals += wave * (wave > 0 ? 0.92 - green : 0.85 * green);
    const fill = (residual + (1 - arrivals) * flow * cycle / 3600) / (LANES[i] * j.storage[i]);
    // Protect short blocks and leave capacity for unexpected arrivals.
    loss += fill ** 4 + 20 * Math.max(0, fill - 0.9) ** 2 + (flow / cap) ** 8 + residual / LANES[i];
  }
  return loss;
}

export function act({ observation: o, legal }) {
  if (!o.changes) return 'run';
  const ids = new Set(legal.map(a => typeof a === 'string' ? a : a.id));
  let best = Infinity, action = 'run';
  // The cycle is shared. For each reachable cycle, allocate remaining
  // adjustments among junctions, keeping the cheapest plan at each cost.
  for (let c = -o.changes; c <= o.changes; c++) {
    const cycle = o.cycle + 10 * c;
    const first = c > 0 ? 'cycle-up' : c < 0 ? 'cycle-down' : null;
    if (cycle < 40 || cycle > 150 || (first && !ids.has(first))) continue;
    let plans = [{ left: o.changes - Math.abs(c), loss: 0, first }];
    for (const [k, j] of o.junctions.entries()) {
      if (!j.open) continue;
      const next = [];
      for (const plan of plans) {
        for (let s = -plan.left; s <= plan.left; s++) {
          const share = j.share + 5 * s;
          if (share < 25 || share > 80) continue;
          const spare = plan.left - Math.abs(s);
          const range = k ? spare : 0;
          for (let a = -range; a <= range; a++) {
            const left = spare - Math.abs(a);
            const loss = plan.loss + cost(j, k, cycle, share, j.offset + 5 * a);
            if (next[left] && next[left].loss <= loss) continue;
            const move = s ? (s > 0 ? 'main-' : 'cross-') + k : a ? (a > 0 ? 'late-' : 'early-') + k : null;
            next[left] = { left, loss, first: plan.first || move };
          }
        }
      }
      plans = next.filter(Boolean);
    }
    for (const plan of plans) {
      if (plan.loss < best && ids.has(plan.first || 'run')) {
        best = plan.loss;
        action = plan.first || 'run';
      }
    }
  }
  return action;
}

export function reset() {}
export default { act, reset };
