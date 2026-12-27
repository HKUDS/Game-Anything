const lerpKeys = (keys, x) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (x <= keys[i][0]) { const [x0, y0] = keys[i - 1], [x1, y1] = keys[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return keys[keys.length - 1][1];
  };
const BASE_P = { dry: 1021, humid: 1023, fogday: 1024, build: 1017, storm: 1016, post: 1018, sys: 1020 };
function pressure(S, t) {
    const flav = S.sea.flav;
    const dn = Math.floor((t - 12) / 24), f = (t - 12) / 24 - dn;
    const b0 = BASE_P[flav[Math.max(0, Math.min(flav.length - 1, dn))]];
    const b1 = BASE_P[flav[Math.max(0, Math.min(flav.length - 1, dn + 1))]];
    let p = b0 + (b1 - b0) * f;
    for (const s of S.sea.sys) {
      const keys = s.tw != null
        ? [[s.tw - 44 / s.sf, 0], [s.tw, -10 * s.amp], [s.tc, -14 * s.amp], [s.tc + 3, -8 * s.amp], [s.tc + 24, -2 * s.amp], [s.tc + 40, 0]]
        : [[s.tc - 30, 0], [s.tc, -9 * s.amp], [s.tc + 3, -4 * s.amp], [s.tc + 24, -1 * s.amp], [s.tc + 36, 0]];
      if (t > keys[0][0] && t < keys[keys.length - 1][0]) p += lerpKeys(keys, t);
    }
    return Math.round(p * 10) / 10;
  }
export function create(){return {pressure,dispose(){}}}
