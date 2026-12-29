import { sfx } from './audio.js';

let t = await window.GAI18n;
const GW = window.GreenWave;
const { query, seed, kernel: K } = window.GARange;
const fast = query.get('fast') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s) => document.querySelector(s);
const canvas = $('#city');
const spots = $('#spots');
const STREETS = ['oak', 'elm', 'pine'];

// ---------- hotspots on the world ----------
const ICONS = {
  'cycle-up': '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#fff6e2" stroke="#3a3138" stroke-width="3"/><path d="M16 9v7l5 3" stroke="#3a3138" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M25 4l4 6-7 1z" fill="#2f8f8a"/></svg>',
  'cycle-down': '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#fff6e2" stroke="#3a3138" stroke-width="3"/><path d="M16 9v7l-5 3" stroke="#3a3138" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M7 4L3 10l7 1z" fill="#d2573e"/></svg>',
  main: '<svg viewBox="0 0 32 32"><rect x="3" y="11" width="26" height="10" rx="3" fill="#3fe07a" stroke="#1f5b3a" stroke-width="2"/><path d="M9 16h14M18 11l5 5-5 5" stroke="#1f5b3a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 32 32"><rect x="11" y="3" width="10" height="26" rx="3" fill="#3fe07a" stroke="#1f5b3a" stroke-width="2"/><path d="M16 23V9M11 14l5-5 5 5" stroke="#1f5b3a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  early: '<svg viewBox="0 0 32 32"><path d="M4 16c4-8 8-8 12 0s8 8 12 0" stroke="#2f8f8a" stroke-width="3" fill="none"/><path d="M14 8L8 16l6 8" stroke="#3a3138" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
  late: '<svg viewBox="0 0 32 32"><path d="M4 16c4-8 8-8 12 0s8 8 12 0" stroke="#2f8f8a" stroke-width="3" fill="none"/><path d="M18 8l6 8-6 8" stroke="#3a3138" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
};
const spotIds = ['cycle-down', 'cycle-up'];
for (let k = 0; k < 3; k++) {
  spotIds.push(`main-${k}`, `cross-${k}`);
  if (k) spotIds.push(`early-${k}`, `late-${k}`);
}
const buttons = new Map();
for (const id of spotIds) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `spot ${id.split('-')[0]}`;
  b.dataset.gaAction = id;
  b.dataset.gaWorldObject = id.startsWith('cycle') ? 'clock-tower' : `junction-${id.split('-')[1]}`;
  b.setAttribute('aria-describedby', 'cost');
  // .tag previews the change; .left discloses the last use of this kind of change in this round.
  b.innerHTML = `<span class="ico" aria-hidden="true">${ICONS[id] || ICONS[id.split('-')[0]]}</span><span class="tag" data-ga-preview></span><span class="under"><span class="word"></span><span class="left" hidden></span></span>`;
  spots.append(b);
  buttons.set(id, b);
  b.addEventListener('click', () => act(id));
}
const labels = [0, 1, 2].map((k) => {
  const el = document.createElement('div');
  el.className = 'jlabel';
  el.innerHTML = '<b></b><span></span>';
  spots.append(el);
  return el;
});
const towerLabel = document.createElement('div');
towerLabel.className = 'tlabel';
spots.append(towerLabel);

// ---------- first minute: one pointed step at a time, each confirmed after the player acts ----------
// step: 'main' → 'cycle' → 'run' → null. `done` is the confirmation of the player's last tutorial action.
const tip = $('#tip');
let tut = { step: 'main', done: null };
function tutorial(event, action) {
  const s = K.S;
  if (event !== 'step') { tut = { step: s.period === 0 && !s.turn ? 'main' : null, done: null }; return; }
  const id = action?.id;
  if (!tut.step || !id) return;
  if (id === 'run') tut = { step: null, done: null };
  else if (id === 'main-0' && tut.step === 'main') tut = { step: 'cycle', done: 'main-0' };
  else if (id === 'cycle-down' && tut.step === 'cycle') tut = { step: 'run', done: 'cycle-down' };
}

// ---------- helpers ----------
const legal = () => new Set(K.api.legalActions().map((a) => a.id));
const clock = (period) => { const m = 7 * 60 + period * 10; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const street = (k) => t(`street.${STREETS[k]}`);
const approachName = (k, i) => (i < 2 ? `${t('street.main')} · ${street(k)}` : street(k));

function forecastX(s) {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const J = s.junctions[k];
    if (!J.open) continue;
    const plan = GW.forecast(s, k, s.period);
    const g = GW.greens(s, k);
    for (let i = 0; i < 4; i++) {
      const v = Math.max(plan[i], J.flows[i]);
      out.push({ k, i, x: v / (GW.SAT * GW.LANES[i] * g[i] / s.cycle) });
    }
  }
  return out;
}

function coach(s) {
  if (s.changes === 0) return t('coach.noChanges');
  if (s.warned && s.spill.length) { const a = s.spill[0]; return t('coach.spill', { street: approachName(Math.floor(a / 4), a % 4) }); }
  if (s.events.some((e) => e.startsWith('open-'))) {
    const k = GW.JUNCTIONS.findIndex((j) => s.events.includes(`open-${j.id}`));
    return t('coach.open', { street: street(k) });
  }
  if (s.period === 0 && s.turn === 0) return t('coach.start');
  const xs = forecastX(s).sort((a, b) => b.x - a.x);
  const { C0 } = GW.webster(s);
  if (s.cycle < C0 - 14) return t('coach.short');
  if (xs[0] && xs[0].x > 0.97) return t('coach.over', { street: approachName(xs[0].k, xs[0].i) });
  if (s.cycle > C0 + 30) return t('coach.long');
  for (let k = 1; k < 3; k++) {
    const J = s.junctions[k];
    if (!J.open || !s.junctions[k - 1].open) continue;
    const ideal = GW.idealOffset(k, s.cycle);
    const d = ((J.offset - ideal) % s.cycle + s.cycle) % s.cycle;
    if (Math.min(d, s.cycle - d) > 9) return t('coach.wave', { street: street(k) });
  }
  return t('coach.fine');
}

// ---------- HUD ----------
const pips = $('#pips');
for (let i = 0; i < GW.PERIODS; i++) pips.append(document.createElement('i'));
const wrenches = $('#wrenches');
for (let i = 0; i < GW.CHANGES; i++) wrenches.insertBefore(document.createElement('i'), $('#cost'));
const wrenchIcons = [...wrenches.querySelectorAll('i')];
const R = window.GAME_RULES;
// Would this change use up its kind for the rest of the round (no wrench left, or its last legal step)?
function lastUse(s, action) {
  if (s.changes <= 1) return true;
  const next = structuredClone(s);
  R.apply(next, action, null);
  return !R.actions(next).some((a) => a.type === action.type);
}

function renderCoach(s, ok) {
  const line = $('#coach');
  delete line.dataset.gaConfirmed;
  delete line.dataset.gaPrompt;
  const step = tut.step === 'cycle' && !ok.has('cycle-down') ? 'run' : tut.step;
  let text = s.status === 'playing' ? coach(s) : '';
  if (s.status === 'playing' && tut.done === 'main-0') {
    const J = s.junctions[0];
    text = t('confirm.main', { main: J.share, cross: 100 - J.share });
    line.dataset.gaConfirmed = 'main-0';
  }
  if (s.status === 'playing' && step === 'run') {
    text = tut.done === 'cycle-down' ? t('confirm.cycle', { n: s.cycle }) : t('coach.fine');
    line.dataset.gaPrompt = 'run';
  }
  line.textContent = text;
  const target = s.status === 'playing' && (step === 'main' ? 'main-0' : step === 'cycle' ? 'cycle-down' : null);
  tip.hidden = !target;
  if (target) {
    tip.textContent = t(step === 'main' ? 'tip.main' : 'tip.cycle');
    tip.dataset.gaPrompt = target;
    tip.dataset.gaLabelFor = target;
  } else {
    delete tip.dataset.gaPrompt;
    delete tip.dataset.gaLabelFor;
  }
}

function renderHud() {
  const s = K.S;
  const ok = legal();
  $('#time').textContent = clock(s.period);
  $('#phaseName').textContent = t(`phase.${K.api.phase()}`);
  $('#subtitle').hidden = s.period > 0;
  [...pips.children].forEach((p, i) => { p.dataset.on = i < s.period ? 'done' : i === s.period ? 'now' : ''; });
  wrenchIcons.forEach((w, i) => { w.dataset.on = i < s.changes ? '1' : ''; });
  wrenches.setAttribute('aria-label', t('hud.changesLeft', { n: s.changes, max: GW.CHANGES }));
  const delayMeter = $('#delayMeter');
  // LOS D ends at 55 s: amber from 40 s, red from 50 s.
  delayMeter.dataset.alert = s.avgDelay >= 50 ? 'danger' : s.avgDelay >= 40 ? 'caution' : 'ok';
  delayMeter.querySelector('.warn').textContent = delayMeter.dataset.alert === 'ok' ? '' : '⚠';
  const strikes = $('#strikes');
  strikes.dataset.gaLevel = s.strikes > 0 ? 'danger' : 'ok';
  $('#strikeCount').textContent = `${s.strikes}/2`;
  strikes.querySelector('.warn').textContent = s.strikes > 0 ? '⚠' : '';
  const grade = s.vehicles ? GW.los(s.avgDelay) : '–';
  const los = $('#los');
  los.textContent = grade;
  los.dataset.grade = grade;
  $('#delay').textContent = t('hud.seconds', { n: Math.round(s.avgDelay) });
  renderCoach(s, ok);
  $('#runLabel').textContent = s.status === 'playing' ? t('run', { time: clock(s.period + 1) }) : t('run.short');
  $('#mute').textContent = t(sfx.muted ? 'sound.off' : 'sound.on');
  const other = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[t.lang];
  const langLink = $('#lang');
  langLink.textContent = { en: 'EN', 'zh-CN': '中文', vi: 'VI' }[other];
  langLink.href = `?${new URLSearchParams({ ...Object.fromEntries(query), lang: other })}`;
  const legalById = new Map(K.api.legalActions().map((a) => [a.id, a]));
  for (const [id, b] of buttons) {
    const k = Number(id.split('-')[1]);
    const exists = id === 'cycle-up' ? s.period >= GW.CYCLE_FROM : id === 'cycle-down' || s.junctions[k]?.open;
    b.hidden = !exists || s.status !== 'playing';
    b.disabled = !ok.has(id);
    const tag = b.querySelector('.tag');
    if (id === 'cycle-up') tag.textContent = '+10';
    else if (id === 'cycle-down') tag.textContent = '−10';
    else if (id.startsWith('main') || id.startsWith('cross')) tag.textContent = '+5%';
    else tag.textContent = id.startsWith('early') ? '−5' : '+5';
    b.querySelector('.word').textContent = id === 'cycle-up' ? t('spot.wUp') : id === 'cycle-down' ? t('spot.wDown')
      : id.startsWith('main') ? t('street.main') : id.startsWith('cross') ? street(k)
        : t(id.startsWith('early') ? 'spot.wEarly' : 'spot.wLate');
    const left = b.querySelector('.left');
    left.hidden = b.hidden || !legalById.has(id) || !lastUse(s, legalById.get(id));
    left.textContent = left.hidden ? '' : t('spot.left');
    b.setAttribute('aria-label', id === 'cycle-up' ? t('spot.cycleUp') : id === 'cycle-down' ? t('spot.cycleDown')
      : id.startsWith('main') ? t('spot.main', { street: street(k) }) : id.startsWith('cross') ? t('spot.cross', { street: street(k) })
        : t(id.startsWith('early') ? 'spot.early' : 'spot.late', { street: street(k) }));
  }
  $('#run').disabled = !ok.has('run');
  $('#run').hidden = s.status !== 'playing';
  $('#top').hidden = s.status !== 'playing';
  $('#dock').hidden = s.status !== 'playing';
  // Street and tower labels belong to the live board; the end card stands alone.
  towerLabel.hidden = s.status !== 'playing';
  labels.forEach((el, k) => {
    const J = s.junctions[k];
    el.hidden = !J.open || s.status !== 'playing';
    el.querySelector('b').textContent = street(k);
    el.querySelector('span').textContent = t('split', { main: J.share, cross: 100 - J.share });
  });
  towerLabel.textContent = t('tower.cycle', { n: s.cycle });
  renderResult(s);
}

function renderResult(s) {
  const box = $('#result');
  if (s.status === 'playing') { box.hidden = true; return; }
  box.hidden = false;
  box.dataset.outcome = s.status;
  const won = s.status === 'won';
  const slow = s.reason === 'los';
  $('#resKicker').textContent = won || slow ? t('result.kicker') : t('result.kickerLost', { time: clock(s.period) });
  $('#resTitle').textContent = t(won ? 'result.won' : slow ? 'result.slow' : 'result.lost');
  const grade = GW.los(s.avgDelay);
  $('#resLos').textContent = grade;
  $('#resLos').dataset.grade = grade;
  const spillK = s.spill.length ? s.spill[0] : 0;
  if (won) delete $('#resText').dataset.gaCause;
  else $('#resText').dataset.gaCause = slow ? 'avgDelay' : 'strikes';
  $('#resText').textContent = won ? t('result.text', { d: Math.round(s.avgDelay), los: grade })
    : slow ? t('result.textSlow', { d: Math.round(s.avgDelay) })
      : t('result.textLost', { street: approachName(Math.floor(spillK / 4), spillK % 4), d: Math.round(s.avgDelay) });
  $('#resLesson').textContent = t('result.lesson');
  drawChart($('#resChart'), s.history);
  $('#resChartNote').textContent = t('result.chartNote');
}

// One bar per 10-minute period: height = average wait, colour = grade, seconds on top, stripes where a
// queue spilled back. The scale runs to 1.2 × max(55 s, worst period) so the dashed 55 s pass line is
// always on the chart and a good run still fills it. Pixel coordinates (no viewBox) keep text at real size.
const SVG = 'http://www.w3.org/2000/svg';
const GRADE_FILL = { A: '#7fd394', B: '#7fd394', C: '#c9e27a', D: '#f5c75a', E: '#f39a5a', F: '#ea6a52' };
let chartHistory = null;
function svgEl(tag, attrs, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}
function drawChart(svg, history) {
  chartHistory = history;
  const W = svg.clientWidth || 470, H = svg.clientHeight || 190, padX = 12, top = 30, base = H - 32;
  const plot = base - top, slot = (W - 2 * padX) / GW.PERIODS;
  const max = 1.2 * Math.max(55, ...history.filter(Boolean).map((h) => h.delay));
  const y = (d) => base - plot * Math.min(1, d / max);
  const defs = svgEl('defs', {});
  const hatch = svgEl('pattern', { id: 'spillHatch', width: 9, height: 9, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  hatch.append(svgEl('rect', { width: 9, height: 9, fill: '#ea6a52' }), svgEl('rect', { width: 3.5, height: 9, fill: '#3a3138' }));
  defs.append(hatch);
  const kids = [defs, svgEl('line', { x1: padX, x2: W - padX, y1: y(55), y2: y(55), stroke: '#3a3138', 'stroke-width': 2, 'stroke-dasharray': '7 6', opacity: 0.6 })];
  for (let i = 0; i < GW.PERIODS; i++) {
    const h = history[i], x = padX + i * slot + slot * 0.1, w = slot * 0.8, mid = padX + (i + 0.5) * slot;
    if (!h) { kids.push(svgEl('rect', { x, width: w, y: base - 6, height: 6, rx: 3, fill: 'none', stroke: '#b89f78', 'stroke-width': 2, 'stroke-dasharray': '4 3' })); continue; }
    const yt = Math.min(base - 8, y(h.delay));
    kids.push(svgEl('rect', { x, width: w, y: yt, height: base - yt, rx: 4, fill: h.spills ? 'url(#spillHatch)' : GRADE_FILL[GW.los(h.delay)], stroke: '#3a3138', 'stroke-width': 2.5 }));
    kids.push(svgEl('text', { x: mid, y: yt - 7, 'text-anchor': 'middle', class: 'val' }, Math.round(h.delay)));
  }
  kids.push(svgEl('line', { x1: padX, x2: W - padX, y1: base, y2: base, stroke: '#3a3138', 'stroke-width': 3 }));
  for (let i = 0; i <= GW.PERIODS; i += 3) {
    kids.push(svgEl('text', { x: padX + i * slot, y: H - 9, 'text-anchor': i === 0 ? 'start' : i === GW.PERIODS ? 'end' : 'middle', class: 'tick' }, clock(i)));
  }
  svg.replaceChildren(...kids);
}
addEventListener('resize', () => { if (chartHistory && !$('#result').hidden) drawChart($('#resChart'), chartHistory); });

// ---------- banners ----------
const banner = $('#banner');
let bannerTimer = 0;
function showBanner(text, kind) {
  // The banner is a pop-in overlay; with reduced motion the coach line alone reports the event.
  if (reducedMotion.matches) return;
  banner.textContent = text;
  banner.dataset.kind = kind;
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('show'), fast ? 0 : 1900);
}

// ---------- view + life ----------
let city = null;
let dirty = true;
let lifeQueue = null;
const say = (lines, opts) => city?.dialogue.say(lines.map(([speaker, key, to]) => ({ speaker, key, to, duration: 1500 })), opts);

// The neighbours start chatting on the first frame: no timer, so a reset scene depends only on the clock after it.
function openingTalk() {
  say([['vendor', 'life.vendorHi', 'taxi'], ['taxi', 'life.taxiHi', 'vendor'], ['vendor', 'life.vendorBack', 'taxi'], ['taxi', 'life.taxiBack', 'vendor']], { replace: true });
}
// With reduced motion a reaction pose is held until the next one instead of timing out mid-scene.
const hold = (ms) => (reducedMotion.matches ? Infinity : ms);

function react(event, action) {
  if (!city) { lifeQueue = { event, action }; return; }
  const s = K.S;
  const cast = city.cast;
  if (event === 'reset' || event === 'restore') {
    city.reset(s);
    city.dialogue.clear();
    if (event === 'reset') openingTalk();
    return;
  }
  const id = action?.id;
  if (!id) return;
  if (id === 'run') {
    cast.cue('mira', 'celebrate', { action: id, duration: hold(700) });
    city.event('run', s);
    city.afterRun(s);
    for (const e of s.events) city.event(e, s);
    const spill = s.events.includes('spillback') || s.events.includes('gridlock');
    if (spill) {
      cast.cue('taxi', 'react', { action: id, duration: hold(1400), look: [-30, 0] });
      cast.cue('vendor', 'react', { action: id, duration: hold(1400) });
      say([['taxi', s.status === 'lost' ? 'life.jam' : 'life.honk']], { replace: true });
    } else if (s.events.includes('green-wave')) {
      cast.cue('vendor', 'celebrate', { action: id, duration: hold(1200) });
      say([['vendor', 'life.wave']], { replace: true });
    } else if (s.events.includes('open-elm')) {
      cast.cue('guard', 'react', { action: id, duration: hold(1200) });
      say([['guard', 'life.guardHi']], { replace: true });
    } else if (s.events.includes('open-pine')) {
      cast.cue('porter', 'react', { action: id, duration: hold(1200) });
      say([['porter', 'life.porterHi']], { replace: true });
    } else {
      say([['mira', 'life.miraOk']]);
    }
    if (s.status === 'won') {
      for (const who of ['mira', 'vendor', 'taxi', 'guard', 'porter']) cast.cue(who, 'celebrate', { action: id, duration: hold(4000) });
      city.event('won', s);
      say([['mira', 'life.cheer']], { replace: true });
    } else if (s.status === 'lost') {
      for (const who of ['mira', 'vendor', 'taxi']) cast.cue(who, 'fail', { action: id, duration: hold(4000) });
      say([['mira', 'life.sad']], { replace: true });
    }
  } else {
    cast.cue('mira', 'work', { action: id, duration: hold(650), look: id.startsWith('cycle') ? [-21, -12] : [[-30, 0, 32][Number(id.split('-')[1])], 0] });
    if (!city.dialogue.active) say([['mira', 'life.miraWork']]);
  }
}

function soundFor(action, s) {
  if (fast) return;
  if (action.id !== 'run') { sfx.click(); return; }
  sfx.run();
  if (s.events.includes('gridlock')) sfx.jam();
  else if (s.events.includes('spillback')) { sfx.horn(); setTimeout(() => sfx.horn(), 260); }
  if (s.events.includes('green-wave')) setTimeout(() => sfx.wave(), 200);
  if (s.events.some((e) => e.startsWith('open-'))) setTimeout(() => sfx.open(), 150);
  if (s.status === 'won') setTimeout(() => sfx.win(), 400);
  if (s.status === 'lost') setTimeout(() => sfx.lose(), 400);
}

function bannerFor(s) {
  if (s.events.includes('gridlock')) showBanner(t('banner.gridlock'), 'bad');
  else if (s.events.includes('spillback')) showBanner(t('banner.spill'), 'bad');
  else if (s.events.some((e) => e.startsWith('open-'))) {
    const k = GW.JUNCTIONS.findIndex((j) => s.events.includes(`open-${j.id}`));
    showBanner(t('banner.open', { street: street(k) }), 'good');
  } else if (s.events.includes('green-wave')) showBanner(t('banner.wave'), 'good');
}

K.on((event, action) => {
  if (event === 'step' && reducedMotion.matches && city?.dialogue.active) city.dialogue.next();
  tutorial(event, action);
  renderHud();
  react(event, action);
  if (event !== 'step' || action?.id !== 'run') banner.classList.remove('show');
  if (event === 'step' && action) {
    soundFor(action, K.S);
    if (action.id === 'run') bannerFor(K.S);
  }
});

function act(id) {
  sfx.unlock();
  if (!legal().has(id)) { if (!fast) sfx.denied(); return; }
  K.api.step(id);
}

$('#run').addEventListener('click', () => act('run'));
$('#again').addEventListener('click', () => { K.api.reset(seed); });
$('#mute').addEventListener('click', () => { sfx.unlock(); sfx.toggle(); dirty = true; });
$('#lang').addEventListener('click', async (event) => {
  event.preventDefault();
  const next = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[t.lang];
  t = await window.GALocale.load(next);
  city?.setT(t);
  const q = new URLSearchParams(location.search);
  q.set('lang', next);
  history.replaceState(null, '', `?${q}`);
  dirty = true;
});
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act('run'); }
});

// ---------- frame loop ----------
const hudTop = $('#top');
const hudDock = $('#dock');
function placeSpots() {
  const s = K.S;
  const anchors = city.anchors(s);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const sz = W <= 620 || H <= 520 ? 50 : 56;
  // Keep every control and street label clear of the HUD plates, then push overlaps apart (≥ 12 px gap).
  const top = Math.max(...[...hudTop.children].map((el) => el.getBoundingClientRect().bottom)) + 14;
  const bottom = hudDock.getBoundingClientRect().top - 14;
  const items = [];
  // A button's box includes its word caption below it: the box centre sits oy below the button centre.
  const put = (el, at, dx = 0, dy = 0) => {
    const p = city.project(...at);
    const bw = el.offsetWidth || sz, bh = el.offsetHeight || sz;
    const under = el.querySelector('.under');
    const uh = under ? under.offsetHeight + 4 : 0;
    const w = Math.max(bw, under ? under.offsetWidth : 0);
    items.push({ el, x: p.x + dx, y: p.y + dy, w, h: bh + uh, oy: uh / 2, bh });
  };
  put(buttons.get('cycle-down'), anchors.tower, -sz * 0.62, -sz * 0.2);
  put(buttons.get('cycle-up'), anchors.tower, sz * 0.62, -sz * 0.2);
  for (let k = 0; k < 3; k++) {
    put(buttons.get(`main-${k}`), anchors[`main-${k}`]);
    put(buttons.get(`cross-${k}`), anchors[`cross-${k}`]);
    if (k) {
      put(buttons.get(`early-${k}`), anchors[`early-${k}`], -sz * 0.55, 0);
      put(buttons.get(`late-${k}`), anchors[`late-${k}`], sz * 0.55, 0);
    }
    put(labels[k], anchors[`label-${k}`]);
  }
  const live = items.filter(({ el }) => !el.hidden);
  const clamp = (it) => {
    it.x = Math.max(it.w / 2 + 6, Math.min(W - it.w / 2 - 6, it.x));
    it.y = Math.max(top + it.h / 2, Math.min(bottom - it.h / 2, it.y + it.oy)) - it.oy;
  };
  const overlap = (a, b) => [(a.w + b.w) / 2 + 12 - Math.abs(a.x - b.x), (a.h + b.h) / 2 + 12 - Math.abs(a.y + a.oy - b.y - b.oy)];
  // Buttons push each other apart; street labels then step aside from buttons and from each other.
  const spotsLive = live.filter(({ el }) => el.dataset.gaAction);
  const labelsLive = live.filter(({ el }) => !el.dataset.gaAction);
  live.forEach(clamp);
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (let i = 0; i < spotsLive.length; i++) {
      for (let j = i + 1; j < spotsLive.length; j++) {
        const a = spotsLive[i], b = spotsLive[j];
        const [px, py] = overlap(a, b);
        if (px <= 0 || py <= 0) continue;
        moved = true;
        // Least-penetration axis first; later rounds go sideways, since the HUD bounds may pin y.
        if (px < py || round >= 10) { const d = (px / 2 + 0.5) * Math.sign(a.x - b.x || 1); a.x += d; b.x -= d; }
        else { const d = (py / 2 + 0.5) * Math.sign(a.y + a.oy - b.y - b.oy || 1); a.y += d; b.y -= d; }
        clamp(a); clamp(b);
      }
    }
    if (!moved) break;
  }
  for (const [n, label] of labelsLive.entries()) {
    for (let round = 0; round < 12; round++) {
      const hit = [...spotsLive, ...labelsLive.slice(0, n)].find((o) => { const [px, py] = overlap(label, o); return px > 0 && py > 0; });
      if (!hit) break;
      const [px, py] = overlap(label, hit);
      if (py < px) label.y += (py + 1) * Math.sign(label.y - hit.y - hit.oy || 1);
      else label.x += (px + 1) * Math.sign(label.x - hit.x || 1);
      clamp(label);
    }
  }
  for (const it of items) { it.el.style.setProperty('--x', `${it.x}px`); it.el.style.setProperty('--y', `${it.y}px`); }
  // The cycle label rides on the tower buttons: above them, or below when the callout or the HUD needs that room.
  const [down, up] = items;
  const lx = up.el.hidden ? down.x : (down.x + up.x) / 2;
  const lh = towerLabel.offsetHeight || 30;
  const above = Math.min(down.y, up.el.hidden ? down.y : up.y) - down.bh / 2 - lh / 2 - 10;
  const below = Math.max(down.y + down.h - down.bh / 2, up.el.hidden ? 0 : up.y + up.h - up.bh / 2) + lh / 2 + 8;
  const tipOnTower = !tip.hidden && tip.dataset.gaPrompt?.startsWith('cycle');
  towerLabel.style.setProperty('--x', `${lx}px`);
  towerLabel.style.setProperty('--y', `${tipOnTower || above - lh / 2 < top ? below : above}px`);
  // The tutorial callout sits above its control, inside the screen.
  if (!tip.hidden) {
    const it = items.find(({ el }) => el.dataset.gaAction === tip.dataset.gaPrompt);
    const half = tip.offsetWidth / 2;
    const x = Math.max(half + 8, Math.min(W - half - 8, it.x));
    tip.style.setProperty('--x', `${x}px`);
    tip.style.setProperty('--y', `${it.y - it.bh / 2 - 16}px`);
    tip.style.setProperty('--tail', `${it.x - x}px`);
  }
}

// A speech bubble never covers the tutorial callout, a control, the HUD plates or the end card: it slides to the
// nearest free spot on the speaker's head line, or waits off screen for this frame when there is none. A street
// label under the bubble steps out of view while the line is up (the buttons still name every street).
const speech = $('#speech');
const resultCard = $('#result .card');
const streetLabels = [...labels, towerLabel];
function clearSpeech() {
  for (const el of streetLabels) el.style.visibility = '';
  if (speech.hidden) return;
  const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const box = (el) => el.getBoundingClientRect();
  if (!$('#result').hidden && hit(box(speech), box(resultCard))) { speech.hidden = true; return; }
  // The bubble's tail hangs 12 px below its box; keep the tail clear too.
  const withTail = () => { const r = box(speech); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom + 16 }; };
  const shown = (el) => !el.hidden && el.offsetParent !== null;
  const below = [tip, ...buttons.values()].filter(shown).map((el) => {
    const r = box(el);
    const under = el.querySelector('.under');
    return under ? { left: Math.min(r.left, box(under).left), right: Math.max(r.right, box(under).right), top: r.top - 14, bottom: box(under).bottom } : r;
  });
  const plates = [...hudTop.children, hudDock].filter(shown).map(box);
  const W = innerWidth, H = innerHeight;
  const r0 = withTail();
  const clear = (r) => r.left >= 4 && r.right <= W - 4 && r.top >= 0 && r.bottom <= H &&
    !plates.some((p) => hit(r, p)) && !below.some((o) => hit(r, o));
  // The tail keeps pointing at the speaker, so the bubble may slide at most half its width.
  const tail0 = parseFloat(speech.style.getPropertyValue('--tail')) || 0;
  const reach = (r0.right - r0.left) / 2 - 18;
  let best = null;
  for (let d = 0; d <= 2 * reach && !best; d += 8) {
    for (const dx of d ? [-d, d] : [0]) {
      if (Math.abs(tail0 - dx) > reach) continue;
      for (const dy of [0, -8, 8]) {
        const r = { left: r0.left + dx, right: r0.right + dx, top: r0.top + dy, bottom: r0.bottom + dy };
        if (clear(r)) { best = [dx, dy]; break; }
      }
      if (best) break;
    }
  }
  if (!best) { speech.hidden = true; return; }
  const [dx, dy] = best;
  if (dx || dy) {
    speech.style.left = `${parseFloat(speech.style.left) + dx}px`;
    speech.style.top = `${parseFloat(speech.style.top) + dy}px`;
    speech.style.setProperty('--tail', `${tail0 - dx}px`);
  }
  const r = withTail();
  for (const el of streetLabels) if (shown(el) && hit(r, box(el))) el.style.visibility = 'hidden';
}

let lastHonk = 0;
function frame(now) {
  if (dirty) { renderHud(); dirty = false; }
  const animate = !fast && !reducedMotion.matches;
  city.draw(K.S, now, { animate });
  placeSpots();
  clearSpeech();
  window.__GA_READY__ = true;
  if (animate && !sfx.muted && now - lastHonk > 2500 && K.S.spill.length) { lastHonk = now; sfx.horn(); }
  requestAnimationFrame(frame);
}

try {
  const { makeCity } = await import('./city.js');
  city = makeCity(canvas, { t, fast, reduced: reducedMotion.matches, low: query.get('quality') === 'low' });
  city.reset(K.S);
  if (lifeQueue) lifeQueue = null;
  openingTalk();
  renderHud();
  requestAnimationFrame(frame);
} catch (error) {
  $('#coach').textContent = 'WebGL unavailable';
  window.__GA_READY__ = true;
  throw error;
}
