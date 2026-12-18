// Rule-aware baseline for the percentages game.
//
// The game offers CANDIDATES, so this agent's job is the game's job: work
// out which base each rate applies to, compute the amount, and pick the
// candidate that matches. It sees only the public observation (the prompt
// and the candidate amounts) and the legal actions — never the hidden state,
// never the task spec, and not which candidate is the right one.
//
// It parses the prompt's shape rather than any hidden state:
//   "25% of £80.00 is how much?"                       -> percent of a base
//   "A jacket costs £60.00. It is 20% off. What do you pay?"  -> discount
//   "25% off, then 10% tax, on £100.00. Total?"        -> chained, in order
//
// Tags: K1 percent-as-decimal, K2 percent-of-base, K3 chained base,
// K4 discount base, K5 tax base.

const MONEY = /[$£]\s*(-?[\d,]+(?:\.\d+)?)/g;
const RATE = /(-?[\d.]+)\s*%/g;

function amountsIn(text) {
  const out = [];
  for (const m of text.matchAll(MONEY)) out.push(Number(m[1].replace(/,/g, '')));
  return out;
}
function ratesIn(text) {
  const out = [];
  for (const m of text.matchAll(RATE)) out.push(Number(m[1]));
  return out;
}
const money = (x) => Number(x.toFixed(2));

/** The amount the question asks for. Null when the shape is unrecognised. */
export function solve(prompt) {
  const amounts = amountsIn(prompt);
  const rates = ratesIn(prompt);
  if (amounts.length === 0 || rates.length === 0) return null;
  const lower = prompt.toLowerCase();

  if (rates.length >= 2) {
    const base = amounts[0];
    const first = rates[0];
    const second = rates[1];
    const taxFirst = lower.indexOf('tax') < lower.indexOf('off');
    const taxRate = taxFirst ? first : second;
    const discRate = taxFirst ? second : first;
    let price = base;
    if (taxFirst) {
      price = base * (1 + taxRate / 100);
      price = price * (1 - discRate / 100);
    } else {
      price = base * (1 - discRate / 100);
      price = price * (1 + taxRate / 100);
    }
    return money(price);
  }

  const rate = rates[0];
  const base = amounts[0];
  if (/off|discount|sale/i.test(lower)) {
    // K4: the discount is a percentage of the ORIGINAL price.
    return money(base - base * (rate / 100));
  }
  return money(base * (rate / 100));
}

export function reset() { /* stateless */ }

export function act(input) {
  const { observation: o, legal } = input;
  const ids = legal.map((a) => (typeof a === 'string' ? a : a.id));

  if (ids.includes('answer-1') && !o.answered) {
    const wanted = solve(o.prompt || '');
    if (wanted !== null && Array.isArray(o.candidates)) {
      for (let i = 0; i < o.candidates.length; i++) {
        if (Math.abs(o.candidates[i] - wanted) < 0.005) return `answer-${i + 1}`;
      }
    }
    // Could not match a candidate: take the first offered answer.
    return 'answer-1';
  }
  if (ids.includes('next')) return 'next';
  if (ids.includes('finish')) return 'finish';
  return ids[0] ?? null;
}
