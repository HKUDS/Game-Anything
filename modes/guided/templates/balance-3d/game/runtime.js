import * as scene from './scene.js';
import { playCue } from './sound.js';
import presentation from './presentation.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const engine = window.GAKernel(window.GAME_RULES);
const game = engine.api;
const { config } = engine.def;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
const tables = {};
window.__GA_READY__ = false;

let sound = false;
const sceneAudio = scene.makeAudio?.(() => document.documentElement.dataset.gaState === 'playing' && game.status() === 'playing');
let dispatching;
let landing;
let lookOverlay;
let dirty = true;
let lastFrame;
let presentationOrigin = 0;
let elapsed = 0;
let visibleElapsed = 0;
let actionAt = -1000;
let result = null;
let pending = null;
let shownSize = null;
// A timed belt advances on its own only while a person plays. A Game API caller that steps or
// restores the game owns the clock until the next pointer or key input, so one seed and action
// list reach the same outcome here and in the headless runner.
let ownStep = false;
let apiClock = false;
const step = (id) => {
  ownStep = true;
  try { return game.step(id); } finally { ownStep = false; }
};
const log = [];
let layout;
const roles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
const palette = Object.fromEntries(roles.map((key) => [key,
  getComputedStyle(document.documentElement).getPropertyValue('--ga-' + key).trim()]));
const format = (name, values = {}) => tables[lang][name].replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
const text = (selector, value) => { $(selector).textContent = value; };
const show = (selector, yes) => { $(selector).hidden = !yes; };

function place(parent, kind, value, className, [x, y]) {
  const el = document.createElement(kind);
  el.className = className;
  el.textContent = value;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  $(parent).append(el);
  return el;
}

function apply(id) {
  if (game.status() !== 'playing') return;
  apiClock = false;
  if (!fast && config.tickMs && engine.S.round >= 2) {
    pending = id;
    sceneAudio?.emit('ack', sceneAudio?.occurrence());
    dirty = true;
    return;
  }
  const fromKeyboard = document.activeElement?.matches(':focus-visible');
  dispatching = sceneAudio?.occurrence();
  try { if (!step(id)) return; } finally { dispatching = undefined; }
  elapsed = 0;
  draw();
  if (fromKeyboard) ($('#objects [data-primary]') ?? $('#objects [data-ga-action="' + id + '"]') ?? $('#restart')).focus();
}

function resize() {
  const width = innerWidth, height = innerHeight, pixelRatio = Math.min(devicePixelRatio, 2);
  if (layout?.width === width && layout?.height === height && layout?.pixelRatio === pixelRatio) return;
  layout = { width, height, pixelRatio, phone: width < 680 };
  scene.resize(layout);
  dirty = true;
}

function updateHud() {
  dirty = false;
  const state = engine.S;
  const status = game.status();
  const playing = status === 'playing';
  const guide = game.phase() === 'opening' && state.turn < 2 && state.bad === 0;
  const targetId = guide ? presentation.opening[state.turn] : null;
  const geometry = scene.points(layout);
  const labels = tables[lang];
  document.title = labels.title;
  document.documentElement.lang = lang;
  stage.dataset.status = status;
  text('#mast h1', labels.title);
  text('.subtitle', labels.subtitle);
  text('.goal', format('goal', state));
  text('#locale', labels.switchLanguage);
  text('#pause', labels.pause);
  text('#sound', sound ? labels.mute : labels.sound);
  $('#sound').setAttribute('aria-pressed', String(sound));
  const tally = format('score', { ...state, shown: Math.min(state.round + 1, config.rounds), total: config.rounds });
  // A scene may draw the tally as a quota meter; otherwise it is plain text.
  if (scene.meter) scene.meter($('#stats'), state, tally, labels);
  else text('#stats', tally);
  $('#stats').setAttribute('aria-live', 'off');
  const focusedId = document.activeElement?.dataset.gaAction;
  $('#objects').replaceChildren();
  $('#scenery').replaceChildren();
  if (playing) {
    const legal = game.legalActions();
    for (const move of legal) {
      const position = geometry[move.id];
      const button = place('#objects', 'button', labels.controls[move.id], 'ga-button target fixture ' + move.id, position);
      button.type = 'button';
      button.dataset.gaAction = move.id;
      lookOverlay?.hint({ role: 'control', element: button });
      if (!move.idle) button.dataset.gaWorldObject = move.id;
      if (move.id === targetId) {
        button.dataset.primary = '';
        const anchor = scene.promptPoint ? scene.promptPoint(move.id, position, layout) : [position[0], position[1] + 45];
        const note = place('#objects', 'span', labels.prompts[state.turn], 'annotation prompt', anchor);
        note.dataset.gaPrompt = targetId;
        lookOverlay?.hint({ role: 'cue', element: note });
      }
      if (config.tickMs && !move.idle) {
        const active = move.i === state.gate;
        button.setAttribute('aria-pressed', String(active));
        if (!active && (pending === move.id || (state.settle && move.i === state.command))) button.dataset.queued = '';
      }
      button.onclick = () => apply(move.id);
      if (move.id === focusedId) button.focus({ preventScroll: true });
    }
    for (const { key, values, point } of scene.readouts(state, geometry, layout, pending)) {
      place('#scenery', 'span', format(key, values), 'annotation readout', point).dataset.readout = key;
    }
  }
  const openingConfirmed = guide && state.turn === 1;
  const feedback = state.notice ? format(state.notice, state) : '';
  text('#news', feedback);
  show('#news', playing && Boolean(feedback));
  const news = $('#news');
  if (openingConfirmed) news.dataset.gaConfirmed = presentation.opening[0];
  else delete news.dataset.gaConfirmed;
  news.dataset.tone = state.ok ? 'success' : 'danger';
  show('#end', !playing);
  if (!playing) {
    text('#end h2', labels[status]);
    text('#end .recap', format('finalScore', state));
    text('#end [data-ga-cause]', labels[status === 'won' ? 'wonReason' : 'lostReason']);
    text('#restart', labels.restart);
  }
  text('#menu h2', labels.pause);
  text('#resume', labels.resume);
  text('#reset', labels.restart);
}

function draw() {
  resize();
  if (dirty) updateHud();
  scene.paint({
    state: engine.S, status: game.status(), layout, time: reducedMotion.matches ? 0 : visibleElapsed / 1000,
    age: reducedMotion.matches ? 1000 : visibleElapsed - actionAt, result, history: log, pending,
    motion: !reducedMotion.matches,
    fraction: reducedMotion.matches ? 0 : elapsed / (config.tickMs || 1),
  });
}

engine.on((event, move) => {
  dirty = true;
  if (event === 'restore' || (event === 'step' && !ownStep)) apiClock = true;
  if (event === 'reset') apiClock = false;
  if (event !== 'step') {
    elapsed = 0;
    visibleElapsed = 0;
    presentationOrigin = window.GAPlayTime();
    lastFrame = undefined;
    actionAt = -1000;
    landing = null;
    sceneAudio?.reset();
    result = null;
    pending = null;
    log.length = 0;
    shownSize = engine.S.size ?? null;
    return;
  }
  if (engine.S.notice) {
    actionAt = visibleElapsed;
    result = { id: move.id, ok: engine.S.ok, delta: engine.S.delta, routed: engine.S.routed, size: shownSize };
    log.push({ ...result, seed: log.length });
  }
  shownSize = engine.S.size ?? null;
  if (dispatching) sceneAudio?.emit('ack', dispatching);
  if (sceneAudio && ownStep && engine.S.notice) {
    const terminal = { won: 'win', lost: 'loss' }[game.status()];
    landing = { role: terminal ?? (engine.S.ok ? 'success' : 'mistake'),
      occurrence: dispatching ?? sceneAudio?.occurrence(), time: actionAt + 420 };
    if (terminal || reducedMotion.matches || fast) landing.time = actionAt;
  } else if (!sceneAudio) {
    if (sound && engine.S.notice) playCue(game.status() === 'won' ? 'won' : engine.S.ok ? 'good' : 'miss');
  }
});

function restart() {
  game.reset(seed);
  draw();
  $('#objects [data-primary]')?.focus();
}

function frame(now) {
  const wallDelta = lastFrame === undefined ? 0 : now - lastFrame;
  const dt = Math.min(100, wallDelta);
  lastFrame = now;
  if (!document.hidden) {
    visibleElapsed = Math.max(0, now - presentationOrigin);
    if (!fast && config.tickMs && document.documentElement.dataset.gaState === 'playing' &&
        game.status() === 'playing' && engine.S.round >= 2 && !apiClock) {
      elapsed += dt;
      while (elapsed >= config.tickMs && game.status() === 'playing') {
        const remainder = elapsed - config.tickMs;
        step(pending ?? 'wait');
        pending = null;
        elapsed = remainder;
      }
    }
  } else presentationOrigin += wallDelta;
  draw();
  if (landing && visibleElapsed >= landing.time) {
    sceneAudio?.emit(landing.role, landing.occurrence);
    landing = null;
  }
  requestAnimationFrame(frame);
}

await Promise.all(['zh-CN', 'en'].map(async (locale) => {
  const response = await fetch('./i18n/' + locale + '.json');
  if (!response.ok) throw new Error('Missing locale ' + locale);
  tables[locale] = await response.json();
}));
await scene.mount($('canvas'), palette);
$('#locale').onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  dirty = true;
  draw();
};
$('#sound').onclick = () => {
  sound = !sound;
  if (sceneAudio) void sceneAudio.enable(sound);
  else {
    if (sound) playCue('good');
  }
  dirty = true;
};
$('#restart').onclick = restart;
document.addEventListener('keydown', (event) => {
  if (!event.repeat && Object.hasOwn(presentation.keys, event.key)) {
    event.preventDefault();
    apply(presentation.keys[event.key]);
  }
});
// Publish the Game API once fonts, art and locales are in, so the ready screen starts on a drawn scene.
window.ga = window.__GA__ = game;
game.reset(seed);
draw();
lookOverlay = scene.overlay?.();
window.__GA_READY__ = true;
requestAnimationFrame(frame);
