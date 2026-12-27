// Small synthesised sound kit (WebAudio): soft clay plops, a wooden clock tick, alarms and chimes.
let ctx = null;
let enabled = true;
function ac() {
  if (!enabled) return null;
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, { type = 'sine', gain = 0.18, slide = 0, delay = 0 } = {}) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function thud(dur = 0.12, gain = 0.25, freq = 900) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
export const sfx = {
  set(on) { enabled = on; },
  get on() { return enabled; },
  dose(size) { tone(520 - size * 90, 0.22, { slide: 0.45, gain: 0.22 }); thud(0.08, 0.2, 600); },
  tick() { tone(1500, 0.05, { type: 'triangle', gain: 0.07 }); tone(1100, 0.05, { type: 'triangle', gain: 0.05, delay: 0.09 }); },
  heal() { [660, 880, 1320].forEach((f, i) => tone(f, 0.18, { gain: 0.1, delay: i * 0.07 })); },
  harm() { thud(0.25, 0.35, 380); tone(220, 0.3, { type: 'square', gain: 0.06, slide: 0.6 }); },
  alarm() { [0, 0.22].forEach((d) => tone(880, 0.16, { type: 'square', gain: 0.07, delay: d })); },
  low() { tone(330, 0.25, { type: 'triangle', gain: 0.08, slide: 0.8 }); },
  arrive() { tone(440, 0.12, { gain: 0.1 }); tone(554, 0.16, { gain: 0.1, delay: 0.1 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, { gain: 0.12, delay: i * 0.12, type: 'triangle' })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, { gain: 0.12, delay: i * 0.18, type: 'triangle' })); },
};
