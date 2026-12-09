// Knowledge ablation of the informed baseline: identical, EXCEPT it does not
// know the CHAINED base (K3/K5).
//
// The ablation targets the one rule the environment exists to teach. For a
// chained question ("25% off, then 10% tax, on $100") it applies BOTH rates
// to the ORIGINAL price and subtracts them, instead of applying the second
// rate to the price as it stands after the first:
//
//   correct : 100 x 0.75 x 1.10 = 82.50
//   ablated : 100 - (25% of 100) - (10% of 100) = 65.00
//
// Note on what is deliberately NOT ablated: the DISCOUNT base (K4) is the
// original price, so an agent that applies a single discount to the original
// price is CORRECT. Ablating that would not produce a wrong answer, it would
// produce the right one — so ablating it would make the two baselines
// identical on difficulty 2 for the wrong reason. The chain rule is the
// discriminator.
//
// This is what makes the game MEASURABLE: if the two agents scored the
// same, the environment would not be teaching anything.

import * as informed from './informed.mjs';

const MONEY = /\$\s*(-?[\d,]+(?:\.\d+)?)/g;
const RATE = /(-?[\d.]+)\s*%/g;

function moneyOf(text) {
  const m = [...text.matchAll(MONEY)];
  return m.length ? Number(m[0][1].replace(/,/g, '')) : null;
}
function ratesOf(text) {
  return [...text.matchAll(RATE)].map((m) => Number(m[1]));
}

/** The wrong method for a chain: every rate is applied to the ORIGINAL base. */
function solveWrong(prompt) {
  const base = moneyOf(prompt);
  const rates = ratesOf(prompt);
  if (base === null || rates.length === 0) return null;
  if (rates.length < 2) {
    // Single-rate questions: same answer as the informed agent.
    return informed.solve(prompt);
  }
  let total = base;
  for (const r of rates) {
    total = total - base * (r / 100);   // K3/K5 ignored
  }
  return Number(total.toFixed(2));
}

export function reset() { informed.reset(); }

export function act(input) {
  const { observation: o, legal } = input;
  const ids = new Set(legal.map((a) => (typeof a === 'string' ? a : a.id)));

  if (ids.has('answer') && !o.answered) {
    const value = solveWrong(o.prompt || '');
    if (value !== null) return { id: 'answer', params: { value } };
    return { id: 'answer', params: { value: 0 } };
  }
  if (ids.has('next')) return { id: 'next' };
  if (ids.has('finish')) return { id: 'finish' };
  const first = legal[0];
  return first ? (typeof first === 'string' ? first : first.id) : null;
}
