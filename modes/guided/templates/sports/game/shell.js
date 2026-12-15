// Adapted from the shared template shell. The match board replaces the quota HUD.
import { geometry, paint, controls, annotate, noticeAnchor, shotTime, throwerAt, actionObject } from './scene.js';
import { revealCues } from './sound.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { createTutorial } from './tutorial.mjs';
import { tutorial } from './presentation.js';
import { look, settings } from './art-look.js';
import phaseWitness from './data/phase-witness.json' with { type: 'json' };

const $ = (s) => document.querySelector(s);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'settings', 'stats', 'news', 'end', 'menu',
  'pause', 'resume', 'reset', 'restart', 'locale', 'sound', 'you', 'rival', 'end-number', 'hammer',
  'energy', 'rocks'].map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const audio = createPackAudio(cues);
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { config } = kernel.def;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fast = query.has('fast');
const dictionaries = {};
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let paused = false;
let sound = false;
let dirty = true;
let layout, guidance;
let effect = null;
let previousStones = [];
let previousMode = 'aim';
let previousEnergy = 0;
let newsWanted = false;
let guidePending, guideStep = 0;
let focusAction = false;
let pauseStarted = 0, pausedTotal = 0;
let soundChange = 0, audioPaused = false;

document.documentElement.dataset.pack = settings.pack;
window.__GA__ = G;
G.sportsPhaseWitness = () => structuredClone(phaseWitness);
window.__GA_READY__ = false;
window.__GA_SPORTS_OBJECT__ = actionObject;

for (const el of document.querySelectorAll('#mast h1, .venue, .goal, .team, .match-line > span, #end, #menu')) {
  look.surface({ element: el, role: el.matches('#end, #menu') ? 'panel' :
    el.matches('#mast h1') ? 'mast' : 'plate' });
}
for (const el of document.querySelectorAll('#settings button, #end button, #menu button')) {
  look.hint({ element: el, role: 'control', state: 'ready' });
}
look.hint({ element: ui.news, role: 'label', state: 'normal' });

// Animation frames arrive on the run's play clock, which stops while the run is ready or paused.
// It counts from the first Start rather than from page load, so the same play looks the same however
// long the page took to load.
let clockBase = 0, clockStarted = false;
const clock = () => (window.GAPlayTime?.() ?? performance.now()) + clockBase;
addEventListener('ga:run-state', () => {
  updateAudio();
  if (clockStarted || !window.GAPlayTime || document.documentElement.dataset.gaState !== 'playing') return;
  clockStarted = true;
  clockBase = performance.now() - window.GAPlayTime();
  if (effect) effect.at += clockBase;
});
const t = (key, values = {}) => (dictionaries[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const strings = () => dictionaries[lang];
function updateAudio() {
  const flow = document.documentElement.dataset.gaState;
  const quiet = document.hidden || paused || flow === 'paused';
  if (quiet !== audioPaused) {
    audioPaused = quiet;
    if (quiet) {
      if (effect?.audio) effect.audio.audible = false;
      audio.pause();
    } else void audio.resume();
  }
  if (!kernel.S) return;
  audio.setVolume(.57 + Math.min(kernel.S.round, 2) * .065);
  audio.setBed(!quiet && (!flow || flow === 'playing') && G.status() === 'playing' && kernel.S.mode !== 'measure');
}
document.addEventListener('visibilitychange', updateAudio);
addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });
ui.sound.dataset.gaAudio = 'mute';

const node = (tag, className, text, parent) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
};
function position(el, { x, y, w }) {
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  if (w) el.style.width = w + 'px';
}

function size() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(3, devicePixelRatio || 1);
  if (layout?.w === w && layout?.h === h && layout?.dpr === dpr) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = geometry(w, h, dpr);
  dirty = true;
}

function act(id, fromKeyboard) {
  if (paused || G.status() !== 'playing') return;
  focusAction = fromKeyboard;
  if (!G.step(id)) return;
  const occurrence = 'shot-' + kernel.S.turn;
  audio.emit({ role: 'ack', occurrence });
  effect.audio = { occurrence, audible: sound && !audioPaused, cues: revealCues(G.status(), kernel.S, effect) };
  updateAudio();
  draw(clock());
}

const preview = (el, attrs, text) => {
  const sub = node('span', 'action-sub', text, el);
  if (!text) look.hint({ element: sub, role: 'delta', state: 'cost' });
  sub.dataset.gaPreview = '';
  for (const [key, value] of Object.entries(attrs)) sub.setAttribute(key, value);
  return sub;
};

function button(action, placement) {
  const { id } = action;
  const el = node('button', 'ga-button target ' + placement.style, null, ui.objects);
  el.type = 'button';
  el.dataset.gaAction = id;
  if (placement.object) el.dataset.gaWorldObject = id;
  const expected = tutorial.steps[guideStep]?.action;
  if (guideStep < 2 && expected === id && (kernel.S.turn === 0 || kernel.S.selected?.id === 'draw-center')) {
    el.dataset.primary = '';
  }
  look.hint({ element: el, role: 'control', variant: placement.mark,
    state: el.hasAttribute('data-primary') ? 'primary' : 'ready' });
  const symbol = node('span', 'action-mark ' + placement.mark, null, el);
  symbol.setAttribute('aria-hidden', 'true');
  node('span', 'action-name', t(placement.label ?? id), el);
  if (placement.label && id !== 'wait') el.setAttribute('aria-label', t(id));
  // What the move does before it is made: the throw's weight, or the sweep energy and the stone it spends.
  if (placement.impact) preview(el, { 'data-ga-impact': placement.impact }, t(placement.impact === 'low' ? 'weightLow' : 'weightHigh'));
  if (action.cost) {
    const sub = preview(el, {}, '');
    const delta = node('span', 'delta', t('energyCost', { n: '\u2212' + action.cost }), sub);
    delta.dataset.gaDelta = 'energy';
    delta.dataset.gaValue = String(-action.cost);
  }
  if (kernel.S.mode === 'brush' && !action.idle) el.setAttribute('aria-describedby', 'stone-cost');
  position(el, placement);
  el.onclick = (event) => act(id, event.detail === 0);
}

function paintMeter(el, value, max, key) {
  look.meter({ element: el, role: 'readout', state: value === 0 ? 'warning' : 'normal' });
  const bars = el.querySelector('.pips');
  if (bars.children.length !== max) {
    bars.replaceChildren();
    for (let i = 0; i < max; i++) node('i', 'pip', null, bars);
  }
  for (const [i, pip] of Array.from(bars.children).entries()) pip.classList.toggle('filled', i < value);
  el.role = 'meter';
  el.setAttribute('aria-label', t(key));
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', String(max));
  el.setAttribute('aria-valuenow', String(value));
  el.dataset.gaMin = '0';
  el.dataset.gaMax = String(max);
  el.dataset.gaLevel = value === 0 ? 'danger' : 'ok';
  el.dataset.gaMeterLabel = t(key);
}

// The notice sits under the object it is about; without one it keeps its corner.
function placeNews(S) {
  const anchor = newsWanted && noticeAnchor(S, layout);
  ui.news.toggleAttribute('data-anchored', Boolean(anchor));
  if (!anchor) {
    ui.news.style.left = ui.news.style.top = '';
    return;
  }
  const wasHidden = ui.news.hidden;
  ui.news.hidden = false;
  const { offsetWidth: w, offsetHeight: h } = ui.news;
  ui.news.hidden = wasHidden;
  const left = Math.max(8, Math.min(layout.w - w - 8, anchor.x - w / 2));
  const top = Math.max(layout.top + 4, Math.min(layout.floor - h - 60, anchor.y));
  ui.news.style.left = left + 'px';
  ui.news.style.top = top + 'px';
}

function draw(now) {
  size();
  const S = kernel.S;
  const status = G.status();
  const live = status === 'playing';
  const time = (paused ? pauseStarted : now) - pausedTotal;
  const cueAge = effect && !fast ? Math.max(0, time - effect.at) : Infinity;
  const age = reduced.matches ? Infinity : cueAge;
  if (dirty) {
    dirty = false;
    document.documentElement.lang = lang;
    document.title = t('title');
    for (const el of document.querySelectorAll('[data-ga-copy]')) el.textContent = t(el.dataset.gaCopy);
    $('.goal').textContent = t('goal');
    for (const key of ['pause', 'resume', 'locale', 'sound', 'restart', 'reset']) {
      const labels = { locale: 'language', reset: 'restart', sound: sound ? 'mute' : 'sound' };
      ui[key].textContent = t(labels[key] ?? key);
    }
    ui.sound.setAttribute('aria-pressed', String(sound));
    $('#menu h2').textContent = t('paused');
    ui.you.textContent = S.good;
    ui.rival.textContent = S.bad;
    ui['end-number'].textContent = S.round >= config.ends
      ? t('extraEnd', { extra: S.round - config.ends + 1 }) : t('endNumber', { current: S.round + 1 });
    ui.hammer.textContent = t(S.hammer === 0 ? 'hammerYou' : 'hammerRival');
    paintMeter(ui.energy, S.energy, config.stamina, 'sweepMeter');
    paintMeter(ui.rocks, S.left, config.stones, 'rockMeter');
    const cost = $('#stone-cost');
    cost.hidden = S.mode !== 'brush' || !live;
    cost.querySelector('[data-ga-delta]').textContent = t('stoneCost', { n: '\u22121' });
    ui.objects.replaceChildren();
    ui.scenery.replaceChildren();
    ui.objects.setAttribute('aria-label', t('releaseAria'));
    for (const action of G.legalActions()) button(action, controls(S, action, layout));
    annotate(S, layout, (key, className, at) => position(look.hint({
      element: node('span', className, t(key), ui.scenery), role: 'label', state: 'normal',
    }), at));
    ui.objects.inert = paused || !live;
    ui.stage.dataset.status = status;
    ui.stage.dataset.mode = S.mode;
    const tally = S.ends.at(-1);
    const firstGuide = S.turn === 1 && S.selected?.id === 'draw-center' && guideStep < 2;
    ui.news.textContent = S.notice ? t(S.notice, { points: Math.max(tally?.player ?? 0, tally?.rival ?? 0) }) : '';
    newsWanted = live && Boolean(S.notice) && !firstGuide && S.mode !== 'brush';
    placeNews(S);
    ui.news.dataset.tone = S.ok ? 'success' : 'danger';
    look.hint({ element: ui.news, role: 'label', state: S.ok ? 'normal' : 'warning' });
    const outcome = status === 'won' ? 'win' : status === 'draw' ? 'draw' : 'loss';
    $('#end h2').textContent = t(outcome);
    $('#end [data-ga-cause]').textContent = t(outcome + 'Reason');
    $('#end .recap').textContent = t('recap', S);
    ui.menu.hidden = !paused;
    if (guidePending === 'reset') guidance?.start();
    else if (guidePending && guidance?.actionApplied(guidePending)) guideStep++;
    guidePending = null;
    if (S.turn > 2 && guideStep < 2) guidance?.skip();
    document.body.classList.toggle('past-tutorial', S.turn > 2);
    if (focusAction) {
      const target = ui.objects.querySelector('[data-primary]') ?? ui.objects.querySelector('button');
      target?.focus({ preventScroll: true });
      focusAction = false;
    }
  }
  const settled = age >= shotTime(S, effect);
  if (ui.news.hidden === (newsWanted && settled)) ui.news.hidden = !(newsWanted && settled);
  const resultReady = !live && age >= shotTime(S, effect) + 150;
  if (ui.end.hidden === resultReady) ui.end.hidden = !resultReady;
  ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
  paint(ctx, { S, layout, time: reduced.matches ? 0 : time / 1000, age, cueAge, effect, status,
    reducedMotion: reduced.matches, locale: lang });
  const pending = effect?.audio;
  if (pending) {
    for (const cue of pending.cues) {
      if (!cue.played && age >= cue.at) {
        cue.played = true;
        const occurrence = pending.occurrence + (cue.suffix ?? '');
        ui.stage.dataset.gaAudioOccurrence = occurrence;
        if (pending.audible) audio.emit({ role: cue.role, occurrence });
      }
    }
  }
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    effect = null;
    audio.reset();
    audioPaused = false;
    delete ui.stage.dataset.gaAudioOccurrence;
    if (event === 'reset') {
      guideStep = 0;
      guidePending = 'reset';
    }
  } else {
    if (tutorial.steps[guideStep]?.action === action.id) guidePending = action.id;
    effect = { at: clock() - pausedTotal, id: action.id, before: previousStones, from: previousMode,
      energy: previousEnergy, start: throwerAt() };
  }
  previousStones = kernel.S.stones;
  previousMode = kernel.S.mode;
  previousEnergy = kernel.S.energy;
  if (event !== 'step') updateAudio();
});

ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guidance?.setStrings(strings());
  dirty = true;
  draw(clock());
};
ui.sound.onclick = () => {
  sound = !sound;
  const change = ++soundChange;
  if (!sound && effect?.audio) effect.audio.audible = false;
  void audio.setEnabled(sound).then((enabled) => {
    if (enabled && sound && change === soundChange && !audioPaused) {
      audio.emit({ role: 'ack', occurrence: 'sound-' + change });
    }
  });
  dirty = true;
};
function setPause(next) {
  if (G.status() !== 'playing' || paused === next) return;
  const now = clock();
  if (next) pauseStarted = now;
  else pausedTotal += now - pauseStarted;
  paused = next;
  updateAudio();
  dirty = true;
  draw(now);
  (paused ? ui.resume : ui.pause).focus();
}
function restart() {
  paused = false;
  pausedTotal = 0;
  G.reset(seed);
  draw(clock());
  ui.objects.querySelector('[data-primary]')?.focus();
}
ui.pause.onclick = () => setPause(true);
ui.resume.onclick = () => setPause(false);
ui.restart.onclick = ui.reset.onclick = restart;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setPause(!paused);
});
function frame(now) { draw(now + clockBase); requestAnimationFrame(frame); }

try {
  await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionaries[locale] = await response.json();
  }));
  G.reset(seed);
  // Tips stay off the thrower and off every move on the sheet.
  guidance = createTutorial({ script: tutorial, strings: strings(), onReplay: restart, keepClear: () => {
    const box = window.__GA_ART_STAGE__?.()?.subjects?.[0]?.bounds;
    const moves = [...ui.objects.querySelectorAll('[data-ga-action]')].map((el) => el.getBoundingClientRect());
    const rock = actionObject();
    if (rock) moves.push({ left: rock.x - rock.width / 2, right: rock.x + rock.width / 2,
      top: rock.y - rock.height / 2, bottom: rock.y + rock.height / 2 });
    return box ? [{ left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }, ...moves] : moves;
  } });
  draw(clock());
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.hidden = false;
  ui.news.textContent = error.message;
  throw error;
}
