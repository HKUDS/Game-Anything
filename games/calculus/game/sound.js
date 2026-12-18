// Synthesized sound for Pencil Line Express (Web Audio, no files). The context starts on the first
// user gesture, as browsers require. Every cue also has a visual equivalent in the scene.
(() => {
  let ctx = null;
  let master = null;
  let out = null;              // the gain the cue being scheduled feeds; it joins the master
  let enabled = true;
  function ensure() {
    if (ctx || !enabled) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ sampleRate: 48000 });
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }
  function noise(duration) {
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < data.length; i += 1) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647) * 2 - 1; }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    return src;
  }
  function env(node, at, attack, hold, release, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.setValueAtTime(peak, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    node.connect(g);
    g.connect(out || master);
    return g;
  }
  function tone(freq, at, dur, type = 'sine', peak = 0.3) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    env(o, at, 0.01, dur * 0.3, dur * 0.7, peak);
    o.start(at);
    o.stop(at + dur + 0.05);
    return o;
  }
  function filtered(at, dur, freq, q, peak) {
    const src = noise(dur + 0.05);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    env(f, at, 0.005, dur * 0.4, dur * 0.6, peak);
    src.start(at);
    src.stop(at + dur + 0.05);
  }
  const cues = {
    // Pencil scratch: brighter for a higher drawn speed.
    scratch({ speed = 0 } = {}) { const t = ctx.currentTime; filtered(t, 0.12, 2400 + speed * 120, 3, 0.25); },
    // Wheels on rail joints while the segment rolls; quicker clicks when faster.
    roll({ speed = 0 } = {}) {
      const t = ctx.currentTime;
      const n = Math.min(6, Math.max(1, Math.round(speed / 3)));
      for (let i = 0; i < n; i += 1) filtered(t + i * (0.6 / n), 0.05, 380, 2, 0.18);
    },
    bell() { const t = ctx.currentTime; tone(1318, t, 0.9, 'triangle', 0.25); tone(1976, t + 0.02, 0.7, 'sine', 0.12); },
    fanfare() { const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.12, 0.35, 'triangle', 0.22)); },
    stamp() { const t = ctx.currentTime; tone(110, t, 0.18, 'sine', 0.45); filtered(t, 0.08, 900, 1, 0.2); },
    thud() { const t = ctx.currentTime; tone(70, t, 0.35, 'sine', 0.6); filtered(t, 0.3, 300, 0.8, 0.4); },
    tear() { const t = ctx.currentTime; filtered(t, 0.25, 3200, 0.7, 0.3); filtered(t + 0.08, 0.2, 1800, 0.7, 0.2); },
    tick() { const t = ctx.currentTime; tone(1800, t, 0.04, 'square', 0.08); },
    splash() { const t = ctx.currentTime; filtered(t, 0.35, 1200, 0.6, 0.35); },
    warn() { const t = ctx.currentTime; tone(660, t, 0.15, 'square', 0.12); tone(520, t + 0.17, 0.2, 'square', 0.12); },
    lose() { const t = ctx.currentTime; [392, 330, 262].forEach((f, i) => tone(f, t + i * 0.18, 0.4, 'triangle', 0.22)); },
    // Guard's whistle for a fresh run.
    whistle() { const t = ctx.currentTime; tone(2093, t, 0.3, 'sine', 0.18); tone(2349, t + 0.02, 0.28, 'sine', 0.1); },
  };
  // Seconds each cue sounds, for the probe's measurement window.
  const lengths = { scratch: 0.17, roll: 0.7, bell: 0.95, fanfare: 0.85, stamp: 0.25, thud: 0.4, tear: 0.35,
    tick: 0.1, splash: 0.4, warn: 0.42, lose: 0.8, whistle: 0.35 };
  window.GASound = {
    get enabled() { return enabled; },
    set enabled(value) { enabled = Boolean(value); if (master) master.gain.value = enabled ? 0.5 : 0; },
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    play(name, options) {
      if (!enabled || !ensure() || !cues[name]) return;
      if (ctx.state === 'suspended') ctx.resume();
      // Each cue runs through its own gain before the master, so a probe can measure it alone.
      const cueGain = ctx.createGain();
      cueGain.connect(master);
      out = cueGain;
      const when = ctx.currentTime;
      try { cues[name](options); } catch { /* A failed cue never blocks play. */ } finally { out = null; }
      const event = options?.event;
      if (event) window.__GA_AUDIO_PROBE__?.observeStinger?.(name, cueGain, when, when + (lengths[name] ?? 0.5), event);
    },
  };
})();
