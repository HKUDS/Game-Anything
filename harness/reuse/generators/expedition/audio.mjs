// Two vowel-like syllables adapted from Studio sound.js. No linguistic synthesis.
export function greeting(audio, pitch = 1) {
  const buffer = audio.createBuffer(1, Math.ceil(.46 * audio.sampleRate), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (const [at, base, f1, f2] of [[0,228,740,1250],[.21,313,370,2250]]) {
    for (let i = 0; i < .24 * audio.sampleRate; i++) {
      const t = i / audio.sampleRate;
      let v = 0;
      for (let h = 1; h <= 13; h++) {
        const f = h * base * pitch;
        const gain = .32/h + Math.exp(-(((f-f1)/160)**2)) + .52*Math.exp(-(((f-f2)/220)**2));
        v += gain * Math.sin(2*Math.PI*f*(t+.014*Math.sin(12*t)));
      }
      data[Math.round(at * audio.sampleRate) + i] += v * .36 * Math.sin(Math.PI*t/.24);
    }
  }
  return buffer;
}

export function instrument(audio, options = {}) {
  const bus = audio.createGain(), voices = new Set();
  bus.connect(audio.destination);
  let disposed = false;
  function stop() {
    for (const node of voices) { node.stop(); node.disconnect(); }
    voices.clear();
  }
  function start(node, at, duration) {
    if (disposed) throw Error('Disposed instrument');
    voices.add(node);
    node.onended = () => { voices.delete(node); node.disconnect(); };
    node.start(at);
    node.stop(at + duration);
  }
  function bell(hz, at, length) {
    for (const [partial, level] of [[1,.22],[2.01,.055],[3.99,.024]]) {
      const osc = audio.createOscillator(), env = audio.createGain();
      osc.frequency.value = hz * partial;
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(level, at + .006);
      env.gain.exponentialRampToValueAtTime(.0001, at + length);
      osc.connect(env).connect(bus);
      start(osc, at, length);
    }
  }
  return {
    play(event) {
      if (disposed) throw Error('Disposed instrument');
      stop();
      const t = audio.currentTime, pitch = options.pitch ?? 1;
      if (event === 'voice') {
        const node = audio.createBufferSource();
        node.buffer = greeting(audio, pitch);
        node.connect(bus);
        start(node, t, node.buffer.duration);
        return;
      }
      const [notes, beat] = event === 'pickup' ? [[660,990,1320],.075]
        : event === 'cleared' ? [[330,392,494,587,523,494,392,294],.26] : [[220,233,165,220,147,165],.14];
      notes.forEach((hz, i) => bell(hz*pitch, t+i*beat, .48));
    },
    mute(value) { bus.gain.value = value ? 0 : 1; },
    get active() { return voices.size; },
    stop,
    dispose() { stop(); bus.disconnect(); disposed = true; },
  };
}
