const P = {
    forageEach: 5,          // forage (in deer-body-masses) one deer eats per season
    efficiency: 0.10,       // K2: fraction of food eaten that becomes new biomass one level up
    deerPerWolfMass: 2,     // a deer weighs about two wolves
    killMax: 4,             // deer one wolf can kill in a season at most
    killHalf: 60,           // herd size at which a wolf kills half its maximum
    grazable: 0.75,         // share of standing forage deer can reach
    perMeadow: 40,          // standing forage capacity per point of meadow health
    hay: 220,               // forage in one winter hay drop
    hayTrample: 3,          // meadow health lost where the herd crowds the feeding ground
    damageAbove: 0.5,       // grazing pressure above which the meadow is damaged
    healBelow: 0.35,        // grazing pressure below which the meadow heals
    deerFloor: 15, wolfFloor: 2, meadowFloor: 25,
  };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const deerCap = (meadow) => Math.round(meadow * 1.5);
function health(S) {
    const cap = deerCap(S.meadow);
    const deerOk = clamp((S.deer - P.deerFloor) / 40, 0, 1) * clamp(1 - Math.max(0, S.deer - cap) / Math.max(20, cap), 0, 1);
    const wolfOk = clamp((S.wolves - P.wolfFloor) / 5, 0, 1) * clamp(1 - Math.max(0, S.wolves * 10 - S.deer) / Math.max(40, S.deer), 0, 1);
    const meadowOk = clamp((S.meadow - P.meadowFloor) / 45, 0, 1);
    return Math.min(deerOk, wolfOk, meadowOk);
  }
export function create(){return {health,dispose(){}}}
