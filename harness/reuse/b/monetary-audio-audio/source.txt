// Small synthesised sound kit: rubber stamp, flashbulb, newsroom typewriter, crowd gasp, fanfares.
// WebAudio only; nothing plays until the first user gesture. The (suspended) context is built while the
// page is idle, because building it inside the first click stalls that click's frames.
(() => {
  let ac = null, on = true;
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } } return ac; };
  function tone(freq, dur, { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = {}) {
    const a = ctx(); if (!a || !on) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, { gain = 0.25, freq = 1200, q = 1, delay = 0, type = 'bandpass' } = {}) {
    const a = ctx(); if (!a || !on) return;
    const t = a.currentTime + delay, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    s.connect(f).connect(g).connect(a.destination); s.start(t);
  }
  const SFX = {
    stamp(big) { noise(0.12, { gain: 0.6, freq: 180, type: 'lowpass' }); tone(big ? 70 : 95, 0.22, { type: 'triangle', gain: 0.45, slide: -40 }); },
    hold() { tone(220, 0.12, { type: 'triangle', gain: 0.18 }); tone(220, 0.12, { type: 'triangle', gain: 0.14, delay: 0.14 }); },
    flash() { noise(0.05, { gain: 0.35, freq: 5000 }); tone(2400, 0.4, { type: 'sine', gain: 0.05, slide: 1800, delay: 0.03 }); },
    type() { for (let i = 0; i < 6; i++) noise(0.025, { gain: 0.18, freq: 3200, q: 4, delay: i * 0.07 }); tone(1800, 0.12, { gain: 0.06, delay: 0.46 }); },
    gasp() { noise(0.6, { gain: 0.16, freq: 900, q: 0.7 }); },
    good() { [523, 659, 784].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.12, delay: i * 0.08 })); },
    bad() { tone(196, 0.5, { type: 'sawtooth', gain: 0.06, slide: -60 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.14, delay: i * 0.12 })); noise(1.2, { gain: 0.08, freq: 2500, q: 0.5, delay: 0.3 }); },
    lose() { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.5, { type: 'sawtooth', gain: 0.06, delay: i * 0.28, slide: i === 3 ? -80 : 0 })); },
  };
  (window.requestIdleCallback || setTimeout)(() => ctx());
  window.GAAudio = {
    play(name, arg) { try { if (on) SFX[name]?.(arg); } catch { /* audio is optional */ } },
    toggle() { on = !on; return on; },
    get on() { return on; },
    unlock() { const a = ctx(); if (a && a.state === 'suspended') a.resume(); },
  };
})();
