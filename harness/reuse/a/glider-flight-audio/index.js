// Synthesised sound: the variometer's climb beeps, wind over the canopy, radio clicks and stings.
function createAudio(context) {
  let ctx = null;
  let master = null;
  let wind = null;
  let windGain = null;
  let sinkTone = null;
  let sinkGain = null;
  let nextBeep = 0;
  let muted = false;

  // The graph is built once the page has settled (the context starts suspended) and resumed on the first
  // press: opening the audio device can take tens of milliseconds, too long to spend inside a click.
  function prepare() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = context;
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; data[i] = last * 6; }
      wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(filter).connect(windGain).connect(master);
      wind.start();
      sinkTone = ctx.createOscillator();
      sinkTone.type = 'triangle';
      sinkTone.frequency.value = 180;
      sinkGain = ctx.createGain();
      sinkGain.gain.value = 0;
      sinkTone.connect(sinkGain).connect(master);
      sinkTone.start();
    }
  }

  function unlock() {
    prepare();
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  }

  const live = () => ctx && ctx.state === 'running' && !muted && !document.hidden;

  function tone(freq, dur, { type = 'sine', gain = 0.08, to = null, at = 0 } = {}) {
    if (!live()) return;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  return {
    dispose(){ wind?.stop();sinkTone?.stop();master?.disconnect();wind=null;sinkTone=null;ctx=null; },
    prepare,
    unlock,
    get muted() { return muted; },
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; },
    // Called every frame with the total-energy vario reading and airspeed.
    update(vario, speed, flying, now) {
      if (!ctx) return;
      const on = live() && flying;
      windGain.gain.setTargetAtTime(on ? 0.02 + Math.max(0, speed - 70) / 110 * 0.09 : 0, ctx.currentTime, 0.2);
      sinkGain.gain.setTargetAtTime(on && vario < -2.4 ? 0.018 : 0, ctx.currentTime, 0.15);
      sinkTone.frequency.setTargetAtTime(220 + vario * 18, ctx.currentTime, 0.2);
      if (on && vario > 0.2 && now >= nextBeep) {
        const f = 520 + Math.min(5, vario) * 140;
        tone(f, 0.09, { type: 'sine', gain: 0.07 });
        nextBeep = now + Math.max(110, 420 - vario * 70);
      }
    },
    radio() { tone(1800, 0.03, { type: 'square', gain: 0.02 }); tone(1300, 0.05, { type: 'square', gain: 0.015, at: 0.04 }); },
    stall() { tone(140, 0.5, { type: 'sawtooth', gain: 0.09, to: 70 }); tone(95, 0.45, { type: 'square', gain: 0.04, at: 0.05 }); },
    lift() { tone(660, 0.12, { gain: 0.06 }); tone(880, 0.16, { gain: 0.06, at: 0.1 }); },
    click() { tone(900, 0.03, { type: 'triangle', gain: 0.035 }); },
    hawk() { tone(2600, 0.35, { type: 'sine', gain: 0.03, to: 1500 }); },
    cloudbase() { [523, 659, 784].forEach((f, i) => tone(f, 0.25, { gain: 0.05, at: i * 0.08 })); },
    home() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.07, at: i * 0.12 })); },
    fail() { tone(330, 0.5, { type: 'triangle', gain: 0.07, to: 160 }); tone(247, 0.6, { type: 'triangle', gain: 0.05, at: 0.2, to: 120 }); },
  };
}

export function create(ctx){if(!ctx.audio)throw new Error('AudioContext required');return createAudio(ctx.audio);}