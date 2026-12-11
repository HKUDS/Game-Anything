import * as scene from './scene.js';
import { actionSound, audio, presentationKind } from './sound.js';
import { look } from './art-look.js';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'settings', 'stats', 'news', 'end',
  'restart', 'locale', 'sound'].map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { config } = kernel.def;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const dictionary = {};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let audioEpisode = 0;
let audioToggle = 0;
let dirty = true;
let lastTime = 0;
let sceneStartedAt = 0;
let actionTime = -10000;
let effect = null;
let layout;
let lastFocus;
let guidance;
let guideStep = 0;
let guideSkipped = false;
let guidePending = null;

window.__GA__ = G;
window.__GA_READY__ = false;
// The kernel owns ready, pause and the result flow; the scene only reads its state.
const paused = () => document.documentElement.dataset.gaState === 'paused';
const t = (key, values = {}) => (dictionary[lang]?.[key] ?? key).replace(/\{\s*(\w+)\s*\}/g, (_, name) => values[name] ?? '');
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const set = (el, attrs) => {
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
};
const position = (el, { x, y, w }) => {
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  if (w) el.style.width = w + 'px';
  return el;
};
function item(parent, tag, value, attrs, where) {
  const el = set(document.createElement(tag), attrs);
  if (value) el.textContent = value;
  if (where) position(el, where);
  parent.append(el);
  return el;
}
// Scene labels and targets are centred on their anchor; keep the whole box on screen.
// A wrapped note keeps its card as narrow as its widest line, with no empty band beside it.
function hug(el) {
  el.style.width = '';
  const range = document.createRange();
  range.selectNodeContents(el);
  const widest = Math.max(0, ...[...range.getClientRects()].map((box) => box.width));
  const css = getComputedStyle(el);
  const frame = css.boxSizing === 'border-box'
    ? ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, key) => sum + parseFloat(css[key]), 0) : 0;
  el.style.width = `${Math.ceil(widest + frame) + 1}px`;
}

function fit(el, where) {
  const half = el.offsetWidth / 2, margin = 8;
  return position(el, { ...where, x: Math.min(Math.max(where.x, half + margin), innerWidth - half - margin) });
}

function markAudio(element, occurrence) {
  if (element) element.dataset.gaAudioOccurrence = occurrence;
}

function act(id) {
  if (paused() || G.status() !== 'playing') return;
  const focus = document.activeElement;
  lastFocus = focus?.matches(':focus-visible') && focus.dataset.gaAction === id;
  const before = kernel.def.observe(kernel.S);
  if (!G.step(id)) return;
  draw(lastTime);
  const status = G.status();
  const occurrence = audioEpisode + '/move-' + kernel.S.turn;
  markAudio(ui.stage, occurrence);
  if (status !== 'playing') markAudio($('#end h2'), occurrence);
  else {
    if (!ui.news.hidden) markAudio(ui.news, occurrence);
    const confirmation = $('.ga-tutorial__confirmed[data-ga-confirmed="' + id + '"]');
    if (!confirmation?.hidden) markAudio(confirmation, occurrence);
    markAudio($('[data-look-role="fishing-tension"]'), occurrence);
  }
  actionSound(occurrence, before, kernel.def.observe(kernel.S), status);
}
// What a move costs and earns, read from the rules on a copy of the visible state.
function consequence(id) {
  const action = G.legalActions().find((entry) => entry.id === id);
  if (!action || action.idle) return null;
  const after = JSON.parse(JSON.stringify(kernel.S));
  kernel.def.apply(after, action);
  return { round: after.round - kernel.S.round, good: after.good - kernel.S.good };
}
function delta(parent, key, value, copy) {
  const element = item(parent, 'span', copy, { 'data-ga-delta': key, 'data-ga-value': value });
  return look.hint({ role: 'fishing-delta', element });
}
function button(id, label, where, opts = {}) {
  const mark = { 'data-ga-action': id, class: 'ga-button target ' + (opts.style || ''), type: 'button' };
  if (opts.object !== false) mark['data-ga-world-object'] = id;
  if (opts.hot) mark['data-primary'] = '';
  if (opts.label) mark['aria-label'] = opts.label;
  const el = item(ui.objects, 'button', '', mark, where);
  if (opts.symbol) item(el, 'span', opts.symbol, { 'aria-hidden': 'true', class: 'symbol' });
  item(el, 'span', label, {});
  const next = consequence(id);
  if (next) {
    // One beat is the shared price shown beside the clock; longer moves and catches say so on the button.
    const own = next.round !== 1 || next.good;
    if (next.round === 1) el.setAttribute('aria-describedby', 'step-cost');
    if (own) {
      const sub = item(el, 'span', '', { class: 'action-sub', 'data-ga-preview': '' });
      if (opts.sub) sub.append(opts.sub + ' · ');
      if (next.round !== 1) delta(sub, 'round', next.round, t(next.round === 1 ? 'beat' : 'beats', { n: next.round }));
      if (next.good) delta(sub, 'good', next.good, t('logged', { n: next.good }));
    }
  }
  el.onclick = () => act(id);
  look.hint({ role: 'fishing-action', element: el, state: opts.hot ? 'primary' : 'normal' });
  return fit(el, where);
}
function label(value, where, opts = {}) {
  const el = item(ui.scenery, 'div', value, { class: 'annotation ' + (opts.style || ''), ...opts.attrs }, where);
  if (!opts.attrs?.['data-ga-hud']) look.hint({ role: 'fishing-label', element: el });
  return fit(el, where);
}
function stat(value, opts = {}) {
  const el = item(ui.stats, 'span', value, { class: 'measure ' + (opts.style || '') });
  if (opts.meter) {
    const { min = 0, max, threshold, now, key, title, warn, deadline, fail = 'below' } = opts.meter;
    set(el, { 'data-ga-meter': key, 'data-ga-min': min, 'data-ga-max': max,
      'data-ga-threshold': threshold, 'data-ga-fail': fail, 'data-ga-meter-label': title,
      'data-ga-level': warn ? 'danger' : 'ok' });
    if (deadline) {
      el.replaceChildren();
      item(el, 'span', title, { 'data-ga-meter-label': '' });
      el.append(' ' + value);
      set(el, { 'data-ga-deadline': 'round', 'data-ga-due': deadline.due, 'data-ga-target': deadline.target,
        'aria-describedby': 'clock' });
    }
    if (warn) item(el, 'b', warn, { 'data-ga-warning': '' });
  }
  return look.meter({ role: 'fishing-stat', element: el, state: el.dataset.gaLevel });
}
function size() {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
  if (layout?.w === w && layout?.h === h && layout?.dpr === dpr) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = { w, h, dpr, phone: w < 680 };
  dirty = true;
}

function draw(now) {
  size();
  if (dirty) {
    dirty = false;
    document.documentElement.lang = lang;
    document.title = t('title');
    const S = kernel.S;
    const status = G.status();
    text($('#mast h1'), t('title'));
    text($('.subtitle'), t('subtitle'));
    text($('.goal'), t('goal', S));
    text(ui.locale, t('language'));
    text(ui.sound, t(sound ? 'mute' : 'sound'));
    ui.sound.setAttribute('aria-pressed', String(sound));
    text(ui.restart, t('restart'));
    ui.objects.replaceChildren();
    ui.scenery.replaceChildren();
    ui.stats.replaceChildren();
    const deadline = S.tier === 0 ? config.loanerTicks : config.rounds;
    const timeLeft = deadline - S.round;
    const meterName = t(scene.quotaKey);
    const danger = status === 'playing' && timeLeft <= 5 && S.good < S.target;
    set(stat(t(scene.roundKey, { round: S.round, due: deadline }), { style: 'round' }),
      { id: 'clock', 'data-ga-meter': 'round', 'data-ga-min': 0, 'data-ga-max': deadline });
    stat(t('deadline', { round: deadline, good: S.good, target: S.target }), {
      style: 'score', meter: { max: config.targets.at(-1), threshold: 0, now: S.good,
        key: 'good', title: meterName, warn: danger && t('dueSoon'), deadline: { due: deadline, target: S.target } },
    });
    if (status === 'playing') {
      const cost = stat('', { style: 'step-cost' });
      set(cost, { id: 'step-cost', 'data-ga-preview': '' });
      delta(cost, 'round', 1, t('perMove', { beats: t('beat', { n: 1 }) }));
    }
    scene.view({ S, config, layout, status, t, button, label, stat,
      legal: new Set(G.legalActions().map(({ id }) => id)) });
    ui.objects.inert = paused() || status !== 'playing';
    ui.end.hidden = status === 'playing';
    ui.stage.dataset.status = status;
    const steps = presentation.tutorial.steps;
    if (guidePending === 'reset') {
      guidance?.start();
      guideSkipped = false;
    } else if (guidePending) {
      if (guidance?.actionApplied(guidePending)) guideStep++;
    }
    guidePending = null;
    // Once play moves past the opening move the guide waits for, the guide steps aside.
    if (!guideSkipped && guideStep < steps.length && S.turn > 0 && !G.legalActions().some(({ id }) => id === steps[guideStep].action)) {
      guidance?.skip();
      guideSkipped = true;
    }
    const pastGuide = guideSkipped || (guideStep === steps.length && S.mode !== 'nibble');
    document.body.classList.toggle('past-tutorial', pastGuide);
    // The guide's confirmation already says what just happened; the toast does not repeat it.
    const confirmed = !pastGuide && guideStep > 0 ? t(steps[guideStep - 1].confirm) : '';
    const notice = S.notice && t(S.notice) !== confirmed ? t(S.notice) : '';
    text(ui.news, notice);
    ui.news.hidden = !notice || status !== 'playing';
    if (!ui.news.hidden) {
      hug(ui.news);
      const at = scene.feedbackAt(layout, S);
      const half = ui.news.offsetWidth / 2, margin = 8;
      // Never sink into the deck labels on short screens.
      const lowest = layout.h * .87 - 70 - ui.news.offsetHeight;
      position(ui.news, { x: Math.min(Math.max(at.x, half + margin), layout.w - half - margin), y: Math.min(at.y, lowest) });
    }
    ui.news.dataset.tone = S.notice && !S.ok ? 'danger' : S.notice ? 'success' : '';
    const won = status === 'won';
    text($('#end h2'), t(won ? 'win' : 'loss'));
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = won ? '' : 'good';
    text(cause, won ? t(scene.winKey) : t('lossDeadline', {
      name: meterName, good: S.good, target: S.target, reason: t(S.lastFailure || scene.lossKey),
    }));
    if (status !== 'playing') {
      const log = $('#catch-log');
      log.replaceChildren();
      for (const row of scene.record(S.catchLog, t, lang)) item(log, 'li', row, {});
      scene.resultArt($('#specimen'), S.catchLog);
    }
    if (lastFocus) {
      const target = ui.objects.querySelector('[data-primary]') || ui.objects.querySelector('button');
      (target || ui.restart).focus({ preventScroll: true });
      lastFocus = false;
    }
  }
  const { dpr } = layout;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.paint(ctx, {
    S: kernel.S, config, layout,
    time: reducedMotion.matches ? 0 : Math.max(0, now - sceneStartedAt) / 1000,
    motion: !reducedMotion.matches, status: G.status(), effect,
    age: reducedMotion.matches ? 1200 : now - actionTime, elapsed: now - actionTime,
  });
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    if (event === 'reset') {
      guideStep = 0;
      guidePending = 'reset';
    }
    audioEpisode++;
    audio.reset();
    if (G.status() === 'playing' && document.documentElement.dataset.gaState === 'playing') audio.setBed(true);
    if (event === 'restore' && kernel.S.turn > 0) {
      guideStep = presentation.tutorial.steps.length;
      guidance?.skip();
    }
    sceneStartedAt = playTime();
    effect = null;
    actionTime = -10000;
  } else {
    const S = kernel.S;
    if (S.ok && presentation.tutorial.steps[guideStep]?.action === action.id) guidePending = action.id;
    effect = { id: action.id, kind: presentationKind(action.id, S.notice, G.status()) };
    actionTime = playTime();
  }
});

ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guidance?.setStrings(tutorialStrings());
  dirty = true;
  draw(lastTime);
};
ui.sound.onclick = async () => {
  sound = !sound;
  const occurrence = audioEpisode + '/sound-' + ++audioToggle;
  markAudio(ui.sound, occurrence);
  const running = audio.setEnabled(sound);
  dirty = true;
  draw(lastTime);
  if (await running) audio.emit({ role: 'ack', occurrence });
};
$('#start').addEventListener('click', () => markAudio(ui.stage, audioEpisode + '/start'));
function restart() {
  G.reset(seed);
  draw(lastTime);
  ui.objects.querySelector('[data-primary]')?.focus();
}
ui.restart.onclick = () => {
  restart();
  const occurrence = audioEpisode + '/retry';
  markAudio(ui.stage, occurrence);
  audio.emit({ role: 'ack', occurrence });
};
function syncAudio() {
  const live = document.documentElement.dataset.gaState === 'playing' && !document.hidden;
  audio.setBed(live && G.status() === 'playing');
  if (live) void audio.resume();
  else if (document.hidden || document.documentElement.dataset.gaState !== 'ended') audio.pause();
}
addEventListener('ga:run-state', () => { dirty = true; syncAudio(); });
document.addEventListener('visibilitychange', syncAudio);
addEventListener('pagehide', (event) => {
  if (!event.persisted) audio.dispose();
});
for (const dialog of document.querySelectorAll('.ga-menu')) look.surface({ role: 'fishing-dialog', element: dialog });
for (const el of document.querySelectorAll('#mast :is(h1, .subtitle, .goal)')) look.surface({ role: 'fishing-mast', element: el });
look.surface({ role: 'fishing-controls', element: ui.settings });
look.surface({ role: 'fishing-note', element: ui.news });


function frame(now) {
  lastTime = now;
  draw(now);
  requestAnimationFrame(frame);
}

function tutorialStrings() {
  return { ...dictionary[lang], goal: t('goal', kernel.S) };
}

try {
  for (const locale of ['en', 'zh-CN']) {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionary[locale] = await response.json();
  }
  G.reset(seed);
  guidance = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), onReplay: restart,
    keepClear: () => scene.guideClear(layout, kernel.S) });
  const help = document.querySelector('.ga-tutorial');
  // The on-screen coach copy also serves as the status announcement.
  help.querySelector('.ga-tutorial__live').remove();
  for (const message of help.querySelectorAll('.ga-tutorial__prompt, .ga-tutorial__confirmed')) message.setAttribute('role', 'status');
  draw(0);
  await document.fonts.ready;
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.textContent = error.message;
  throw error;
}
