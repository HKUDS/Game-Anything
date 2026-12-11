import * as scene from './scene.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { look } from './art-look.mjs';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'settings', 'stats', 'news', 'end', 'menu',
  'pause', 'resume', 'reset', 'restart', 'locale', 'sound'].map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { config } = kernel.def;
const audio = createPackAudio(cues);
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const dictionary = {};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let dirty = true;
let lastTime = 0;
let sceneStartedAt = 0;
let actionTime = -10000;
let effect = null;
let layout;
let palette;
let lastFocus;
let guidance;
let guideStep = 0;
let guidePending = null;
let audioRun = 0;
let soundChange = 0;
const threatened = () => scene.clockThreat(kernel.S, G.legalActions());

for (const element of document.querySelectorAll('#mast :is(h1,.site,.goal)')) look.surface({ role: 'mast', element });
for (const element of document.querySelectorAll('#end,#ready,#menu')) look.surface({ role: 'panel', element });
for (const element of document.querySelectorAll('.setting,#end button,#ready button,#menu button')) {
  look.hint({ role: 'control', element });
}
ui.sound.dataset.gaAudio = 'mute';

window.__GA__ = G;
window.__GA_READY__ = false;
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

function act(id) {
  if (G.status() !== 'playing') return;
  const focus = document.activeElement;
  lastFocus = focus?.matches(':focus-visible') && focus.dataset.gaAction === id;
  const warning = threatened();
  if (!G.step(id)) return;
  const S = kernel.S, status = G.status(), occurrence = audioRun + '/gate-' + S.turn;
  const emit = (role, intensity) => audio.emit({ role, occurrence, intensity });
  emit('ack');
  draw(Math.max(lastTime, actionTime));
  const reveal = status !== 'playing' ? $('#end h2') : ui.news;
  reveal.dataset.gaAudioOccurrence = occurrence;
  if (status !== 'playing') emit(status === 'won' ? 'win' : 'loss');
  else {
    if (!S.ok) emit('mistake');
    else if (S.notice === 'charged' || S.notice === 'surged') emit('success');
    else emit('contact', .65);
    if (!warning && threatened()) {
      ui.stats.querySelector('[data-ga-warning]').dataset.gaAudioOccurrence = occurrence;
      emit('pressure');
    }
  }
}
function button(id, label, where, opts = {}) {
  const mark = { 'data-ga-action': id, class: 'ga-button target ' + (opts.style || ''), type: 'button' };
  if (opts.object !== false) mark['data-ga-world-object'] = id;
  if (opts.hot) mark['data-primary'] = '';
  if (opts.label) mark['aria-label'] = opts.label + (opts.split ? ' ' + opts.split.copy : '');
  if (opts.key) mark['aria-keyshortcuts'] = opts.key;
  const el = item(ui.objects, 'button', '', mark, where);
  if (opts.symbol) item(el, 'span', opts.symbol, { 'aria-hidden': 'true', class: 'symbol' });
  item(el, 'span', label, {});
  if (opts.split) {
    // The split tag on the pedal is the time this move adds to the clock, slide penalty included.
    const { key, value, copy, slide } = opts.split;
    const tag = item(el, 'span', '', { class: 'split' + (slide ? ' slide' : ''), 'data-ga-preview': '' });
    item(tag, 'span', copy, { 'data-ga-delta': key, 'data-ga-value': value });
    look.hint({ role: 'delta', element: tag, state: 'cost' });
  }
  el.onclick = () => act(id);
  return look.hint({ role: 'control', element: el, state: opts.hot ? 'primary' : 'ready' });
}
function label(value, where, opts = {}) {
  const element = item(ui.scenery, 'div', value, { class: 'annotation ' + (opts.style || ''), ...opts.attrs }, where);
  return look.hint({ role: 'label', element, state: opts.style?.startsWith('road-chip') ? 'warning' : 'normal' });
}
function stat(value, opts = {}) {
  const element = item(ui.stats, 'span', value, { class: 'measure ' + (opts.style || '') });
  return look.meter({ role: 'readout', element, state: 'normal' });
}
const roles = ['sky', 'surface', 'ink', 'accent', 'on-accent', 'danger', 'success', 'mid', 'night', 'ground'];
function size() {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
  if (layout?.w === w && layout?.h === h && layout?.dpr === dpr) return;
  const style = getComputedStyle(document.documentElement);
  palette = Object.fromEntries(roles.map((key) => [key, style.getPropertyValue('--ga-' + key).trim()]));
  palette.pack = style.getPropertyValue('--ga-pack').trim();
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
    const locale = dictionary[lang];
    const status = G.status();
    text($('#mast .site'), t('subtitle'));
    text($('#mast h1'), t('title'));
    text($('.goal'), t('goal', S));
    text(ui.pause, t('pause'));
    text(ui.locale, t('language'));
    text(ui.sound, t(sound ? 'mute' : 'sound'));
    ui.sound.setAttribute('aria-pressed', String(sound));
    text($('#menu h2'), t('paused'));
    text(ui.resume, t('resume'));
    text(ui.reset, t('restart'));
    text(ui.restart, t('restart'));
    ui.objects.replaceChildren();
    ui.scenery.replaceChildren();
    ui.stats.replaceChildren();
    const tutorial = S.turn < 2 && guideStep < 2;
    scene.view({ S, config, layout, status, t, locale, tutorial, button, label, stat,
      legal: new Set(G.legalActions().map(({ id }) => id)) });
    ui.objects.inert = status !== 'playing';
    ui.end.hidden = status === 'playing';
    ui.stage.dataset.status = status;
    const notice = S.notice ? t(S.notice, {
      time: ((S.notice === 'slid' ? S.lastPenalty : S.lastCost) / 1000).toFixed(2),
    }) : '';
    text(ui.news, notice);
    ui.news.hidden = !notice || status !== 'playing';
    ui.news.dataset.tone = S.notice && !S.ok ? 'danger' : 'success';
    look.hint({ role: 'delta', element: ui.news, state: S.ok ? 'gain' : 'cost' });
    const won = status === 'won';
    text($('#end h2'), t(won ? 'win' : 'loss'));
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = won ? '' : 'clock';
    text(cause, t(won ? 'winReason' : 'lossReason', S));
    text($('#end .recap'), t('recap', S));
    if (status !== 'playing') {
      const tally = $('#tally');
      tally.replaceChildren();
      for (const key of ['cleanCount', 'slideCount']) {
        look.meter({ role: 'readout', element: item(tally, 'span', t(key, S), { class: 'measure' }), state: 'normal' });
      }
    }
    if (guidePending === 'reset') guidance?.start();
    else if (guidePending === 'skip') guidance?.skip();
    else if (guidePending) {
      if (guidance?.actionApplied(guidePending)) guideStep++;
    }
    guidePending = null;
    document.body.classList.toggle('past-tutorial', S.turn > 2);
    if (!ui.news.hidden) {
      const avoid = [...document.querySelectorAll('#mast > *, #scenery > *, #objects > *, .ga-tutorial__prompt, .ga-tutorial__confirmed')]
        .map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
      position(ui.news, scene.feedbackAt(layout, S, ui.news.offsetWidth, ui.news.offsetHeight, avoid));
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
    S: kernel.S, config, p: palette, layout, locale: dictionary[lang],
    time: reducedMotion.matches ? 0 : Math.max(0, now - sceneStartedAt) / 1000,
    motion: !reducedMotion.matches, status: G.status(), effect,
    ready: document.documentElement.dataset.gaState === 'ready',
    age: Math.max(0, now - actionTime),
  });

}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    audioRun++;
    audio.reset();
    audio.setBed(document.documentElement.dataset.gaState === 'playing');
    if (event === 'reset') {
      guideStep = 0;
      guidePending = 'reset';
    }
    sceneStartedAt = window.GAPlayTime();
    effect = null;
    actionTime = -10000;
    delete ui.news.dataset.gaAudioOccurrence;
    delete $('#end h2').dataset.gaAudioOccurrence;
  } else {
    const S = kernel.S;
    const step = presentation.tutorial.steps[guideStep];
    if (step && S.ok && step.action === action.id) guidePending = action.id;
    else if (step) {
      guideStep = presentation.tutorial.steps.length;
      guidePending = 'skip';
    }
    effect = { id: action.id, good: S.ok, notice: S.notice };
    actionTime = window.GAPlayTime();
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
ui.sound.onclick = () => {
  sound = !sound;
  const change = ++soundChange;
  void audio.setEnabled(sound).then((enabled) => {
    if (!enabled || !sound || change !== soundChange) return;
    const occurrence = audioRun + '/sound-' + change;
    ui.sound.dataset.gaAudioOccurrence = occurrence;
    audio.emit({ role: 'ack', occurrence });
  });
  dirty = true;
};
function syncAudio() {
  const active = document.documentElement.dataset.gaState === 'playing';
  audio.setBed(active);
  if (!document.hidden && active) audio.resume();
  else if (document.hidden || document.documentElement.dataset.gaState === 'paused') audio.pause();
}
window.addEventListener('ga:run-state', syncAudio);
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) void audio.dispose();
});
function restart() {
  G.reset(seed);
  draw(lastTime);
  audio.emit({ role: 'ack', occurrence: audioRun + '/retry' });
  ui.objects.querySelector('[data-primary]')?.focus();
}
ui.restart.onclick = restart;
$('#run-history').tabIndex = 0;
document.addEventListener('keydown', (event) => {
  const move = presentation.keys[event.key];
  if (!event.repeat && move && G.legalActions().some(({ id }) => id === move)) {
    event.preventDefault();
    act(move);
  }
});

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
  await document.fonts.ready;
  G.reset(seed);
  guidance = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), onReplay: restart });
  const help = $('.ga-tutorial');
  // The on-screen coach copy also serves as the status announcement.
  help.querySelector('.ga-tutorial__live').remove();
  for (const message of help.querySelectorAll('.ga-tutorial__prompt, .ga-tutorial__confirmed')) {
    message.setAttribute('role', 'status');
  }
  draw(0);
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.textContent = error.message;
  throw error;
}
