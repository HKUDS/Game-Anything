import * as scene from './scene.js';
import { audio, revealAudio } from './sound.js';
import { look, effects } from './art-look.js';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';
import witness from './structure-witness.json' with { type: 'json' };

const playTime = () => performance.now();
const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const actions = { run: '››', jump: '↗', wait: '◇' };
const ui = Object.fromEntries(['stage', 'objects', 'stats', 'news', 'end', 'menu', 'pause',
  'ready', 'rules', 'start', 'resume', 'reset', 'restart', 'back', 'locale', 'sound'].map((id) => [id, $('#' + id)]));
const ctx = $('canvas').getContext('2d', { alpha: false });
const kernel = window.GAKernel(window.GAME_RULES);
const pauseFocus = kernel.pauseFocus(ui.menu, ui.resume, () => ui.stage);
const G = kernel.api;
const config = kernel.def.config;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const frameMs = config.stride / 32 * 1000;
// Let the eye follow the arc before cutting to the landing room.
const flightFrameMs = frameMs * 1.7;
const keys = { ArrowRight: 'run', KeyD: 'run', Space: 'jump', ArrowUp: 'jump', ArrowDown: 'wait' };
const controls = {};
let layout, guidance, dictionary, before;
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let ready = true, paused = false, sound = false, started = 0, pauseAt = 0, pausedFor = 0;
let effect = null, shown = null, lastState = null, tutorialStage = 0;
let live = false, nextAdvance = Infinity, heldKey = null, pointer = null, holdStarted = Infinity;
let flight, jumpQueued = false, painted;
let episode = 0, soundToggle = 0, deferredAudio;

window.__GA__ = G;
Object.assign(G, {
  structureWitness: () => structuredClone(witness),
  structureParameters: () => kernel.def.structureParameters(kernel.S),
  setStructureParameter: kernel.def.setStructureParameter,
});
window.__GA_READY__ = false;
window.__GA_ART_STAGE__ = () => painted?.stage;
window.__GA_LIFE__ = () => painted?.life;

function value(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
const t = (key, model = {}) => (dictionary[lang][key] ?? '').replace(/\{(\w+)\}/g, (_, id) => model[id] ?? '');
const create = (tag, parent, className) => {
  const el = document.createElement(tag);
  el.className = className;
  parent.append(el);
  return el;
};

look.surface({ element: $('#mast h1'), role: 'mast' });
for (const element of document.querySelectorAll('.subtitle, .goal, .input-hint')) look.surface({ element, role: 'plate' });
for (const element of [ui.ready, ui.end, ui.menu, $('#end .seal')]) look.surface({ element, role: 'panel' });
const roomName = look.surface({ element: create('span', ui.stats, 'room-name'), role: 'plate' });
const meters = create('div', ui.stats, 'meters');
const meter = (key, max, name, glyph) => {
  const row = create('div', meters, 'meter');
  Object.assign(row.dataset, { gaMeter: key, gaMin: '0', gaMax: String(max) });
  const readout = create('span', row, 'meter-readout');
  const icon = create('span', readout, 'meter-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = glyph;
  const label = create('span', readout, 'meter-label');
  label.dataset.gaMeterLabel = '';
  const number = create('strong', readout, 'meter-number');
  const track = create('div', row, 'meter-track');
  track.setAttribute('aria-hidden', 'true');
  const fill = create('div', track, 'meter-fill');
  return { key, name, glyph, row, readout, label, number, fill };
};
const speed = meter('vx', config.physics.speed, 'speedLabel', '»');
const bell = meter('remaining', Math.max(config.openingBudget, ...config.tiers.map(({ budget }) => budget)), 'bell', '◷');
const score = meter('good', config.rounds, 'cargo', '◆');
const readouts = [speed, bell, score];
Object.assign(bell.row.dataset, { gaThreshold: '0', gaFail: 'below' });
const warning = look.hint({ element: create('strong', bell.readout, 'move-warning'), role: 'label', state: 'warning' });
Object.assign(warning.dataset, { gaWarning: '', icon: 'low-moves' });
warning.textContent = '!';
const instruction = $('.input-hint');
const delivered = look.meter({ element: create('span', $('#tally'), 'measure'), role: 'readout', state: 'normal' });
const falls = look.meter({ element: create('span', $('#tally'), 'measure'), role: 'readout', state: 'normal' });
const decimal = (n) => Math.round(n * 10) / 10;

// A button shows what its next command changes, using the same rules as a live move.
function previewMoves() {
  const original = G.snapshot();
  G.withoutNotifications(() => {
    try {
      for (const [id, el] of Object.entries(controls)) {
        G.restore(original);
        G.step(id);
        const changes = el.querySelectorAll('[data-ga-delta]');
        for (const [index, { key, name, glyph }] of readouts.entries()) {
          const delta = decimal(kernel.S[key] - original[key]);
          const node = changes[index];
          const amount = delta < 0 ? '−' + Math.abs(delta) : '+' + delta;
          node.hidden = delta === 0;
          look.hint({ element: node, role: 'delta', state: delta < 0 ? 'cost' : 'gain' });
          node.dataset.gaValue = String(delta);
          node.title = t(name) + ' ' + amount;
          value(node, glyph + ' ' + amount);
        }
      }
    } finally { G.restore(original); }
  });
}

function size() {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
  if (layout?.w === w && layout.h === h && layout.dpr === dpr) return;
  ctx.canvas.width = Math.round(w * dpr);
  ctx.canvas.height = Math.round(h * dpr);
  layout = scene.layoutFor(w, h, dpr);
  for (const [id, el] of Object.entries(controls)) {
    const { x, y } = layout.controls[id];
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }
  shown = null;
}

function paintHud(S, status) {
  const room = S.rooms[S.round];
  const model = { good: S.good, target: S.target, bad: S.bad };
  const playing = !ready && !paused && status === 'playing';
  root.lang = lang;
  root.dataset.gaState = ready ? 'ready' : paused ? 'paused' : status === 'playing' ? 'playing' : 'ended';
  document.title = t('title');
  value($('#mast h1'), t('title'));
  value($('.subtitle'), t('subtitle'));
  value($('.goal'), t('goal'));
  value(ui.locale, t('language'));
  ui.locale.dataset.gaLocaleSwitch = lang === 'en' ? 'zh-CN' : 'en';
  value(ui.rules, t('rules'));
  value(ui.start, t('start'));
  value(ui.pause, t('pause'));
  value(ui.sound, t(sound ? 'mute' : 'sound'));
  ui.sound.setAttribute('aria-pressed', String(sound));
  value($('#menu h2'), t('paused'));
  value(ui.resume, t('resume'));
  value(ui.reset, t('back'));
  value(ui.back, t('back'));
  value(ui.restart, t('restart'));
  value(roomName, dictionary[lang].rooms[S.round]);
  for (const { label, name } of readouts) value(label, t(name));
  value(speed.number, String(decimal(S.vx)));
  value(bell.number, String(S.remaining));
  value(score.number, S.good + '/' + S.target);
  speed.fill.style.width = Math.round(S.vx / config.physics.speed * 100) + '%';
  bell.fill.style.width = Math.round(S.remaining / room.budget * 100) + '%';
  warning.hidden = S.remaining >= 8;
  bell.row.dataset.gaLevel = warning.hidden ? 'ok' : 'danger';
  for (const { row } of readouts) look.meter({ element: row, role: 'readout',
    state: row === bell.row && !warning.hidden ? 'warning' : 'normal' });
  score.fill.style.width = S.good / S.target * 100 + '%';
  value(instruction, t('keys'));
  instruction.hidden = !playing || layout.phone;
  ui.stage.setAttribute('aria-label', t('stageLabel'));
  ui.ready.hidden = !ready;
  ui.pause.hidden = !playing;
  ui.stats.hidden = !playing;
  ui.objects.hidden = !playing;
  ui.menu.hidden = !paused;
  ui.end.hidden = status === 'playing';
  if (playing && !flight) previewMoves();
  ui.stage.dataset.status = status;
  ui.stage.dataset.room = String(S.round);
  const tutorialVisible = S.round === 0 && S.turn <= 2 && tutorialStage < 2;
  const notice = !tutorialVisible && S.events.includes(S.notice) ? t(S.notice) : '';
  value(ui.news, notice);
  ui.news.hidden = !notice || !playing;
  ui.news.dataset.tone = S.events.includes('fall') ? 'danger' : 'success';
  look.hint({ element: ui.news, role: 'label', state: S.events.includes('fall') ? 'warning' : 'normal' });
  for (const [id, el] of Object.entries(controls)) {
    const hot = tutorialVisible && id === (tutorialStage === 0 ? 'run' : 'jump');
    el.toggleAttribute('data-primary', hot);
    look.hint({ element: el, role: 'control', state: hot ? 'primary' : 'ready' });
    value(el.querySelector('.verb'), t(id));
  }
  if (status !== 'playing') {
    const won = status === 'won';
    value($('#end h2'), t(won ? 'win' : 'loss'));
    const cause = $('#end [data-ga-cause]');
    value(cause, t(won ? 'wonReason' : 'expired'));
    cause.dataset.gaCause = won ? '' : 'remaining';
    value(delivered, t('replayInfo', model));
    value(falls, t('fallCount', model));
  }
}

function pose(S) {
  const { x, y, vx, vy, round, ground, events, turn, remaining, good, bad, notice } = S;
  return { x, y, vx, vy, round, ground, events, turn, remaining, good, bad, notice };
}

function drawingFlight(now, motion) {
  if (!flight || !motion) return null;
  const position = Math.max(0, (now - flight.start) / flightFrameMs);
  const index = Math.min(flight.frames.length - 2, Math.floor(position));
  return { previous: flight.frames[index], current: flight.frames[index + 1], age: (position - index) * flightFrameMs };
}

function draw(now) {
  size();
  if ((ready || paused) && shown !== null) return;
  if (paused) now = pauseAt;
  const motion = !reducedMotion.matches;
  const inFlight = drawingFlight(now, motion);
  const S = inFlight ? { ...flight.opening, ...inFlight.current } : kernel.S;
  const status = inFlight ? 'playing' : G.status();
  if (shown !== S.turn) {
    paintHud(S, status);
    shown = S.turn;
  }
  ui.stage.dataset.flight = flight ? 'true' : 'false';
  ui.stage.dataset.airborne = S.ground ? 'false' : 'true';
  const time = ready ? 0 : Math.max(0, now - started - pausedFor) / 1000;
  // Reduced motion shows one still frame of the reaction instead of letting it play out.
  const age = inFlight?.age ?? (!effect ? Infinity : motion ? Math.max(0, now - effect.at) : 100);
  const visualEffect = inFlight ? { id: 'jump', events: inFlight.current.events } : effect;
  ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
  const { actor, pickup, position } = scene.paint(ctx, { look, effects, state: S, before: inFlight?.previous ?? before,
    config, layout, time: motion ? time : 0, lang, effect: visualEffect, age, motion, status,
    setting: presentation.art.setting, frameMs: inFlight ? flightFrameMs : frameMs });
  const subject = { ...actor, id: 'courier', kind: 'actor', layer: ctx.canvas };
  painted = {
    position,
    stage: { scene: 'room-' + S.round, subjects: [subject, { id: 'dock', kind: 'target', layer: ctx.canvas, bounds: pickup }] },
    life: { actors: [{ id: subject.id, role: 'player', x: actor.root.x, y: actor.bounds.y, height: actor.height,
      state: actor.state, revision: S.turn, action: visualEffect?.id }] },
  };
}

function reveal(event) {
  const status = G.status();
  revealAudio(status === 'playing' ? ui.stage : $('#end h2'), { ...event, status });
}

function settleJump(opening, now) {
  const prior = painted?.position;
  const first = { ...pose(opening), ...(prior?.round === opening.round ? prior : {}) };
  const frames = [first, pose(kernel.S)];
  while (G.status() === 'playing' && !kernel.S.ground) {
    G.step('wait');
    const S = kernel.S;
    const point = pose(S);
    if (S.round !== opening.round) {
      // Keep the launch room in view until the actual dock contact that changes rooms.
      const contact = S.samples.at(-1);
      Object.assign(point, { x: contact.x, y: opening.rooms[opening.round].rise, round: opening.round, ground: 2,
        remaining: opening.remaining - (point.turn - opening.turn) });
    } else if (S.events.includes('fall')) {
      Object.assign(point, { x: frames.at(-1).x, y: -23, ground: 0 });
    }
    frames.push(point);
  }
  if (!reducedMotion.matches) {
    flight = { start: now, until: now + flightFrameMs * (frames.length - 1), opening, frames };
    ui.stage.dataset.flight = 'true';
  }
  effect = { at: now, id: 'jump', events: [...kernel.S.events] };
  before = pose(kernel.S);
  shown = null;
  return [...new Set(frames.slice(1).flatMap(({ events }) => events))];
}

function stepLive(id, now, gesture) {
  if (ready || paused) return;
  if (flight) {
    if (id === 'jump' && now >= flight.until - config.buffer * flightFrameMs / config.stride) jumpQueued = true;
    return;
  }
  if (G.status() !== 'playing') return;
  if (gesture) live = !fast;
  const remaining = kernel.S.remaining;
  const opening = id === 'jump' && live ? G.state() : null;
  if (!G.step(id)) return;
  const occurrence = episode + '/turn-' + kernel.S.turn;
  if (gesture || heldKey) {
    controls[id].dataset.gaAudioOccurrence = occurrence;
    audio.emit({ role: 'ack', occurrence });
  }
  const signals = opening && kernel.S.events.includes('takeoff') && !kernel.S.ground
    ? settleJump(opening, now) : kernel.S.events;
  const event = { occurrence, signals, lowMoves: remaining >= 8 && kernel.S.remaining < 8 };
  nextAdvance = now + frameMs;
  if (!flight) {
    draw(now);
    reveal(event);
    if (G.status() !== 'playing') {
      ui.restart.focus({ preventScroll: true });
    }
  } else deferredAudio = event;
}

function clearInputs() {
  heldKey = null;
  pointer = null;
  holdStarted = Infinity;
  jumpQueued = false;
}

kernel.on((event, action) => {
  const S = kernel.S, now = playTime();
  shown = null;
  if (event !== 'step') {
    audio.reset();
    audio.setBed(!ready && !paused && G.status() === 'playing');
    episode++;
    deferredAudio = null;
    lastState = { x: S.x, y: S.y, round: S.round, ground: S.ground };
    before = lastState;
    live = false;
    clearInputs();
    nextAdvance = Infinity;
    effect = null;
    flight = null;
    started = now;
    pausedFor = 0;
    tutorialStage = S.turn === 0 ? 0 : 2;
    if (S.turn === 0) guidance?.start();
    else guidance?.skip();
    document.body.classList.toggle('past-tutorial', S.turn >= 5 || S.round > 0);
    return;
  }
  ready = false;
  before = lastState;
  lastState = { x: S.x, y: S.y, round: S.round, ground: S.ground };
  effect = { at: now, id: action.id, events: [...S.events], lastState: before };
  if (S.turn === 1 && action.id === 'run') {
    tutorialStage = 1;
    guidance?.actionApplied('run');
  } else if (tutorialStage === 1 && action.id === 'jump' && S.events.includes('takeoff')) {
    tutorialStage = 2;
    guidance?.actionApplied('jump');
  } else if (S.turn >= 3 && tutorialStage < 2) {
    tutorialStage = 2;
    guidance?.skip();
  }
  document.body.classList.toggle('past-tutorial', S.turn >= 5 || S.round > 0);
});

for (const [id, symbol] of Object.entries(actions)) {
  const el = create('button', ui.objects, 'ga-button target stride-control ' + id);
  el.type = 'button';
  el.dataset.gaAction = el.dataset.gaWorldObject = id;
  const icon = create('span', el, 'symbol');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = symbol;
  const verb = create('span', el, 'verb');
  verb.id = 'verb-' + id;
  el.setAttribute('aria-labelledby', verb.id);
  const preview = create('span', el, 'move-preview');
  preview.id = 'preview-' + id;
  el.setAttribute('aria-describedby', preview.id);
  preview.dataset.gaPreview = '';
  for (const { key } of readouts) {
    const delta = create('span', preview, 'move-delta');
    delta.dataset.gaDelta = key;
  }
  el.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || ready || paused || G.status() !== 'playing') return;
    const now = playTime();
    if (id === 'run' && !fast && pointer === null) {
      pointer = event.pointerId;
      holdStarted = now + frameMs;
      el.setPointerCapture(pointer);
    }
    stepLive(id, now, true);
  });
  el.addEventListener('click', (event) => {
    // Keyboard activation and assistive technology send a click without a pointer press.
    if (!event.detail) stepLive(id, playTime(), true);
  });
  controls[id] = el;
}
for (const el of [ui.locale, ui.sound, ui.start, ui.pause, ui.resume, ui.reset, ui.restart, ui.back]) {
  look.hint({ element: el, role: 'control', state: el.hasAttribute('data-primary') ? 'primary' : 'ready' });
}

function releasePointer(event) {
  if (event.pointerId !== pointer) return;
  pointer = null;
  holdStarted = Infinity;
}
document.addEventListener('pointerup', releasePointer);
document.addEventListener('pointercancel', releasePointer);
controls.run.addEventListener('lostpointercapture', releasePointer);
window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  clearInputs();
  if (document.hidden) audio.pause();
  else if (!paused) void audio.resume();
});
window.addEventListener('pagehide', (event) => { if (!event.persisted) void audio.dispose(); });

function pause(next) {
  if (ready || (G.status() !== 'playing' && !flight) || paused === next) return;
  const now = playTime();
  paused = next;
  if (next) {
    pauseFocus.remember();
    pauseAt = now;
    clearInputs();
    audio.pause();
  } else {
    if (!document.hidden) void audio.resume();
    pausedFor += now - pauseAt;
    if (effect) effect.at += now - pauseAt;
    if (flight) {
      flight.start += now - pauseAt;
      flight.until += now - pauseAt;
    }
    nextAdvance = now + frameMs;
  }
  shown = null;
  draw(now);
  pauseFocus.show(paused, true);
}
function start() {
  if (!ready || ui.start.disabled) return;
  ready = false;
  started = playTime();
  shown = null;
  draw(started);
  const occurrence = episode + '/start';
  ui.stage.dataset.gaAudioOccurrence = occurrence;
  audio.emit({ role: 'ack', occurrence });
  audio.setBed(true);
  ui.stage.focus({ preventScroll: true });
}
function restart(toReady = false) {
  ready = toReady;
  paused = false;
  pauseFocus.show(false, false);
  $('#end details').open = false;
  G.reset(seed);
  draw(playTime());
  (ready ? ui.start : ui.stage).focus({ preventScroll: true });
}
ui.start.onclick = start;
ui.pause.onclick = () => pause(true);
ui.resume.onclick = () => pause(false);
ui.restart.onclick = () => restart();
ui.reset.onclick = ui.back.onclick = () => restart(true);
ui.sound.dataset.gaAudio = 'mute';
ui.sound.onclick = () => {
  sound = !sound;
  const occurrence = episode + '/sound-' + ++soundToggle;
  ui.sound.dataset.gaAudioOccurrence = occurrence;
  void audio.setEnabled(sound).then((enabled) => { if (enabled && sound) audio.emit({ role: 'ack', occurrence }); });
  shown = null;
};
ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guidance.setStrings(dictionary[lang]);
  shown = null;
  draw(playTime());
};
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (ready && ['Enter', ' '].includes(event.key) && !event.target.closest?.('button:not(#start)')) {
    event.preventDefault();
    if (!event.repeat) start();
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    if (!event.repeat) pause(!paused);
    return;
  }
  if (event.key.toLowerCase() === 'r' && (paused || root.dataset.gaState === 'ended')) {
    event.preventDefault();
    if (!event.repeat) restart(true);
    return;
  }
  const id = keys[event.code];
  if (!id || ready || paused || (G.status() !== 'playing' && !flight) ||
      event.code === 'Space' && event.target.closest?.('button:not([data-ga-action])')) return;
  event.preventDefault();
  if (event.repeat) return;
  if (id === 'run') heldKey = event.code;
  stepLive(id, playTime(), true);
});
document.addEventListener('keyup', (event) => {
  if (event.code === heldKey) heldKey = null;
});

function frame(now) {
  if (!ready && !paused && !document.hidden && !fast) {
    if (flight && (now >= flight.until || reducedMotion.matches)) {
      flight = null;
      shown = null;
      if (!reducedMotion.matches) effect.at = now;
      draw(now);
      if (deferredAudio) reveal(deferredAudio);
      deferredAudio = null;
      if (G.status() !== 'playing') {
        ui.restart.focus({ preventScroll: true });
      } else if (jumpQueued) stepLive('jump', now, false);
      jumpQueued = false;
    }
    if (!flight && G.status() === 'playing') {
      const holding = pointer !== null && now >= holdStarted;
      if (holding && now >= nextAdvance) stepLive('run', now, true);
      else if (live && now >= nextAdvance) {
        if (heldKey) stepLive('run', now, false);
        else if (!kernel.S.ground) stepLive('wait', now, false);
      }
    }
  }
  draw(now);
  requestAnimationFrame(frame);
}

try {
  dictionary = Object.fromEntries(await Promise.all(['en', 'zh-CN'].map(async (locale) => {
    const response = await fetch('./i18n/' + locale + '.json');
    if (!response.ok) throw new Error('Locale could not load: ' + locale);
    return [locale, await response.json()];
  })));
  G.reset(seed);
  size();
  guidance = createTutorial({ script: presentation.tutorial, strings: dictionary[lang], onReplay: restart });
  draw(playTime());
  ui.start.disabled = false;
  ui.start.focus({ preventScroll: true });
  window.__GA_READY__ = true;
  requestAnimationFrame(frame);
} catch (error) {
  ui.news.textContent = error.message;
  throw error;
}
