import { createScene } from './scene.js';
import { makeAudio, overlay } from './art-look.js';
import { createTutorial } from './tutorial.mjs';

const $ = (selector) => document.querySelector(selector);
const R = window.GAME_RULES;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const requestedDay = query.get('day');
const fast = query.get('fast') === '1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let tier = requestedDay !== null && [0, 1, 2, 3].includes(Number(requestedDay)) ? Number(requestedDay) : R.config.browserTier;
const kernel = window.GAKernel(R, (resetState) => (episodeSeed) => {
  resetState(episodeSeed, (S) => {
    if (tier !== R.config.browserTier) R.env.setup(S, { difficulty: tier, spec: {} });
  });
});
const G = window.__GA__ = kernel.api;
window.__GA_READY__ = false;

const ui = Object.fromEntries(['stage', 'objects', 'mast', 'track', 'stats', 'news', 'end', 'menu',
  'pause', 'resume', 'reset', 'restart', 'locale', 'sound', 'course-picker'].map((id) => [id, $('#' + id)]));
// The on-screen stick mirrors the keyboard: each pad shows its key cap and declares the shortcut.
const controls = [
  { id: 'slower', glyph: '−', key: 'ArrowDown', cap: '↓', shortcut: 'ArrowDown' },
  { id: 'faster', glyph: '+', key: 'ArrowUp', cap: '↑', shortcut: 'ArrowUp' },
  { id: 'wait', glyph: '·', key: ' ', cap: '␣', shortcut: 'Space' },
  { id: 'steeper', glyph: '↶', key: 'ArrowLeft', cap: '←', shortcut: 'ArrowLeft' },
  { id: 'shallower', glyph: '↗', key: 'ArrowRight', cap: '→', shortcut: 'ArrowRight' },
];
// Clearance under this many metres turns the height meter into a landout warning.
const LOW_CLEARANCE = 150;
const tutorialScript = { version: 1, goal: 'goal', steps: [
  { action: 'faster', prompt: 'tutorial.faster', confirm: 'tutorial.fasterOk' },
  { action: 'steeper', prompt: 'tutorial.steeper', confirm: 'tutorial.steeperOk' },
] };
const languages = ['en', 'zh-CN'];
const table = {};
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
const audio = makeAudio(() => document.documentElement.dataset.gaState === 'playing' && G.status() === 'playing');
let dispatching;
let clearanceWarning = false;
let started = false;
let dirty = true;
let nextTick = Infinity;
let stepTime = -Infinity;
let lastAction = null;
let sceneStart = window.GAPlayTime();
let sceneHiddenAt;
let prev;
let sample;
let tutorial;
let tutorialCue;
let helpAt = 0;
let newRun = true;
let renderOne = true;
let reducedAt = -Infinity;
let ticking = false;
let seen = null;
// The wing acts on the pilot's moves (input or API), not on the clock's own hold ticks.
let revision = 0;
let move = null;
let moveTime = -Infinity;
let scene;
// With reduced motion the chase view, the pad advice and the flight note hold still: they redraw on
// the pilot's own input, on a change of outcome, and otherwise once per REDUCED_REFRESH_MS while
// the instruments stay live.
const REDUCED_REFRESH_MS = 2000;

function element(parent, tag, attrs = {}) {
  const item = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) item.setAttribute(name, value);
  parent.append(item);
  return item;
}
const local = () => table[lang];
const t = (key, fields = {}) => local()[key].replace(/\{(\w+)\}/g, (_, name) => fields[name] ?? '');
const sign = (n) => n > 0 ? '+' + n : String(n).replace('-', '−');
const distance = (n) => (Math.max(0, n) / 1000).toFixed(1) + (lang === 'en' ? ' km' : ' 公里');
const length = (n) => n + (lang === 'en' ? ' m' : ' 米');
const clock = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');

const flightCard = element(ui.objects, 'section', { class: 'grips' });
const buttons = new Map(controls.map(({ id, glyph, cap, shortcut }) => {
  const button = element(flightCard, 'button', { class: 'ga-button grip', type: 'button',
    'data-ga-action': id, 'data-ga-world-object': id, 'aria-keyshortcuts': shortcut });
  element(button, 'span', { class: 'grip-icon', 'aria-hidden': 'true' }).textContent = glyph;
  element(button, 'span', { class: 'grip-key', 'aria-hidden': 'true' }).textContent = cap;
  const title = element(button, 'span', { class: 'grip-label' });
  button.onclick = () => input(id);
  return [id, { button, title }];
}));

const trackText = element(ui.track, 'div', { class: 'track-head' });
const distanceText = element(trackText, 'span');
const timeText = element(trackText, 'span');
const line = element(ui.track, 'div', { class: 'race-track' });
const meMark = element(line, 'i', { class: 'race-mark you', 'aria-hidden': 'true' });
const rivalMark = element(line, 'i', { class: 'race-mark other', 'aria-hidden': 'true' });
const finishMark = element(line, 'i', { class: 'finish-mark', 'aria-hidden': 'true' });
const rivalText = element(ui.track, 'span', { class: 'rival-meter' });
const result = {
  title: $('#end h2'), cause: $('#end [data-ga-cause]'), recap: $('#end .recap'), tally: $('#tally'),
};
const picker = element(ui['course-picker'], 'select', { id: 'tier' });
const pickerLabel = element(ui['course-picker'], 'label', { for: 'tier' });
const options = [0, 1, 2, 3].map((day) => element(picker, 'option', { value: String(day) }));
// Meter keys are state paths. Only clearance ends a flight (a landout at 0 m), so only it carries a
// fail threshold; the other instruments colour themselves when they read against you.
const measures = [['speed', 'v'], ['lift', 'netto'], ['margin', 'margin'], ['height', 'agl']].map(([key, path]) => {
  const el = element(ui.stats, 'div', { class: 'instrument', 'data-ga-meter': path });
  if (key === 'height') {
    el.dataset.gaFail = 'below';
    el.dataset.gaThreshold = '0';
  }
  const label = element(el, 'span', { class: 'instrument-name', 'data-ga-meter-label': '' });
  const value = element(el, 'strong', { class: 'instrument-value' });
  const sub = element(el, 'span', { class: 'instrument-detail' });
  const warning = key === 'height' ? element(el, 'span', { class: 'instrument-warning', 'data-ga-warning': '' }) : null;
  return { key, el, label, value, sub, warning };
});

function input(id) {
  if (G.status() !== 'playing') return false;
  const now = window.GAPlayTime();
  dispatching = audio.occurrence();
  try { if (!G.step(id)) return false; } finally { dispatching = undefined; }
  started = true;
  renderOne = true;
  nextTick = now + R.TICK_MS;
  return true;
}

function restart(focus = false) {
  G.reset(seed);
  show();
  if (focus) buttons.get('faster').button.focus({ preventScroll: true });
}

ui.restart.onclick = () => restart(true);
// Commit the chosen course before the framework reset initializes the next run.
ui.reset.addEventListener('click', () => {
  tier = Number(picker.value);
  query.set('day', tier);
  history.replaceState(null, '', '?' + query);
}, { capture: true });
ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  tutorial.setStrings(local());
  dirty = true;
  show();
};
ui.sound.onclick = () => {
  sound = !sound;
  void audio.enable(sound);
  dirty = true;
  show();
};
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  if (event.target.closest?.('select, input') || (event.key === ' ' && event.target.closest?.('button'))) return;
  const control = controls.find(({ key }) => key === event.key);
  if (control && document.documentElement.dataset.gaState === 'playing' && G.status() === 'playing') {
    event.preventDefault();
    input(control.id);
  }
});

const flight = (S) => {
  const copy = ({ x, h, z, th, v, bank, mode }) => ({ x, h, z, th, v, bank, mode });
  return { ...copy(S), rival: copy(S.rival) };
};
kernel.on((event, action) => {
  dirty = true;
  const S = kernel.S;
  if (!reduced.matches || !ticking || S.status !== 'playing') renderOne = true;
  if (event === 'step') {
    prev = sample;
    sample = flight(S);
    const now = window.GAPlayTime();
    stepTime = now;
    lastAction = action.id;
    if (!ticking) {
      move = action.id;
      moveTime = now;
      revision++;
    }
    if (lastAction === 'faster' || lastAction === 'steeper') tutorialCue = lastAction;
    if (dispatching || ticking) {
      const occurrence = dispatching ?? audio.occurrence();
      if (dispatching) audio.emit('ack', occurrence);
      const terminal = { won: 'win', lost: 'loss' }[S.status];
      const low = S.agl < LOW_CLEARANCE;
      if (terminal) audio.emit(terminal, occurrence);
      else if (S.events.some(({ k }) => k === 'stall')) audio.emit('mistake', occurrence);
      else if (low && !clearanceWarning) audio.emit('pressure', occurrence);
      else if (S.events.some(({ k }) => k === 'lift' || k === 'final-glide')) audio.emit('success', occurrence);
      clearanceWarning = low;
    }
  } else {
    clearanceWarning = false;
    audio.reset();
    prev = sample = flight(S);
    lastAction = move = null;
    stepTime = moveTime = -Infinity;
    nextTick = Infinity;
    started = false;
    sceneStart = window.GAPlayTime();
    sceneHiddenAt = document.hidden ? sceneStart : undefined;
    tutorialCue = null;
    newRun = event === 'reset' || S.turn === 0;
  }
});

function flightNote(o, S) {
  if (o.recovering) return t('stalled');
  if (!S.turn) return '';
  if (o.bank) return t(o.vario > 0.3 ? 'climb' : 'weak');
  if (o.netto > 1.15) return t('liftHere');
  if (o.arrival >= 0) return t('clear');
  if (o.clouds.some(({ dx }) => dx > 0 && dx < 1050)) return t('liftAhead');
  return t(o.netto < -0.5 ? 'sink' : 'cruise');
}

function show() {
  if (!dirty) return;
  dirty = false;
  const S = kernel.S;
  const o = R.env.observe(S);
  const L = local();
  const status = G.status();
  const end = status !== 'playing';
  const paused = document.documentElement.dataset.gaState === 'paused';
  ui.stage.dataset.status = status;
  document.documentElement.lang = lang;
  document.title = L.title;
  $('#mast h1').textContent = L.title;
  $('#mast .subtitle').textContent = L.subtitle;
  $('#mast .goal').textContent = L.goalShort;
  ui.locale.textContent = L.language;
  ui.pause.textContent = L.pause;
  ui.sound.textContent = sound ? L.mute : L.sound;
  ui.sound.setAttribute('aria-pressed', String(sound));
  ui.resume.textContent = L.resume;
  ui.restart.textContent = ui.reset.textContent = L.restart;
  $('#menu h2').textContent = L.paused;
  flightCard.setAttribute('aria-label', L.controlLabel);
  pickerLabel.textContent = L.preset;
  for (const [i, opt] of options.entries()) opt.textContent = L.tierNames[i];
  if (!paused) picker.value = String(S.day);
  ui.end.hidden = !end;
  ui.mast.inert = paused || end;
  ui.objects.inert = paused || end;
  ui.objects.hidden = end;

  // With reduced motion, the pad advice and the flight note follow the held view, not every clock tick.
  if (!reduced.matches || renderOne || !seen) seen = { o, turn: S.turn };
  const legal = new Set(G.legalActions().map(({ id }) => id));
  for (const [id, { button, title }] of buttons) {
    title.textContent = L.labels[id];
    button.disabled = !legal.has(id);
    const v = seen.o;
    const hot = !seen.turn ? id === 'faster' : v.netto > 1.15 && !v.bank && v.arrival < 0 ? id === 'steeper' :
      v.bank && (v.vario < 0.32 || v.arrival > 70) && id === 'shallower';
    button.toggleAttribute('data-primary', Boolean(hot && legal.has(id)));
    button.toggleAttribute('data-engaged', move === id);
  }

  distanceText.textContent = L.distance + '  ' + distance(o.distance);
  timeText.textContent = clock(o.timeLeft);
  timeText.setAttribute('aria-label', L.clock + ' ' + timeText.textContent);
  line.setAttribute('aria-label', L.progressLabel);
  meMark.style.left = Math.max(1, Math.min(99, S.x / S.goal * 100)) + '%';
  rivalMark.style.left = Math.max(1, Math.min(99, S.rival.x / S.goal * 100)) + '%';
  rivalMark.hidden = S.rival.mode === 'out';
  finishMark.title = L.gate;
  rivalText.textContent = L.rival + ' · ' + t(o.rival.dx > 0 ? 'rivalAhead' : 'rivalBehind', { value: Math.abs(o.rival.dx) });
  rivalText.hidden = S.rival.mode === 'out';

  const readings = {
    speed: { value: o.airspeed === o.target ? o.airspeed : o.airspeed + ' → ' + o.target, sub: L.units.speed,
      danger: o.airspeed < Math.ceil(R.stallSpeed(o.bank)) + 5 },
    lift: { value: sign(o.netto.toFixed(1)), sub: L.units.lift, danger: o.netto < 0 },
    margin: { value: sign(o.arrival), sub: L.units.height, danger: o.arrival < 0 },
    height: { value: o.agl, sub: L.units.height, danger: o.agl < LOW_CLEARANCE },
  };
  for (const { key, el, label, value, sub, warning } of measures) {
    const reading = readings[key];
    label.textContent = L[key];
    value.textContent = reading.value;
    sub.textContent = reading.sub;
    el.dataset.gaMeterLabel = L[key];
    el.dataset.gaLevel = reading.danger ? 'danger' : 'ok';
    if (warning) {
      warning.hidden = !reading.danger;
      warning.textContent = reading.danger ? L.lowClearance : '';
    }
  }

  const note = flightNote(seen.o, seen);
  ui.news.hidden = end || paused || !note;
  if (ui.news.textContent !== note) ui.news.textContent = note;
  ui.news.dataset.tone = seen.o.recovering ? 'danger' : seen.o.netto > 1.15 ? 'success' : '';
  if (end) {
    const verified = R.env.verify(S);
    const won = status === 'won';
    result.title.textContent = L[S.ending];
    result.cause.dataset.gaCause = won ? '' : S.ending === 'sunset' ? 'clock' : 'height';
    result.cause.textContent = won ? L[verified.metrics.beatRival ? 'homeAhead' : 'homeBehind'] :
      L[S.ending === 'sunset' ? 'sunsetCause' : 'landoutCause'];
    result.recap.textContent = won ? L.finishRecorded : L.best + ' · ' + distance(S.best);
    result.tally.replaceChildren();
    for (const [name, value] of [[L.score, verified.score], [L.stalls, S.stalls]]) {
      element(result.tally, 'span', { class: 'measure' }).textContent = name + ' ' + value;
    }
    // Where the rival was when the flight ended, unless it landed out first.
    if (S.rival.mode !== 'out') element(result.tally, 'span', { class: 'measure rival-result' }).textContent = rivalText.textContent;
  }
  if (newRun) {
    tutorial?.start();
    helpAt = 0;
    newRun = false;
  }
  if (tutorialCue && tutorial?.actionApplied(tutorialCue)) helpAt = S.turn;
  tutorialCue = null;
  document.body.classList.toggle('past-tutorial', S.turn > helpAt + 24);
  document.body.classList.toggle('flying', S.turn > 0);
}

window.addEventListener('ga:run-state', () => { dirty = renderOne = true; });
document.addEventListener('visibilitychange', () => {
  const now = window.GAPlayTime();
  if (document.hidden) sceneHiddenAt = now;
  else if (sceneHiddenAt !== undefined) {
    sceneStart += now - sceneHiddenAt;
    sceneHiddenAt = undefined;
  }
});

function frame(now) {
  const runState = document.documentElement.dataset.gaState;
  const playing = runState === 'playing';
  // The course keeps breathing (plumes, light) behind the result card; only pause freezes it.
  const live = (playing || G.status() !== 'playing') && runState !== 'paused';
  if (live && !document.hidden) {
    if (!fast && started && now >= nextTick && G.status() === 'playing') {
      ticking = true;
      try { G.step('wait'); } finally { ticking = false; }
      nextTick = now + R.TICK_MS;
    }
  }
  if (reduced.matches && playing && started && now - reducedAt >= REDUCED_REFRESH_MS) dirty = renderOne = true;
  show();
  if (renderOne || live && !reduced.matches && !document.hidden) {
    const elapsed = Math.max(0, (sceneHiddenAt ?? now) - sceneStart);
    scene.draw({ S: kernel.S, prev, age: now - stepTime, motion: !reduced.matches, elapsed,
      move, moveAge: now - moveTime, revision });
    renderOne = false;
    reducedAt = now;
  }
  requestAnimationFrame(frame);
}

try {
  await Promise.all(languages.map(async (lang) => {
    const reply = await fetch('./i18n/' + lang + '.json');
    if (!reply.ok) throw new Error('Could not load ' + lang);
    table[lang] = await reply.json();
  }));
  scene = createScene($('#flight'), R);
  window.__GA_PERF__ = scene.stats;
  G.reset(seed);
  tutorial = createTutorial({ script: tutorialScript, strings: local(), onReplay: () => restart(true) });
  show();
  scene.draw({ S: kernel.S, prev, age: Infinity, motion: false, elapsed: 0, move: null, moveAge: Infinity });
  overlay();
  window.__GA_READY__ = true;
  addEventListener('resize', () => { renderOne = true; });
  reduced.addEventListener('change', () => { renderOne = true; });
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.hidden = false;
  ui.news.textContent = lang === 'en' ? 'The flight deck could not load.' : '飞行界面未能加载。';
  throw error;
}
