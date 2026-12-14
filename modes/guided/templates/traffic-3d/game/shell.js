import { createYard } from './scene.js';
import { makeAudio, overlay } from './art-look.js';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'yard', 'mast', 'stats', 'objects', 'locale', 'sound', 'pause', 'settings', 'dispatch', 'news',
  'shorter', 'longer', 'run', 'progress', 'shift', 'delay', 'blocked', 'changes', 'end', 'menu', 'resume', 'reset', 'restart']
  .map((id) => [id, $('#' + id)]));
const rules = window.GAME_RULES;
const timing = window.YardTiming;
const kernel = window.GAKernel(rules);
const pauseFocus = kernel.pauseFocus(ui.menu, ui.resume, () => ui.pause);
const api = kernel.api;
window.__GA__ = api;
window.__GA_READY__ = false;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const languages = ['en', 'zh-CN'];
const dictionary = Object.fromEntries(await Promise.all(languages.map(async (lang) => {
  const response = await fetch('./i18n/' + lang + '.json');
  if (!response.ok) throw new Error('Locale file failed to load: ' + lang);
  return [lang, await response.json()];
})));
let lang = languages.includes(query.get('lang')) ? query.get('lang') : 'en';
let paused = false;
let muted = true;
const audio = makeAudio(() => api.status() === 'playing', () => paused);
let dispatching;
let warned = false;
let tutorial;
let tutorialIndex = 0;
let animation = null;
let redraw = false;
let yard;

const t = (key, values = {}) => dictionary[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
function add(parent, tag, className) {
  const el = document.createElement(tag);
  el.className = className;
  parent.append(el);
  return el;
}

api.reset(seed);
try {
  yard = createYard(ui.yard, presentation.art, timing);
} catch (error) {
  ui.news.hidden = false;
  ui.news.textContent = t('unavailable');
  throw error;
}
window.__GA_PERF__ = yard.stats;
// A turn is one window: up to the edit budget, then Run. Each edit control spends one edit (the
// Edits meter shows the cost) and flags its own last use in the window.
document.documentElement.dataset.gaTurn = 'period';
const actionButtons = new Map();
function controls(button, id, world = true) {
  button.type = 'button';
  button.classList.add('ga-button');
  button.dataset.gaAction = id;
  if (world) button.dataset.gaWorldObject = id;
  if (id !== 'run') {
    button.setAttribute('aria-describedby', 'edit-cost');
    add(button, 'span', 'last-use').hidden = true;
    add(button, 'span', 'face');
  }
  button.addEventListener('click', () => act(id));
  actionButtons.set(id, button);
  return button;
}
const face = (button) => button.querySelector('.face');
// Presses left for one control this window: the edit budget, or fewer if its setting is near a bound.
function usesLeft(s, id) {
  const [kind, k] = id.split('-');
  const share = s.junctions[Number(k)]?.share;
  const { split, cycle } = timing;
  const room = kind === 'main' ? (split.max - share) / split.step : kind === 'cross' ? (share - split.min) / split.step
    : id === 'cycle-up' ? (cycle.max - s.cycle) / cycle.step : id === 'cycle-down' ? (s.cycle - cycle.min) / cycle.step : Infinity;
  return Math.min(s.changes, room);
}
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
// A preview names the change to one meter: an exact step, or the forecast spread for Run.
function preview(el, range) {
  el.hidden = !range;
  if (!range) return;
  const [low, high] = range;
  const value = el.querySelector('[data-ga-delta]');
  value.dataset.gaValue = low === high ? String(low) : low + '..' + high;
  text(value, low === high ? signed(low) : signed(low) + '…' + signed(high));
}
for (const button of [ui.shorter, ui.longer, ui.run]) controls(button, button.dataset.gaAction, false);

// Each gate carries a sign above its signal post and a pair of pads on the kerb in front of it.
const svgNS = 'http://www.w3.org/2000/svg';
const gates = timing.junctions.map((_, k) => {
  const tag = add(ui.objects, 'section', 'gate-tag');
  const heading = add(tag, 'div', 'gate-heading');
  const name = add(heading, 'h2', 'gate-name');
  const queue = add(heading, 'span', 'gate-queue');
  const closed = add(tag, 'p', 'gate-closed');
  // The green split is drawn as a two-band gauge with its shares printed on the bands.
  const bar = tag.appendChild(document.createElementNS(svgNS, 'svg'));
  bar.setAttribute('class', 'split');
  bar.setAttribute('role', 'img');
  const bands = ['main', 'cross'].map((kind) => {
    const band = bar.appendChild(document.createElementNS(svgNS, 'rect'));
    band.setAttribute('class', 'split-' + kind);
    band.setAttribute('height', '100%');
    const share = bar.appendChild(document.createElementNS(svgNS, 'text'));
    share.setAttribute('y', '50%');
    return { band, share };
  });
  const amount = k ? add(tag, 'p', 'gate-offset') : null;
  const pads = add(ui.objects, 'div', 'gate-pads');
  const rows = add(pads, 'div', 'split-buttons');
  const splits = ['main', 'cross'].map((kind) => {
    const button = controls(add(rows, 'button', 'phase-button ' + kind), kind + '-' + k);
    const label = add(face(button), 'span', 'route');
    const count = add(face(button), 'span', 'count');
    return { button, label, count };
  });
  let offsets;
  if (k) {
    const row = add(pads, 'div', 'offsets');
    const earlier = controls(add(row, 'button', 'offset-button'), 'early-' + k);
    const later = controls(add(row, 'button', 'offset-button'), 'late-' + k);
    offsets = { earlier, amount, later };
  }
  return { tag, pads, name, queue, closed, bar, bands, amount, splits, offsets };
});

for (let i = 0; i < timing.periods; i++) {
  const tick = ui.progress.appendChild(document.createElementNS(svgNS, 'rect'));
  tick.setAttribute('class', 'window-tick');
  for (const [key, value] of Object.entries({ x: i * 10 + 1 + '%', width: '8%', y: '20%', height: '60%', rx: 2 })) tick.setAttribute(key, value);
}
const declarations = [
  [ui.shift, timing.periods, timing.periods], [ui.delay, 80, timing.delayLimit], [ui.blocked, 2, 2], [ui.changes, timing.edits, 0],
];
for (const [el, max, threshold] of declarations) {
  el.dataset.gaMin = 0;
  el.dataset.gaMax = max;
  el.dataset.gaThreshold = threshold;
}
ui.shift.dataset.gaDue = timing.periods;
ui.shift.dataset.gaTarget = timing.periods;

function labelFor(k) { return dictionary[lang].junctions[k]; }
function setLocale() {
  document.documentElement.lang = lang;
  document.title = dictionary[lang].title;
  ui.yard.setAttribute('aria-label', t('canvas'));
  ui.objects.setAttribute('aria-label', t('controls'));
  ui.settings.setAttribute('aria-label', t('settings'));
  text($('#mast h1'), t('title'));
  text($('#subtitle'), t('subtitle'));
  text($('.goal'), t('goal', { limit: timing.delayLimit }));
  text(ui.locale, t('lang'));
  text(ui.pause, t('pause'));
  text($('#menu-title'), t('paused'));
  text(ui.resume, t('resume'));
  text(ui.restart, t('restart'));
  text(ui.reset, t('restart'));
  text($('#run-label'), t('run'));
  $('#cycle-label').setAttribute('aria-label', t('cycle'));
  ui.sound.setAttribute('aria-label', t('sound'));
  ui.shorter.setAttribute('aria-label', t('shorter'));
  ui.longer.setAttribute('aria-label', t('longer'));
  text(face(ui.shorter), t('step', { sign: '−', value: timing.cycle.step }));
  text(face(ui.longer), t('step', { sign: '+', value: timing.cycle.step }));
  const [pre, post] = dictionary[lang].perEdit.split('{delta}');
  text($('#edit-cost .pre'), pre);
  text($('#edit-cost .post'), post);
  text(ui.blocked.querySelector('.jam'), t('jam'));
  text(ui.delay.querySelector('.jam'), t('slow'));
  for (const g of gates) {
    if (!g.offsets) continue;
    text(face(g.offsets.earlier), t('step', { sign: '−', value: timing.offsetStep }));
    text(face(g.offsets.later), t('step', { sign: '+', value: timing.offsetStep }));
  }
}

const clampTo = (value, low, high) => Math.max(low, Math.min(high, value));
function place(el, x, y) {
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}
// Signs hang above the signal posts and the pads sit on the kerb in front of each gate. On a phone
// the line runs down the screen, so the pads stand on the far verge beside their gate.
const headerFloor = new Map();
function position() {
  const margin = 8;
  const short = innerWidth >= 680 && innerHeight < 520;
  document.body.classList.toggle('short-screen', short);
  const header = ui.stats.getBoundingClientRect();
  // The camera keeps the framing it had with the briefing shown, so folding it away never moves the yard.
  const size = innerWidth + 'x' + innerHeight + lang;
  headerFloor.set(size, Math.max(headerFloor.get(size) ?? 0, header.bottom));
  const inset = innerWidth < 680
    ? { top: headerFloor.get(size), bottom: ui.dispatch.offsetHeight + margin }
    : short ? { top: ui.settings.getBoundingClientRect().bottom, left: ui.mast.getBoundingClientRect().right } : {};
  const layout = yard.resize(innerWidth, innerHeight, devicePixelRatio, inset);
  const phone = layout.phone;
  const dimensions = gates.map(({ tag, pads }) => ({
    pw: pads.offsetWidth, ph: pads.offsetHeight, w: tag.offsetWidth, h: tag.offsetHeight,
  }));
  const dw = ui.dispatch.offsetWidth, dh = ui.dispatch.offsetHeight;
  gates.forEach(({ tag, pads }, k) => {
    const { x, post, marshal } = yard.gate(k);
    const spot = phone ? yard.project(x + .4, 0, -5.4) : yard.project(x + .7, 0, short ? 5.6 : 6.9);
    const { pw, ph, w, h } = dimensions[k];
    const padLeft = clampTo(spot.x - pw / 2, margin, innerWidth - pw - margin);
    const padTop = clampTo(spot.y - ph / 2, 0, innerHeight - ph - margin);
    place(pads, padLeft, padTop);
    // The sign stays over its post, sliding left only as far as it must to clear its own pads.
    const top = Math.min(post.y, marshal.y - 6) - h;
    let left = clampTo(post.x - w / 2, margin, innerWidth - w - margin);
    if (!pads.hidden && top < padTop + ph && top + h > padTop && left + w > padLeft - margin) {
      left = Math.max(margin, Math.min(left, padLeft - margin - w));
    }
    place(tag, left + w / 2, top);
    tag.style.setProperty('--arrow', clampTo(post.x - left, 14, w - 14) + 'px');
  });
  const { base } = yard.dispatch();
  if (phone) place(ui.dispatch, (innerWidth - dw) / 2, innerHeight - dh - margin);
  else if (short) place(ui.dispatch, header.left, header.bottom + margin);
  else place(ui.dispatch, clampTo(base.x - dw / 2, margin, innerWidth - dw - margin), clampTo(base.y + 6, 0, innerHeight - dh - margin));
}
function formatQueue(j) {
  const ratio = Math.round(100 * Math.max(...j.peaks.map((n, i) => n / j.storage[i])));
  return ratio ? t('queue', { percent: ratio }) : t('queueEmpty');
}
function renderGate(g, k, j) {
  g.tag.dataset.open = String(j.open);
  text(g.name, labelFor(k));
  g.queue.hidden = g.pads.hidden = !j.open;
  g.bar.toggleAttribute('hidden', !j.open);
  g.closed.hidden = j.open;
  text(g.closed, t('closed', { round: timing.junctions[k].opens + 1 }));
  text(g.queue, formatQueue(j));
  g.tag.dataset.level = Math.max(...j.peaks.map((n, i) => n / j.storage[i])) > .8 ? 'danger' : 'ok';
  g.bar.setAttribute('aria-label', t('split'));
  [[0, j.share], [j.share, 100 - j.share]].forEach(([from, width], i) => {
    const { band, share } = g.bands[i];
    band.setAttribute('x', from + '%');
    band.setAttribute('width', width + '%');
    share.setAttribute('x', from + width / 2 + '%');
    share.textContent = width + '%';
  });
  g.splits.forEach(({ button, label, count }, phase) => {
    const route = t(phase ? 'cross' : 'main');
    const start = phase * 2;
    const flow = Math.max(...[0, 1].map((i) => Math.max(j.flows[start + i], j.forecast[start + i])));
    text(label, route + ' +');
    text(count, t('flow', { value: flow }));
    button.setAttribute('aria-label', t('shareLabel', { junction: labelFor(k), route, step: timing.split.step }));
    count.title = t('demand');
  });
  if (g.offsets) {
    const { earlier, later } = g.offsets;
    g.amount.hidden = !j.open;
    text(g.amount, t('offset', j));
    earlier.setAttribute('aria-label', t('earlierLabel', { junction: labelFor(k), step: timing.offsetStep }));
    later.setAttribute('aria-label', t('laterLabel', { junction: labelFor(k), step: timing.offsetStep }));
  }
}
// The result card charts each window's average wait against the limit; blocked windows are marked.
function drawTrend(s) {
  const chart = $('.trend');
  const top = timing.delayLimit * 2;
  const slot = 100 / timing.periods;
  const shape = (name, attrs) => {
    const el = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  };
  chart.setAttribute('aria-label', t('trend', { limit: timing.delayLimit }));
  chart.replaceChildren(...s.history.map(({ delay, spills }, i) => {
    const height = Math.max(4, Math.min(1, delay / top) * 100);
    return shape('rect', { class: spills ? 'over' : delay > timing.delayLimit ? 'slow' : 'kept',
      x: i * slot + slot * .15 + '%', width: slot * .7 + '%', y: 100 - height + '%', height: height + '%' });
  }), ...Array.from({ length: timing.periods - s.history.length }, (_, i) =>
    shape('rect', { class: 'unused', x: (s.history.length + i) * slot + slot * .15 + '%', width: slot * .7 + '%', y: '96%', height: '4%' })),
  shape('line', { class: 'limit', x1: '0', x2: '100%', y1: '50%', y2: '50%' }));
}
function statusLine(s) {
  const spilling = s.spill.length && s.warned;
  const opening = timing.junctions.findIndex((_, i) => s.junctions[i].open && s.period === timing.junctions[i].opens && i > 0);
  if (spilling) return t('spill', { junction: labelFor(Math.floor(s.spill[0] / 4)) });
  if (s.lastAction !== 'run') return '';
  if (opening >= 0) return t('open', { junction: labelFor(opening) });
  if (s.events.includes('green-wave')) {
    const best = s.lastReport.reduce((winner, row) => row.wave > winner.wave ? row : winner);
    return t('wave', { junction: labelFor(best.k) });
  }
  return s.period > 1 ? t('settled') : '';
}
function render() {
  const s = kernel.S;
  const view = rules.env.observe(s);
  const playing = api.status() === 'playing';
  const legal = new Set(api.legalActions().map(({ id }) => id));
  for (const [id, btn] of actionButtons) {
    btn.disabled = !legal.has(id) || paused;
    const last = btn.querySelector('.last-use');
    if (!last) continue;
    last.hidden = btn.disabled || usesLeft(s, id) !== 1;
    text(last, t('lastUse'));
  }
  // Each edit spends one; Run's forecast sits beside every meter it moves.
  const spread = playing ? timing.runSpread(s) : null;
  const refill = timing.edits - s.changes;
  preview($('#edit-cost'), playing && s.changes > 0 ? [-1, -1] : null);
  preview($('#next-period'), playing ? [1, 1] : null);
  preview($('#next-delay'), spread?.avgDelay);
  preview($('#next-blocked'), spread && spread.strikes.some(Boolean) ? spread.strikes : null);
  preview($('#next-changes'), playing && refill ? [refill, refill] : null);
  ui.longer.hidden = s.period < timing.cycle.increaseFrom;
  ui.stage.dataset.status = s.status;
  // One bad window can add 15+ s to the average, so the warning starts well below the limit.
  const slow = s.avgDelay >= timing.delayLimit * .6;
  ui.delay.dataset.gaLevel = slow ? 'danger' : 'ok';
  ui.delay.querySelector('.jam').hidden = !slow;
  text($('#window'), t('shift', { round: Math.min(s.period + 1, timing.periods), periods: timing.periods }));
  const phase = ['opening', 'junctions', 'rush'].indexOf(api.phase());
  ui.shift.title = dictionary[lang].phases[phase];
  text(ui.delay.querySelector('span'), t('delay'));
  text(ui.delay.querySelector('b'), t('delayValue', { value: s.avgDelay.toFixed(1), limit: timing.delayLimit }));
  // Once the first move is made the meters carry the goal, so the briefing folds away.
  $('#subtitle').hidden = $('.goal').hidden = s.turn > 0;
  text(ui.changes.querySelector('span'), t('edits'));
  text(ui.changes.querySelector('b'), s.changes + '/' + timing.edits);
  text(ui.blocked.querySelector('span'), t('blocked'));
  text(ui.blocked.querySelector('b'), s.strikes + '/2');
  ui.blocked.dataset.gaLevel = s.strikes ? 'danger' : 'ok';
  ui.blocked.querySelector('.jam').hidden = !s.strikes;
  text($('#cycle'), t('seconds', { value: s.cycle }));
  ui.sound.setAttribute('aria-pressed', String(!muted));
  [...ui.progress.children].forEach((el, i) => { el.dataset.stage = i < s.period ? 'done' : i === s.period ? 'now' : ''; });
  gates.forEach((g, k) => renderGate(g, k, view.junctions[k]));
  const notice = statusLine(s);
  text(ui.news, notice);
  ui.news.dataset.tone = s.warned ? 'danger' : 'success';
  ui.news.hidden = !notice || paused || !playing;
  ui.objects.hidden = ui.dispatch.hidden = !playing;
  ui.objects.inert = ui.dispatch.inert = ui.settings.inert = paused;
  ui.menu.hidden = !paused;
  ui.end.hidden = playing;
  ui.end.dataset.outcome = s.status;
  if (!playing) {
    const won = s.status === 'won';
    const delayLoss = s.reason === 'los';
    const cause = ui.end.querySelector('[data-ga-cause]');
    text($('#end-title'), t(won ? 'win' : delayLoss ? 'delayLoss' : 'loss'));
    cause.dataset.gaCause = won || delayLoss ? 'avgDelay' : 'strikes';
    text(cause, t(won ? 'whyWin' : delayLoss ? 'whyDelay' : 'whySpill', {
      delay: s.avgDelay.toFixed(1), limit: timing.delayLimit, junction: labelFor(Math.floor((s.spill[0] ?? 0) / 4)),
    }));
    text($('.recap'), t('roundsDone', { period: s.period, periods: timing.periods }));
    drawTrend(s);
  }
  ui.stage.dataset.paused = String(paused);
  document.body.classList.toggle('show-modal', paused || !playing);
  document.body.classList.toggle('past-tutorial', s.period > 1);
  if (playing) position();
  yard.sync(s, view, animation);
}

function tutorialStrings() {
  return { ...dictionary[lang], goal: t('goal', { limit: timing.delayLimit }),
    confirm: t('confirm', { route: t('main'), share: kernel.S.junctions[0].share }),
    nextConfirm: t('nextConfirm', { cycle: kernel.S.cycle }) };
}
function act(id) {
  if (paused) return;
  dispatching = audio.occurrence();
  try { api.step(id); } finally { dispatching = undefined; }
}
function restart() {
  paused = false;
  api.reset(seed);
  actionButtons.get('main-0').focus({ preventScroll: true });
}
function pause(on) {
  if (api.status() !== 'playing') return;
  if (on) pauseFocus.remember();
  paused = on;
  audio.sync();
  render();
  pauseFocus.show(on, !on);
}
ui.pause.addEventListener('click', () => pause(true));
ui.resume.addEventListener('click', () => pause(false));
for (const button of [ui.restart, ui.reset]) button.addEventListener('click', restart);
ui.locale.addEventListener('click', () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  setLocale();
  render();
  tutorial.setStrings(tutorialStrings());
});
ui.sound.addEventListener('click', () => {
  muted = !muted;
  void audio.enable(!muted);
  render();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.repeat) pause(!paused);
  if (event.code === 'Space' && !event.repeat && !event.target.closest('button') && !paused && api.status() === 'playing') {
    event.preventDefault();
    act('run');
  }
});
window.addEventListener('resize', () => {
  position();
  redraw = true;
});
reducedMotion.addEventListener('change', () => { redraw = true; });

kernel.on((event, action) => {
  const s = kernel.S;
  if (event === 'step') {
    animation = { id: action.id, time: playTime() };
  } else {
    animation = null;
    paused = false;
    pauseFocus.show(false);
    warned = Boolean(s.warned);
    audio.reset();
  }
  render();
  if (event === 'reset') {
    yard.rebase(playTime());
    tutorialIndex = 0;
    tutorial.setStrings(tutorialStrings());
    tutorial.start();
  } else if (event === 'restore') {
    tutorial.skip();
  } else if (event === 'step') {
    const expected = presentation.tutorial.steps[tutorialIndex];
    if (action.id === expected?.action) {
      tutorial.setStrings(tutorialStrings());
      if (tutorial.actionApplied(action.id)) tutorialIndex++;
    } else if (s.period > 0 && tutorialIndex === 0) tutorial.skip();
    if (dispatching) {
      audio.emit('ack', dispatching);
      const terminal = { won: 'win', lost: 'loss' }[s.status];
      if (terminal) audio.emit(terminal, dispatching);
      else if (action.id === 'run') audio.emit(s.warned ? (warned ? 'mistake' : 'pressure') : 'success', dispatching);
      else audio.emit('contact', dispatching);
    }
    warned = Boolean(s.warned);
  }
  redraw = true;
});
setLocale();
render();
tutorial = createTutorial({
  script: presentation.tutorial,
  strings: tutorialStrings(),
  onReplay: restart,
  targetFor(id) {
    const button = actionButtons.get(id);
    if (!button || button.disabled || !button.getClientRects().length) return null;
    return button.getBoundingClientRect();
  },
});
function frame(now) {
  const moving = !paused && !document.hidden && !fast && !reducedMotion.matches;
  if (redraw || moving) {
    yard.frame(now, moving);
    redraw = false;
  }
  requestAnimationFrame(frame);
}
yard.frame(playTime(), !fast && !reducedMotion.matches);
overlay();
window.__GA_READY__ = true;
requestAnimationFrame(frame);
