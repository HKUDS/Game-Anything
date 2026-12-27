const LOST = 4;
const PHASES = 2;
const L = LOST * PHASES;
function greens(S, k) {
    const C = S.cycle;
    const share = S.junctions[k].share / 100;
    const gMain = (C - L) * share;
    const gCross = (C - L) * (1 - share);
    return [gMain, gMain, gCross, gCross];
  }
export { greens };
