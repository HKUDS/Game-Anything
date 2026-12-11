import { createTutorial } from './tutorial.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import cues from './audio/cues.mjs';
import { look, feedback } from './art-look.js';
import presentation from './presentation.js';
import { createChart, flightView } from './scene.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries([
  'stage', 'chart', 'mast', 'stats', 'clock', 'fuel', 'altitude', 'moves', 'settings', 'objects', 'deck', 'coach',
  'news', 'helm', 'end', 'result-title', 'tally', 'restart', 'locale', 'sound',
].map((id) => [id, $('#' + id)]));
const rules = window.GAME_RULES;
const { consts: c, mech } = rules;
const kernel = window.GAKernel(rules);
const G = kernel.api;
const query = new URLSearchParams(location.search);
const seedParam = query.get('seed');
const seed = seedParam === null || !/^\d+$/.test(seedParam) ? 1 : Number(seedParam) >>> 0 || 1;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fast = query.has('fast');
const strings = {};
const chart = createChart(ui.chart, presentation.art, look, feedback, rules);
const audio = createPackAudio(cues);
let audioPaused = false;
let audioEpoch = 0;
// Meter scales: altitude above the field's surface and the shift's moves.
const ALT_MAX = c.R_MAX - c.R_CORE;
const ALT_FLOOR = c.R_HAZARD - c.R_CORE;
const MOVES_WARN = 40;
const WARN_SECONDS = c.WARP * c.TICK;
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let muted = true;
let dirty = true;
let guide;
let guideStep = 0;
// Tutorial events since the last render, in order: several moves can land between two frames.
let guideEvents = [];
let guideHidden = false;
let effect = null;
let previous = null;
let focusAction = null;
let hovered = null;
let currentView;
let previews = new Map();
let changedAt = 0;
let paintAt = -Infinity;
let needsFocus = false;
let geometry = null;
let placedFor = '';
let lastNotice = '';
// The skiff is the one actor: every move gets a visible pose (thrust, wake, delivery flash or failure).
const pose = { state: 'idle', action: null, revision: 0, until: 0, length: 1, dir: null, size: 0 };

window.__GA__ = G;
window.__GA_READY__ = false;
document.documentElement.dataset.terrain = presentation.art.terrain;
const paused = () => document.documentElement.dataset.gaState === 'paused';
const playing = () => G.status() === 'playing' && !paused();

const t = (key, values = {}) => (strings[lang]?.[key] ?? key).replaceAll(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
const show = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const set = (el, name, value) => { if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value)); };
const goal = () => t('goal', { total: kernel.S.legs.length });
const guideStrings = () => ({ ...strings[lang], goal: goal() });
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const dress = (method, role, element, variant, state) => look[method]({ role, element, variant, state });
for (const item of ui.mast.querySelectorAll('h1, .goal')) dress('surface', 'mast', item);
for (const item of document.querySelectorAll('.ga-menu')) dress('surface', 'panel', item);
for (const item of document.querySelectorAll('#settings button, .ga-menu button')) dress('surface', 'control', item);

function element(tag, className, parent, attrs = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  if (className.startsWith('ga-button')) dress('surface', 'control', el, attrs['data-ga-action']);
  else if (className) dress('surface', 'label', el, className);
  parent?.append(el);
  return el;
}

// Burn handles ring the skiff: speeding up sits ahead of it, slowing down behind it.
const actions = new Map();
const dial = [];
for (const dir of ['pro', 'retro']) {
  for (const [size, offset] of [[200, 0], [50, 52], [10, -52]]) {
    const id = `burn-${dir}-${size}`;
    const el = element('button', 'ga-button chip burn', ui.objects, {
      type: 'button', 'data-ga-action': id, 'data-ga-world-object': id, 'data-dir': dir, 'data-size': size,
    });
    element('i', 'chip-arrow', el, { 'aria-hidden': 'true' });
    const label = element('span', 'chip-label', el);
    const preview = element('span', 'chip-preview', el, { 'data-ga-preview': '' });
    actions.set(id, { el, label, preview, dir, size });
    dial.push({ id, angle: (dir === 'pro' ? 0 : 180) + (dir === 'pro' ? offset : -offset) });
  }
}
{
  const el = element('button', 'ga-button chip dock', ui.objects, { type: 'button', 'data-ga-action': 'dock', 'data-ga-world-object': 'dock' });
  element('i', 'dock-mark', el, { 'aria-hidden': 'true' });
  const label = element('span', 'chip-label', el);
  const preview = element('span', 'chip-preview', el, { 'data-ga-preview': '' });
  actions.set('dock', { el, label, preview });
}
for (const id of ['coast', 'warp']) {
  const el = element('button', 'ga-button helm-button', ui.helm, { type: 'button', 'data-ga-action': id, 'data-ga-world-object': id });
  element('i', 'helm-mark', el, { 'aria-hidden': 'true', 'data-kind': id });
  const label = element('span', 'chip-label', el);
  const preview = element('span', 'chip-preview', el, { 'data-ga-preview': '' });
  actions.set(id, { el, label, preview });
}
for (const [id, { el }] of actions) {
  el.addEventListener('click', () => apply(id));
  // The path preview follows a real pointer move or keyboard focus, so a handle that slides under a
  // resting pointer after a move does not flash a preview on its own.
  const hover = () => { if (!el.hidden && !el.disabled && hovered !== id) { hovered = id; paintAt = -Infinity; } };
  const clear = () => { if (hovered === id) { hovered = null; paintAt = -Infinity; } };
  el.addEventListener('pointermove', (event) => { if (event.movementX || event.movementY) hover(); });
  el.addEventListener('pointerleave', clear);
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) hover(); });
  el.addEventListener('blur', clear);
}

function apply(id) {
  if (!playing()) return;
  focusAction = document.activeElement?.matches(':focus-visible') ? id : null;
  const occurrence = `${audioEpoch}/${kernel.S.turn + 1}`;
  const legal = G.legalActions().some((action) => action.id === id);
  if (legal) audio.emit({ role: 'ack', occurrence });
  if (!G.step(id)) {
    audio.emit({ role: 'mistake', occurrence: occurrence + '/rejected/' + id });
    return;
  }
  hovered = null;
  render();
}

function scoreState(S) {
  const quiet = paused() || document.hidden;
  if (quiet !== audioPaused) {
    audioPaused = quiet;
    if (quiet) audio.pause();
    else void audio.resume();
  }
  const beat = presentation.score[S.leg];
  if (beat) audio.setVolume(.56 + .22 * beat.tension);
  audio.setBed(!quiet && document.documentElement.dataset.gaState !== 'ready' &&
    G.status() === 'playing' && !(beat?.rest && S.ev.some(({ kind }) => kind === 'dock')));
}

function cueFor(next, before, action) {
  if (next.out) return { kind: 'terminal-payoff', state: next.out, cueId: next.out === 'won' ? 'win' : 'loss' };
  const landed = next.ev.find(({ kind }) => kind === 'dock');
  if (landed) return { kind: 'contact', state: 'docked', cueId: 'docked', station: landed.at, objectRole: 'orbit-receiver' };
  if (next.ev.some(({ kind }) => kind === 'tow')) return { kind: 'rejected-action', state: 'towed', cueId: 'unsafe' };
  if (!before?.unsafe && mech.elements(next.tug).rp < c.R_HAZARD) return { kind: 'state-change', state: 'unsafe', cueId: 'unsafe' };
  if (action.startsWith('burn-')) return { kind: 'state-change', state: 'burn' };
  if (action === 'coast' || action === 'warp') return { kind: 'transfer', state: action };
}

const minutes = (seconds) => t('minutes', { n: Math.round(seconds / 60) });

// Every preview is measured by playing the move on a silent copy of the state, so the numbers on a
// handle are exactly what the move will do.
function measure(legal) {
  const out = new Map();
  const before = G.snapshot();
  G.withoutNotifications(() => {
    for (const id of legal) {
      G.restore(before);
      if (!G.step(id)) continue;
      const after = G.state();
      out.set(id, { fuel: Math.round(after.fuel - before.fuel), done: after.done - before.done,
        alt: after.alt - before.alt, seconds: after.t - before.t, out: after.out });
    }
    G.restore(before);
  });
  return out;
}

function delta(parent, key, value, text) {
  const el = element('span', 'delta', parent, { 'data-ga-delta': key, 'data-ga-value': String(value) });
  el.dataset.sign = value < 0 ? 'down' : 'up';
  el.textContent = text;
  return el;
}

// A handle claims every meter its move shifts by a visible amount (2% of the meter's scale).
function fillPreview(id, entry, S) {
  const { preview, dir } = entry;
  const result = previews.get(id);
  preview.replaceChildren();
  if (!result) return;
  const scales = { fuel: Math.max(1, S.fuel0), done: S.legs.length, alt: ALT_MAX };
  const shows = (key) => Math.abs(result[key]) >= Math.max(.5, .02 * scales[key]);
  const parts = [];
  if (!dir) {
    const time = element('span', 'time', null);
    time.textContent = '+' + minutes(result.seconds);
    if (id !== 'dock') parts.push(time);
  }
  if (shows('done')) parts.push(delta(null, 'done', result.done, t('deliver', { n: signed(result.done) })));
  if (dir || shows('fuel')) parts.push(delta(null, 'fuel', result.fuel, t('fuelDelta', { n: signed(result.fuel) })));
  if (!dir && shows('alt')) parts.push(delta(null, 'alt', result.alt, t('altDelta', { n: signed(result.alt) })));
  parts.forEach((part, i) => { if (i) preview.append(' '); preview.append(part); });
}

function updateActions(S, legal) {
  for (const [id, entry] of actions) {
    const { el, label, dir, size } = entry;
    const allowed = legal.has(id);
    const inHelm = id === 'coast' || id === 'warp';
    el.hidden = S.out !== null || (!allowed && (!inHelm || id === 'warp'));
    el.disabled = !allowed;
    if (dir) show(label, (dir === 'pro' ? '+' : '−') + size);
    else show(label, id === 'warp' ? t('warp') : t(id));
    if (allowed) fillPreview(id, entry, S);
    else entry.el.querySelector('[data-ga-preview]').replaceChildren();
    const result = previews.get(id);
    const aria = dir ? t('thrust', { direction: t(dir), speed: size, fuel: Math.abs(result?.fuel ?? 0) })
      : [label.textContent, entry.el.querySelector('[data-ga-preview]').textContent].filter(Boolean).join(' · ');
    set(el, 'aria-label', aria);
    const primary = allowed && (id === 'dock' ||
      (guideStep < 2 && !guideHidden && presentation.tutorial.steps[guideStep]?.action === id));
    el.toggleAttribute('data-primary', primary);
  }
}

function gauge(el, { label, value, sub, level, warning }) {
  dress('meter', 'plate', el, el.id, level === 'danger' ? 'warning' : 'normal');
  show(el.querySelector('[data-ga-meter-label]'), label);
  show(el.querySelector('output'), value);
  const extra = el.querySelector('.gauge-sub');
  if (extra) show(extra, sub ?? '');
  set(el, 'data-ga-level', level);
  set(el, 'data-ga-meter-label', label);
  const warn = el.querySelector('[data-ga-warning]');
  warn.hidden = level !== 'danger';
  show(warn, level === 'danger' ? warning : '');
}

function updateStats(S, legal) {
  const total = S.legs.length;
  const left = S.dl ? Math.max(0, S.dl - S.t) : Infinity;
  set(ui.clock, 'data-ga-max', total);
  set(ui.clock, 'data-ga-target', total);
  set(ui.clock, 'data-ga-due', S.due);
  gauge(ui.clock, { label: t('clock'), value: t('clockValue', { now: S.min, due: S.due }),
    sub: t('delivered', { done: S.done, total }), level: left <= WARN_SECONDS ? 'danger' : 'ok', warning: t('hurry') });
  const dry = !legal.has('dock') && S.fuel < mech.fuelFor(S, .01);
  set(ui.fuel, 'data-ga-max', Math.max(1, S.fuel0));
  gauge(ui.fuel, { label: t('fuel'), value: t('kg', { n: Math.round(S.fuel) }),
    level: dry ? 'danger' : 'ok', warning: t('low') });
  const level = ui.fuel.querySelector('.tank-level');
  set(level, 'width', (100 * Math.max(0, Math.min(1, S.fuel / Math.max(1, S.fuel0)))).toFixed(1));
  const dipping = mech.elements(S.tug).rp < c.R_HAZARD;
  set(ui.altitude, 'data-ga-max', ALT_MAX);
  set(ui.altitude, 'data-ga-threshold', ALT_FLOOR);
  ui.altitude.hidden = !dipping;
  gauge(ui.altitude, { label: t('altitude'), value: t('km', { n: S.alt }), level: dipping ? 'danger' : 'ok', warning: t('falling') });
  set(ui.moves, 'data-ga-max', S.cap);
  ui.moves.hidden = !(S.left <= MOVES_WARN);
  gauge(ui.moves, { label: t('moves'), value: String(S.left), level: S.left <= MOVES_WARN ? 'danger' : 'ok', warning: t('hurry') });
}

function notice(S, view) {
  const events = S.ev.map(({ kind }) => kind);
  if (events.includes('tow')) {
    const tow = S.ev.find(({ kind }) => kind === 'tow');
    return { text: t('towed', { station: strings[lang].stations[tow.at] }), tone: 'danger' };
  }
  const docked = S.ev.find(({ kind }) => kind === 'dock');
  const cue = t(view.cue.key, view.cue.values);
  if (docked) return { text: t('docked', { station: strings[lang].stations[docked.at] }), tone: 'success' };
  return { text: cue, tone: view.cue.key === 'unsafe' ? 'danger' : view.cue.key === 'dockable' ? 'success' : '' };
}

function render() {
  if (!dirty) return;
  dirty = false;
  paintAt = -Infinity;
  placedFor = '';
  const S = kernel.S;
  const status = G.status();
  const legal = new Set(G.legalActions().map(({ id }) => id));
  currentView = flightView(S, rules, legal);
  previews = status === 'playing' ? measure(legal) : new Map();
  const hasGuide = S.mode === 'campaign' && !guideHidden && S.turn < 3;
  const note = notice(S, currentView);
  dress('hint', 'label', ui.news, 'flight', note.tone);
  show(ui.news, note.text);
  lastNotice = note.text;
  ui.news.hidden = hasGuide && (legal.has(presentation.tutorial.steps[guideStep]?.action) ||
    (S.turn === 2 && guideStep === 2));
  set(ui.news, 'data-tone', note.tone);
  scoreState(S);
  ui.stage.dataset.status = status;
  document.documentElement.lang = lang;
  document.title = t('title');
  show(ui.mast.querySelector('h1'), t('title'));
  show(ui.mast.querySelector('[data-ga-goal]'), goal());
  show(ui.locale, t('language'));
  show(ui.sound, t(muted ? 'sound' : 'mute'));
  show(ui.restart, t('restart'));
  ui.sound.setAttribute('aria-pressed', String(!muted));
  ui.objects.setAttribute('aria-label', t('controls'));
  ui.helm.setAttribute('aria-label', t('controls'));
  ui.end.hidden = status === 'playing';
  updateStats(S, legal);
  updateActions(S, legal);
  if (status !== 'playing') {
    const cause = ui.end.querySelector('[data-ga-cause]');
    // A missed deadline names the delivery meter it was measured against.
    cause.dataset.gaCause = S.cause === 'late' ? 'done' : S.cause || '';
    show(ui['result-title'], t(status === 'won' ? 'win' : 'loss'));
    dress('surface', 'panel', ui.end, 'result', status);
    const delivered = t('delivered', { done: S.done, total: S.legs.length });
    show(cause, status === 'won' ? delivered : t(S.cause));
    show(ui.tally, status === 'won' ? t('fuelSaved', { fuel: Math.round(S.saved) }) : delivered);
    if (needsFocus) ui.restart.focus({ preventScroll: true });
    needsFocus = false;
  }
  for (const event of guideEvents) {
    if (event === 'reset') guide?.start();
    else guide?.actionApplied(event);
  }
  guideEvents = [];
  if ((S.mode !== 'campaign' || S.turn >= 3) && guideStep < 2 && !guideHidden) {
    guideHidden = true;
    guide?.skip();
  }
  document.body.classList.toggle('past-tutorial', S.turn > 2);
  if (focusAction && status === 'playing' && document.activeElement === document.body) {
    const next = [...actions.values()].map(({ el }) => el).find((el) => el.hasAttribute('data-primary') && !el.hidden)
      || [...actions.values()].map(({ el }) => el).find((el) => !el.hidden && !el.disabled);
    next?.focus({ preventScroll: true });
  }
  focusAction = null;
}

// Keep the orbital coordinates independent of the labels painted over the chart.
function openFrame() {
  const w = innerWidth, h = innerHeight;
  if (w >= 680 && h <= 500) {
    const column = Math.min(.30 * w, 280) + 24;
    return { left: column, top: 6, right: w - column, bottom: h - 6 };
  }
  const top = w < 680 ? 172 : 134;
  return { left: 6, top, right: w - 6, bottom: Math.max(top + 120, h - 110) };
}

const rectOf = (x, y, w, h) => ({ left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 });
const gap = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
const shift = (r, dx, dy) => ({ ...r, left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy });
const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const boxOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
let hint = null;

function chipRects() {
  return [...actions.values()].filter(({ el }) => !el.hidden && el.closest('#objects'))
    .map(({ el }) => { const r = boxOf(el); return { left: r.left - 4, top: r.top - 4, right: r.right + 4, bottom: r.bottom + 4 }; });
}

// Chart labels keep clear of the handles, the opening prompt and the result card.
function labelBlocks() {
  const panels = [hint, ui.end].filter((el) => el && !el.hidden && shown(el) && !el.hasAttribute('data-off')).map(boxOf);
  return [...chipRects(), ...panels];
}

function controlObstacles(frame, { w, h }) {
  return frame.left > 6 ? [
    { left: 0, top: 0, right: frame.left, bottom: h },
    { left: frame.right, top: 0, right: w, bottom: h },
  ] : [
    { left: 0, top: 0, right: w, bottom: frame.top },
    { left: 0, top: frame.bottom, right: w, bottom: h },
  ];
}

// Scores a layout: overlapping or crowded handles cost most, then hiding the skiff, the header or the
// deck, then covering the receiver, then distance from the natural ring.
function crowding(rects, { skiffBox, receiverBox, field, blocks, view }) {
  let cost = 0;
  rects.forEach((a, i) => {
    if (a.left < 4 || a.top < 4 || a.right > view.w - 4 || a.bottom > view.h - 4) cost += 1000;
    for (const b of rects.slice(i + 1)) if (gap(a, b) < 10) cost += 1000;
    // A handle must never hide the skiff it steers.
    if (gap(a, skiffBox) < 6) cost += 3000;
    for (const b of blocks) if (gap(a, b) < 8) cost += 300;
    if (gap(a, receiverBox) < 4) cost += 120;
    const dx = Math.max(a.left - field.x, field.x - a.right, 0);
    const dy = Math.max(a.top - field.y, field.y - a.bottom, 0);
    const depth = field.radius + 2 - Math.hypot(dx, dy);
    if (depth > 0) cost += 95 + 2 * depth;
  });
  return cost;
}

// The opening prompt sits beside the handle it names, on the first free side.
function hintSpot(target, rects, context) {
  if (!hint) return { cost: 0 };
  const w = hint.offsetWidth, h = hint.offsetHeight;
  const cx = (target.left + target.right) / 2, cy = (target.top + target.bottom) / 2;
  let best = null;
  for (const [x, y] of [
    [target.right + 10, cy - h / 2], [target.left - 10 - w, cy - h / 2],
    [cx - w / 2, target.bottom + 10], [cx - w / 2, target.top - 10 - h],
    [target.right + 10, target.bottom - h / 2], [target.left - 10 - w, target.bottom - h / 2],
    [target.right + 10, target.top - h / 2], [target.left - 10 - w, target.top - h / 2],
  ]) {
    const box = { left: x, top: y, right: x + w, bottom: y + h };
    const fit = { dx: Math.max(0, 6 - box.left) - Math.max(0, box.right - (context.view.w - 6)), dy: 0 };
    const moved = shift(box, fit.dx, fit.dy);
    const reach = Math.hypot(Math.max(moved.left - cx, cx - moved.right, 0), Math.max(moved.top - cy, cy - moved.bottom, 0));
    const cost = crowding([moved, ...rects], context) - crowding(rects, context) + (reach > 80 ? 500 : 0);
    if (!best || cost < best.cost) best = { box: moved, cost };
    if (!cost) break;
  }
  return best;
}

function placeChips() {
  if (!geometry) return false;
  const { skiff, receiver, center } = geometry;
  const view = { w: innerWidth, h: innerHeight };
  const blocks = controlObstacles(openFrame(), view);
  const prompt = hint?.firstElementChild;
  const promptFor = prompt && !prompt.hidden && prompt.textContent ? prompt.dataset.gaPrompt : null;
  const sizesNow = [...actions.values()].flatMap(({ el }) => el.hidden ? [] : [el.offsetWidth, el.offsetHeight]);
  const key = [skiff.x, skiff.y, skiff.heading * 100, receiver.x, receiver.y, center.radius, view.w, view.h, ...sizesNow,
    hint?.offsetWidth ?? 0, hint?.offsetHeight ?? 0,
    ...blocks.flatMap((b) => [b.left, b.top, b.right, b.bottom])].map(Math.round).join() + promptFor + (prompt?.textContent ?? '');
  if (key === placedFor) return false;
  placedFor = key;
  const visible = dial.filter(({ id }) => !actions.get(id).el.hidden);
  const sizes = new Map(visible.map(({ id }) => [id, [actions.get(id).el.offsetWidth, actions.get(id).el.offsetHeight]]));
  const context = { skiffBox: rectOf(skiff.x, skiff.y, skiff.width, skiff.width),
    receiverBox: rectOf(receiver.x, receiver.y, receiver.radius * 2, receiver.radius * 2), field: center, blocks, view };
  let best = null;
  if (visible.length) {
    const base = Math.max(...[...sizes.values()].map(([w, h]) => Math.hypot(w, h) / 2)) + 30;
    // Try the natural ring first, then wider or turned rings with space for each handle.
    const consider = (rects, bias) => {
      const cost = crowding(rects, context) + bias;
      if (!best || cost < best.cost) best = { rects, cost };
    };
    for (const extra of [0, 8, 16, 26, 38, 52, 70]) {
      for (const turn of [0, 14, -14, 28, -28, 45, -45, 70, -70, 90, -90, 135, -135, 180]) {
        const radius = base + extra;
        let rects = visible.map(({ id, angle }) => {
          const a = skiff.heading + (angle + turn) * Math.PI / 180;
          const [w, h] = sizes.get(id);
          return { id, ...rectOf(skiff.x + Math.cos(a) * radius, skiff.y + Math.sin(a) * radius, w, h) };
        });
        // A ring that runs off the screen slides back inside it as one piece.
        const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right));
        const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...rects.map((r) => r.bottom));
        const dx = Math.max(0, 6 - left) - Math.max(0, right - (view.w - 6));
        const dy = Math.max(0, 6 - top) - Math.max(0, bottom - (view.h - 6));
        rects = rects.map((r) => shift(r, dx, dy));
        consider(rects, extra * .2 + Math.abs(turn) * .08);
      }
    }
    // Near an edge the ring would slide over the skiff, so the handles may also open as a fan on the
    // side facing the middle of the screen, in dial order.
    const inward = Math.atan2(view.h / 2 - skiff.y, view.w / 2 - skiff.x);
    const order = [...visible].sort((a, b) => a.angle - b.angle);
    for (const extra of [0, 16, 38, 70]) {
      for (const spread of [150, 190, 230]) {
        for (const turn of [0, 25, -25, 50, -50]) {
          const radius = base + extra;
          const rects = order.map(({ id }, i) => {
            const a = inward + (turn + (order.length > 1 ? i / (order.length - 1) - .5 : 0) * spread) * Math.PI / 180;
            const [w, h] = sizes.get(id);
            return { id, ...rectOf(skiff.x + Math.cos(a) * radius, skiff.y + Math.sin(a) * radius, w, h) };
          });
          consider(rects, 30 + extra * .2 + Math.abs(turn) * .08);
        }
      }
    }
    // On a crowded small screen the handles may also stack as a block beside the skiff: one line per
    // thrust direction, the larger burn nearest the skiff.
    const lines = ['pro', 'retro'].map((dir) => visible.filter(({ id }) => actions.get(id).dir === dir)
      .sort((a, b) => actions.get(b.id).size - actions.get(a.id).size)).filter((line) => line.length);
    const [cw, ch] = [Math.max(...[...sizes.values()].map(([w]) => w)), Math.max(...[...sizes.values()].map(([, h]) => h))];
    for (const across of [true, false]) {
      for (const side of [1, -1]) {
        for (const reach of [28, 48, 72, 110, 150]) {
          for (const slide of [0, 40, -40, 80, -80, 120, -120]) {
            const rects = lines.flatMap((line, row) => line.map(({ id }, i) => {
              const [w, h] = sizes.get(id);
              // across: lines are columns to the left or right; otherwise rows above or below.
              const x = across ? skiff.x + side * (reach + cw / 2 + row * (cw + 12)) : skiff.x + slide + (i - (line.length - 1) / 2) * (cw + 12);
              const y = across ? skiff.y + slide + (i - (line.length - 1) / 2) * (ch + 12) : skiff.y + side * (reach + ch / 2 + row * (ch + 12));
              return { id, ...rectOf(x, y, w, h) };
            }));
            consider(rects, 60 + reach * .2 + Math.abs(slide) * .05);
          }
        }
      }
    }
  }
  for (const { id } of dial) {
    const { el, dir } = actions.get(id);
    const rect = best?.rects.find((r) => r.id === id);
    if (!rect) continue;
    el.style.left = Math.round(rect.left) + 'px';
    el.style.top = Math.round(rect.top) + 'px';
    // The arrow shows the thrust: along the skiff's motion to speed up, against it to slow down.
    el.querySelector('.chip-arrow').style.transform =
      `rotate(${(skiff.heading * 180 / Math.PI + (dir === 'retro' ? 180 : 0)).toFixed(1)}deg)`;
  }
  const prompted = best?.rects.find(({ id }) => id === promptFor);
  if (hint) {
    const box = prompted && hintSpot(prompted, best.rects, context)?.box;
    hint.toggleAttribute('data-off', !box);
    if (box) {
      hint.style.left = Math.round(box.left) + 'px';
      hint.style.top = Math.round(box.top) + 'px';
    }
  }
  const dock = actions.get('dock').el;
  if (!dock.hidden) {
    // Dock sits on the receiver's far side from the field's centre, clear of the burn handles.
    const w = dock.offsetWidth, h = dock.offsetHeight;
    const out = Math.atan2(receiver.y - center.y, receiver.x - center.x);
    const taken = best?.rects ?? [];
    let pick = null;
    for (const turn of [0, 35, -35, 70, -70, 110, -110, 180]) {
      for (const reach of [34, 58, 86, 120, 160]) {
        const a = out + turn * Math.PI / 180;
        // A spot past the screen edge slides back inside it, so Dock stays in reach on a narrow phone.
        const raw = rectOf(receiver.x + Math.cos(a) * (reach + w / 2), receiver.y + Math.sin(a) * (reach + h / 2), w, h);
        const rect = shift(raw, Math.max(0, 6 - raw.left) - Math.max(0, raw.right - (view.w - 6)),
          Math.max(0, 6 - raw.top) - Math.max(0, raw.bottom - (view.h - 6)));
        const cost = crowding([rect, ...taken], { ...context, receiverBox: rectOf(-99, -99, 0, 0) }) -
          crowding(taken, { ...context, receiverBox: rectOf(-99, -99, 0, 0) }) + reach / 10;
        if (!pick || cost < pick.cost) pick = { rect, cost };
      }
    }
    dock.style.left = Math.round(pick.rect.left) + 'px';
    dock.style.top = Math.round(pick.rect.top) + 'px';
  }
  return true;
}

kernel.on((event, action) => {
  dirty = true;
  changedAt = playTime();
  const next = kernel.S;
  if (event === 'reset' || event === 'restore') {
    audio.reset();
    audioEpoch++;
    audioPaused = false;
  }
  if (event === 'reset') {
    guideStep = 0;
    guideHidden = false;
    guideEvents = ['reset'];
  }
  if (event === 'step' && !guideHidden && presentation.tutorial.steps[guideStep]?.action === action.id) {
    guideStep++;
    guideEvents.push(action.id);
  }
  if (event === 'step') {
    const id = action.id;
    const burn = /^burn-(pro|retro)-(\d+)$/.exec(id);
    const towed = next.ev.some(({ kind }) => kind === 'tow');
    const state = next.out === 'lost' ? 'fail' : id === 'dock' || next.out === 'won' ? 'celebrate'
      : burn ? 'work' : towed ? 'react' : 'walk';
    const length = state === 'fail' ? 1e9 : state === 'celebrate' ? 900 : 620;
    Object.assign(pose, { state, action: id, revision: pose.revision + 1, length, until: changedAt + length,
      dir: burn?.[1] ?? null, size: Number(burn?.[2] ?? 0) });
  } else {
    Object.assign(pose, { state: next.out === 'lost' ? 'fail' : 'idle', action: null, until: next.out === 'lost' ? Infinity : 0 });
  }
  effect = null;
  if (event === 'step') {
    const occurrence = `${audioEpoch}/${next.turn}`;
    const cue = cueFor(next, previous, action.id);
    const role = ({ won: 'win', lost: 'loss', docked: 'contact', towed: 'mistake', unsafe: 'pressure' })[cue?.state];
    if (role) audio.emit({ role, occurrence });
    if (cue?.state === 'docked') audio.emit({ role: 'success', occurrence });
    effect = { action: action.id, from: previous, stamp: changedAt,
      cue: cue && { id: occurrence, objectRole: 'orbit-skiff', ...cue } };
  }
  previous = { tug: next.tug, t: next.t, leg: next.leg, tows: next.tows, status: G.status(),
    unsafe: mech.elements(next.tug).rp < c.R_HAZARD };
  if (event === 'step' && previous.status !== 'playing') needsFocus = true;
});

function lifeState(now) {
  if (pose.state === 'fail') return 'fail';
  return pose.state !== 'idle' && pose.until > now ? pose.state : 'idle';
}
window.__GA_LIFE__ = () => {
  if (!geometry) return { actors: [] };
  const { skiff } = geometry;
  return { actors: [{ id: 'skiff', role: 'player', state: lifeState(playTime()), action: pose.action,
    revision: pose.revision, x: skiff.x, y: skiff.y - skiff.height / 2, height: skiff.height }] };
};

function restart() {
  hovered = null;
  G.reset(seed);
  render();
}
ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  guide.setStrings(guideStrings());
  dirty = true;
  render();
};
ui.sound.onclick = async () => {
  muted = !(await audio.setEnabled(muted));
  dirty = true;
  render();
};
ui.restart.onclick = restart;
addEventListener('ga:run-state', () => { dirty = true; });
document.addEventListener('visibilitychange', () => { dirty = true; });
addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });
addEventListener('resize', () => { dirty = true; paintAt = -Infinity; });
// Handles are measured for layout, so lay them out again once the pack's typeface arrives.
document.fonts.addEventListener('loadingdone', () => { placedFor = ''; paintAt = -Infinity; });
reduced.addEventListener('change', () => { paintAt = -Infinity; });

function frame(time) {
  render();
  const motion = !reduced.matches && !fast && !paused();
  const acting = pose.state !== 'idle' && pose.until > time;
  // Idle motion steps on a fixed 32 ms grid of the page clock, so a frame shows the same picture
  // whatever frames came before it; an acting skiff paints every frame.
  const beat = Math.floor(time / 32) * 32;
  if ((motion && beat !== paintAt) || paintAt < changedAt || acting) {
    const S = kernel.S;
    const dialShown = dial.some(({ id }) => !actions.get(id).el.hidden);
    geometry = chart.draw({ S, view: currentView, t, locale: strings[lang], time: acting ? time : beat, motion, effect, pose,
      avoid: labelBlocks(),
      hovered: actions.get(hovered)?.el.disabled ? null : hovered, frame: openFrame(), skiffLabel: !dialShown }) ?? geometry;
    // When the handles move, paint once more so the chart's labels step out of their way.
    paintAt = placeChips() ? -Infinity : acting ? time : beat;
  }
  requestAnimationFrame(frame);
}

try {
  await Promise.all(['en', 'zh-CN'].map(async (code) => {
    const response = await fetch('./i18n/' + code + '.json');
    if (!response.ok) throw new Error('Could not load ' + code);
    strings[code] = await response.json();
  }));
  // The chart paints its labels in the pack typeface, so wait for it before the first frame.
  const family = getComputedStyle(document.documentElement).getPropertyValue('--ga-font').trim();
  const weight = getComputedStyle(document.documentElement).getPropertyValue('--ga-weight').trim();
  await Promise.race([Promise.all([document.fonts.load(`${weight} 16px ${family}`), document.fonts.ready]),
    new Promise((resolve) => setTimeout(resolve, 3000))]);
  G.reset(seed);
  render();
  guide = createTutorial({ mount: ui.stage, script: presentation.tutorial, strings: guideStrings(), onReplay: restart });
  // The prompt rides beside the handle it names; the confirmation joins the coaching line.
  const guideLayer = ui.stage.querySelector('.ga-tutorial');
  hint = element('div', '', ui.stage, { id: 'hint' });
  hint.append(guideLayer.querySelector('.ga-tutorial__prompt'));
  ui.coach.prepend(guideLayer.querySelector('.ga-tutorial__confirmed'));
  dress('hint', 'label', hint.firstElementChild, 'tutorial');
  dress('hint', 'label', ui.coach.firstElementChild, 'confirmation');
  requestAnimationFrame((time) => {
    frame(time);
    window.__GA_READY__ = true;
  });
} catch (error) {
  console.error(error);
  throw error;
}
