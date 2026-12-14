// GLSL materials use the WebGL path. Check the actual backend after Three's fallback.
export async function makeRenderer(T, canvas, { gpu, low }) {
  const settings = { canvas, antialias: !low, preserveDrawingBuffer: true };
  if (gpu && navigator.gpu) {
    try {
      const { WebGPURenderer } = await import('../assets/three/three.webgpu.js');
      const renderer = new WebGPURenderer(settings);
      await renderer.init();
      if (renderer.backend.isWebGPUBackend) {
        canvas.dataset.renderer = 'webgpu';
        return renderer;
      }
      renderer.dispose();
    } catch (error) {
      console.warn('WebGPU initialization failed', error);
    }
  }
  canvas.dataset.renderer = 'webgl2';
  return new T.WebGLRenderer(settings);
}

// Call during a user gesture. Unsupported or blocked audio leaves the game playable.
export function makeChime() {
  let context;
  return (hz = 440) => {
    if (!globalThis.AudioContext) return;
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') context.resume().catch(() => {});
      const wave = context.createOscillator();
      const gain = context.createGain();
      const t = context.currentTime;
      wave.frequency.value = hz;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(.045, t + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .22);
      wave.connect(gain).connect(context.destination);
      wave.start(t);
      wave.stop(t + .23);
    } catch { /* Audio devices can be unavailable. */ }
  };
}
