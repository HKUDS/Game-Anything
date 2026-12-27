// Adapted from Truss Me! game/audio.js, MIT. See LICENSE and provenance.json.
export const LEAD = Object.freeze([72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 74, 0, 76, 0, 0, 0, 69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 72, 0, 74, 0, 0, 0,
  72, 0, 76, 0, 79, 0, 81, 79, 77, 0, 76, 0, 74, 0, 72, 0, 74, 0, 71, 0, 67, 0, 71, 74, 72, 0, 0, 0, 0, 0, 0, 0]);
export const BASS = Object.freeze([48, 55, 52, 55, 45, 52, 48, 52, 41, 48, 45, 48, 43, 50, 47, 50]);
export const noteFrequency = n => 440 * Math.pow(2, (n - 69) / 12);

/** Schedule finite phrases on a caller-owned AudioContext or OfflineAudioContext. */
export function createChiptune({context, output = context?.destination, gain = 0.5,
  bpm = 112, transpose = 0, lead = LEAD, bass = BASS, percussion = true} = {}) {
  if (!context?.createOscillator || !output) throw TypeError('Provide an AudioContext and output');
  function number(value, name, min, max) {
    if (!Number.isFinite(value) || value < min || value > max) throw RangeError(name + ' is out of range');
    return value;
  }
  const tempo = value => number(value, 'bpm', 30, 260);
  const tuning = value => number(value, 'transpose', -36, 36);
  tempo(bpm); tuning(transpose); number(gain, 'gain', 0, 1);
  const sequence = (notes, name) => {
    if (!Array.isArray(notes) || !notes.length || notes.some(n => !Number.isInteger(n) || n < 0 || n > 127)) {
      throw TypeError(name + ' must be a nonempty MIDI-note array, with 0 for a rest');
    }
    return [...notes];
  };
  const melody = sequence(lead, 'lead'), low = sequence(bass, 'bass');
  const master = context.createGain(), music = context.createGain();
  master.gain.value = gain; music.gain.value = 0.16;
  music.connect(master); master.connect(output);
  const active = new Set();
  let level = gain, muted = false, disposed = false;
  function usable() { if (disposed) throw Error('Chiptune is disposed'); }
  function connect(source, nodes, destination) {
    let previous = source;
    for (const node of nodes) { previous.connect(node); previous = node; }
    previous.connect(destination); active.add(source);
    source.onended = () => { active.delete(source); source.disconnect(); for (const node of nodes) node.disconnect(); };
  }
  function tone(midi, at, duration, type, volume) {
    const osc = context.createOscillator(), envelope = context.createGain();
    osc.type = type; osc.frequency.setValueAtTime(noteFrequency(midi), at);
    envelope.gain.setValueAtTime(volume, at);
    envelope.gain.exponentialRampToValueAtTime(0.0008, at + duration);
    connect(osc, [envelope], music); osc.start(at); osc.stop(at + duration + 0.02);
  }
  function noise(at) {
    const duration = 0.05, length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate), samples = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; samples[i] = (seed / 4294967296) * 2 - 1; }
    const src = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain();
    src.buffer = buffer; filter.type = 'highpass'; filter.frequency.value = 6000; filter.Q.value = 0.7;
    envelope.gain.setValueAtTime(0.04, at); envelope.gain.exponentialRampToValueAtTime(0.0008, at + duration);
    connect(src, [filter, envelope], master); src.start(at);
  }
  function schedule({at = context.currentTime, steps = 64, fromStep = 0, bpm: rate = bpm,
    transpose: shift = transpose, percussion: drums = percussion} = {}) {
    usable(); tempo(rate); tuning(shift);
    number(at, 'at', 0, Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(steps) || steps < 1 || steps > 4096 || !Number.isSafeInteger(fromStep) || fromStep < 0) {
      throw RangeError('steps must be 1..4096 and fromStep a nonnegative safe integer');
    }
    const start = Math.max(context.currentTime, at), dt = 60 / rate / 4;
    let end = start, voices = 0;
    for (let i = 0; i < steps; i++) {
      const step = fromStep + i, time = start + i * dt, note = melody[step % melody.length];
      if (note) { tone(note + shift, time, dt * 1.8, 'square', 0.06); end = Math.max(end, time + dt * 1.8 + 0.02); voices++; }
      if (step % 4 === 0 && low[(step / 4) % low.length]) {
        tone(low[(step / 4) % low.length] + shift, time, dt * 3.5, 'triangle', 0.12);
        end = Math.max(end, time + dt * 3.5 + 0.02); voices++;
      }
      if (drums && step % 8 === 4) { noise(time); end = Math.max(end, time + 0.05); voices++; }
    }
    return {at: start, end, nextAt: start + steps * dt, stepDuration: dt, fromStep, steps, voices, bpm: rate, transpose: shift};
  }
  function setGain(value) { usable(); level = number(value, 'gain', 0, 1); master.gain.setValueAtTime(muted ? 0 : level, context.currentTime); }
  function setMuted(value) { usable(); muted = !!value; master.gain.setValueAtTime(muted ? 0 : level, context.currentTime); }
  function stop() {
    for (const source of active) { try { source.stop(); } catch {} source.disconnect(); }
    active.clear();
  }
  function dispose() { if (disposed) return; stop(); music.disconnect(); master.disconnect(); disposed = true; }
  return {schedule, stop, dispose, setGain, setMuted, output: master,
    get muted() { return muted; }, get disposed() { return disposed; }, get activeVoices() { return active.size; }};
}
