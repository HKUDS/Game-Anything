import { mountScene } from './scene.js';
import { newLook } from './art-look.js';
import { createPackAudio } from './audio/mixer.mjs';
import cues from './audio/cues.mjs';
import witness from './structure-witness.json' with { type: 'json' };
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const $ = (selector) => document.querySelector(selector);
const game = window.GAKernel(window.GAME_RULES);
const G = game.api;
const { config } = game.def;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stage = $('#stage');
const objects = $('#objects');
const news = $('#news');
const scene = mountScene($('canvas'));
const look = newLook();
const audio = createPackAudio(cues);
const locales = {};
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let muted = true;
let tutorial;
let pendingTutorial = [];
let guideDone = 0;
let guideSkipped = false;
let acted = false;
let steps = 0;
let lastMove = null;
let layout;
let dirty = true;
let elapsed = 0;
let time = 0;
let sinceContact = Infinity;
let lastFrame;
let lastRound;
let currentCue;
let refocus = false;
let preview;
let previewTick;
let shownCue;
let humanInput = false;
let pressure = false;

const recoveryMs = 1250;
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const t = (key, values = {}) => locales[lang][key].replace(/\{(\w+)\}/g, (_, field) => values[field] ?? '');
const offset = (S) => S.tick - S.cue.lead;
const canMove = () => document.documentElement.dataset.gaState === 'playing' && G.status() === 'playing';
const tutorialStrings = () => ({ ...locales[lang], goal: t('goal', game.S) });
const dangerAt = (S) => S.good < S.target && (config.rounds - S.round <= 3 || S.good + config.rounds - S.round < S.target);

window.__GA__ = G;
// These are clock-controlled forks for the stock rounds. Campaign routes drive live touch replay.
G.timingWitness = () => structuredClone(witness);
window.__GA_READY__ = false;
window.__GA_ART_STAGE__ = scene.stage;
// The station operator is the cast; the swing itself also reports each contact for the staging probe.
window.__GA_LIFE__ = () => ({ actors: [...scene.life().actors, {
  id: 'instrument', action: game.S.last, revision: game.S.round,
  state: sinceContact < recoveryMs ? (game.S.ok ? 'contact' : 'miss') : 'idle',
}] });

function place(tag, value, className, geometries, parent = objects) {
  const el = document.createElement(tag);
  el.className = className;
  el.style.left = geometries.x + 'px';
  el.style.top = geometries.y + 'px';
  text(el, value);
  parent.append(el);
  return el;
}

function interact(id) {
  if (!canMove()) return;
  // The swing runs on its own only after a person has played; agents and replays drive every tick.
  acted = true;
  refocus = document.activeElement?.matches(':focus-visible') && Boolean(document.activeElement.dataset.gaAction);
  humanInput = true;
  try {
    if (G.step(id)) elapsed = 0;
  } finally {
    humanInput = false;
  }
  draw();
}

// What a push would light right now, read from the rules on a copy of the live state.
function gainNow() {
  const move = G.legalActions().find(({ idle }) => !idle);
  if (!move) return 0;
  const after = JSON.parse(JSON.stringify(game.S));
  game.def.apply(after, move);
  return after.good - game.S.good;
}

function showGain() {
  if (!preview?.isConnected) return;
  if (previewTick === game.S.tick) return;
  previewTick = game.S.tick;
  const n = gainNow();
  const delta = preview.firstChild;
  if (delta.dataset.gaValue !== String(n)) delta.dataset.gaValue = String(n);
  text(delta, t('gain', { n }));
  preview.dataset.live = n > 0 ? 'on' : 'off';
}

function makeControls() {
  const positions = layout;
  const focus = document.activeElement?.dataset.gaAction;
  objects.replaceChildren();
  if (G.status() !== 'playing') {
    if (focus || refocus) $('#restart').focus({ preventScroll: true });
    refocus = false;
    return;
  }
  for (const move of G.legalActions()) {
    const point = move.idle ? positions.wait : positions.control;
    const button = place('button', t(move.idle ? 'wait' : 'act'), 'ga-button target ' + (move.idle ? 'idle' : 'contact'), point);
    look.hint({ element: button, role: 'control', state: move.idle ? 'ready' : 'primary' });
    button.type = 'button';
    if (!move.idle) {
      // The push shows what it would light at this instant: one lamp inside the band, none outside it.
      preview = document.createElement('span');
      previewTick = undefined;
      preview.className = 'action-sub';
      preview.dataset.gaPreview = '';
      look.hint({ element: preview, role: 'delta', state: 'gain' });
      const delta = document.createElement('span');
      delta.dataset.gaDelta = 'good';
      preview.append(delta);
      button.append(preview);
      showGain();
    }
    button.dataset.gaAction = move.id;
    button.dataset.gaWorldObject = move.id;
    if (!move.idle) {
      button.dataset.primary = '';
      button.setAttribute('aria-keyshortcuts', 'Space');
    }
    button.onclick = () => interact(move.id);
    if (move.id === focus || (!move.idle && refocus)) button.focus({ preventScroll: true });
  }
  refocus = false;
}

function formatHud(S, status) {
  const score = t('score', S);
  text($('#mast h1'), t('title'));
  document.title = t('title');
  document.documentElement.lang = lang;
  text($('.subtitle'), t('subtitle'));
  text($('.goal'), t('goal'));
  // Lamps lit is the run's deadline meter: the shift ends after the last swing, and the target must be met by then.
  const meter = $('#score');
  const danger = status === 'playing' && dangerAt(S);
  look.meter({ element: meter, role: 'readout', state: danger ? 'warning' : 'normal' });
  meter.replaceChildren(score);
  if (danger) {
    const warn = document.createElement('b');
    warn.dataset.gaWarning = '';
    warn.textContent = t('dueSoon');
    meter.append(warn);
  }
  Object.assign(meter.dataset, { gaMin: 0, gaMax: config.rounds, gaDeadline: 'round', gaDue: config.rounds,
    gaTarget: S.target, gaLevel: danger ? 'danger' : 'ok' });
  meter.setAttribute('aria-describedby', 'round');
  text($('#streak'), t('streak', S));
  text($('#round'), t('round', { round: Math.min(S.round + 1, config.rounds), total: config.rounds }));
  text($('#pace'), status === 'playing' && G.phase() === 'finale' ? t('finale') : '');
  text($('#locale'), t('language'));
  text($('#sound'), t(muted ? 'sound' : 'mute'));
  $('#sound').setAttribute('aria-pressed', String(!muted));
  text($('#pause'), t('pause'));
  text($('#resume'), t('resume'));
  text($('#reset'), t('restart'));
  text($('#restart'), t('restart'));
  text($('#menu h2'), t('paused'));
  const win = status === 'won';
  text($('#end h2'), t(win ? 'win' : 'loss'));
  const cause = $('#end [data-ga-cause]');
  text(cause, t(win ? 'winReason' : 'lossReason', S));
  cause.dataset.gaCause = win ? '' : 'good';
  text($('#end .recap'), score);
  for (const key of ['points', 'best', 'perfects', 'reportMisses']) text($('#end .' + key), t(key, S));
}

function draw() {
  const nextLayout = scene.resize();
  if (layout !== nextLayout) {
    layout = nextLayout;
    dirty = true;
  }
  const S = game.S;
  const status = G.status();
  const playing = status === 'playing';
  const delta = offset(S);
  const active = Math.abs(delta) <= S.cue.half;
  const refresh = dirty;
  const signal = $('#signal');
  if (dirty) {
    dirty = false;
    shownCue = null;
    stage.dataset.status = status;
    $('#end').hidden = playing;
    $('#pause').disabled = !playing;
    objects.inert = !playing;
    formatHud(S, status);
    makeControls();
    signal.style.left = layout.control.x + 'px';
    signal.style.top = layout.signal + 'px';
    if (!playing) scene.paintReceipt(receiptCanvas, S);
    for (const move of pendingTutorial) {
      if (move === 'reset') {
        tutorial?.start();
        guideDone = 0;
        guideSkipped = false;
      } else if (move === 'skip') {
        tutorial?.skip();
        guideSkipped = true;
      } else if (tutorial?.actionApplied(move)) guideDone++;
    }
    pendingTutorial = [];
    // Once play is past the two opening lanterns, an unfinished guide steps aside.
    if (!guideSkipped && guideDone < presentation.tutorial.steps.length && S.round >= 2) {
      tutorial?.skip();
      guideSkipped = true;
    }
  }
  // The guide's last confirmation shows while the swing waits after the second lantern; then play takes over.
  const pastGuide = guideSkipped || S.round > 2 || (S.round === 2 && sinceContact >= recoveryMs) || !playing;
  document.body.classList.toggle('past-tutorial', pastGuide);
  if (playing) showGain();
  const phase = active ? 'ready' : delta < 0 ? 'hold' : 'passed';
  if (refresh || signal.dataset.phase !== phase) {
    signal.dataset.phase = phase;
    look.hint({ element: signal, role: 'label', state: phase === 'passed' ? 'warning' : 'normal' });
    text(signal, t(phase));
  }
  const signalHidden = !playing || S.round < 2 || !pastGuide;
  if (signal.hidden !== signalHidden) signal.hidden = signalHidden;
  const feedback = currentCue && playing && S.round >= 2 && pastGuide &&
    (sinceContact < recoveryMs || fast || reduced.matches);
  if (news.hidden !== !feedback) news.hidden = !feedback;
  if (feedback && shownCue !== currentCue) {
    shownCue = currentCue;
    text(news, t(currentCue.notice));
    look.hint({ element: news, role: 'label', state: currentCue.ok ? 'normal' : 'warning' });
    news.dataset.tone = currentCue.ok ? 'success' : 'danger';
    const at = scene.feedbackAt(currentCue);
    const half = news.offsetWidth / 2, margin = 8;
    news.style.left = Math.min(Math.max(at.x, half + margin), layout.w - half - margin) + 'px';
    news.style.top = at.y + 'px';
  }
  scene.paint({ S, config, status, age: sinceContact, recovering: sinceContact < recoveryMs,
    receipt: currentCue, time, reduced: reduced.matches, steps, last: lastMove,
    fraction: !fast && !reduced.matches && S.round >= 2 ? elapsed / config.tickMs : 0,
  });
}

game.on((event, move) => {
  if (event !== 'step') {
    dirty = true;
    elapsed = 0;
    sinceContact = Infinity;
    lastRound = game.S.round;
    currentCue = null;
    lastMove = null;
    acted = false;
    pressure = false;
    audio.reset();
    audio.setBed(canMove() && !document.hidden);
    if (event === 'reset') pendingTutorial = ['reset'];
    if (event === 'restore' && game.S.round > 0) pendingTutorial = ['skip'];
    return;
  }
  const S = game.S;
  steps++;
  const occurrence = 'step-' + steps;
  if (humanInput) audio.emit({ role: 'ack', occurrence });
  const decided = S.round !== lastRound;
  lastMove = { id: move.id, idle: Boolean(move.idle), round: decided, ok: decided ? S.history.at(-1).ok : lastMove?.ok };
  if (!decided) return;
  lastRound = S.round;
  dirty = true;
  elapsed = 0;
  sinceContact = 0;
  currentCue = { ...S.history.at(-1), notice: S.notice };
  if (S.round <= 2) pendingTutorial.push(move.idle ? 'skip' : move.id);
  const terminal = { won: 'win', lost: 'loss' }[G.status()];
  const guarded = dangerAt(S);
  if (terminal) {
    audio.emit({ role: terminal, occurrence });
  } else {
    if (!move.idle) audio.emit({ role: 'contact', occurrence });
    audio.emit({ role: S.ok ? 'success' : 'mistake', occurrence });
    if ((!pressure && guarded) || S.round === config.finaleAt) audio.emit({ role: 'pressure', occurrence });
  }
  pressure = guarded;
});

function syncAudio() {
  const playing = canMove() && !document.hidden;
  audio.setBed(playing);
  if (playing) void audio.resume();
  else if (G.status() === 'playing' || document.hidden) audio.pause();
}
window.addEventListener('ga:run-state', syncAudio);
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });

function restart() {
  G.reset(seed);
  refocus = true;
  draw();
}

function frame(now) {
  const dt = lastFrame === undefined ? 0 : Math.min(100, now - lastFrame);
  lastFrame = now;
  if (!document.hidden) {
    time = (now % 256000) / 1000;
    sinceContact += dt;
    if (!fast && acted && canMove() && game.S.round >= 2 && sinceContact >= recoveryMs) {
      elapsed += Math.min(dt, sinceContact - recoveryMs);
      while (elapsed >= config.tickMs && G.status() === 'playing') {
        const round = game.S.round;
        elapsed -= config.tickMs;
        G.step('wait');
        if (game.S.round !== round) break;
      }
    }
  }
  draw();
  requestAnimationFrame(frame);
}

await Promise.all(['en', 'zh-CN'].map(async (locale) => {
  const res = await fetch('./i18n/' + locale + '.json');
  if (!res.ok) throw new Error('Locale could not load: ' + locale);
  locales[locale] = await res.json();
}));

const receiptCanvas = document.createElement('canvas');
receiptCanvas.setAttribute('aria-hidden', 'true');
$('#tally').before(receiptCanvas);
const stats = $('#stats');
look.surface({ element: $('#mast h1'), role: 'mast' });
for (const element of document.querySelectorAll('#mast :is(.subtitle,.goal)')) look.surface({ element, role: 'plate' });
for (const element of document.querySelectorAll('.ga-menu')) look.surface({ element, role: 'panel' });
for (const element of document.querySelectorAll('#settings button, .ga-menu button')) {
  look.hint({ element, role: 'control', state: element.matches('[data-primary]') ? 'primary' : 'ready' });
}
for (const id of ['score', 'streak', 'round', 'pace']) {
  const span = document.createElement('span');
  span.id = id;
  span.className = 'measure';
  if (id === 'score') span.dataset.gaMeter = 'good';
  look.meter({ element: span, role: 'readout', state: 'normal' });
  stats.append(span);
}
for (const id of ['points', 'best', 'perfects', 'reportMisses']) {
  const span = document.createElement('span');
  span.className = id;
  look.surface({ element: span, role: 'plate' });
  $('#tally').append(span);
}
const signal = document.createElement('div');
signal.id = 'signal';
signal.className = 'annotation';
$('#scenery').append(signal);

$('#locale').onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  tutorial.setStrings(tutorialStrings());
  dirty = true;
  draw();
};
$('#sound').onclick = () => {
  muted = !muted;
  void audio.setEnabled(!muted);
  syncAudio();
  dirty = true;
  draw();
};
$('#restart').onclick = restart;
document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || !canMove() || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest('button:not(.contact)')) return;
  event.preventDefault();
  if (!event.repeat) interact(G.legalActions().find(({ idle }) => !idle).id);
});
G.reset(seed);
tutorial = createTutorial({ script: presentation.tutorial, strings: tutorialStrings(), onReplay: restart });
draw();
await document.fonts.ready;
performance.mark('ga:first-playable-frame');
window.__GA_READY__ = true;
requestAnimationFrame(frame);
