import { createWorld, ROLLOUT_MS, SX, TOUCHDOWN_MS } from './world.js';
import { createAudio } from './audio.js';
import { Dialogue, makeBubble, lifeWitness } from './life/stage.js';

await window.GAI18n;
const L = window.GALocale;
const t = (key, vars) => L.t(key, vars);
const R = window.GAME_RULES;
const flight = window.GAGlide;
const { query, seed, kernel: K } = flight;
const fast = query.get('fast') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const liveInput = () => !fast && !window.__GA_AGENTS__;
const $ = (s) => document.querySelector(s);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

const canvas = $('#sky');
const world = createWorld(canvas, R);
const audio = createAudio();
const dialogue = new Dialogue();
const witness = lifeWitness();
window.__GA_LIFE__ = witness.read;

const ui = {
  dayName: $('#dayName'), goal: $('#goalText'), trackMe: $('#trackMe'), trackRival: $('#trackRival'),
  sunset: $('#sunset'), sunIcon: $('#sunIcon'), arrival: $('#arrival'), glideCard: $('#glideCard'),
  status: $('#status'), brief: $('#brief'), days: $('#days'), takeoff: $('#takeoff'),
  result: $('#result'), resultKicker: $('#resultKicker'), resultTitle: $('#resultTitle'), resultLine: $('#resultLine'),
  resultStats: $('#resultStats'), resultLesson: $('#resultLesson'), barogram: $('#barogram'),
  again: $('#again'), next: $('#next'), lang: $('#lang'), mute: $('#mute'), restart: $('#restart'),
  vario: $('#varioDial'), tape: $('#speedTape'), speech: $('#speech'),
  coach: $('#coach'), confirm: $('#confirm'), dayNote: $('#dayNote'),
};
const buttons = [...document.querySelectorAll('[data-ga-action]')];
const DAY_IDS = [1, 2, 3, 0];

// ---------------- portraits for the radio bubble ----------------
const FACES = {
  lin: { bg: '#bfe3da', cap: '#2f8f8a', hair: '#3b2f4a', skin: '#f3c9a6' },
  juno: { bg: '#ffd3c4', cap: '#ff7d63', hair: '#7a3b3b', skin: '#efc19b', tail: true },
  bo: { bg: '#ffe7b3', cap: '#f2b84b', hair: '#5a4636', skin: '#e9b98f', goggles: true },
  wei: { bg: '#d9e7f7', cap: '#f2c14e', hair: '#ffffff', skin: '#efc3a0', brim: true, beard: true },
  farmer: { bg: '#dff0cf', cap: '#e9c46a', hair: '#4b3a2a', skin: '#e5b48c', brim: true },
  hawk: { bg: '#f6e3cf', hawk: true },
};
function portrait(cv, speaker, mood = 'happy') {
  const c = cv.getContext('2d');
  const f = FACES[speaker] ?? FACES.lin;
  const W = cv.width;
  c.clearRect(0, 0, W, W);
  c.fillStyle = f.bg;
  c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 1, 0, 6.29); c.fill();
  const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * W, y * W) : c.moveTo(x * W, y * W))); c.closePath(); c.fill(); };
  if (f.hawk) {
    poly([[0.25, 0.75], [0.3, 0.35], [0.55, 0.22], [0.78, 0.4], [0.75, 0.78]], '#8d5d48');
    poly([[0.55, 0.22], [0.78, 0.4], [0.62, 0.45]], '#a8735a');
    poly([[0.76, 0.42], [0.95, 0.5], [0.76, 0.56]], '#f2b84b');
    poly([[0.35, 0.6], [0.55, 0.55], [0.6, 0.8], [0.35, 0.82]], '#e8c9a2');
    c.fillStyle = '#3b2f4a'; c.beginPath(); c.arc(0.62 * W, 0.4 * W, 0.045 * W, 0, 6.29); c.fill();
    return;
  }
  poly([[0.3, 0.32], [0.7, 0.32], [0.78, 0.58], [0.62, 0.82], [0.38, 0.82], [0.22, 0.58]], f.skin);
  poly([[0.3, 0.32], [0.5, 0.38], [0.22, 0.58]], shade(f.skin));
  if (f.tail) poly([[0.72, 0.36], [0.9, 0.5], [0.84, 0.72], [0.74, 0.5]], f.hair);
  poly([[0.22, 0.38], [0.3, 0.16], [0.7, 0.16], [0.8, 0.38]], f.cap);
  if (f.brim) poly([[0.1, 0.38], [0.9, 0.38], [0.84, 0.44], [0.16, 0.44]], f.cap);
  else poly([[0.55, 0.36], [0.9, 0.38], [0.86, 0.43], [0.55, 0.41]], f.cap);
  c.fillStyle = '#3b2f4a';
  const eyeY = mood === 'scared' ? 0.5 : 0.52;
  for (const x of [0.4, 0.6]) { c.beginPath(); c.arc(x * W, eyeY * W, (mood === 'scared' ? 0.05 : 0.035) * W, 0, 6.29); c.fill(); }
  if (f.goggles) { c.strokeStyle = '#5a4636'; c.lineWidth = 2; for (const x of [0.4, 0.6]) { c.beginPath(); c.arc(x * W, 0.5 * W, 0.08 * W, 0, 6.29); c.stroke(); } }
  if (f.beard) poly([[0.32, 0.68], [0.68, 0.68], [0.6, 0.86], [0.4, 0.86]], '#ffffff');
  c.strokeStyle = '#8c3a3a'; c.lineWidth = 2.2; c.beginPath();
  if (mood === 'scared') c.arc(0.5 * W, 0.7 * W, 0.06 * W, 0, 6.29);
  else if (mood === 'flat') { c.moveTo(0.42 * W, 0.7 * W); c.lineTo(0.58 * W, 0.7 * W); }
  else c.arc(0.5 * W, 0.64 * W, 0.1 * W, 0.25, Math.PI - 0.25);
  c.stroke();
}
function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const k = 0.86;
  return `rgb(${Math.round((n >> 16) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)})`;
}

const bubble = makeBubble(ui.speech, { t, portrait: (cv, speaker) => portrait(cv, speaker, dialogue.active?.mood) });
bubble.bind(dialogue);
const whoEl = ui.speech.querySelector('.who');

// ---------------- cast (for staging and the life witness) ----------------
const cast = Object.fromEntries(['lin', 'juno', 'bo', 'hawk', 'wei', 'farmer'].map((id) => [id, { id, state: 'idle', revision: 0, action: null }]));
function cue(id, state, action = null) {
  const a = cast[id];
  a.state = state;
  a.action = action;
  a.revision += 1;
}

// ---------------- flight state, interpolation, clock ----------------
let day = query.has('day') && DAY_IDS.includes(Number(query.get('day'))) ? Number(query.get('day')) : 1;
let started = false;
let acc = 0;
let hold = 0;
let lastNow = null;
let resetAt = performance.now();
let prev;
let cur;
let orbit = 0;
let rivalOrbit = 0;
let lastTheta = 0;
let rivalTheta = 0;
let roll = 0;
let rivalRoll = 0;
const queue = [];
// First-flight coaching: one prompt beside one button; it moves on only after the player's action lands.
const COACH = ['faster', 'steeper'];
let coachStep = 0;
let coachTimer = 0;
let confirmTimer = 0;
let barogram = [];
let resultShown = false;
let resultTimer = 0;
let landingGreeted = false;
let stallAt = -Infinity;
let lastBark = { lin: -1e9, juno: -1e9, hawk: -1e9 };
// The latest press, shown as a command sign beside the glider until the tick applies it and a moment after.
let command = null;
// Reduced motion: the world (and the captions drawn over it) is a still picture that refreshes on each
// press, on big moments, and otherwise every STILL_MS; the instruments and HUD stay live. The rules tick
// at the same pace either way, so the flight itself is identical.
const STILL_MS = 1600;
let stillDue = 0;
let stillForce = true;
let lastPicture = null;
let confirmPending = false;
// The audio graph is built a moment after the first 3D frame, outside any click.
let readyAfter = Infinity;
let audioPrepared = false;

const sample = (S) => ({
  x: S.x, h: S.h, xc: S.xc, th: S.th, bank: S.bank, v: S.v, t: S.t,
  r: { x: S.rival.x, h: S.rival.h, xc: S.rival.xc, th: S.rival.th, bank: S.rival.bank, v: S.rival.v, mode: S.rival.mode },
});

function applyDay(d) {
  day = d;
  if (d !== 1) {
    R.env.setup(K.S, { difficulty: d, spec: {} });
    K.api.restore(K.api.snapshot());
  }
}

function newFlight(d = day) {
  K.api.reset(seed);
  applyDay(d);
}

function say(lines, { replace = false } = {}) {
  if (dialogue.say(lines.map((l) => ({ duration: 2300, ...l })), { replace })) audio.radio();
}

let pendingRelease = false;
function releaseCall() {
  pendingRelease = false;
  say([
    { speaker: 'bo', to: 'juno', key: 'line.bo.release', mood: 'happy' },
    { speaker: 'juno', to: 'bo', key: 'line.juno.reply', mood: 'happy' },
    { speaker: 'bo', to: 'juno', key: 'line.bo.reply', mood: 'happy' },
  ], { replace: true });
}

function onFlightEvent(event, action) {
  const S = K.S;
  // A reset, or a step taken before take-off (agents, replays), gets a fresh still picture at once.
  if (event !== 'step' || !started) stillForce = true;
  if (event !== 'step') {
    if (event === 'reset' && action?.split) {
      day = S.day;
      started = false;
      ui.brief.hidden = !liveInput();
      renderDays();
    }
    prev = cur = sample(S);
    orbit = S.bank ? 1 : 0;
    acc = 0;
    queue.length = 0;
    barogram = [[S.x, S.h]];
    resultShown = false;
    resultTimer = 0;
    landingGreeted = false;
    stallAt = -Infinity;
    ui.result.hidden = true;
    resetAt = performance.now();
    dialogue.clear();
    for (const id of Object.keys(cast)) cue(id, id === 'lin' || id === 'juno' || id === 'bo' ? 'walk' : 'idle');
    // The tow pilot releases both gliders once the brief is closed; the rival answers him over the radio.
    if (ui.brief.hidden || !liveInput()) releaseCall();
    else pendingRelease = true;
    return;
  }
  prev = cur;
  cur = sample(S);
  if (S.turn % 3 === 0) barogram.push([S.x, S.h]);
  const now = performance.now();
  // The pilot answers every input: straight flight, circling, or a reaction.
  let pose = S.bank ? 'work' : 'walk';
  for (const e of S.events) {
    if (e.k === 'stall') pose = 'fail';
    else if (e.k === 'cloudbase' || e.k === 'home') pose = 'celebrate';
    else if (e.k === 'lift' && pose !== 'fail') pose = 'react';
  }
  if (S.status === 'lost') pose = 'fail';
  cue('lin', pose, action?.id ?? null);
  if (liveInput() && action?.id === COACH[coachStep]) {
    coachStep++;
    coachTimer = 0;
    if (action.id === 'faster') {
      setText(ui.confirm, t('confirm.faster'));
      ui.confirm.dataset.gaConfirmed = action.id;
      if (reducedMotion.matches) confirmPending = true;
      else ui.confirm.hidden = false;
      confirmTimer = 7000;
    }
  }
  // Turning is acknowledged by the live HUD, which also tells the pilot whether to hold or level out.
  if (action?.id === 'steeper') {
    confirmPending = false;
    confirmTimer = 0;
    ui.confirm.hidden = true;
  }
  const rp = S.rival.mode === 'climb' ? 'work' : S.rival.mode === 'home' ? 'celebrate' : S.rival.mode === 'out' ? 'fail' : 'walk';
  if (cast.juno.state !== rp) cue('juno', rp);
  for (const e of S.events) onEvent(e, now);
  if (S.status !== 'playing' || S.events.some((e) => ['stall', 'cloudbase', 'phase', 'final-glide'].includes(e.k))) stillForce = true;
}
K.on(onFlightEvent);

function onEvent(e, now) {
  const S = K.S;
  switch (e.k) {
    case 'stall':
      stallAt = now;
      audio.stall();
      world.shake(1.2);
      hold = 220;
      say([{ speaker: 'lin', key: 'line.lin.stall', mood: 'scared', duration: 1500 }], { replace: true });
      break;
    case 'lift':
      audio.lift();
      if (now - lastBark.lin > 9000) { lastBark.lin = now; say([{ speaker: 'lin', key: 'line.lin.lift', mood: 'happy', duration: 1500 }]); }
      break;
    case 'sink':
      if (now - lastBark.lin > 14000) { lastBark.lin = now; say([{ speaker: 'lin', key: 'line.lin.sink', mood: 'flat', duration: 1500 }]); }
      break;
    case 'cloudbase':
      audio.cloudbase();
      say([{ speaker: 'lin', key: 'line.lin.cloudbase', mood: 'happy', duration: 1600 }]);
      break;
    case 'final-glide':
      say([{ speaker: 'lin', key: 'line.lin.final', mood: 'happy', duration: 1800 }], { replace: true });
      break;
    case 'rival-climb':
      if (now - lastBark.juno > 12000) { lastBark.juno = now; say([{ speaker: 'juno', key: 'line.juno.climb', mood: 'happy', duration: 1600 }]); }
      break;
    case 'rival-out':
      say([{ speaker: 'juno', key: 'line.juno.out', mood: 'scared' }]);
      break;
    case 'rival-home':
      say([{ speaker: 'juno', key: 'line.juno.home', mood: 'happy' }]);
      break;
    case 'landout':
      audio.fail();
      world.shake(0.8);
      cue('farmer', 'react');
      say([{ speaker: 'farmer', to: 'lin', key: 'line.farmer', mood: 'flat', duration: 2600 }], { replace: true });
      break;
    case 'sunset':
      audio.fail();
      break;
    default:
      break;
  }
  if (e.k === 'pitch' || e.k === 'bank') audio.click();
  void S;
}

// ---------------- input ----------------
const keys = new Map([
  ['KeyW', 'faster'], ['ArrowUp', 'faster'], ['KeyS', 'slower'], ['ArrowDown', 'slower'],
  ['KeyD', 'steeper'], ['ArrowRight', 'steeper'], ['KeyA', 'shallower'], ['ArrowLeft', 'shallower'], ['Space', 'wait'],
]);
const legal = (id) => K.api.legalActions().some((a) => a.id === id);

function press(id) {
  audio.unlock();
  if (!liveInput()) {
    if (legal(id)) K.api.step(id);
    return;
  }
  if (!started) takeOff();
  if (K.api.status() !== 'playing') return;
  if (queue.length < 2) queue.push(id);
  if (id !== 'wait' && legal(id)) command = { id, at: performance.now() };
  stillForce = true;
  const b = buttons.find((x) => x.dataset.gaAction === id);
  b?.classList.add('pressed');
  setTimeout(() => b?.classList.remove('pressed'), 160);
}

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const id = keys.get(event.code);
  if (!id) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  if (event.repeat) return;
  press(id);
});
for (const b of buttons) b.addEventListener('click', () => press(b.dataset.gaAction));

function takeOff() {
  audio.unlock();
  ui.brief.hidden = true;
  if (pendingRelease) releaseCall();
  if (!started) {
    started = true;
    acc = 0;
    resetAt = performance.now();
  }
}

function renderDays() {
  ui.days.replaceChildren(...DAY_IDS.map((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ga-button dayBtn';
    b.setAttribute('aria-pressed', String(d === day));
    b.innerHTML = `<b></b><small></small>`;
    b.querySelector('b').textContent = t(`day.${d}`);
    b.querySelector('small').textContent = t(`dayBrief.${d}`);
    b.addEventListener('click', () => { if (d !== day) newFlight(d); renderDays(); });
    return b;
  }));
  setText(ui.dayNote, t(`dayBrief.${day}`));
}
ui.takeoff.addEventListener('click', takeOff);
ui.restart.addEventListener('click', () => { newFlight(day); started = false; ui.brief.hidden = false; renderDays(); });
ui.again.addEventListener('click', () => { newFlight(day); started = liveInput(); ui.brief.hidden = true; });
ui.next.addEventListener('click', () => {
  const i = DAY_IDS.indexOf(day);
  newFlight(DAY_IDS[Math.min(DAY_IDS.length - 2, i + 1)] ?? 1);
  started = liveInput();
  ui.brief.hidden = true;
});
ui.lang.addEventListener('click', async () => {
  await L.set({ en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[L.lang]);
  relabel();
});
ui.mute.addEventListener('click', () => { audio.toggle(); relabel(); });
function relabel() {
  // Each language names itself on the switch, so the label is not part of either table.
  const other = { en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' }[L.lang];
  ui.lang.textContent = { en: 'English', 'zh-CN': '中文', vi: 'Tiếng Việt' }[other];
  ui.lang.setAttribute('data-ga-locale-switch', other);
  ui.lang.lang = other;
  ui.mute.textContent = t(audio.muted ? 'sound.off' : 'sound.on');
  renderDays();
  if (!ui.confirm.hidden || confirmPending) setText(ui.confirm, t('confirm.faster'));
  dialogue.active && (bubbleKey = null);
  if (!ui.result.hidden) showResult(true);
}
let bubbleKey = null;

// ---------------- HUD drawing ----------------
// Instrument text uses the project typeface token, so the dials and the HUD share one face.
let uiFamily = '';
function canvasFont(weight, px) {
  uiFamily ||= getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'sans-serif';
  return `${weight} ${px}px ${uiFamily}`;
}

function drawVario(v) {
  const c = ui.vario.getContext('2d');
  const W = ui.vario.width;
  const m = W / 2;
  c.clearRect(0, 0, W, W);
  c.fillStyle = '#fff8ef'; c.beginPath(); c.arc(m, m, m - 3, 0, 6.29); c.fill();
  c.lineWidth = 4; c.strokeStyle = '#3b2f4a'; c.stroke();
  // Climb arc (teal) and sink arc (coral).
  const ang = (x) => Math.PI + (Math.max(-5, Math.min(5, x)) / 5) * (Math.PI * 0.8);
  c.lineWidth = 9;
  c.strokeStyle = '#9fd8cc'; c.beginPath(); c.arc(m, m, m - 16, ang(0), ang(5)); c.stroke();
  c.strokeStyle = '#ffc2b3'; c.beginPath(); c.arc(m, m, m - 16, ang(-5), ang(0)); c.stroke();
  c.strokeStyle = '#3b2f4a'; c.lineWidth = 2;
  for (let k = -5; k <= 5; k++) {
    const a = ang(k);
    c.beginPath(); c.moveTo(m + Math.cos(a) * (m - 24), m + Math.sin(a) * (m - 24)); c.lineTo(m + Math.cos(a) * (m - 10), m + Math.sin(a) * (m - 10)); c.stroke();
  }
  const a = ang(v);
  c.strokeStyle = v >= 0 ? '#2f8f8a' : '#e0604a'; c.lineWidth = 6; c.lineCap = 'round';
  // The needle lives on the rim so the reading in the middle stays clear.
  c.lineWidth = W * 0.06;
  c.beginPath(); c.moveTo(m + Math.cos(a) * m * 0.52, m + Math.sin(a) * m * 0.52); c.lineTo(m + Math.cos(a) * (m - 12), m + Math.sin(a) * (m - 12)); c.stroke();
  c.font = canvasFont(700, Math.round(W * 0.22));
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = v >= 0 ? '#226d69' : '#c44a36';
  c.fillText(`${v >= 0 ? '+' : ''}${v.toFixed(1)}`, m, m - W * 0.02);
  c.font = canvasFont(600, Math.round(W * 0.085));
  c.fillStyle = '#6a5a78';
  c.fillText(t('hud.climb'), m, m + W * 0.14);
  c.textBaseline = 'alphabetic';
}

function drawTape(S, netto) {
  const c = ui.tape.getContext('2d');
  const W = ui.tape.width, H = ui.tape.height;
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#fff8ef';
  c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, 14); c.fill();
  c.lineWidth = 3; c.strokeStyle = '#3b2f4a'; c.stroke();
  const top = 24, bot = H - 30;
  const y = (v) => bot - (v - 50) / (190 - 50) * (bot - top);
  const stall = R.stallSpeed(S.bank);
  c.fillStyle = '#ff9c86';
  c.fillRect(18, y(stall), 16, bot - y(stall));
  c.fillStyle = '#c9eadf';
  c.fillRect(18, top, 16, y(stall) - top);
  c.font = canvasFont(600, 11);
  c.fillStyle = '#3b2f4a';
  c.textAlign = 'left';
  for (let v = 60; v <= 180; v += 20) { c.fillRect(34, y(v) - 1, 8, 2); c.fillText(String(v), 46, y(v) + 4); }
  if (S.bank === 0 && !S.recover) {
    const stf = R.speedToFly(S, netto);
    c.fillStyle = '#2f8f8a';
    c.beginPath(); c.moveTo(12, y(stf)); c.lineTo(4, y(stf) - 7); c.lineTo(4, y(stf) + 7); c.fill();
  }
  c.fillStyle = '#3b2f4a';
  c.beginPath(); c.moveTo(36, y(S.vt)); c.lineTo(44, y(S.vt) - 6); c.lineTo(44, y(S.vt) + 6); c.fill();
  c.fillStyle = S.v < stall + 6 ? '#e0604a' : '#3b2f4a';
  c.fillRect(14, y(S.v) - 2.5, 26, 5);
  c.font = canvasFont(700, 16);
  c.textAlign = 'center';
  c.fillText(String(Math.round(S.v)), W / 2, H - 10);
  c.font = canvasFont(600, 11);
  c.fillStyle = '#c44a36';
  if (S.v < stall + 6) c.fillText(t('hud.stall'), W / 2, 16);
  else { c.fillStyle = '#6a5a78'; c.fillText(t('hud.kmh'), W / 2, 16); }
}


// The kernel message records the last event and can outlive a patch of lift or sink.
// Use the current instrument reading for guidance, including the audio vario's lift threshold.
function flightMessage(S, arrival) {
  if (!started && liveInput()) return ui.brief.hidden ? 'msg.ready' : '';
  if (S.status !== 'playing' || S.recover) return S.message;
  if (S.bank && S.message === 'msg.cloudbase' && S.h >= S.cloudbase - 31) return S.message;
  if (S.bank) return S.vario > 0 ? 'msg.climb' : 'msg.turnNoClimb';
  if (S.phase === 'final' && arrival >= 0) return 'msg.final';
  if (S.vario > 0.2) return 'msg.lift';
  if (S.netto < -1.6) return 'msg.sink';
  return S.message === 'msg.release' ? S.message : '';
}

function updateHud(S, picture = true) {
  setText(ui.dayName, t(`day.${S.day}`));
  setText(ui.goal, t('hud.km', { km: (Math.max(0, S.goal - S.x) / 1000).toFixed(1) }));
  ui.trackMe.style.left = `${Math.max(0, Math.min(100, S.x / S.goal * 100))}%`;
  ui.trackRival.style.left = `${Math.max(0, Math.min(100, S.rival.x / S.goal * 100))}%`;
  const mins = Math.max(0, Math.ceil((S.tEnd - S.t) / 60));
  setText(ui.sunset, t('hud.min', { m: mins }));
  ui.sunIcon.style.setProperty('--level', String(Math.max(0, Math.min(1, (S.tEnd - S.t) / S.tEnd))));
  const arr = R.arrival(S);
  setText(ui.arrival, arr >= 0 ? t('hud.arrivalOver', { m: arr }) : t('hud.arrivalShort', { m: -arr }));
  ui.glideCard.dataset.ok = String(arr >= 0);
  const msg = flightMessage(S, arr);
  const control = msg === 'msg.turnNoClimb' ? t(S.bank > 1 ? 'action.wider' : 'action.shallower') : '';
  setText(ui.status, msg && ui.result.hidden ? t(msg, { control }) : '');
  ui.status.dataset.tone = ['msg.stall', 'msg.sink', 'msg.turnNoClimb'].includes(msg) || S.status === 'lost' ? 'bad'
    : ['msg.climb', 'msg.lift'].includes(msg) || S.status === 'won' ? 'good' : '';
  document.body.dataset.lift = String(msg === 'msg.lift');
  const ok = new Set(K.api.legalActions().map((a) => a.id));
  for (const b of buttons) b.disabled = !ok.has(b.dataset.gaAction);
  const steep = buttons.find((b) => b.dataset.gaAction === 'steeper').querySelector('[data-i18n]');
  const flat = buttons.find((b) => b.dataset.gaAction === 'shallower').querySelector('[data-i18n]');
  const sk = S.bank ? 'action.tighter' : 'action.steeper';
  const fk = S.bank > 1 ? 'action.wider' : 'action.shallower';
  if (steep.dataset.i18n !== sk) { steep.dataset.i18n = sk; }
  if (flat.dataset.i18n !== fk) { flat.dataset.i18n = fk; }
  setText(steep, t(sk));
  setText(flat, t(fk));
  document.body.dataset.bank = String(S.bank);
  // The coach points at a button, so place it after this frame's labels have set the button sizes.
  placeCoach(S, picture);
}

function placeCoach(S, picture) {
  const id = COACH[coachStep];
  const show = liveInput() && id && S.status === 'playing' && ui.result.hidden && coachTimer < 45000
    && !S.bank && !S.recover && (id !== 'faster' || !(S.vario > 0.2));
  const wasHidden = ui.coach.hidden;
  ui.coach.hidden = !show;
  if (!show || (!picture && !wasHidden)) return;
  ui.coach.dataset.gaPrompt = id;
  setText(ui.coach, t(`coach.${id}`));
  const b = buttons.find((x) => x.dataset.gaAction === id);
  const r = b.getBoundingClientRect();
  const w = ui.coach.offsetWidth;
  const x = Math.max(8 + w / 2, Math.min(innerWidth - 8 - w / 2, r.left + r.width / 2));
  ui.coach.style.left = `${x}px`;
  ui.coach.style.top = `${r.top - 12}px`;
  ui.coach.style.setProperty('--tail', `${r.left + r.width / 2 - x}px`);
}

// ---------------- result ----------------
// Count climbs on the barogram: a rise of at least 150 m, ended by a 100 m descent from its top.
function thermalClimbs(heights) {
  let n = 0, low = heights[0], peak = null;
  for (const h of heights) {
    if (peak === null) {
      if (h < low) low = h;
      else if (h - low >= 150) { n += 1; peak = h; }
    } else if (h > peak) peak = h;
    else if (peak - h >= 100) { peak = null; low = h; }
  }
  return n;
}

function showResult(redraw = false) {
  const S = K.S;
  const won = S.status === 'won';
  ui.result.hidden = false;
  ui.confirm.hidden = true;
  confirmTimer = 0;
  dialogue.clear();
  stillForce = true;
  ui.result.dataset.outcome = won ? 'won' : 'lost';
  setText(ui.resultKicker, t(won ? 'result.won' : 'result.lost'));
  setText(ui.resultTitle, t(won ? 'result.titleWon' : S.ending === 'sunset' ? 'result.titleSunset' : 'result.titleLandout'));
  const km = (Math.min(S.goal, S.best) / 1000).toFixed(1);
  setText(ui.resultLine, won ? t('result.lineWon', { km, spare: Math.max(0, Math.round((S.tEnd - S.t) / 60)) })
    : t('result.lineLost', { km, total: (S.goal / 1000).toFixed(0) }));
  const rv = S.rival.mode === 'home' ? (won && S.rival.at > S.t ? 'result.rivalBeat' : 'result.rivalFirst')
    : S.rival.mode === 'out' ? (won ? 'result.rivalBeat' : 'result.rivalOut') : won ? 'result.rivalBeat' : 'result.rivalFlying';
  const items = [t('result.climbs', { n: thermalClimbs([...barogram, [S.x, S.h]].map(([, h]) => h)) }),
    t('result.stalls', { n: S.stalls }), t(rv)];
  ui.resultStats.replaceChildren(...items.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  const lesson = S.stalls ? 'lesson.stall' : won ? 'lesson.won' : S.climbs === 0 ? 'lesson.low' : 'lesson.sink';
  setText(ui.resultLesson, t(lesson));
  ui.next.hidden = !won || day === 3 || day === 0;
  drawBarogram(S);
  void redraw;
}

function drawBarogram(S) {
  const c = ui.barogram.getContext('2d');
  const W = ui.barogram.width, H = ui.barogram.height;
  c.clearRect(0, 0, W, H);
  const maxH = S.cloudbase + 100;
  const minH = Math.min(...Array.from({ length: 60 }, (_, i) => R.ground(S.terrain, S.goal * i / 59))) - 60;
  const X = (x) => 12 + (W - 24) * Math.max(0, Math.min(1, x / S.goal));
  const Y = (h) => H - 10 - (H - 24) * (h - minH) / (maxH - minH);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#cdd8f4'); sky.addColorStop(1, '#ffe3d3');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  c.fillStyle = '#a9cf9c';
  c.beginPath(); c.moveTo(0, H);
  for (let i = 0; i <= 120; i++) { const x = S.goal * i / 120; c.lineTo(X(x), Y(R.ground(S.terrain, x))); }
  c.lineTo(W, H); c.fill();
  c.setLineDash([6, 6]); c.strokeStyle = '#8f86b8'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(0, Y(S.cloudbase)); c.lineTo(W, Y(S.cloudbase)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = '#2f8f8a'; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath();
  [...barogram, [S.x, S.h]].forEach(([x, h], i) => (i ? c.lineTo(X(x), Y(h)) : c.moveTo(X(x), Y(h))));
  c.stroke();
  c.fillStyle = '#ff7d63';
  c.beginPath(); c.arc(X(S.goal), Y(R.ground(S.terrain, S.goal)) - 6, 6, 0, 6.29); c.fill();
}

// ---------------- frame loop ----------------
const lerp = (a, b, k) => a + (b - a) * k;
function angleLerp(a, b, k) {
  let d = b - a;
  while (d < -Math.PI) d += Math.PI * 2;
  while (d > Math.PI) d -= Math.PI * 2;
  return a + d * k;
}

function pose(p, c, k, blend, theta, rollNow) {
  const v = lerp(p.v, c.v, k);
  const bank = c.bank;
  const th = bank ? angleLerp(p.bank ? p.th : c.th, c.th, k) : theta;
  const xc = bank ? lerp(p.bank ? p.xc : c.xc, c.xc, k) : lerp(p.x, c.x, k);
  const rr = Math.max(110, Math.min(260, R.radius(Math.max(70, v), Math.max(1, bank)) * 1.7));
  const straightX = lerp(p.x, c.x, k) * SX;
  const orbitX = xc * SX + rr * Math.sin(th);
  return {
    rx: lerp(straightX, orbitX, blend), rz: rr * Math.cos(th) * blend, h: lerp(p.h, c.h, k),
    cx: bank ? xc * SX : straightX, yaw: th * blend, pitch: -(v - 100) / 80 * 0.22, roll: rollNow, th,
  };
}

function frame(now) {
  // Agents may attach after load: they play without the brief.
  if (!liveInput() && !ui.brief.hidden) { ui.brief.hidden = true; started = false; }
  const dt = lastNow === null ? 16 : Math.min(80, now - lastNow);
  lastNow = now;
  const S = K.S;
  const flying = started && liveInput() && S.status === 'playing' && !document.hidden;
  let alpha = 1;
  if (flying) {
    if (hold > 0) hold -= dt;
    else {
      acc += dt;
      while (acc >= R.TICK_MS && K.S.status === 'playing' && hold <= 0) {
        acc -= R.TICK_MS;
        const id = queue.shift() ?? 'wait';
        K.api.step(legal(id) ? id : 'wait');
      }
    }
    alpha = Math.min(1, acc / R.TICK_MS);
  }
  if (reducedMotion.matches) alpha = 1;
  const S2 = K.S;
  const still = reducedMotion.matches;
  const ease = (ms) => (still || !started ? 1 : Math.min(1, dt / ms));
  orbit += ((S2.bank ? 1 : 0) - orbit) * ease(420);
  rivalOrbit += ((S2.rival.bank ? 1 : 0) - rivalOrbit) * ease(420);
  const rad = (b) => -(R.BANKS[b] * Math.PI / 180);
  roll += (rad(S2.bank) - roll) * ease(260);
  rivalRoll += (rad(S2.rival.bank) - rivalRoll) * ease(260);
  const me = pose(prev, cur, alpha, orbit, lastTheta, roll + (S2.bank || still ? 0 : Math.sin(now / 700) * 0.04));
  const recoveryTime = Math.max(0, now - stallAt);
  if (still ? S2.recover : recoveryTime < 620) {
    me.pitch -= still ? 0.22 : 0.34 * Math.sin(Math.PI * recoveryTime / 620);
  }
  if (S2.bank) lastTheta = me.th;
  const rv = pose(prev.r, cur.r, alpha, rivalOrbit, rivalTheta, rivalRoll);
  if (S2.rival.bank) rivalTheta = rv.th;
  rv.visible = cur.r.mode !== 'home' || Math.abs(S2.goal - S2.x) < 6000;
  if (S2.rival.mode === 'out') { rv.h = R.ground(S2.terrain, S2.rival.x) + 4; rv.roll = 0.1; rv.pitch = 0.05; }
  const landed = S2.status !== 'playing';
  const arriving = S2.status === 'won';
  const animateArrival = liveInput() && !still;
  const arrivalMs = arriving ? (animateArrival ? resultTimer : TOUCHDOWN_MS + ROLLOUT_MS) : null;
  if (arriving && !landingGreeted && arrivalMs >= TOUCHDOWN_MS) {
    landingGreeted = true;
    audio.home();
    cue('wei', 'celebrate');
    say([{ speaker: 'wei', to: 'lin', key: 'line.wei.home', mood: 'happy', duration: 2600 }], { replace: true });
  }
  if (landed && !arriving) {
    me.h = Math.max(R.ground(S2.terrain, S2.x) + 6, me.h - (still ? 0 : now % 1));
    me.roll = 0.06; me.pitch = 0.04; me.rz = 0;
  }
  // Agents drive ?fast=1 pages with no one watching: skip the WebGL work there.
  if (!audioPrepared && world.renderer && now > readyAfter) { audioPrepared = true; audio.prepare(); }
  const picture = !still || stillForce || now >= stillDue;
  if (command && !still && now - command.at > 1150) command = null;
  if (!fast && picture) {
    // Flight time in wall-clock milliseconds (one 2 s tick plays in 250 ms): the still picture's clock.
    const flightMs = S2.t * (R.TICK_MS / 2);
    world.frame({ S: S2, me, rival: rv, t: lerp(prev.t, cur.t, alpha), netto: S2.netto ?? 0, speed: lerp(prev.v, cur.v, alpha),
      elapsed: still ? flightMs : now - resetAt, clock: flightMs, pose: cast.lin.state, reduced: still, snap: !started, landed,
      briefing: !ui.brief.hidden, arrivalMs,
      glyph: command ? { id: command.id, age: now - command.at } : null }, now, dt);
    if (world.renderer && readyAfter === Infinity) readyAfter = now + 120;
    if (still && world.renderer) {
      // A sign stays up for the picture taken at the press and is cleared at the next one.
      if (command && command.shown) command = null;
      else if (command) command.shown = true;
      stillDue = now + STILL_MS;
      stillForce = false;
    }
  }
  audio.update(S2.vario ?? 0, S2.v, flying, now);
  updateHud(S2, picture);
  drawVario(S2.vario ?? 0);
  drawTape(S2, S2.netto ?? 0);

  // Actors as painted, for staging checks and the radio bubble anchor.
  const M = world.models;
  const actors = {
    lin: world.actorFrame('lin', 'player', M.player, 16, -8, cast.lin.state),
    juno: world.actorFrame('juno', 'npc', M.rival, 16, -8, cast.juno.state),
    bo: world.actorFrame('bo', 'npc', M.tow, 16, -6, 'walk'),
    hawk: world.actorFrame('hawk', 'npc', M.hawks[0], 8, -4, 'work'),
    wei: world.actorFrame('wei', 'npc', M.crew[0], 36, 0, cast.wei.state === 'idle' ? 'idle' : cast.wei.state),
    farmer: world.actorFrame('farmer', 'npc', M.farmer, 36, 0, 'react'),
  };
  for (const [id, a] of Object.entries(actors)) {
    if (!a) continue;
    a.revision = cast[id].revision;
    a.action = cast[id].action;
  }
  // Hawks call out when the glider joins their thermal.
  if (actors.hawk && now - lastBark.hawk > 16000 && !dialogue.active && started && S2.status === 'playing') {
    lastBark.hawk = now;
    audio.hawk();
    dialogue.say([{ speaker: 'hawk', key: 'line.hawk', mood: 'happy', duration: 1400 }]);
  }
  if (started && coachStep > 0) coachTimer += dt;
  if (confirmTimer > 0) confirmTimer -= dt;
  if (confirmTimer <= 0 && picture && !ui.confirm.hidden) ui.confirm.hidden = true;
  if (picture && confirmPending) { confirmPending = false; if (confirmTimer > 0) ui.confirm.hidden = false; }
  // With reduced motion the radio line moves on only with the picture, so no line is skipped unseen.
  if (!still) dialogue.advance(dt);
  else if (picture) { dialogue.advance(lastPicture === null ? 0 : now - lastPicture); lastPicture = now; }
  const line = resultShown || (arriving && !landingGreeted) ? null : dialogue.active;
  const anchor = line ? actors[line.speaker] : null;
  if (picture) {
    const keepClear = world.portrait || arriving;
    const avoid = !anchor ? [] : keepClear
      ? [...visibleRects(radioHud), ...world.radioClearance(arriving)]
      : visibleRects(flightControls);
    bubble.draw(line, anchor ? { x: anchor.x, y: anchor.y - 4 } : null,
      { width: canvas.clientWidth, height: canvas.clientHeight, top: 8, bottom: 8, avoid, keepClear });
  }
  if (line && !ui.speech.hidden && whoEl.dataset.key !== line.speaker) {
    whoEl.dataset.key = line.speaker;
    whoEl.textContent = t(`who.${line.speaker}`);
  }
  if (line && bubbleKey !== line.id) { bubbleKey = line.id; whoEl.textContent = t(`who.${line.speaker}`); }
  witness.publish(Object.values(actors), world.depth());

  if (S2.status !== 'playing' && !resultShown) {
    resultTimer += dt;
    // In live play the closing radio line finishes before the end card opens, so the two never overlap.
    const presentedFor = resultTimer - (arriving && animateArrival ? TOUCHDOWN_MS : 0);
    const settled = !liveInput() || !dialogue.active || presentedFor > 4000;
    if (presentedFor > (liveInput() ? 2200 : 400) && settled) { resultShown = true; showResult(); }
  }
  requestAnimationFrame(frame);
}

const flightControls = [...document.querySelectorAll('.instruments > div, .pad')];
const radioHud = [...flightControls, ...document.querySelectorAll('.topbar > .card, .utility, .status, .confirm, .coach')];
const visibleRects = (items) => items.map(el => el.getBoundingClientRect()).filter(rect => rect.width && rect.height);
addEventListener('resize', () => { world.resize(); stillForce = true; });
document.addEventListener('visibilitychange', () => { lastNow = null; });
world.resize();
if (flight.task) onFlightEvent('reset', flight.task);
else newFlight(day);
if (!liveInput()) { ui.brief.hidden = true; started = false; if (pendingRelease) releaseCall(); }
relabel();
requestAnimationFrame(frame);
