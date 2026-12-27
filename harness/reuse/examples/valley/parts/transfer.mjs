const MU = 398600.4418;
const vCirc = (r) => Math.sqrt(MU / r);
function hohmann(r1, r2) {
    const at = (r1 + r2) / 2;
    const dv1 = Math.abs(Math.sqrt(MU * (2 / r1 - 1 / at)) - vCirc(r1));
    const dv2 = Math.abs(vCirc(r2) - Math.sqrt(MU * (2 / r2 - 1 / at)));
    return { dv1, dv2, tof: Math.PI * Math.sqrt(at * at * at / MU) };
  }
export { hohmann };
