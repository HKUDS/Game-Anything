import * as scene from './scene.js';
import { look } from './art-look.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import audioCurve from './audio-curve.js';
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
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const dictionary = {};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fast = query.has('fast');
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let dirty = true;
let lastTime = 0;
let sceneStartedAt = 0;
let actionTime = -10000;
let effect = null;
let acted = false;
let layout;
let lastFocus;
let wallClock = 0;
let guidance;
let guideStep = 0;
let guidePending = null;
let prevGuest;
let announcementGuest;
const audio = createPackAudio(cues);
let soundSequence = 0;
let waveSound;
const audioBeat = (round) => audioCurve[Math.min(audioCurve.length - 1,
  Math.round(round * (audioCurve.length - 1) / Math.max(1, config.rounds - 1)))];
function syncBed() {
  const state = document.documentElement.dataset.gaState;
  const beat = audioBeat(kernel.S?.round ?? 0);
  const playing = state === 'playing' && !document.hidden;
  if (!playing && state !== 'ended') audio.pause();
  else if (playing) void audio.resume();
  audio.setBed(playing && G.status() === 'playing' && !beat.rest);
  audio.setVolume(.58 + beat.tension * .23);
}
window.addEventListener('ga:run-state', syncBed);
document.addEventListener('visibilitychange', syncBed);
window.addEventListener('pagehide', ({ persisted }) => {
  if (persisted) audio.pause();
  else void audio.dispose();
});
window.addEventListener('pageshow', ({ persisted }) => { if (persisted) syncBed(); });

function dispatch(id, input = true) {
  const before = kernel.S.round;
  const beforePressure = kernel.S.pressure;
  const occurrence = 'shift-' + ++soundSequence;
  if (!G.step(id)) {
    if (input) audio.emit({ role: 'mistake', occurrence });
    return false;
  }
  if (input) audio.emit({ role: 'ack', occurrence });
  const { round, playback, pressure } = kernel.S;
  const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[G.status()];
  if (terminal) {
    waveSound = undefined;
    audio.emit({ role: terminal, occurrence });
  } else if (id.startsWith('place-') || id.startsWith('upgrade-')) audio.emit({ role: 'contact', occurrence });
  else if (id === 'launch' || id === 'wait') waveSound = { occurrence, playback, next: 0, caught: 0, missed: 0 };
  else if (round !== before) {
    waveSound = undefined;
    syncBed();
    const lastChance = round === config.rounds - 1 && kernel.S.good < kernel.S.target;
    if (lastChance || (beforePressure < .70 && pressure >= .70)) {
      audio.emit({ role: 'pressure', occurrence, intensity: Math.max(.60, pressure) });
    }
  }
  return true;
}

function revealSound(tick) {
  if (!waveSound) return;
  const { occurrence, playback } = waveSound;
  while (waveSound.next < playback.events.length && playback.events[waveSound.next][0] <= tick) {
    const [, cargo, site] = playback.events[waveSound.next++];
    if (site >= 0 && waveSound.caught++ === 0) {
      audio.emit({ role: 'contact', occurrence: occurrence + '-load-' + cargo });
    }
    if (site < 0 && waveSound.missed++ === 0) audio.emit({ role: 'mistake', occurrence });
  }
  if (tick >= playback.end) {
    if (playback.caught > 0) audio.emit({ role: 'success', occurrence, intensity: .55 + .45 * playback.caught / kernel.S.wave.length });
    waveSound = undefined;
  }
}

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
  acted = true;
  const focus = document.activeElement;
  lastFocus = focus?.matches(':focus-visible') && focus.dataset.gaAction === id;
  if (!dispatch(id)) return;
  wallClock = 0;
  draw(lastTime);
}
function button(id, label, where, opts = {}) {
  const mark = { 'data-ga-action': id, class: 'ga-button target ' + (opts.style || ''), type: 'button' };
  if (opts.object !== false) mark['data-ga-world-object'] = id;
  if (opts.hot) mark['data-primary'] = '';
  if (opts.label) mark['aria-label'] = opts.label;
  const el = item(ui.objects, 'button', '', mark, where);
  if (opts.symbol) item(el, 'span', opts.symbol, { 'aria-hidden': 'true', class: 'symbol' });
  item(el, 'span', label, {});
  if (opts.sub) item(el, 'span', opts.sub, { class: 'action-sub' });
  el.onclick = () => act(id);
  return look.hint({ element: el, role: 'control', state: opts.hot ? 'primary' : 'ready' });
}
function label(value, where, opts = {}) {
  const element = item(ui.scenery, 'div', value, { class: 'annotation ' + (opts.style || ''), ...opts.attrs }, where);
  return look.hint({ element, role: 'label', variant: opts.style?.split(' ')[0] });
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
      el.append(value);
      set(el, { 'data-ga-deadline': 'round', 'data-ga-due': deadline.due, 'data-ga-target': deadline.target,
        'aria-describedby': 'wave-clock' });
    }
    if (warn) item(el, 'b', warn, { 'data-ga-warning': '' });
  }
  return look.meter({ element: el, role: 'readout', variant: opts.style, state: opts.meter?.warn ? 'warning' : 'normal' });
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
    const locale = dictionary[lang];
    const status = G.status();
    text($('#mast h1'), t('title'));
    text($('.subtitle'), t('subtitle'));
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
    const round = Math.min(S.round + 1, config.rounds);
    const meterName = t(scene.quotaKey);
    const danger = status === 'playing' && S.round === config.rounds - 1 && S.good < S.target;
    stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' }).id = 'wave-clock';
    stat(t('deadline', { round: config.rounds, good: S.good, target: S.target }), {
      style: 'score', meter: { max: config.loads.reduce((sum, n) => sum + n, 0), threshold: 0, now: S.good,
        key: 'good', title: meterName, warn: danger && t('dueSoon'), deadline: { due: config.rounds, target: S.target } },
    });
    const tutorial = S.turn < 2 && guideStep < 2;
    scene.view({ S, config, layout, status, t, locale, tutorial, button, label, stat,
      legal: new Set(G.legalActions().map(({ id }) => id)) });
    ui.objects.inert = status !== 'playing';
    ui.end.hidden = status === 'playing';
    ui.stage.dataset.status = status;
    const cue = presentation.cues?.hud[S.notice || 'opening'];
    const name = locale.names[announcementGuest ?? S.guest] ?? '';
    const notice = cue ? t(cue, { name, budget: S.budget, cost: S.lastGrade?.cost }) :
      S.notice ? t(S.notice) : scene.opening({ S, t, locale });
    text(ui.news, notice);
    ui.news.hidden = !notice || status !== 'playing';
    ui.news.dataset.tone = S.notice && !S.ok ? 'danger' : S.notice ? 'success' : '';
    const won = status === 'won';
    text($('#end h2'), t(won ? 'win' : 'loss'));
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = won ? '' : 'good';
    text(cause, won ? t(scene.winKey) : t('lossDeadline', {
      name: meterName, good: S.good, target: S.target, reason: t(S.lastFailure || scene.lossKey),
    }));
    text($('#end .recap'), t(won ? 'goalMet' : 'goalMissed', S));
    if (status !== 'playing') {
      const tally = $('#tally');
      tally.replaceChildren();
      look.meter({ element: item(tally, 'span', t('finishedCount', S), { class: 'measure' }), role: 'readout' });
      look.meter({ element: item(tally, 'span', t('failedCount', S), { class: 'measure' }), role: 'readout' });
    }
    if (guidePending === 'reset') guidance?.start();
    else if (guidePending) {
      if (guidance?.actionApplied(guidePending)) guideStep++;
    }
    guidePending = null;
    const openingPast = S.round > 0 || S.turn > 2;
    if (openingPast && guideStep < presentation.tutorial.steps.length) guidance?.skip();
    document.body.classList.toggle('past-tutorial', openingPast);
    if (lastFocus) {
      const target = ui.objects.querySelector('[data-primary]') || ui.objects.querySelector('button');
      (target || ui.restart).focus({ preventScroll: true });
      lastFocus = false;
    }
  }
  const { w, h, dpr } = layout;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const tick = scene.paint(ctx, {
    S: kernel.S, config, layout, lang, t,
    time: reducedMotion.matches ? 0 : Math.max(0, now - sceneStartedAt) / 1000,
    motion: !reducedMotion.matches, status: G.status(), effect,
    age: now - actionTime, fast,
  });
  revealSound(tick);
  if (w <= 0 || h <= 0) return;
  const clock = $('#clock');
  if (clock && !fast && acted) {
    const seconds = Math.max(0, kernel.S.time * 7 - Math.floor(wallClock / 1000));
    text(clock, t('seconds', { time: seconds }));
  }
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    announcementGuest = prevGuest = kernel.S.guest;
    waveSound = undefined;
    audio.reset();
    syncBed();
    if (event === 'reset') {
      acted = false;
      guideStep = 0;
      guidePending = 'reset';
    }
    sceneStartedAt = window.GAPlayTime();
    effect = null;
    actionTime = -10000;
    wallClock = 0;
  } else {
    const S = kernel.S;
    announcementGuest = prevGuest;
    prevGuest = S.guest;
    if (S.ok && presentation.tutorial.steps[guideStep]?.action === action.id) guidePending = action.id;
    effect = { id: action.id };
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
ui.sound.onclick = async () => {
  sound = !sound;
  const enabled = sound;
  const ready = await audio.setEnabled(enabled);
  if (enabled && sound) {
    sound = ready;
    syncBed();
    audio.emit({ role: 'ack', occurrence: 'sound-' + ++soundSequence });
  }
  dirty = true;
};
function restart() {
  G.reset(seed);
  draw(lastTime);
  ui.objects.querySelector('[data-primary]')?.focus();
}
ui.restart.onclick = restart;

function frame(now) {
  const dt = Math.min(now - lastTime, 100);
  lastTime = now;
  if (document.documentElement.dataset.gaState === 'playing' && !document.hidden) {
    if (!fast && acted && scene.clock && G.status() === 'playing') {
      wallClock += dt;
      const cost = Math.min(kernel.S.time, config.rework) * 7000;
      if (wallClock >= cost) {
        // Idle play consumes the same budget as the Wait control. Timers run only in live play.
        const round = kernel.S.round;
        dispatch('wait', false);
        wallClock = kernel.S.round === round ? wallClock - cost : 0;
      }
    }
  }
  draw(now);
  requestAnimationFrame(frame);
}

function tutorialStrings() {
  return { ...dictionary[lang], goal: t('goal', kernel.S) };
}

for (const element of [$('#mast h1'), $('#ready'), ui.menu, ui.end, ui.news]) {
  look.surface({ element, role: element.tagName === 'H1' ? 'mast' : 'panel' });
}
for (const element of [ui.locale, ui.sound, ui.pause, ui.resume, ui.reset, ui.restart, $('#start'), $('#end-reset')]) {
  look.hint({ element, role: 'control' });
}

try {
  for (const locale of ['en', 'zh-CN']) {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionary[locale] = await response.json();
  }
  G.reset(seed);
  // Buttons are laid out around each pad by measured size; lay them out again once the display font is in.
  document.fonts?.addEventListener('loadingdone', () => { dirty = true; });
  document.fonts?.ready.then(() => { dirty = true; });
  guidance = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), onReplay: restart,
    keepClear: () => scene.tutorialClear(kernel.S, config, layout) });
  draw(0);
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.textContent = error.message;
  throw error;
}
