// Breeding scene adapter for the genre template shell. The canvas never advances the rules.
import * as scene from './scene.js';
import { look } from './art-look.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'scenery', 'stats', 'news', 'end', 'menu',
  'pause', 'resume', 'reset', 'restart', 'locale', 'sound', 'tally'].map((id) => [id, $('#' + id)]));
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { config } = kernel.def;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fast = query.has('fast');
const dictionary = {};
const audio = createPackAudio(cues);
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let dirty = true;
let frameTime = 0;
let effect = null;
let serial = 0;
let origin = 0;
let layout;
let geometry;
let audioPaused = false;
let guidance;
let guidePending;
let guideFinished = false;
let keyboardAction = null;

window.__GA__ = G;
window.__GA_READY__ = false;
// Both witnesses describe the frame painted last.
window.__GA_LIFE__ = () => scene.lifeWitness();
window.__GA_ART_STAGE__ = () => scene.stageWitness(canvas);

const t = (key, values = {}) => (dictionary[lang]?.[key] ?? key)
  .replace(/\{\s*(\w+)\s*\}/g, (_, name) => values[name] ?? '');
function text(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

function underPressure(S) {
  return S.order.due != null && S.order.due - S.week <= 1 || S.order.strikes && S.strikes === config.maxStrikes - 1;
}

function act(id) {
  if (G.status() !== 'playing') return;
  const focus = document.activeElement;
  keyboardAction = focus?.matches(':focus-visible') && focus.dataset.gaAction === id ? id : null;
  const wasUnderPressure = underPressure(kernel.S);
  if (!G.step(id)) return;
  draw(frameTime);
  const occurrence = 'breeding-' + serial;
  ui.stage.dataset.gaAudioOccurrence = occurrence;
  const emit = (role) => audio.emit({ role, occurrence });
  emit('ack');
  const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[G.status()];
  if (terminal) emit(terminal);
  else {
    const kinds = new Set(kernel.S.events.map((event) => event.kind));
    if (kinds.has('cross') || kinds.has('compost')) emit('contact');
    if (kinds.has('reject')) emit('mistake');
    if (kinds.has('accept')) emit('success');
    if (!wasUnderPressure && underPressure(kernel.S)) emit('pressure');
  }
}

function size() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (layout?.w === w && layout?.h === h && layout?.dpr === dpr) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = { w, h, dpr };
  dirty = true;
}

function tutorialTarget(id) {
  const action = ui.objects.querySelector(`[data-ga-action="${CSS.escape(id)}"]`);
  if (!action?.getClientRects().length) return null;
  return action.getBoundingClientRect();
}

function tutorialStrings() {
  return { ...dictionary[lang], goal: t('goal', { orders: kernel.S.plan.length }) };
}

function update() {
  const S = kernel.S;
  const observed = kernel.def.env.observe(S);
  const status = G.status();
  const won = status === 'won';
  document.documentElement.lang = lang;
  document.title = t('title');
  text($('#mast h1'), t('title'));
  text($('#mast .goal'), t('goal', observed));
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
  geometry = scene.view({
    ui, S, observed, t, locale: dictionary[lang], config, status,
    legal: new Set(G.legalActions().map(({ id }) => id)), act,
  });
  ui.objects.inert = status !== 'playing';
  ui.scenery.inert = status !== 'playing';
  ui.end.hidden = status === 'playing';
  ui.stage.dataset.status = status;
  if (status !== 'playing') {
    text($('#end h2'), t(won ? 'win' : 'loss'));
    const cause = $('#end [data-ga-cause]');
    cause.dataset.gaCause = won ? '' : { late: 'filled', line: 'misfits', strikes: 'strikes' }[S.lost];
    text(cause, t(won ? 'winReason' : S.lost));
    text($('#end .recap'), t('recap', observed));
    scene.drawResult(ui.tally, S, t);
  }

  if (guidePending === 'reset') guidance?.start();
  else if (guidePending) {
    if (guidance?.actionApplied(guidePending) && guidePending === 'cross-1') guideFinished = true;
  }
  guidePending = null;
  if (!guideFinished && (S.oi > 0 || S.turn > 2)) {
    guideFinished = true;
    guidance?.skip();
  }
  document.body.classList.toggle('past-tutorial', guideFinished);
  if (keyboardAction) {
    const from = keyboardAction;
    keyboardAction = null;
    const next = from.startsWith('pick-') && observed.selected >= 0 ? ui.objects.querySelector('[data-ga-action^="cross-"]') :
      ui.objects.querySelector('[data-primary], [data-ga-action^="pick-"]');
    (next || (status === 'playing' ? ui.pause : ui.restart)).focus({ preventScroll: true });
  }
}

function draw(now, force = false) {
  size();
  const moving = !reducedMotion.matches && document.documentElement.dataset.gaState !== 'paused' && !document.hidden;
  const age = !effect || fast ? 1200 : now - effect.at;
  if (!force && !dirty && !moving && (!effect || age > 1300)) return;
  if (dirty) {
    dirty = false;
    update();
  }
  const { w, h, dpr } = layout;
  // Ambient motion counts from the last reset, so two replays of the same run paint the same frame
  // however long each page waited before its first start.
  const time = now - origin;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.paint(ctx, { geometry, w, h, art: presentation.art, status: G.status(), locale: lang,
    time: reducedMotion.matches ? 0 : time / 1000,
    age, effect, reducedMotion: reducedMotion.matches });
}

kernel.on((event, action) => {
  dirty = true;
  if (event === 'reset' || event === 'restore') {
    effect = null;
    audio.reset();
    audioPaused = false;
    syncAudio();
    if (event === 'reset') {
      origin = window.GAPlayTime?.() ?? 0;
      guideFinished = false;
      guidePending = 'reset';
    } else {
      guideFinished = kernel.S.turn > 0;
      if (guideFinished) guidance?.skip();
      else guidePending = 'reset';
    }
  } else {
    guidePending = action.id;
    effect = { at: window.GAPlayTime(), events: kernel.S.events, id: action.id, serial: ++serial };
  }
});

ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guidance?.setStrings(tutorialStrings());
  dirty = true;
  draw(frameTime);
};
let soundChange = 0;
ui.sound.onclick = async () => {
  const change = ++soundChange;
  sound = !sound;
  const running = await audio.setEnabled(sound);
  if (change !== soundChange) return;
  sound = sound && running;
  ui.sound.dataset.gaAudio = sound ? 'playing' : 'mute';
  dirty = true;
  draw(frameTime);
};

function syncAudio() {
  const flow = document.documentElement.dataset.gaState;
  const paused = flow === 'paused' || document.hidden;
  if (paused !== audioPaused) {
    audioPaused = paused;
    if (paused) audio.pause();
    else void audio.resume();
  }
  audio.setBed(!paused && flow === 'playing' && G.status() === 'playing');
}

const flowObserver = new MutationObserver(syncAudio);
flowObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ga-state'] });
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('pagehide', (event) => {
  if (event.persisted) audio.pause();
  else void audio.dispose();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) { audioPaused = true; syncAudio(); }
});
ui.sound.dataset.gaAudio = 'mute';
for (const element of document.querySelectorAll('#ready, #menu, #end, .seal, #mast h1, #mast .goal')) {
  look.surface({ role: element.matches('h1') ? 'mast' : element.matches('.goal, .seal') ? 'plate' : 'panel',
    variant: element.id, element });
}
for (const element of document.querySelectorAll('button')) look.hint({ role: 'control', state: 'ready', element });
function restart() {
  G.reset(seed);
  draw(frameTime);
  ui.objects.querySelector('[data-ga-action="pick-0"]')?.focus();
}
ui.restart.onclick = restart;

function frame(now) {
  frameTime = now;
  draw(now);
  requestAnimationFrame(frame);
}

reducedMotion.addEventListener('change', () => draw(frameTime, true));

try {
  await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    dictionary[locale] = await response.json();
  }));
  G.reset(seed);
  guidance = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), targetFor: tutorialTarget, onReplay: restart });
  draw(window.GAPlayTime());
  // Text sizes set the bench layout: report ready only once the display face has loaded.
  await document.fonts.ready;
  performance.mark('ga:first-playable-frame');
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  text(ui.news, error.message);
  throw error;
}
