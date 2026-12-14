import { mountScene } from './stage.js';
import settings from './settings.js';

const canvas = document.querySelector('canvas[data-ga-scene]');
if (canvas) {
  const capture = new URLSearchParams(location.search).has('ga-frame');
  const stage = await mountScene(canvas, { ...settings, capture },
    new URL('../assets/three/three.module.js', import.meta.url).href);
  if (capture) canvas.gaFrame = (seconds, patch) => stage.draw(seconds, patch);
  canvas.addEventListener('ga-shot', ({detail}) => stage.draw(undefined, detail));
  canvas.dataset.ready = 'true';
  window.addEventListener('pagehide', e => { if (!e.persisted) stage.dispose(); });
}
