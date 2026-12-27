const MU = 398600.4418;
const TAU = Math.PI * 2;
const vCirc = (r) => Math.sqrt(MU / r);
function elements(p) {
    const r = Math.hypot(p.x, p.y);
    const v2 = p.vx * p.vx + p.vy * p.vy;
    const rv = p.x * p.vx + p.y * p.vy;
    const eps = v2 / 2 - MU / r;                       // vis-viva: v^2/2 - mu/r = -mu/2a
    const a = -MU / (2 * eps);
    const k = v2 - MU / r;
    const ex = (k * p.x - rv * p.vx) / MU, ey = (k * p.y - rv * p.vy) / MU;
    const e = Math.hypot(ex, ey);
    return { r, v: Math.sqrt(v2), a, e, ex, ey, eps, rp: a * (1 - e), ra: a * (1 + e), rv };
  }
function solveKepler(M, e) {
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    return E;
  }
function anomalies(p, el) {
    const th = Math.atan2(p.y, p.x);
    const w = el.e < 1e-9 ? 0 : Math.atan2(el.ey, el.ex);
    const nu = th - w;
    const e = el.e;
    const E = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(nu), e + Math.cos(nu));
    let M = E - e * Math.sin(E);
    M = ((M % TAU) + TAU) % TAU;
    return { w, M, n: Math.sqrt(MU / (el.a * el.a * el.a)) };
  }
function propagate(p, dt, el = elements(p)) {
    if (el.eps >= 0) return { x: p.x, y: p.y, vx: p.vx, vy: p.vy };
    const { w, M, n } = anomalies(p, el);
    const e = el.e, a = el.a;
    const E = solveKepler(M + n * dt, e);
    const nu = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e);
    const r = a * (1 - e * Math.cos(E));
    const s = Math.sqrt(MU / (a * (1 - e * e)));
    const vxp = -s * Math.sin(nu), vyp = s * (e + Math.cos(nu));
    const cw = Math.cos(w), sw = Math.sin(w), ang = nu + w;
    return { x: r * Math.cos(ang), y: r * Math.sin(ang), vx: vxp * cw - vyp * sw, vy: vxp * sw + vyp * cw };
  }
function hohmann(r1, r2) {
    const at = (r1 + r2) / 2;
    const dv1 = Math.abs(Math.sqrt(MU * (2 / r1 - 1 / at)) - vCirc(r1));
    const dv2 = Math.abs(vCirc(r2) - Math.sqrt(MU * (2 / r2 - 1 / at)));
    return { dv1, dv2, tof: Math.PI * Math.sqrt(at * at * at / MU) };
  }
export function create(){return {propagate,elements,hohmann,dispose(){}}}
