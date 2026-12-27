// Tiny WebAudio synth: no files. Clicks, a ticking tower clock, horns, a green-wave chime, ceremony stings.
let ctx = null;
let master = null;
let muted = false;
try { muted = localStorage.getItem('greenwave.muted') === '1'; } catch { /* storage blocked */ }

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, start, len, { type = 'square', gain = 0.12, slide = 0 } = {}) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + len + 0.02);
}

export const sfx = {
  unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); },
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    try { localStorage.setItem('greenwave.muted', muted ? '1' : '0'); } catch { /* storage blocked */ }
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  },
  click() { tone(880, 0, 0.06, { type: 'triangle', gain: 0.1 }); tone(1320, 0.04, 0.05, { type: 'triangle', gain: 0.06 }); },
  denied() { tone(220, 0, 0.12, { type: 'square', gain: 0.05 }); },
  tick() { tone(1600, 0, 0.03, { type: 'sine', gain: 0.05 }); },
  run() { [0, 0.09, 0.18, 0.27].forEach((s, i) => tone(520 + i * 90, s, 0.08, { type: 'triangle', gain: 0.07 })); },
  horn() { tone(392, 0, 0.22, { type: 'square', gain: 0.06 }); tone(330, 0.02, 0.22, { type: 'square', gain: 0.05 }); },
  jam() { for (let i = 0; i < 5; i++) { tone(300 + (i % 2) * 70, i * 0.11, 0.16, { type: 'square', gain: 0.06 }); } },
  wave() { [0, 0.08, 0.16, 0.26].forEach((s, i) => tone([659, 784, 988, 1319][i], s, 0.22, { type: 'sine', gain: 0.1 })); },
  open() { [0, 0.12, 0.24].forEach((s, i) => tone([523, 659, 784][i], s, 0.3, { type: 'triangle', gain: 0.1 })); },
  win() { [0, 0.14, 0.28, 0.42, 0.6].forEach((s, i) => tone([523, 659, 784, 1047, 1319][i], s, 0.35, { type: 'triangle', gain: 0.1 })); },
  lose() { tone(330, 0, 0.5, { type: 'sawtooth', gain: 0.07, slide: -180 }); tone(247, 0.35, 0.7, { type: 'sawtooth', gain: 0.07, slide: -120 }); },
};
