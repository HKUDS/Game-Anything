// Shared template shell structure, with chapter, handoff and licence feedback
// in place of the order quota and wall-clock delivery loop.
import * as scene from './scene.js';
import { look } from './art-look.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'settings', 'stats', 'news', 'end', 'menu',
  'pause', 'resume', 'reset', 'restart', 'locale', 'sound'].map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const audio = createPackAudio(cues);
const pauseFocus = kernel.pauseFocus(ui.menu, ui.resume, () => ui.pause);
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dictionary = {};

let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let paused = false;
let startedAt = 0;
let stoppedAt = 0;
let actionAt = -10000;
let layout;
let dpr;
let tutorial;
let actors = [];
let bubble;
let spoken = '';
let portrait;
let actionCue, previous, audiblePause = false;
window.__GA__ = G;
window.__GA_READY__ = false;
window.__GA_LIFE__ = () => {
  if (!layout) return null;
  const x = layout.w * .5, y = layout.foot, unit = layout.size * .17;
  return { actors, depth: { mode: 'layered', origin: { x, y }, across: { x: x + unit, y },
    away: { x: x + unit * .24, y: y - unit * .65 }, raised: { x, y: y - unit } } };
};

window.__GA_ART_STAGE__ = () => ({
  scene: presentation.art.room,
  subjects: actors.map((a) => ({ id: a.id, kind: 'actor', layer: canvas,
    bounds: a.bounds, face: a.face, root: a.root, height: layout.size,
    contact: { point: a.root, surface: { x: a.root.x, y: layout.foot } } })),
});

// The kernel's play clock stops while the run is ready or paused; fall back to wall time without it.
const clock = () => (window.GAPlayTime ? window.GAPlayTime() : performance.now());
const local = () => dictionary[lang];
const t = (key, values = {}) => (local()[key] ?? key).replace(/\{(\w+)\}/g, (_, id) => values[id] ?? '');
const text = (el, value) => { el.textContent = value; };
function item(parent, tag, label, attrs = {}) {
  const node = document.createElement(tag);
  if (label) node.textContent = label;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}
function position(el, x, y) {
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}
// Fork the rules quietly to show what this move costs and gains before it is taken.
function forecast(id) {
  return G.withoutNotifications(() => {
    const snap = G.snapshot();
    try {
      G.step(id);
      const after = G.state();
      return { time: after.time - snap.time, reach: after.reach - snap.reach };
    } finally { G.restore(snap); }
  });
}
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
function preview(el, delta) {
  const box = item(el, 'span', '', { class: 'cost', 'data-ga-preview': '' });
  look.hint({ role: 'delta', element: box, state: 'cost' });
  const claim = (key, copy) => item(box, 'span', t(copy, { n: signed(delta[key]) }),
    { 'data-ga-delta': key, 'data-ga-value': String(delta[key]), class: key });
  if (delta.time || !delta.reach) claim('time', 'costTime');
  if (delta.reach) claim('reach', 'gainReach');
}
function button(id, label, index, main, delta) {
  const idle = id === 'wait';
  const el = item(ui.objects, 'button', '', {
    type: 'button', class: 'ga-button target ' + (idle ? 'idle' : 'docket'),
    'data-ga-action': id,
  });
  look.hint({ role: 'control', element: el, state: main ? 'primary' : 'ready' });
  if (main) el.dataset.primary = '';
  if (!idle) {
    el.dataset.gaWorldObject = id;
    const box = layout.targets[index];
    el.style.setProperty('--art-top', box.y - layout.actionY + 'px');
    el.style.setProperty('--art-width', box.width + 'px');
    const symbol = item(el, 'span', index ? '▤' : '◆', { 'aria-hidden': 'true', class: 'symbol' });
    look.hint({ role: 'label', element: symbol });
  }
  item(el, 'span', label, { class: 'label' });
  if (!idle) preview(el, delta);
  position(el, idle ? layout.w / 2 : layout.docket[index],
    idle ? layout.h * (layout.phone && !layout.short ? .95 : .918) : layout.actionY);
  el.onclick = () => {
    const focus = el.matches(':focus-visible');
    if (!paused && G.step(id) && focus) {
      (ui.objects.querySelector('[data-primary]') ?? ui.objects.querySelector('button') ?? ui.restart)
        .focus({ preventScroll: true });
    }
  };
}
function measure(label, meter) {
  const props = { class: 'measure' };
  if (meter) Object.assign(props, {
    'data-ga-meter': meter.id, 'data-ga-meter-label': label,
    'data-ga-min': 0, 'data-ga-max': meter.max, 'data-ga-threshold': meter.threshold,
    'data-ga-fail': 'below', 'data-ga-level': meter.warning ? 'danger' : 'ok',
  });
  return look.meter({ role: 'readout', element: item(ui.stats, 'span', label, props),
    state: meter?.warning ? 'danger' : 'ok' });
}

function size() {
  const ratio = devicePixelRatio || 1;
  if (layout?.w === innerWidth && layout?.h === innerHeight && dpr === ratio) return false;
  dpr = ratio;
  layout = scene.composition(innerWidth, innerHeight);
  const { x, y, width, height } = layout.work;
  Object.assign($('#workpiece').style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
  canvas.width = Math.round(layout.w * dpr);
  canvas.height = Math.round(layout.h * dpr);
  return true;
}

function renderDOM() {
  size();
  // Forecast first: probing replaces the kernel's state object, so read S only afterwards.
  const forecasts = Object.fromEntries(G.legalActions().filter((a) => !a.idle).map(({ id }) => [id, forecast(id)]));
  const S = kernel.S, C = local(), result = G.status();
  const step = kernel.def.decision(S);
  const chapter = Math.min(2, Math.floor(S.index / 7));
  const current = C.beats[step];
  document.title = C.title;
  document.documentElement.lang = lang;
  ui.stage.dataset.status = result;
  ui.stage.dataset.chapter = String(chapter);
  text($('#mast h1'), C.title);
  text($('#subtitle'), C.subtitle);
  // The subtitle introduces the activity; once play starts the room carries it.
  $('#subtitle').hidden = S.index >= 2;
  text($('.goal'), C.goal);
  text(ui.pause, C.pause);
  text(ui.locale, C.language);
  text(ui.sound, C[sound ? 'mute' : 'sound']);
  ui.sound.setAttribute('aria-pressed', String(sound));
  text($('#menu h2'), C.paused);
  text(ui.resume, C.resume);
  text(ui.reset, C.restart);
  text(ui.restart, C.restart);
  look.surface({ role: 'mast', element: $('#mast h1') });
  for (const element of [ui.menu, ui.end, $('.goal'), $('#subtitle')]) look.surface({ role: 'panel', element });
  for (const element of [ui.pause, ui.locale, ui.sound, ui.resume, ui.reset, ui.restart]) {
    look.hint({ role: 'control', element });
  }

  ui.stats.replaceChildren();
  measure(C.chapter[chapter] + ' · ' + t('part', { n: Math.min(21, S.index + 1), total: 21 }));
  measure(t('clock', S), { id: 'time', max: kernel.def.config.tiers[S.tier].minutes, threshold: 0, warning: S.time <= 2 });
  measure(t('score', S), { id: 'reach', max: 32, threshold: S.target, warning: S.index >= 18 && S.reach < S.target });
  if (S.index > 1) measure(t('trust', S));
  ui.objects.replaceChildren();
  ui.scenery.replaceChildren();
  bubble = item(ui.scenery, 'div', '', { class: 'annotation speech', 'aria-hidden': 'true' });
  look.surface({ role: 'panel', element: bubble });
  const portraitPixels = Math.ceil(23 * dpr);
  portrait = item(bubble, 'canvas', '', { width: portraitPixels, height: portraitPixels });
  item(bubble, 'span', '', { 'data-ga-life-line': '' });
  spoken = '';

  if (result === 'playing') {
    const legal = G.legalActions();
    const has = (id) => legal.some((action) => action.id === id);
    for (const { id } of legal) {
      const slot = Number(id === 'right');
      const label = step === 'sign' && S.material !== 'feature' ? C.signFallback : current[slot ? 'right' : 'left'];
      button(id, id === 'wait' ? C.wait : label, slot, ['open', 'read'].includes(id), forecasts[id]);
    }
    let cue = current.cue;
    if (step === 'side-room') cue = has('left') ? C.creatorReturns : C.creatorHelps;
    if (step === 'front-desk') cue = C.creatorGone;
    if (step === 'copy' && !has('right')) cue = C.mainOnly;
    if (step === 'mount' && !has('right')) cue = C.mountCurrent;
    const label = (copy, className) => look.hint({ role: 'label',
      element: item(ui.scenery, 'p', copy, { class: 'annotation ' + className }) });
    const heading = label(cue, 'scene-line');
    const afterMast = $('#mast').getBoundingClientRect().bottom + 8 + heading.offsetHeight / 2;
    position(heading, layout.w / 2, Math.max(afterMast, layout.h * (layout.short ? .30 : .285)));
    if (S.index === 1 || (S.index >= 4 && S.index <= 13)) {
      const card = label(C.licence, 'rights-slip');
      position(card, layout.w / 2, layout.h * (layout.phone && !layout.short ? .882 : .842));
    } else if (S.rush >= 0) {
      const slip = label(t('condition', S), 'travel-slip');
      position(slip, layout.w / 2, layout.h * (layout.phone && !layout.short ? .882 : .842));
    }
  }

  ui.objects.inert = paused || result !== 'playing';
  ui.end.hidden = result === 'playing';
  ui.menu.hidden = !paused;
  // Promise, copy and credit are drawn on the desk; the toast only reports a failed load.
  ui.news.hidden = true;
  const promise = { creator: 'promiseKept', editor: 'promiseEditor', none: 'promiseNone' }[S.promise];
  if (result !== 'playing') {
    text($('#end h2'), C[S.ending]);
    const causes = { feature: 'reasonFeature', alternate: 'reasonAlternate', house: 'reasonHouse',
      rights: 'reasonRights', attribution: 'reasonAttribution', late: 'reasonLate', quiet: 'reasonQuiet', hold: 'reasonHold' };
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = { late: 'time', quiet: 'reach', rights: 'permission', attribution: 'credit', hold: 'hold' }[S.ending] ?? S.ending;
    text(cause, t(causes[S.ending], S));
    text($('#end .recap'), C[promise]);
    $('#tally').replaceChildren();
  }
  document.body.classList.toggle('past-tutorial', S.index >= 2);
}

function showLife(S, elapsed, age) {
  const opening = S.index === 0;
  const dialog = opening ? (reduced.matches ? 0 : Math.floor(elapsed / 1.8)) : -1;
  const bark = !opening && age >= 0 && age < 1200 && !reduced.matches;
  const actor = dialog >= 0 && dialog < 2 ? actors[dialog] : bark ? actors.at(-1) : null;
  bubble.hidden = !actor || G.status() !== 'playing';
  if (bubble.hidden) return;
  const message = local().life[opening ? dialog : 2];
  if (spoken !== message) {
    text(bubble.lastElementChild, message);
    const c = portrait.getContext('2d');
    c.setTransform(portrait.width / 28, 0, 0, portrait.height / 28, 0, 0);
    scene.paintPortrait(c, actor.id);
    Object.assign(bubble.dataset, {
      gaLifeSpeech: opening ? 'arrival-' + dialog : 'reply-' + S.index,
      speaker: actor.id, recipient: opening ? actors[1 - dialog]?.id ?? '' : '',
      kind: opening ? 'exchange' : 'bark', exchange: 'packet',
    });
    spoken = message;
  }
  const half = bubble.offsetWidth / 2;
  const x = Math.max(half + 4, Math.min(layout.w - half - 4, actor.x));
  bubble.style.setProperty('--tail', Math.round(actor.x - x) + 'px');
  position(bubble, x, actor.y);
}
function draw() {
  // rAF timestamps are not guaranteed to advance under automation clocks; read the play clock directly.
  const now = clock();
  if (size()) renderDOM();
  const frameTime = paused ? stoppedAt : now;
  const age = frameTime - actionAt;
  const elapsed = Math.max(0, (frameTime - startedAt) / 1000);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  actors = scene.paint(ctx, layout, presentation.art, kernel.S, {
    motion: !reduced.matches, idle: elapsed, age, status: G.status(), legal: G.legalActions(), cue: actionCue,
  });
  showLife(kernel.S, elapsed, age);
  requestAnimationFrame(draw);
}

function syncAudio() {
  const flow = document.documentElement.dataset.gaState;
  const quiet = paused || document.hidden || flow === 'paused';
  if (quiet !== audiblePause) {
    audiblePause = quiet;
    if (quiet) audio.pause();
    else void audio.resume();
  }
  const index = kernel.S?.index ?? 0;
  audio.setVolume(index >= 14 ? .79 : index >= 7 ? .70 : .60);
  audio.setBed(!quiet && flow === 'playing' && G.status() === 'playing' && ![7, 14].includes(index));
}
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('ga:run-state', syncAudio);
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });

kernel.on((event, action) => {
  if (event === 'reset' || event === 'restore') {
    startedAt = clock();
    actionAt = -10000;
    actionCue = undefined;
    audio.reset();
    audiblePause = false;
    if (event === 'reset') pauseFocus.show(false);
  } else actionAt = clock();
  renderDOM();
  if (event === 'reset' || event === 'restore') {
    tutorial?.start();
    if (kernel.S.index === 1 && kernel.S.history[0]?.id === 'open') tutorial?.actionApplied('open');
    else if (kernel.S.index > 0) tutorial?.skip();
  }
  if (event === 'step') {
    if (!tutorial?.actionApplied(action.id) && kernel.S.index <= 2) tutorial?.skip();
    const S = kernel.S, status = G.status();
    const occurrence = 'decision-' + S.index;
    actionCue = scene.actionFeedback(layout, action.id, S, status, previous);
    audio.emit({ role: 'ack', occurrence });
    const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[status];
    const success = S.reach > previous.reach || S.permission && !previous.permission || S.delivered && !previous.delivered;
    const role = terminal ?? (action.id === 'wait' ? 'mistake' :
      ['open', 'read'].includes(action.id) ? 'contact' : success ? 'success' : undefined);
    if (role) audio.emit({ role, occurrence });
    const pressure = S.time <= 2 || S.index >= 18 && S.reach < S.target;
    if (!terminal && pressure && !previous.pressure) audio.emit({ role: 'pressure', occurrence });
  }
  const { index, reach, time, target, material, permission, delivered } = kernel.S;
  previous = { reach, material, permission, delivered, pressure: time <= 2 || index >= 18 && reach < target };
  syncAudio();
});

function togglePause(next) {
  if (G.status() !== 'playing') return;
  const now = clock();
  if (next) { stoppedAt = now; pauseFocus.remember(); }
  else {
    startedAt += now - stoppedAt;
    actionAt += now - stoppedAt;
  }
  paused = next;
  renderDOM();
  pauseFocus.show(next, !next);
  syncAudio();
}
function restart() {
  paused = false;
  G.reset(seed);
  ui.objects.querySelector('[data-primary]')?.focus();
}
ui.pause.onclick = () => togglePause(true);
ui.resume.onclick = () => togglePause(false);
ui.restart.onclick = ui.reset.onclick = restart;
ui.sound.onclick = () => {
  sound = !sound;
  void audio.setEnabled(sound);
  syncAudio();
  renderDOM();
};
ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  renderDOM();
  tutorial?.setStrings(local());
};
document.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !event.repeat) togglePause(!paused);
});

try {
  await Promise.all(['zh-CN', 'en'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale unavailable: ' + locale);
    dictionary[locale] = await response.json();
  }));
  G.reset(seed);
  await document.fonts.ready;
  renderDOM();
  tutorial = createTutorial({ script: presentation.tutorial, strings: local(), onReplay: restart });
  requestAnimationFrame(draw);
  window.__GA_READY__ = true;
} catch (error) {
  ui.news.hidden = false;
  text(ui.news, error.message);
  throw error;
}
