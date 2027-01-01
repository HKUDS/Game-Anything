// Synthesised sound. Start unlocks one master mixer, including the line hum.
(() => {
  let ac = null, hum = null, humGain = null, master = null;
  let muted = false, bus = null, sequence = 0;
  const fast = new URLSearchParams(location.search).has('fast');
  function boot() {
    if (ac || fast) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    hum = ac.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 60;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    humGain = ac.createGain(); humGain.gain.value = 0;
    hum.connect(lp); lp.connect(humGain); humGain.connect(master); hum.start();
  }
  function tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
    if (!ac) return;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.3, freq = 1200, delay = 0) {
    if (!ac) return;
    const t = ac.currentTime + delay;
    const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(bp); bp.connect(g); g.connect(bus || master); src.start(t);
  }
  try { boot(); ac?.suspend().catch(() => {}); } catch { /* optional device */ }
  window.GASound = {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    start() {
      if (fast) return;
      try { boot(); ac?.resume().catch(() => {}); } catch { /* optional device */ }
      requestAnimationFrame(() => this.play('startBell', 'clockText'));
    },
    play(name, id) {
      if (fast) return;
      const occurrence = String(++sequence);
      document.getElementById(id).dataset.gaAudioOccurrence = occurrence;
      if (!master || muted) return;
      try {
        const when = ac.currentTime;
        bus = ac.createGain();
        bus.connect(master);
        this[name]();
        window.__GA_AUDIO_PROBE__?.observeStinger(name, bus, when, when + 0.4, { role: name, occurrence });
      } finally { bus = null; }
    },
    startBell() { tone(440, 0.2); tone(660, 0.18, 'triangle', 0.14, 1, 0.08); },
    retry() { tone(330, 0.2); tone(494, 0.18, 'triangle', 0.14, 1, 0.08); },
    decline() { tone(260, 0.24, 'triangle', 0.18, 0.6); },
    humLevel(x) { if (humGain) humGain.gain.setTargetAtTime(Math.min(0.12, x * 0.12), ac.currentTime, 0.3); },
    place() { tone(520, 0.12, 'triangle', 0.18, 1.5); tone(780, 0.16, 'sine', 0.12, 1, 0.06); },
    chain() { tone(300, 0.25, 'triangle', 0.18, 0.6); },
    lit(i = 0) { tone(880 + i * 110, 0.22, 'sine', 0.09, 1.2, i * 0.07); },
    tick() { tone(1200, 0.05, 'square', 0.05); tone(900, 0.05, 'square', 0.04, 1, 0.12); },
    swap() { tone(200, 0.08, 'square', 0.12); tone(420, 0.12, 'triangle', 0.12, 1.3, 0.08); },
    blow() { noise(0.35, 0.5, 1800); tone(140, 0.5, 'sawtooth', 0.25, 0.3); },
    trip() { noise(0.6, 0.6, 600); tone(90, 0.8, 'sawtooth', 0.3, 0.4); },
    pop() { noise(0.15, 0.4, 3000); },
    fire() { noise(1.4, 0.5, 500); noise(1.2, 0.3, 2500, 0.2); tone(110, 1.2, 'sawtooth', 0.2, 0.5); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, 1, i * 0.14)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, 0.9, i * 0.18)); },
  };
})();
