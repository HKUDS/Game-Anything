// Adapted from Game-Anything contributors' MIT Glide Home, game/rules.js.
// Source equations, 0.5 s integration and stall response are preserved.
// Metres and seconds throughout, except speed in km/h and bank in degrees.
export const BANKS = Object.freeze([0, 30, 45, 60]);
const G = 9.81, RAD = Math.PI / 180;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const load = bank => 1 / Math.cos(bank * RAD);
const finite = (value, label) => {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`);
  return value;
};
export const sinkRate = speed => 1.583e-4 * (finite(speed, 'speed') - 78) ** 2 + 0.62;
export function stallSpeed(bank = 0) {
  if (!BANKS.includes(bank)) throw new RangeError('bank must be 0, 30, 45 or 60 degrees');
  return 65 * Math.sqrt(load(bank));
}
export function turnSink(speed, bank = 0) {
  stallSpeed(bank);
  return bank ? sinkRate(speed / Math.sqrt(load(bank))) * load(bank) ** 1.5 : sinkRate(speed);
}
export function turnRadius(speed, bank = 0) {
  stallSpeed(bank);
  return bank ? (finite(speed, 'speed') / 3.6) ** 2 / (G * Math.tan(bank * RAD)) : 0;
}

/** Create a caller-clocked glider body with injected vertical air and circle drift. */
export function createGlider({x = 0, altitude = 900, speed = 100, targetSpeed = speed,
  bank = 0, wind = 0, cloudbase = 1800, air = () => 0, centring = () => 0} = {}) {
  for (const [label, value] of Object.entries({x, altitude, speed, targetSpeed, wind, cloudbase})) finite(value, label);
  if (speed < 60 || speed > 180 || targetSpeed < 60 || targetSpeed > 180)
    throw new RangeError('speed and targetSpeed must be between 60 and 180 km/h');
  stallSpeed(bank);
  if (typeof air !== 'function' || typeof centring !== 'function') throw new TypeError('air and centring must be functions');
  const g = {x, z: 0, h: altitude, v: speed, vt: targetSpeed, bank: 0, xc: x, th: 0};
  let time = 0, stalls = 0, recovery = 0, events = [];
  function roll(next) {
    if (next && !g.bank) {g.xc = g.x; g.th = 0;}
    else if (!next && g.bank) g.z = 0;
    else if (next && g.bank) g.xc = g.x - turnRadius(g.v, next) * Math.sin(g.th);
    g.bank = next;
  }
  roll(bank);
  function controls({targetSpeed: nextSpeed = g.vt, bank: nextBank = g.bank} = {}) {
    finite(nextSpeed, 'targetSpeed'); stallSpeed(nextBank);
    if (nextSpeed < 60 || nextSpeed > 180) throw new RangeError('targetSpeed must be between 60 and 180 km/h');
    if (recovery > 0) return false;
    g.vt = nextSpeed; roll(nextBank);
    return true;
  }
  function snapshot() {
    return {time, x: g.x, z: g.z, altitude: g.h, speed: g.v, targetSpeed: g.vt,
      bank: g.bank, circleCenter: g.xc, angle: g.th, sink: turnSink(g.v, g.bank),
      stallSpeed: stallSpeed(g.bank), stalls, recovery, events: structuredClone(events)};
  }
  function step(seconds = 0.5) {
    finite(seconds, 'seconds');
    if (seconds <= 0 || seconds > 10) throw new RangeError('step seconds must be above 0 and at most 10');
    events = [];
    // Subdivide long caller frames using the source's 0.5 s integration bound.
    for (let left = seconds; left > 1e-10;) {
      const h = Math.min(0.5, left);
      const dv = clamp(g.vt - g.v, -15 * h, 15 * h);
      if (dv) {
        const v0 = g.v / 3.6;
        g.v += dv;
        const v1 = g.v / 3.6;
        g.h -= (v1 * v1 - v0 * v0) / (2 * G);
      }
      const vms = g.v / 3.6;
      if (g.bank) {
        const r = turnRadius(g.v, g.bank);
        g.xc += wind * h + finite(centring({x: g.xc, time}), 'centring result') * h;
        g.th += vms / r * h;
        g.x = g.xc + r * Math.sin(g.th);
        g.z = r * Math.cos(g.th);
        g.h += (finite(air({x: g.x, z: g.z, altitude: g.h, time}), 'air result') - turnSink(g.v, g.bank)) * h;
      } else {
        g.x += (vms + wind) * h;
        g.z = 0;
        g.h += (finite(air({x: g.x, z: 0, altitude: g.h, time}), 'air result') - sinkRate(g.v)) * h;
      }
      if (g.h > cloudbase - 30) g.h = cloudbase - 30;
      recovery = Math.max(0, recovery - h);
      if (g.v < stallSpeed(g.bank) - 0.01) {
        const loss = g.bank >= 45 ? 120 : 60;
        g.h -= loss; stalls++; roll(0); g.v = 85; g.vt = Math.max(g.vt, 100); recovery = 4;
        events.push({kind: 'stall', loss});
      }
      time += h; left -= h;
    }
    return snapshot();
  }
  return {controls, step, snapshot};
}
