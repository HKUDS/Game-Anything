const MAX_ONE_SHOTS = 8;
const gains = { ack: 0.48, contact: 0.7, mistake: 0.74, pressure: 0.61,
  success: 0.7, loss: 0.75, win: 0.76, draw: 0.64, bed: 0.085 };
const terminal = new Set(['win', 'loss', 'draw']);
const clamp = (value) => Math.max(0, Math.min(1, value));

function makeNoise(ctx) {
  const length = Math.round(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 9127;
  for (let index = 0; index < length; index++) {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    data[index] = state / 2147483648;
  }
  return buffer;
}

export function createPackAudio(palette, { volume = 0.75, sampleRate } = {}) {
  const voices = new Set();
  const seen = new Set();
  const clips = new Map();
  const loading = new AbortController();
  const files = new Set([...Object.values(palette.roles), ...Object.values(palette.materials)]
    .map((cue) => cue.clip).filter(Boolean));
  let ctx, master, compressor, noise, bed;
  let enabled = false;
  let paused = false;
  let disposed = false;
  let bedWanted = false;
  let level = Number.isFinite(volume) ? clamp(volume) : 0.75;

  function preload() {
    for (const file of files) {
      const active = ctx;
      void fetch(new URL(file, import.meta.url), { signal: loading.signal })
        .then((response) => {
          if (!response.ok) throw new Error('audio clip unavailable');
          return response.arrayBuffer();
        })
        .then((bytes) => active.decodeAudioData(bytes))
        .then((buffer) => { if (!disposed) clips.set(file, buffer); })
        .catch(() => {}); // The local recipe remains available while loading or when decoding fails.
    }
  }

  function remove(voice, cancel = false) {
    if (!voices.delete(voice)) return;
    if (voice === bed) bed = undefined;
    voice.bus.disconnect(master);
    for (const node of voice.nodes) node.disconnect();
    if (cancel) for (const source of voice.sources) source.stop();
  }

  function stopAll() {
    for (const voice of voices) remove(voice, true);
  }

  function makeVoice(role, sources, bus, nodes) {
    const voice = { role, sources: new Set(sources), bus, nodes };
    voices.add(voice);
    for (const source of sources) {
      source.addEventListener('ended', () => {
        voice.sources.delete(source);
        if (voice.sources.size === 0) remove(voice);
      }, { once: true });
    }
    return voice;
  }

  function play(cue, role, strength, occurrence) {
    const bus = ctx.createGain();
    bus.gain.value = gains[role] * strength;
    bus.connect(master);
    const when = ctx.currentTime + 0.004;
    const sources = [];
    const nodes = [];
    const starts = [];
    const stops = [];
    const buffer = clips.get(cue.clip);
    let end = when;
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(bus);
      sources.push(source);
      nodes.push(source);
      starts.push(when);
      end = when + buffer.duration;
    } else {
      for (const layer of cue.layers) {
        const start = when + (layer.at ?? 0);
        const isBed = role === 'bed';
        const layerGain = ctx.createGain();
        layerGain.gain.setValueAtTime(0, start);
        layerGain.gain.linearRampToValueAtTime(layer.gain, start + (isBed ? 0.35 : 0.006));
        layerGain.connect(bus);
        let source;
        if (layer.type === 'noise') {
          source = ctx.createBufferSource();
          noise ??= makeNoise(ctx);
          source.buffer = noise;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.Q.value = 0.85;
          filter.frequency.setValueAtTime(layer.from, start);
          filter.frequency.exponentialRampToValueAtTime(layer.to, start + layer.length);
          source.connect(filter);
          filter.connect(layerGain);
          nodes.push(filter);
        } else {
          source = ctx.createOscillator();
          source.type = layer.type;
          source.frequency.setValueAtTime(layer.from, start);
          if (!isBed) source.frequency.exponentialRampToValueAtTime(layer.to, start + layer.length);
          source.connect(layerGain);
        }
        if (!isBed) {
          const stop = start + layer.length;
          layerGain.gain.exponentialRampToValueAtTime(0.0001, stop);
          stops.push(stop);
          end = Math.max(end, stop);
        }
        nodes.push(source, layerGain);
        sources.push(source);
        starts.push(start);
      }
    }
    const voice = makeVoice(role, sources, bus, nodes);
    const probe = globalThis.__GA_AUDIO_PROBE__;
    if (role === 'bed') probe?.observeMusicCue?.(cue.id, bus, sources);
    else probe?.observeStinger?.(cue.id, bus, when, end, { role, occurrence });
    for (const [index, source] of sources.entries()) {
      source.start(starts[index]);
      if (stops[index] !== undefined) source.stop(stops[index]);
    }
    return voice;
  }

  function syncBed() {
    if (bedWanted && enabled && !paused && ctx?.state === 'running') {
      bed ??= play(palette.roles.bed, 'bed', 1);
    } else if (bed) remove(bed, true);
  }

  async function setEnabled(value) {
    enabled = !!value && !disposed;
    if (!enabled) {
      stopAll();
      return false;
    }
    try {
      if (!ctx) {
        const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!Context) { enabled = false; return false; }
        ctx = sampleRate === undefined ? new Context() : new Context({ sampleRate });
        master = ctx.createGain();
        master.gain.value = level;
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.ratio.value = 8;
        master.connect(compressor);
        compressor.connect(ctx.destination);
        preload();
      }
      if (ctx.state !== 'running' && ctx.state !== 'closed') await ctx.resume();
      syncBed();
      return enabled && ctx.state === 'running';
    } catch {
      enabled = false;
      return false;
    }
  }

  function emit({ role, occurrence, material, intensity = 1 }) {
    if (role === 'bed' || !Object.hasOwn(palette.roles, role) ||
        typeof occurrence !== 'string' || !occurrence || !Number.isFinite(intensity)) return false;
    const key = JSON.stringify([occurrence, role]);
    if (seen.has(key)) return false;
    seen.add(key);
    if (terminal.has(role)) {
      bedWanted = false;
      for (const voice of voices) if (voice.role !== 'ack') remove(voice, true);
    }
    if (!enabled || paused || ctx?.state !== 'running' || intensity <= 0) return false;
    if (voices.size - Number(Boolean(bed)) >= MAX_ONE_SHOTS) remove([...voices].find((voice) => voice !== bed), true);
    const variant = Object.hasOwn(palette.materials, material) ? palette.materials[material] : null;
    const cue = variant?.role === role ? variant : palette.roles[role];
    play(cue, role, clamp(intensity), occurrence);
    return true;
  }

  return {
    setEnabled, emit,
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      level = clamp(value);
      if (master) master.gain.setTargetAtTime(level, ctx.currentTime, 0.015);
    },
    setBed(active) { bedWanted = !!active; syncBed(); },
    pause() { paused = true; stopAll(); },
    resume() { paused = false; return enabled ? setEnabled(true) : Promise.resolve(false); },
    reset() { seen.clear(); bedWanted = false; paused = false; stopAll(); },
    async dispose() {
      if (disposed) return;
      disposed = true;
      enabled = false;
      stopAll();
      loading.abort();
      clips.clear();
      master?.disconnect();
      compressor?.disconnect();
      if (ctx && ctx.state !== 'closed') await ctx.close();
    },
  };
}
