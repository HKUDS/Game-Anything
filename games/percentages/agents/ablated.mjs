// Knowledge ablation of the informed baseline: identical, EXCEPT it does not
// know the CHAINED base (K3/K5).
//
// For a chained question ("25% off, then 10% tax, on £100") it takes BOTH
// rates off the ORIGINAL price — the discount subtracted from the original,
// the tax added to the original — instead of applying the second rate to the
// price as it stands after the first:
//
//   correct : 100 x 0.75 x 1.10 = 82.50
//   ablated : 100 - 25 + 10     = 85.00
//
// What is deliberately NOT ablated: the DISCOUNT base (K4) IS the original
// price, so an agent that applies a single discount to the original price is
// CORRECT. Ablating K4 would make the two baselines identical on difficulty 2
// for the wrong reason. The chain rule is the discriminator, and that is
// what makes the game measurable.

import * as informed from './informed.mjs';

const MONEY = /[$£]\s*(-?[\d,]+(?:\.\d+)?)/g;
const RATE = /(-?[\d.]+)\s*%/g;

function moneyOf(text) {
  const m = [...text.matchAll(MONEY)];
  return m.length ? Number(m[0][1].replace(/,/g, '')) : null;
}

/** The rates, in the order the sentence names them, each tagged by its kind. */
function namedRates(text) {
  const out = [];
  for (const m of text.matchAll(RATE)) {
    const after = text.slice(m.index + m[0].length).toLowerCase();
    // the word IMMEDIATELY after the rate decides its kind: "5% TAX, then
    // 25% OFF". (The nearest word before it lies: in "5% tax, then 25% off"
    // the word before 25% is "tax", which would tag the discount as a tax.)
    out.push({
      value: Number(m[1]),
      tax: /^\s*(tax|vat|gst)\b/.test(after),
    });
  }
  return out;
}

/**
 * The wrong method for a chain: every rate is taken on the ORIGINAL base.
 * The discount is subtracted from it and the tax added to it — as if both
 * percentages were percentages of the number you started with.
 */
function solveWrong(prompt) {
  const base = moneyOf(prompt);
  const rates = namedRates(prompt);
  if (base === null || rates.length === 0) return null;
  if (rates.length < 2) return informed.solve(prompt);
  let total = base;
  for (const r of rates) {
    total += r.tax ? base * (r.value / 100) : -base * (r.value / 100);
  }
  return Number(total.toFixed(2));
}

export function reset() { informed.reset(); }

export function act(input) {
  const { observation: o, legal } = input;
  const ids = legal.map((a) => (typeof a === 'string' ? a : a.id));

  if (ids.includes('answer-1') && !o.answered) {
    const wanted = solveWrong(o.prompt || '');
    if (wanted !== null && Array.isArray(o.candidates)) {
      for (let i = 0; i < o.candidates.length; i++) {
        if (Math.abs(o.candidates[i] - wanted) < 0.005) return `answer-${i + 1}`;
      }
    }
    // The wrong value is NOT among the offered candidates (it collapsed onto
    // the right one when it almost equalled it). Take the first answer --
    // which is right about CANDIDATES times in CANDIDATES, so it cannot pass
    // on luck alone.
    return 'answer-1';
  }
  if (ids.includes('next')) return 'next';
  if (ids.includes('finish')) return 'finish';
  return ids[0] ?? null;
}
