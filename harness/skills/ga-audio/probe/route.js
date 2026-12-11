// Installed with audio-probe.js before navigation. Route observations never drive the game API.
(() => {
  const probe = window.__GA_AUDIO_PROBE__;
  const occurrence = 'data-ga-audio-occurrence';
  let watched, frame;

  function visible(el) {
    if (!el?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 &&
      r.left < innerWidth && r.top < innerHeight;
  }

  window.__gaAudioRoute = {
    point(selector) {
      const el = document.querySelector(selector);
      if (!visible(el)) return null;
      const r = el.getBoundingClientRect();
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
      const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y, tabIndex: el.tabIndex } : null;
    },
    watch({ selector, impact }) {
      const initial = impact && document.querySelector(impact)?.getAttribute(occurrence);
      cancelAnimationFrame(frame);
      watched = { selector, impact, initial, at: performance.now(), click: null, reveal: null };
      return watched.at;
    },
    result() {
      const { at, click, reveal } = watched;
      cancelAnimationFrame(frame);
      return { click, reveal, status: window.__GA__?.status?.(),
        levels: probe.levels.filter(([time]) => time >= at),
        cues: probe.stingers.filter(({ t }) => t >= at),
        media: probe.media.filter(({ t }) => t >= at),
      };
    },
    startCapture() { probe.recording = true; },
    capture() {
      probe.recording = false;
      return Object.entries(probe.rec).map(([id, tracks]) => ({
        sampleRate: probe.contexts[id].sampleRate,
        channels: tracks.map(blocks => blocks.map(block => btoa(String.fromCharCode(...new Uint8Array(block.buffer))))),
      }));
    },
  };

  window.addEventListener('click', event => {
    if (!watched || !event.isTrusted || !event.target.closest?.(watched.selector)) return;
    watched.click = performance.now();
    if (!watched.impact) return;
    const sample = () => {
      const el = document.querySelector(watched.impact);
      const id = el?.getAttribute(occurrence);
      if (id && id !== watched.initial && visible(el)) {
        watched.reveal = { id, at: performance.now(), status: window.__GA__?.status?.() };
      } else frame = requestAnimationFrame(sample);
    };
    frame = requestAnimationFrame(sample);
  }, true);
})();
