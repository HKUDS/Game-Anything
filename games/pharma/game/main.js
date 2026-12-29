// View and input for Auntie Chen's Pills. Rules live in rules.js; this file only reads state, animates
// the clay ward and routes clicks to the same step() the agents use.
import { Ward } from './ward.js';
import { sfx } from './audio.js';

const t = await window.GAI18n;
const { query, kernel: K } = window.GAWard;
const R = window.GAME_RULES;
const info = R.info;
const FAST = query.get('fast') === '1';
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => motionQuery.matches || FAST;
const $ = (sel) => document.querySelector(sel);
const canvas = $('#view');
const anchors = $('#anchors');
const ward = new Ward(canvas);
let seed = Number(query.get('seed')) || 1;

// ------------------------------------------------------------------ helpers
const fmt = (x) => (Math.round(x * 10) / 10).toFixed(1);
const clockText = (hour) => {
  const h = (20 + Math.floor(hour)) % 24;
  return `${String(h).padStart(2, '0')}:00`;
};
const bedName = (p) => t(`name.${p.look}`);
const live = () => K.S;

// ------------------------------------------------------------------ per-bed UI
const beds = [0, 1, 2, 3].map((i) => {
  const card = document.createElement('div');
  card.className = 'ga-card bedcard';
  card.innerHTML = '<p class="who"><strong class="name"></strong> <span class="crisis"></span></p><p class="drug"></p><p class="level"></p>';
  const tray = document.createElement('div');
  tray.className = 'tray';
  tray.setAttribute('role', 'group');
  const buttons = [1, 2, 3].map((size) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ga-button pill';
    b.dataset.size = String(size);
    b.dataset.gaAction = `dose-${i}-${size}`;
    b.innerHTML = '<span class="label"></span>';
    // The preview shows where this dose WOULD land. It is cleared by a dose and comes back only when
    // the pointer moves again, so a resting pointer never reads as the dose just given.
    b.addEventListener('pointerenter', () => setHover({ bed: i, size }));
    b.addEventListener('pointermove', () => { if (!hover) setHover({ bed: i, size }); });
    b.addEventListener('pointerleave', () => { if (hover?.bed === i && hover?.size === size) setHover(null); });
    b.addEventListener('focus', () => { if (!justDosed) setHover({ bed: i, size }); });
    b.addEventListener('blur', () => setHover(null));
    tray.appendChild(b);
    return b;
  });
  anchors.append(card, tray);
  return { card, tray, buttons, shown: 0, anim: null, last: null };
});
const prompt = document.createElement('p');
prompt.className = 'ga-tooltip prompt';
prompt.hidden = true;
anchors.appendChild(prompt);
const waitPrompt = document.createElement('p');
waitPrompt.className = 'ga-tooltip prompt waitprompt';
waitPrompt.hidden = true;
$('.waitrow').appendChild(waitPrompt);
let hover = null;
let justDosed = false;  // true from a dose until the next pointer move, so focus after a click shows no preview
function setHover(next) {
  if (next) justDosed = false;
  if (hover?.bed === next?.bed && hover?.size === next?.size) return;
  hover = next;
  dirty = true;
  urgent = true;
}

// ------------------------------------------------------------------ input
document.body.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ga-action]');
  if (!el || el.disabled) return;
  const id = el.getAttribute('data-ga-action');
  if (K.api.legalActions().some((a) => a.id === id)) K.api.step(id);
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && K.api.status() === 'playing' && !e.target.closest?.('button,a')) {
    e.preventDefault();
    K.api.step('wait');
  }
});
$('#sound').addEventListener('click', () => { sfx.set(!sfx.on); refreshText(); });
$('#lang').addEventListener('click', () => {
  t.set({ en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[t.lang()]);
  refreshText();
  resize();
  refreshText();
  dirty = true;
});
$('#again').addEventListener('click', () => K.api.reset(seed));
$('#next').addEventListener('click', () => {
  seed += 1;
  const url = new URL(location.href);
  url.searchParams.set('seed', String(seed));
  history.replaceState(null, '', url);
  K.api.reset(seed);
});

// ------------------------------------------------------------------ reacting to the rules
let coach = { key: 'coach.start' };
let alarmUntil = 0;
let clockShown = 0;
let pending = false;
const now = () => performance.now() / 1000;
let dirty = true;
let urgent = true;  // a step or reset is shown on the next browser frame, whatever the cadence
let busyUntil = 0;

function syncInstant() {
  const S = live();
  for (const b of beds) b.anim = null;
  S.beds.forEach((p, i) => { beds[i].shown = p ? p.level : 0; beds[i].last = p ? p.level : null; });
  clockShown = S.hour;
  ward.nurse.goTo(ward.nurse.home.x, ward.nurse.home.z);
  coach = { key: S.hour === 0 ? 'coach.start' : 'coach.round' };
}

function onStep(action) {
  const S = live();
  const hourLog = S.history[S.history.length - 1];
  const tnow = now();
  const animate = !reduced() && !window.__GA_AGENTS_BUSY__;
  for (const [i, b] of beds.entries()) {
    const p = S.beds[i];
    if (!p) { b.anim = null; b.shown = 0; b.last = null; continue; }
    const row = hourLog?.beds.find((x) => x.bed === i);
    if (!row) { b.anim = null; b.shown = p.level; b.last = p.level; continue; }  // just arrived
    const before = b.last ?? row.peak;
    const dosed = action?.bed === i && action.id !== 'wait';
    b.anim = animate ? { t0: tnow, before, peak: row.peak, trough: row.trough, rise: dosed ? 0.45 : 0 } : null;
    if (!animate) b.shown = p.level;
    b.last = p.level;
  }
  // Juice and coach line from the rules' events
  const events = S.events;
  const byKind = (k) => events.filter((e) => e.kind === k);
  if (action && action.id !== 'wait') {
    const bed = ward.beds[action.bed];
    const pos = bed.group.position;
    ward.nurse.goTo(pos.x + 1.6, pos.z + 0.55);
    ward.nurse.busy = 0.7;
    ward.focus = bed.anchor('head');
    if (animate) {
      setTimeout(() => {
        ward.pellet(ward.nurse.group.position.clone().setY(1.4), bed.anchor('jar').setY(1.9), bed.syrupMat.color, action.size);
        setTimeout(() => { bed.splash(); ward.burst(bed.anchor('jar').setY(1.7), bed.syrupMat.color, 6 + action.size * 3, 1.6); sfx.dose(action.size); }, 380);
      }, 120);
    }
  } else {
    ward.nurse.goTo(ward.nurse.home.x, ward.nurse.home.z);
    ward.focus = null;
    if (animate) sfx.tick();
  }
  if (animate) setTimeout(() => sfx.tick(), 600);
  const harm = byKind('harm'), severe = byKind('severe'), arrive = byKind('arrive');
  const crash = byKind('crash'), heal = byKind('heal'), low = byKind('low'), high = byKind('high');
  if (crash.length) { coach = { key: 'coach.harm', look: S.beds[crash[0].bed]?.look }; alarmUntil = tnow + 3; ward.shake = 1.2; if (animate) sfx.lose(); }
  else if (severe.length) { coach = { key: 'coach.severe', look: S.beds[severe[0].bed]?.look }; ward.shake = 0.8; alarmUntil = tnow + 1.2; if (animate) sfx.alarm(); }
  else if (harm.length) { coach = { key: 'coach.harm', look: S.beds[harm[0].bed]?.look }; ward.shake = 0.5; }
  else if (arrive.length) {
    const p = S.beds[arrive[0].bed];
    coach = { key: `coach.arrive.${p.role}`, look: p.look };
    if (animate) sfx.arrive();
  } else if (low.length) coach = { key: 'coach.low', look: S.beds[low[0].bed]?.look };
  else if (high.length) coach = { key: 'coach.high', look: S.beds[high[0].bed]?.look };
  else if (heal.length) { coach = { key: 'coach.heal', look: S.beds[heal[0].bed]?.look }; if (animate) sfx.heal(); }
  else if (byKind('morning').length || byKind('chart').length) coach = { key: 'coach.morning' };
  else coach = { key: S.hour <= 2 ? 'coach.round' : 'coach.steady' };
  for (const h of harm) {
    const bed = ward.beds[h.bed];
    bed.dropHeart(h.hearts);
    if (animate) sfx.harm();
  }
  for (const h of heal) ward.burst(ward.beds[h.bed].anchor('card'), ward.beds[h.bed].hearts[0].material.color, 10, 1.5);
  if (animate && K.api.status() === 'won') { sfx.win(); for (const b of ward.beds) ward.burst(b.anchor('card'), b.syrupMat.color, 18, 3); }
  if (animate && K.api.status() === 'lost' && !crash.length) sfx.lose();
}

K.on((ev, action) => {
  dirty = true;
  urgent = true;
  if (ev === 'step') { hover = null; justDosed = true; }
  busyUntil = performance.now() + (FAST ? 0 : 1800);
  if (ev === 'step') onStep(action); else syncInstant();
  if (!pending) { pending = true; queueMicrotask(() => { pending = false; refreshText(); }); }
});

// ------------------------------------------------------------------ text and overlays
// Three-step opening: a regular dose, a small top-up that stacks on what is left, then an hour passing.
let promptTarget = 'dose-0-2';
function tutorial(S) {
  if (S.turn === 0 && S.hour === 0) return { stage: 0 };
  if (S.turn === 1 && S.history[0]?.action === 'dose-0-2') return { stage: 1 };
  if (S.turn === 2 && S.history[1]?.action === 'dose-0-1') return { stage: 2 };
  return { stage: -1 };
}

// Full dose names need room under each bed; when three full-name pills would not fit between two beds
// (phones, narrower screens, the wider Chinese names) the short names are used. resize() measures this.
let compact = true;
let trayTight = false;
const compactLabels = () => compact;

function refreshText() {
  const S = live();
  const status = K.api.status();
  const legal = new Set(K.api.legalActions().map((a) => a.id));
  $('#clock').textContent = t('hud.time', { clock: clockText(S.hour), hour: Math.min(S.hour + 1, S.hours), hours: S.hours });
  $('#chart').textContent = t('hud.chart', { pct: Math.round(info.tir(S) * 100), need: Math.round(S.minTir * 100) });
  $('#chart').dataset.state = info.tir(S) >= S.minTir ? 'ok' : 'low';
  $('#sound').textContent = t(sfx.on ? 'hud.sound.on' : 'hud.sound.off');
  const lang = $('#lang');
  lang.dataset.gaLocaleSwitch = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[t.lang()];
  lang.textContent = t('hud.lang');
  document.body.classList.toggle('started', S.turn > 0);
  for (const [i, b] of beds.entries()) {
    const p = S.beds[i];
    b.card.hidden = !p;
    b.tray.hidden = !p || status !== 'playing';
    if (!p) continue;
    const d = info.DRUGS[p.drug];
    b.card.querySelector('.name').textContent = bedName(p);
    const crisis = b.card.querySelector('.crisis');
    crisis.textContent = p.acute && p.level < d.lo ? t('card.crisis') : '';
    crisis.hidden = !crisis.textContent;
    const kid = info.impaired(p) ? ` · ${t('card.kidney', { pct: Math.round(p.crcl) })}` : '';
    b.card.querySelector('.drug').textContent = `${t(`drug.${p.drug}`)} · ${t('card.halves', { h: d.halfLife })}${kid}`;
    b.card.dataset.mood = p.mood;
    b.tray.setAttribute('aria-label', t('a11y.tray', { name: bedName(p) }));
    for (const [k, btn] of b.buttons.entries()) {
      btn.querySelector('.label').textContent = t(`${compactLabels() ? 'dose.short' : 'dose'}.${k + 1}`);
      btn.disabled = !legal.has(btn.dataset.gaAction);
      btn.title = t('dose.mg', { mg: info.doseMg(p, k + 1) });
    }
  }
  // Tutorial prompts and confirmation
  const tut = tutorial(S);
  const first = S.beds[0];
  prompt.hidden = true;
  delete prompt.dataset.gaPrompt;
  waitPrompt.hidden = true;
  delete waitPrompt.dataset.gaPrompt;
  const line = $('#coach-line');
  delete line.dataset.gaConfirmed;
  promptTarget = tut.stage === 1 ? 'dose-0-1' : 'dose-0-2';
  if (status === 'playing' && tut.stage === 0 && first) {
    prompt.hidden = false;
    prompt.dataset.gaPrompt = 'dose-0-2';
    prompt.textContent = t('prompt.first', { name: bedName(first) });
    line.textContent = t('coach.start');
  } else if (status === 'playing' && tut.stage === 1 && first) {
    line.dataset.gaConfirmed = 'dose-0-2';
    line.textContent = t('confirm.first', { h: info.DRUGS[first.drug].halfLife });
    prompt.hidden = false;
    prompt.dataset.gaPrompt = 'dose-0-1';
    prompt.textContent = t('prompt.topup', { name: bedName(first) });
  } else if (status === 'playing' && tut.stage === 2 && first) {
    line.textContent = t('confirm.topup');
    waitPrompt.hidden = false;
    waitPrompt.dataset.gaPrompt = 'wait';
    waitPrompt.textContent = t('prompt.wait');
  } else {
    // The coach keeps the patient, not their name, so a language switch renames them.
    line.textContent = t(coach.key, { name: coach.look ? bedName(coach) : '' });
  }
  $('#coach').dataset.tone = /severe|harm/.test(coach.key) ? 'danger' : /heal|steady|morning/.test(coach.key) ? 'success' : '';
  // Ending
  const end = $('#ending');
  end.hidden = status === 'playing';
  document.body.classList.toggle('ended', status !== 'playing');
  if (status !== 'playing') showEnding(S, status);
  layoutOverlays();
}

function lessonFor(S) {
  const roleLesson = { steady: 'K1', loading: 'K2', kidney: 'K3', narrow: 'narrow' };
  let p = S.crash >= 0 ? S.beds[S.crash] : null;
  if (!p) p = S.beds.filter(Boolean).sort((a, b) => a.inHours / Math.max(1, a.hoursHere) - b.inHours / Math.max(1, b.hoursHere))[0];
  return p ? `end.lesson.${roleLesson[p.role] || 'K1'}` : 'end.lesson.K1';
}

function showEnding(S, status) {
  const pct = Math.round(info.tir(S) * 100);
  const stars = status === 'won' ? (pct >= 90 ? 3 : pct >= 75 ? 2 : 1) : 0;
  $('#end-stars').textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
  $('#end-stars').setAttribute('aria-label', t('end.stars', { n: stars }));
  const crashed = S.crash >= 0;
  $('#end-title').textContent = t(status === 'won' ? 'end.won' : crashed ? 'end.lost.crash' : 'end.lost.chart');
  $('#end-body').textContent = status === 'won' ? t('end.body.won', { pct })
    : crashed ? t('end.body.crash', { name: bedName(S.beds[S.crash]), clock: clockText(S.hour) })
      : t('end.body.chart', { pct, need: Math.round(S.minTir * 100) });
  $('#end-lesson').textContent = t(status === 'won' ? 'end.lesson.won' : lessonFor(S));
  $('#ending').dataset.outcome = status;
  drawChart(S);
}

function drawChart(S) {
  const cv = $('#end-chart');
  const g = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const role = (name) => css.getPropertyValue(`--ga-${name}`).trim();
  const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const present = S.beds.filter(Boolean);
  const laneH = H / Math.max(1, present.length);
  present.forEach((p, k) => {
    const d = info.DRUGS[p.drug];
    const top = k * laneH, max = d.hi * 1.6;
    const y = (v) => top + laneH - 4 - Math.min(1, v / max) * (laneH - 8);
    g.globalAlpha = 0.35;
    g.fillStyle = role('success');
    g.fillRect(0, y(d.hi), W, y(d.lo) - y(d.hi));
    g.globalAlpha = 1;
    g.strokeStyle = role(p.hearts > 0 ? 'accent' : 'danger');
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.beginPath();
    const tr = p.trace;
    tr.forEach((v, i) => {
      const x = (i / Math.max(1, tr.length - 1)) * W;
      if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v));
    });
    g.stroke();
  });
}

// Overlays keep the same side gutter as the HUD bands.
const gutter = () => (document.body.dataset.layout === 'phone' ? 8 : 16);
const clampX = (x, w) => Math.round(Math.max(w / 2 + gutter(), Math.min(innerWidth - w / 2 - gutter(), x)));
// On a phone the two beds of a row stand closer on screen than two cards or two trays are wide, so each pair
// opens out from its midpoint until there is a 12 px gap, then stays inside the gutters.
const pairX = (x, other, w) => {
  if (w + 12 <= Math.abs(x - other)) return clampX(x, w);
  const me = (x + other) / 2 + Math.sign(x - other || 1) * (w + 12) / 2, them = x + other - me;
  const lo = w / 2 + gutter(), hi = innerWidth - w / 2 - gutter();
  const shift = Math.min(me, them) < lo ? lo - Math.min(me, them) : Math.max(me, them) > hi ? hi - Math.max(me, them) : 0;
  return clampX(me + shift, w);
};
const placeX = (i, name, w) => {
  const x = ward.project(ward.beds[i].anchor(name)).x;
  return document.body.dataset.layout === 'phone' ? pairX(x, ward.project(ward.beds[i ^ 1].anchor(name)).x, w) : clampX(x, w);
};

function layoutOverlays(ms = performance.now()) {
  // The tutorial prompts bob on the ward's own clock (not a CSS animation) so they move in step with the frames.
  const bob = reduced() ? 0 : Math.round(2 - 2 * Math.cos((ms / 2800) * Math.PI * 2));
  const S = live();
  for (const [i, b] of beds.entries()) {
    if (!S.beds[i]) continue;
    const bed = ward.beds[i];
    const p = S.beds[i], d = info.DRUGS[p.drug];
    let txt = t('card.level', { level: fmt(p.level), lo: d.lo, hi: d.hi });
    if (hover?.bed === i && K.api.status() === 'playing') txt += ` ${t('card.preview', { level: fmt(p.level + info.riseOf(p, hover.size)) })}`;
    const lv = b.card.querySelector('.level');
    if (lv.textContent !== txt) lv.textContent = txt;
    const c = ward.project(bed.anchor('card'));
    b.card.style.left = `${placeX(i, 'card', b.card.offsetWidth)}px`;
    b.card.style.top = `${Math.round(c.y)}px`;
    const tr = ward.project(bed.anchor('tray'));
    b.tray.style.left = `${placeX(i, 'tray', b.tray.offsetWidth)}px`;
    b.tray.style.top = `${Math.round(Math.min(tr.y, innerHeight - b.tray.offsetHeight - 4))}px`;
  }
  if (!prompt.hidden) {
    const btn = beds[0].buttons[promptTarget === 'dose-0-1' ? 0 : 1];
    const r = btn.getBoundingClientRect();
    prompt.style.left = `${clampX(r.left + r.width / 2, prompt.offsetWidth)}px`;
    prompt.style.top = `${Math.round(r.top - 8 - prompt.offsetHeight) - bob}px`;
  }
  if (!waitPrompt.hidden) waitPrompt.style.translate = `0 ${-bob}px`;
}

// ------------------------------------------------------------------ frame loop
function viewModel(tnow) {
  const S = live();
  const out = [];
  for (const [i, b] of beds.entries()) {
    const p = S.beds[i];
    if (!p) { out.push(null); continue; }
    let level = p.level;
    if (b.anim) {
      const a = b.anim, e = Math.max(0, tnow - a.t0);
      if (e < a.rise) level = a.before + (a.peak - a.before) * Math.min(1, e / a.rise) ** 0.6;
      else {
        const k = Math.min(1, (e - a.rise) / 0.9);
        level = a.peak * Math.pow(a.trough / Math.max(1e-6, a.peak), k);
        if (k >= 1) b.anim = null;
      }
    }
    let preview = null;
    if (hover && hover.bed === i && K.api.status() === 'playing') preview = p.level + info.riseOf(p, hover.size);
    const forecast = p.level * Math.exp(-info.kOf(p));
    const mood = K.api.status() === 'lost' && S.crash === i ? 'crash' : (b.anim ? b.animMood || p.mood : p.mood);
    out.push({ look: p.look, level, lo: info.DRUGS[p.drug].lo, hi: info.DRUGS[p.drug].hi, hearts: p.hearts, mood, preview, forecast });
  }
  return out;
}

// Claymation cadence: the ward is re-shot 12 times a second at rest ("on twos") and 24 times a second
// while a dose plays out ("on ones"); a step is always shown on the very next browser frame.
// Under ?fast=1 (automated play) nothing animates, so the ward is re-shot only after a change.
// On software GL a frame can cost seconds, so there the ward is re-shot only while something moves.
// Frames are shot on a fixed grid of the page clock, so the same moment always looks the same.
let last = performance.now();
function frame(ms) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const lean = FAST || ward.software;
  const moving = ms < busyUntil || dirty;
  const gap = ms < busyUntil ? 1000 / 24 : 1000 / 12;
  const shot = Math.floor(ms / gap) * gap;
  if (!urgent && (lean ? !(moving || ms - last > 2000) || ms - last < 250 : shot <= last)) return;
  dirty = false;
  urgent = false;
  const at = lean ? ms : Math.max(shot, last);
  const dt = Math.min(0.12, Math.max(0, at - last) / 1000);
  last = at;
  const S = live();
  const tnow = at / 1000;
  clockShown = reduced() ? S.hour : clockShown + (S.hour - clockShown) * Math.min(1, dt * 4);
  const status = K.api.status();
  // The shift starts at 20:00: daylight, dusk from 17:00, night from 20:00, dawn from 05:00.
  const c = (20 + clockShown) % 24;
  const dawn = c >= 8 && c < 17 ? 1 : c >= 17 && c < 20 ? 1 - (c - 17) / 3 : c >= 5 && c < 8 ? (c - 5) / 3 : 0;
  ward.render({ beds: viewModel(tnow), clockHour: clockShown, dawn, alarm: tnow < alarmUntil || (status === 'lost' && S.crash >= 0),
    nurseMood: S.beds.some((p) => p && (p.mood === 'severe' || p.hearts === 1)) ? 'worried' : 'calm' }, tnow, dt, reduced());
  layoutOverlays(at);
  if (window.__GA_READY__ === false) window.__GA_READY__ = true;
}

// Hidden probes hold the longest card and the full-name dose tray, so the layout can be sized before
// any patient arrives and never has to move mid-shift.
const probeCard = document.createElement('div');
probeCard.className = 'ga-card bedcard probe';
probeCard.setAttribute('aria-hidden', 'true');
probeCard.innerHTML = '<p class="who"><strong class="name"></strong> <span class="crisis"></span></p><p class="drug"></p><p class="level"></p>';
const probeTray = document.createElement('div');
probeTray.className = 'tray probe';
probeTray.setAttribute('aria-hidden', 'true');
probeTray.innerHTML = [1, 2, 3].map(() => '<button class="ga-button pill" type="button" tabindex="-1" disabled><span class="label"></span></button>').join('');
anchors.append(probeCard, probeTray);

// The tallest card a patient can show: the longest name, each drug with its own half-life, the crisis tag
// only for the acute drug and the kidney note only for the renal one, plus a dose preview.
function probeHeight() {
  const names = [0, 1, 2, 3, 4, 5].map((k) => t(`name.${k}`));
  probeCard.querySelector('.name').textContent = names.reduce((a, b) => (b.length > a.length ? b : a));
  probeCard.querySelector('.level').textContent = `${t('card.level', { level: '88.8', lo: 10, hi: 20 })} ${t('card.preview', { level: '88.8' })}`;
  let tallest = 0;
  for (const [id, d] of Object.entries(info.DRUGS)) {
    probeCard.querySelector('.crisis').textContent = id === 'cardo' ? t('card.crisis') : '';
    probeCard.querySelector('.drug').textContent = `${t(`drug.${id}`)} · ${t('card.halves', { h: d.halfLife })}` +
      (d.renal >= 0.5 ? ` · ${t('card.kidney', { pct: 26 })}` : '');
    tallest = Math.max(tallest, probeCard.offsetHeight);
  }
  return tallest;
}

// Width of a dose tray with full or short names, at normal or tight type.
function trayWidth(short, tight) {
  probeTray.querySelectorAll('.label').forEach((el, k) => { el.textContent = t(`${short ? 'dose.short' : 'dose'}.${k + 1}`); });
  probeTray.toggleAttribute('data-tight', tight);
  return probeTray.offsetWidth;
}

// Card width: the widest card (up to the CSS width) whose clamped positions leave a gap between neighbours.
function cardWidth(phone) {
  const pts = ward.beds.map((b) => ward.project(b.anchor('card')));
  const rows = [];
  for (const p of pts) {
    const row = rows.find((r) => Math.abs(r[0].y - p.y) < 40);
    if (row) row.push(p); else rows.push([p]);
  }
  rows.forEach((r) => r.sort((a, b) => a.x - b.x));
  const spacing = Math.min(...rows.flatMap((r) => r.slice(1).map((p, i) => p.x - r[i].x)));
  const place = (r, w) => (phone && r.length === 2 ? [pairX(r[0].x, r[1].x, w), pairX(r[1].x, r[0].x, w)] : r.map((p) => clampX(p.x, w)));
  const fits = (w) => rows.every((r) => place(r, w).every((x, i, xs) => !i || x - xs[i - 1] >= w + 12));
  let width = Math.floor(phone ? innerWidth * 0.46 : Math.min(240, innerWidth * 0.22));
  while (width > 120 && !fits(width)) width -= 4;
  return { width, spacing };
}

function resize() {
  const w = innerWidth, h = innerHeight;
  const head = $('header.band.top').getBoundingClientRect();
  const foot = $('footer.band.bottom').getBoundingClientRect();
  const phone = w / h < 0.95;
  document.body.dataset.layout = phone ? 'phone' : 'wide';
  // Reserve room for the bed cards above, and the dose trays plus a two-line coach bubble below.
  const trayH = phone ? 0 : 60, coachH = phone ? 60 : 64;
  const button = $('.waitrow').getBoundingClientRect();
  // Up to five passes: frame with the usual card reserve; while the tallest card is taller than the reserve
  // at the width left between beds, frame again with its real height (each pass shrinks the ward a little
  // less). On a phone, also open the gap between the two rows until the lower cards clear the upper trays.
  let cardH = phone ? 58 : 96;
  let fit = null;
  let cardTall = 0;
  const tight = (width) => !phone && width < 240;
  for (let pass = 0; pass < 5; pass++) {
    ward.resize(w, h, { left: phone ? 6 : 24, right: w - (phone ? 6 : 24), top: head.bottom + cardH + 6, bottom: Math.min(foot.top, button.top - coachH) - trayH });
    fit = cardWidth(phone);
    probeCard.style.inlineSize = `${fit.width}px`;
    probeCard.toggleAttribute('data-tight', tight(fit.width));
    cardTall = probeHeight();
    let again = cardTall > cardH;
    if (again) cardH = cardTall;
    if (phone) {
      const [up, down] = [ward.beds[0], ward.beds[2]];
      trayWidth(true, false);
      const trayBottom = ward.project(up.anchor('tray')).y + probeTray.offsetHeight + 6;
      const cardTop = ward.project(down.anchor('card')).y - cardTall;
      const perUnit = (ward.project(down.anchor('head')).y - ward.project(up.anchor('head')).y) / (ward.rowGap ?? 6.45);
      if (trayBottom > cardTop && perUnit > 0) {
        ward.setRowGap((ward.rowGap ?? 6.45) + (trayBottom - cardTop) / perUnit + 0.05);
        again = true;
      }
    }
    if (!again) break;
  }
  for (const b of beds) {
    b.card.style.inlineSize = `${fit.width}px`;
    b.card.toggleAttribute('data-tight', tight(fit.width));
  }
  // Dose names: full names if three pills fit between two beds, else short names, else short names in tight type.
  const room = fit.spacing - 10;
  compact = phone || trayWidth(false, false) > room;
  trayTight = !phone && compact && trayWidth(true, false) > room;
  for (const b of beds) b.tray.toggleAttribute('data-tight', trayTight);
}
addEventListener('resize', () => { resize(); refreshText(); dirty = true; });
addEventListener('pointermove', () => { dirty = true; }, { passive: true });
syncInstant();
refreshText();
resize();
refreshText();
// Ready means the localized controls are laid out and the first ward frame is on screen. On software GL
// the first WebGL frame can stall for seconds, so there the controls alone count as ready.
if (ward.software) window.__GA_READY__ = true;
// Compile shaders off the main thread where the browser allows it, then start shooting frames.
await ward.renderer.compileAsync(ward.scene, ward.camera).catch(() => {});
// Give the localized controls a paint before the first WebGL submission, which can stall on software GL.
requestAnimationFrame(() => requestAnimationFrame(frame));
// A page whose frames are paused (a background tab) still reports ready once the scene is compiled.
setTimeout(() => { if (window.__GA_READY__ === false) window.__GA_READY__ = true; }, 1000);
