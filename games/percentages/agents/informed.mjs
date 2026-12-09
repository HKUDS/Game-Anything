// Rule-aware baseline for the percentages game.
//
// It sees only the public observation (the prompt string) and the legal
// actions, and it solves the question by naming the BASE first — the exact
// habit the game teaches. It parses the prompt, works out which base each
// rate applies to, and answers.
//
// The prompt is the game's own text, so the parser keys on the shape of the
// question rather than on any hidden state:
//   "25% of $80.00 is how much?"                       -> percent of a base
//   "A jacket costs $60.00. It is 20% off. What do you pay?"   -> discount
//   "25% off, then 10% tax, on $100.00. Total?"        -> chained, in order
//
// Tags: K1 percent-as-decimal, K2 percent-of-base, K3 chained base,
// K4 discount base, K5 tax base.

const MONEY = /\$\s*(-?[\d,]+(?:\.\d+)?)/g;
const RATE = /(-?[\d.]+)\s*%/g;

function numbersIn(text) {
  const out = [];
  for (const m of text.matchAll(MONEY)) {
    out.push({ value: Number(m[1].replace(/,/g, '')), at: m.index });
  }
  return out;
}

function ratesIn(text) {
  const out = [];
  for (const m of text.matchAll(RATE)) {
    out.push({ value: Number(m[1]), at: m.index });
  }
  return out;
}

const money = (x) => Number(x.toFixed(2));

/** Solve the prompt. Returns null when the shape is not recognised. */
export function solve(prompt) {
  const amounts = numbersIn(prompt);
  const rates = ratesIn(prompt);
  if (amounts.length === 0 || rates.length === 0) return null;

  const lower = prompt.toLowerCase();

  // --- chained: two rates and an order -----------------------------------
  if (rates.length >= 2) {
    const base = amounts[0].value;
    // The FIRST rate named in the sentence is the one applied first.
    const first = rates[0].value;
    const second = rates[1].value;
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

  const rate = rates[0].value;
  const base = amounts[0].value;

  // --- discount ----------------------------------------------------------
  if (/off|discount|sale/i.test(lower)) {
    // K4: the discount is a percentage of the ORIGINAL price.
    return money(base - base * (rate / 100));
  }

  // --- plain percent of ---------------------------------------------------
  return money(base * (rate / 100));
}

export function reset() { /* stateless */ }

export function act(input) {
  const { observation: o, legal } = input;
  const ids = new Set(legal.map((a) => (typeof a === 'string' ? a : a.id)));

  if (ids.has('answer') && !o.answered) {
    const value = solve(o.prompt || '');
    if (value !== null) return { id: 'answer', params: { value } };
    // Could not parse: fall back to the closest legal numeric answer.
    return { id: 'answer', params: { value: 0 } };
  }
  if (ids.has('next')) return { id: 'next' };
  if (ids.has('finish')) return { id: 'finish' };
  const first = legal[0];
  return first ? (typeof first === 'string' ? first : first.id) : null;
}
