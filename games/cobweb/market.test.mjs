import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const { createMarket, levels } = runInNewContext(
  readFileSync(new URL('game/rules.js', import.meta.url), 'utf8') + ';({createMarket,levels})',
);
// One winning monthly order per level. These are regression cases, not optimal strategies.
const quantities = [150, 150, 125, 110, 100, 100, 90, 100, 100, 100];
assert.equal(levels.length, 10);
levels.forEach(([delay, response, slope, cost], index) => {
  const market = createMarket(delay, slope, 120, cost);
  // The extra step must be ignored. The initial quote plus 120 settlements remain.
  for (let i = 0; i < 121; i++) market.step(quantities[index], response, slope);
  assert.equal(market.history.length, 121);
  const end = market.history.at(-1);
  assert.ok(end.cash > end.best);
  assert.ok(market.queue.every((c) => !c.own && c.rivals.every((n) => n === 0)));
  // Check each historical leader independently of the final ranking.
  for (const row of market.history) {
    assert.equal(row.best, Math.max(...row.balances));
    assert.equal(row.rivalCash, row.balances.reduce((a, b) => a + b) / 9);
  }
});
// The free lab must keep trading past the campaign deadline.
const lab = createMarket();
for (let i = 0; i < 150; i++) lab.step(100, 4, 0.3);
assert.equal(lab.history.length, 151);
assert.ok(new Set(lab.history.at(-1).balances).size > 1);
