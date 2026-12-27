export function create(ctx){const AC=ctx.audio;if(!AC)throw new Error('AudioContext required');const output=AC.createGain();output.connect(AC.destination);function tone(freq, dur = 0.25, type = 'sine', vol = 0.08, delay = 0) {
    const a = AC; if (!a || a.state !== 'running') return;
    const o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = a.currentTime + delay;
    v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    v.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(v).connect(output); o.start(t0); o.stop(t0 + dur + 0.05);
  }
const SFX = {
    pick: () => { tone(660, 0.18, 'triangle', 0.06); tone(990, 0.2, 'sine', 0.03, 0.05); },
    buzz: () => { const a = AC; if (!a || a.state !== 'running') return; const o = a.createOscillator(), v = a.createGain(), l = a.createOscillator(), lg = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 180; l.frequency.value = 23; lg.gain.value = 18; l.connect(lg).connect(o.frequency);
      const t0 = a.currentTime; v.gain.setValueAtTime(0.0001, t0); v.gain.linearRampToValueAtTime(0.025, t0 + 0.1); v.gain.linearRampToValueAtTime(0.0001, t0 + 0.9);
      o.connect(v).connect(output); o.start(); l.start(); o.stop(t0 + 1); l.stop(t0 + 1); },
    bloom: (i, good) => tone([523, 587, 659, 784, 880][i % 5] * (good ? 2 : 1), good ? 0.6 : 0.35, 'sine', good ? 0.08 : 0.05, 0.9 + i * 0.22),
    yay: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.06, i * 0.09)),
    no: () => { tone(220, 0.35, 'square', 0.03); tone(165, 0.45, 'square', 0.03, 0.12); },
    soft: () => tone(330, 0.2, 'sine', 0.04),
    page: () => tone(140, 0.12, 'triangle', 0.03),
  };
return {...SFX,dispose(){output.disconnect()}};}