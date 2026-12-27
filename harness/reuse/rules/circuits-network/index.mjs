const V = 120;
const DIM = 0.9;
const BURN = 1.25;
const par = (a, b) => (a * b) / (a + b);
function elR(S, e, t, extra) {
    if (e.lantern) {
      if (e.status === 'burnt') return Infinity;
      return e.mode === 'series' ? e.lantern.n * e.lantern.r : e.lantern.r / e.lantern.n;
    }
    let R = e.R;
    if (e.app && t >= e.app.from && t < e.app.to) R = par(R, e.app.R);
    if (extra && extra[e.id]) R = par(R, extra[e.id]);
    return R;
  }
function lineCalc(S, line, t, extra) {
    let amps = 0;
    const volts = {};
    for (const branch of line.branches) {
      const Rs = branch.map((id) => elR(S, S.els[id], t, extra));
      const Rb = Rs.reduce((a, b) => a + b, 0);
      const I = Number.isFinite(Rb) ? V / Rb : 0;
      amps += I;
      branch.forEach((id, i) => { volts[id] = Number.isFinite(Rs[i]) ? I * Rs[i] : 0; });
    }
    return { amps, volts };
  }
function lampState(e, v) {
    if (e.lantern) {
      const per = e.mode === 'series' ? v / e.lantern.n : v;
      if (per > BURN * e.lantern.vr) return 'burn';
      return per >= DIM * e.lantern.vr && per <= 1.1 * e.lantern.vr ? 'lit' : 'dim';
    }
    return v >= DIM * V ? 'lit' : 'dim';
  }
export function create(){return {lineCalc,lampState,dispose(){}}}
