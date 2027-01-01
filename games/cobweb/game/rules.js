const levels = [
  // Delay, combined response, price sensitivity, cost per pig
  [2, 1.2, 0.1, 180],
  [3, 1.7, 0.14, 188],
  [4, 2.1, 0.18, 192],
  [5, 2.6, 0.21, 196],
  [6, 3, 0.24, 198],
  // Level 6 uses only the last quote. The supply gap shrinks by 3 × 0.28 per cycle.
  [6, 3, 0.28, 200, true],
  [7, 4.2, 0.31, 202],
  [8, 4.6, 0.35, 198],
  [10, 5.1, 0.4, 200],
  [3, 5.8, 0.47, 200],
];
// One price memory per farm, measured in completed or current monthly quotes.
const windows = [1, 2, 3, 4, 5, 6, 9, 12, 18];
const sum = (list) => list.reduce((a, b) => a + b, 0);
/** Build an independent market. A finite limit closes purchases before the last sale. */
function createMarket(delay = 6, initialSlope = 0.3, limit = Infinity, cost = 180, lastPriceOnly = false) {
  const queue = Array.from({ length: delay }, (_, i) => ({
    own: limit === Infinity ? 100 : 83,
    rivals: windows.map((_, j) => 83 + Number(limit === Infinity && (j + i * 3) % 9 < 3)),
    born: i - delay,
  }));
  const balances = windows.map(() => 100000);
  let cash = 100000;
  const history = [];
  // The head of the queue sets this month’s supply before any farm can react.
  function record(slope) {
    const { own, rivals } = queue[0];
    const supply = own + sum(rivals);
    const delta = slope * (1000 - supply);
    // Beyond ±50 euros the extra change approaches 130, bounding prices at 20 and 380.
    const excess = Math.max(0, Math.abs(delta) - 50);
    const change = Math.min(50, Math.abs(delta)) + (130 * excess) / (130 + excess);
    const price = 200 + Math.sign(delta) * change;
    history.push({
      month: history.length,
      supply,
      price,
      cash,
      own,
      // Snapshot individual accounts before the next settlement mutates them.
      balances: [...balances],
      rivalCash: sum(balances) / 9,
      best: Math.max(...balances),
    });
  }
  record(initialSlope);
  // Settle all sales at one price, then enqueue orders for delivery after the delay.
  function step(own, reaction, slope) {
    const current = history.at(-1);
    if (current.month >= limit) return;
    // Orders arriving at or after the deadline would have a cost but no sale.
    const buying = current.month + delay < limit;
    if (!buying) own = 0;
    const sold = queue.shift();
    cash += sold.own * current.price - own * cost;
    // Round the adjustment toward zero so whole animals do not sustain a two-cycle.
    const adjustment = Math.trunc((reaction * (current.price - 200)) / windows.length);
    const rivals = windows.map((size, i) => {
      // Early in a run, average only observed prices rather than padding missing months.
      let order = 100 + adjustment;
      if (!lastPriceOnly) {
        const prices = history.slice(-size).map((row) => row.price);
        const forecast = sum(prices) / prices.length;
        order = Math.round(100 + (reaction * (forecast - 200)) / 9);
      }
      order = buying ? Math.max(0, order) : 0;
      balances[i] += sold.rivals[i] * current.price - order * cost;
      return order;
    });
    queue.push({ own, rivals, born: current.month });
    record(slope);
  }
  return { history, step, queue, limit, cost, lastPriceOnly };
}
if (typeof module !== 'undefined') module.exports = { levels, createMarket };
