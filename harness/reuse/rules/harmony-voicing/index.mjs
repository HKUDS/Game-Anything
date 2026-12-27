const CHORDS = {
    I: { deg: 0, inv: 0, fn: 'T' },
    I6: { deg: 0, inv: 1, fn: 'T' },
    ii: { deg: 1, inv: 0, fn: 'PD' },
    ii6: { deg: 1, inv: 1, fn: 'PD' },
    iii: { deg: 2, inv: 0, fn: 'T' },
    IV: { deg: 3, inv: 0, fn: 'PD' },
    V: { deg: 4, inv: 0, fn: 'D' },
    V6: { deg: 4, inv: 1, fn: 'D' },
    V7: { deg: 4, inv: 0, fn: 'D', seventh: true },
    vi: { deg: 5, inv: 0, fn: 'T' },
    viio6: { deg: 6, inv: 1, fn: 'D' },
  };
const mod7 = (n) => ((n % 7) + 7) % 7;
const tones = (id) => {
    const c = CHORDS[id];
    const t = [c.deg, mod7(c.deg + 2), mod7(c.deg + 4)];
    if (c.seventh) t.push(mod7(c.deg + 6));
    return t;
  };
const bassDeg = (id) => mod7(CHORDS[id].deg + (CHORDS[id].inv ? 2 : 0));
function bassPitch(id, prev) {
    const d = bassDeg(id);
    let best = null;
    for (let p = -13; p <= -5; p++) {
      if (mod7(p) !== d) continue;
      if (best === null || Math.abs(p - prev) < Math.abs(best - prev)) best = p;
    }
    return best;
  }
export function create(){return {tones,bassPitch,dispose(){}}}
