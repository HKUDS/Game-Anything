// Synthesised sound for Piece by Piece: woodblock taps, brush swishes, the seal thud, coins, a soft pentatonic street.
// No samples are required; the style pack's woodblock clip is layered on picks when it decodes.
(() => {
  let ctx = null, master = null, muted = false, wood = null, ambientTimer = 0;
  const PENTA = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    fetch('assets/style-ink-and-paper/contact.ogg').then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
      .then((buf) => { wood = buf; }).catch(() => {});
    return ctx;
  }
  function env(node, t0, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(freq, dur, type = 'sine', peak = 0.3, when = 0, bend = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * bend), t0 + dur);
    env(g, t0, 0.005, dur, peak); o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, filterFreq, peak = 0.25, when = 0, q = 0.8, type = 'bandpass') {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = filterFreq; f.Q.value = q;
    env(g, t0, 0.01, dur, peak); src.connect(f); f.connect(g); g.connect(master); src.start(t0);
  }
  function pluck(freq, when = 0, peak = 0.12) {
    tone(freq, 1.2, 'triangle', peak, when); tone(freq * 2, 0.5, 'sine', peak * 0.4, when);
  }
  const SFX = {
    pick() { if (wood && ctx) { const s = ctx.createBufferSource(); s.buffer = wood; const g = ctx.createGain(); g.gain.value = 0.5; s.connect(g); g.connect(master); s.start(); } else tone(900, 0.08, 'square', 0.12); tone(1250, 0.05, 'sine', 0.08); },
    brush() { noise(0.35, 2400, 0.25, 0, 0.6); noise(0.25, 900, 0.12, 0.1, 0.5); },
    stamp() { tone(110, 0.35, 'sine', 0.6, 0, 0.5); noise(0.12, 300, 0.5, 0, 0.7, 'lowpass'); },
    coins() { [0, 0.07, 0.15].forEach((w, i) => { tone(1800 + i * 240, 0.18, 'sine', 0.12, w + 0.15); tone(2700 + i * 300, 0.1, 'sine', 0.06, w + 0.17); }); },
    wrong() { tone(196, 0.5, 'sawtooth', 0.12, 0, 0.8); tone(185, 0.5, 'sawtooth', 0.1, 0.02, 0.8); },
    splat() { noise(0.4, 500, 0.45, 0, 0.5, 'lowpass'); tone(90, 0.3, 'sine', 0.3, 0, 0.6); },
    walk() { [0, 0.18, 0.36].forEach((w) => noise(0.08, 700, 0.18, w)); tone(160, 0.4, 'triangle', 0.1, 0.1, 0.7); },
    clear() { noise(0.5, 1200, 0.18, 0, 0.4, 'lowpass'); },
    grind() { noise(0.3, 600, 0.1, 0, 0.4); },
    win() { [0, 2, 4, 5, 7].forEach((k, i) => pluck(PENTA[k % 8] * (k > 6 ? 2 : 1), i * 0.14, 0.18)); },
    lose() { [5, 3, 1, 0].forEach((k, i) => pluck(PENTA[k] / 2, i * 0.22, 0.16)); },
  };
  function ambient() {
    clearTimeout(ambientTimer);
    if (!muted && ctx) pluck(PENTA[Math.floor(Math.random() * PENTA.length)] / (Math.random() < 0.5 ? 1 : 2), 0, 0.05);
    ambientTimer = setTimeout(ambient, 1800 + Math.random() * 2600);
  }
  // Build the (suspended) context at load: constructing it can block the main thread, so never do it inside a tap.
  try { ensure(); } catch { /* audio is optional */ }
  window.GAAudio = {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); if (!ambientTimer) ambient(); },
    play(name) { if (!muted && SFX[name]) { try { SFX[name](); } catch { /* audio is optional */ } } },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.7; },
    get muted() { return muted; },
  };
})();
