const TARGET = 2;
const RSTAR = 2;
const C = { persist: 0.75, is: 0.8, slope: 0.28 };
function advance(E, shock, fc) {
    const h = E.rr;                                    // real-rate history, oldest first
    const lag = (h[h.length - 3] + h[h.length - 4]) / 2; // the rate set 2-3 meetings ago bites now
    const anchor = E.cred / 100;
    const gap = C.persist * E.gap - C.is * (lag - RSTAR) - 0.3 * fc * E.cred / 100 + shock.demand
      - 0.3 * shock.supply;                            // dearer energy also squeezes real incomes
    const core = 0.68 * E.core + 0.32 * E.expect + C.slope * E.gap;    // expectations-augmented Phillips curve
    const energy = 0.5 * E.energy + shock.supply;                  // a supply shock fades by half each month
    const headline = core + energy;
    const expect = E.expect + 0.45 * (anchor * (TARGET - E.expect) + (1 - anchor) * (headline - E.expect));
    return { ...E, gap, core, energy, headline, expect, rr: [...h.slice(1), E.rate - E.expect] };
  }
export function create(){return {advance,dispose(){}}}
