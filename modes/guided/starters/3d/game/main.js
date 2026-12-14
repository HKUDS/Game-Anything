import { makeChime } from './three/renderer.js';
import { CAMERA_PRESETS } from './three/camera.js';

const t = await window.GAI18n;
const { HOLD_TICKS, LIVE_AT, RELAY_AT, TICK_MS, inPulseRange, layout, shieldOpen } = window.RelayArena;

const { query, seed, kernel: K } = window.GARange;
const fast = query.get('fast') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.querySelector('#arena');
const brief = document.querySelector('#brief');
const armor = document.querySelector('#armor');
const clock = document.querySelector('#clock');
const lock = document.querySelector('#lock');
const firstHit = document.querySelector('#first-hit');
const fireLabel = document.querySelector('[data-ga-action="fire"] span');
const cameraButton = document.querySelector('#camera');
let cameraPreset = CAMERA_PRESETS.includes(query.get('camera')) ? query.get('camera') : CAMERA_PRESETS[0];
const buttons = [...document.querySelectorAll('[data-ga-action]')];
const actionCopy = new Map();
for (const button of buttons) {
  if (button.dataset.gaAction === 'wait') continue;
  const limit = document.createElement('span');
  limit.dataset.gaLimit = '1/1';
  limit.textContent = '1/1';
  const preview = document.createElement('span');
  preview.dataset.gaPreview = '';
  const tick = document.createElement('span');
  tick.dataset.gaDelta = 'turn';
  tick.dataset.gaValue = '1';
  tick.textContent = '+1';
  preview.append(tick);
  const damage = document.createElement('span');
  damage.dataset.gaDelta = 'armor';
  damage.hidden = true;
  preview.append(damage);
  button.append(limit, preview);
  actionCopy.set(button.dataset.gaAction, damage);
}

function previews(actions) {
  for (const action of actions) {
    const damage = actionCopy.get(action.id);
    if (!damage) continue;
    const next = structuredClone(K.S);
    K.def.apply(next, action);
    const delta = next.armor - K.S.armor;
    damage.hidden = !delta;
    damage.dataset.gaValue = delta;
    damage.textContent = delta ? ' ' + delta : '';
  }
}

let view;

const keys = new Map([
  ['KeyW', 'forward'], ['ArrowUp', 'forward'], ['KeyS', 'back'], ['ArrowDown', 'back'],
  ['KeyA', 'strafe-left'], ['KeyD', 'strafe-right'],
  ['ArrowLeft', 'turn-left'], ['ArrowRight', 'turn-right'],
  ['Space', 'fire'], ['KeyE', 'pulse'], ['KeyF', 'hatch'], ['KeyX', 'wait'],
]);
const held = new Map();
let queued = null;
let pointerYaw = 0;
let started = false;
let lastFrame = null;
let elapsed = 0;
let previous;
let current;
let dirty = true;
let lifeChange;
let lastDrawAt = -Infinity;
let lastStepAt = -Infinity;
let acknowledged;
let acknowledgementTimer;
let externalClock = false;
const reset = K.api.reset;
K.api.reset = (nextSeed) => {
  externalClock = true;
  return reset(nextSeed);
};
const PIXELS_PER_TURN = 18;
const IDLE_DRAW_MS = 1000 / 30;

const liveInput = () => !fast && !externalClock && !window.__GA_AGENTS__;
const legal = (id) => K.api.legalActions().some((action) => action.id === id);

// API resets keep replays on caller-driven ticks until the player starts a live run.
window.addEventListener('click', (event) => {
  if (event.isTrusted && event.target.closest?.('[data-ga-ui="start"]')) externalClock = false;
}, true);
window.addEventListener('keyup', (event) => {
  if (event.isTrusted && (event.key === 'Enter' || event.key === ' ') &&
      document.documentElement.dataset.gaState === 'playing') externalClock = false;
});

function clearInput() {
  held.clear();
  queued = null;
  pointerYaw = 0;
  lastFrame = null;
  elapsed = 0;
}

function arm(source, id, hold = false) {
  if (document.documentElement.dataset.gaState !== 'playing' || !legal(id)) return;
  if (!liveInput()) {
    K.api.step(id);
    return;
  }
  if (hold && id !== 'hatch') held.set(source, id);
  queued = id;
  started = true;
}

function tick() {
  const ready = new Set(K.api.legalActions().map(({ id }) => id));
  let command = queued;
  queued = null;
  if (!ready.has(command) && Math.abs(pointerYaw) >= PIXELS_PER_TURN) {
    command = pointerYaw < 0 ? 'turn-left' : 'turn-right';
    pointerYaw -= Math.sign(pointerYaw) * PIXELS_PER_TURN;
  }
  if (!ready.has(command)) command = [...held.values()].findLast((id) => ready.has(id)) ?? 'wait';
  K.api.step(command);
}

function clearAcknowledgement() {
  clearTimeout(acknowledgementTimer);
  acknowledged?.removeAttribute('aria-pressed');
  acknowledged = null;
}

function acknowledge(button) {
  if (button.disabled) return;
  clearAcknowledgement();
  acknowledged = button;
  button.setAttribute('aria-pressed', 'true');
  acknowledgementTimer = setTimeout(clearAcknowledgement, 150);
}

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyC' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
    cycleCamera();
    return;
  }
  const id = keys.get(event.code);
  if (!id || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  if (!event.repeat) arm(event.code, id, true);
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', clearInput);
window.addEventListener('ga:run-state', () => {
  if (document.documentElement.dataset.gaState !== 'playing') {
    clearInput();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
});
document.addEventListener('visibilitychange', clearInput);

for (const button of buttons) {
  const id = button.dataset.gaAction;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    acknowledge(button);
    if (!liveInput()) return;
    button.setPointerCapture(event.pointerId);
    arm(event.pointerId, id, true);
  });
  button.addEventListener('lostpointercapture', (event) => held.delete(event.pointerId));
  // Pointer presses already fed the live input buffer. Keyboard/assistive activation emits click.
  button.addEventListener('click', (event) => {
    if (event.detail === 0) acknowledge(button);
    if (!liveInput() || event.detail === 0) arm(null, id);
  });
}

async function captureMouse() {
  if (fast) return;
  if (!canvas.requestPointerLock) {
    lock.textContent = t('mouse.unavailable');
    return;
  }
  try {
    await canvas.requestPointerLock();
  } catch {
    lock.textContent = t('mouse.unavailable');
  }
}

lock.addEventListener('click', () => {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  else captureMouse();
});
canvas.addEventListener('click', () => {
  if (document.pointerLockElement !== canvas) captureMouse();
});
document.addEventListener('pointerlockchange', () => {
  lock.textContent = t(document.pointerLockElement === canvas ? 'mouse.release' : 'mouse.capture');
  clearInput();
});
document.addEventListener('pointerlockerror', () => { lock.textContent = t('mouse.unavailable'); });
document.addEventListener('mousemove', (event) => {
  if (!liveInput() || document.pointerLockElement !== canvas || K.S.turn < LIVE_AT) return;
  const cap = 3 * PIXELS_PER_TURN;
  pointerYaw = Math.max(-cap, Math.min(cap, pointerYaw + event.movementX));
});
canvas.addEventListener('mousedown', (event) => {
  if (event.button === 0 && document.pointerLockElement === canvas) arm('mouse', 'fire', true);
});
window.addEventListener('mouseup', () => held.delete('mouse'));

// Only pose samples live in the view. Agent lookahead can restore and step many times in one task.
function syncPose(event, action) {
  lifeChange = { action: action?.id, snap: event !== 'step' || Boolean(lifeChange?.snap) };
  lastStepAt = event === 'step' ? window.GAPlayTime() : -Infinity;
  if (event !== 'step') {
    clearInput();
    clearAcknowledgement();
    started = false;
  }
  const s = K.S;
  const pose = { x: s.x, z: s.z, yaw: s.yaw, scoutX: s.scout.x, scoutZ: s.scout.z,
    tech: s.tech ?? layout.patrol(s.turn) };
  previous = event === 'step' ? current : pose;
  current = pose;
  dirty = true;
}
K.on(syncPose);
syncPose('restore');

function updateCameraButton() {
  cameraButton.setAttribute('aria-label', t('camera.select', { mode: t(`camera.${cameraPreset}`) }));
  cameraButton.title = t(`camera.${cameraPreset}`);
}

const chime = makeChime();
function cycleCamera() {
  if (!fast && query.get('sound') !== 'off') chime(440 + 110 * CAMERA_PRESETS.indexOf(cameraPreset));
  cameraPreset = CAMERA_PRESETS[(CAMERA_PRESETS.indexOf(cameraPreset) + 1) % CAMERA_PRESETS.length];
  view?.selectCamera(cameraPreset);
  updateCameraButton();
  dirty = true;
}
cameraButton.addEventListener('click', cycleCamera);
updateCameraButton();

document.querySelector('#restart').addEventListener('click', () => {
  K.api.reset(seed);
  externalClock = false;
  canvas.focus();
});

function directive(s) {
  if (s.status !== 'playing') return t(s.reason);
  if (s.scout.hp) return t(s.scout.hp < 3 ? 'directive.scoutNext' : 'directive.scout');
  if (s.turn < LIVE_AT) return t('directive.advance');
  if (s.keeper) {
    if (!s.charge) return t('directive.grounded');
    if (!inPulseRange(s)) return t('directive.range');
    return t(shieldOpen(s.turn, s.phaseOffset) ? 'directive.open' : 'directive.closed');
  }
  if (s.turn < RELAY_AT) return t('directive.arming');
  return s.hold ? t('directive.hold', { held: s.hold, target: HOLD_TICKS }) : t('directive.inner');
}

function draw(now, alpha) {
  const { S: s } = K;
  if (dirty) {
    const actions = K.api.legalActions();
    const ready = new Set(actions.map(({ id }) => id));
    const message = directive(s);
    if (brief.textContent !== message) brief.textContent = message;
    document.querySelector('#armor-value').textContent = s.armor + '/' + s.maxArmor;
    armor.dataset.gaMax = s.maxArmor;
    armor.dataset.gaLevel = s.armor <= 2 ? 'danger' : 'ok';
    armor.querySelector('[data-ga-warning]').hidden = s.armor > 2;
    armor.dataset.low = s.armor <= 2;
    const seconds = Math.ceil((s.endAt - s.turn) * TICK_MS / 1000);
    document.querySelector('#clock-value').textContent = t('hud.seconds', { count: seconds });
    clock.dataset.gaMax = s.endAt;
    clock.dataset.gaThreshold = s.endAt;
    clock.dataset.gaLevel = seconds <= 3 ? 'danger' : 'ok';
    clock.querySelector('[data-ga-warning]').hidden = seconds > 3;
    firstHit.hidden = s.scout.hp !== 2 || s.status !== 'playing';
    if (!s.turn) fireLabel.dataset.gaPrompt = 'fire';
    else delete fireLabel.dataset.gaPrompt;
    if (s.status === 'lost') brief.dataset.gaCause = s.reason === 'ending.armor' ? 'armor' : 'turn';
    else delete brief.dataset.gaCause;
    previews(actions);
    clock.dataset.low = seconds <= 3;
    for (const button of buttons) {
      button.disabled = !ready.has(button.dataset.gaAction);
      if (button.dataset.gaAction === 'hatch') button.hidden = button.disabled;
    }
  }
  view.draw(s, previous, current, alpha, now, !fast && !reducedMotion.matches, lifeChange);
  lifeChange = null;
  dirty = false;
}

function frame(now) {
  const running = document.documentElement.dataset.gaState === 'playing' &&
    liveInput() && started && !document.hidden && K.api.status() === 'playing';
  if (running) {
    if (lastFrame !== null) elapsed += Math.min(Math.max(0, now - lastFrame), 3 * TICK_MS);
    lastFrame = now;
    while (elapsed >= TICK_MS && K.api.status() === 'playing') {
      elapsed -= TICK_MS;
      tick();
    }
  } else if (lastFrame !== null) {
    clearInput();
  }

  const animate = !fast && !reducedMotion.matches;
  const replayBlend = Math.max(0, Math.min(1, (now - lastStepAt) / TICK_MS));
  if (dirty || view.resized || (animate && (running || replayBlend < 1 || now - lastDrawAt >= IDLE_DRAW_MS))) {
    const blend = running ? elapsed / TICK_MS : replayBlend;
    draw(now, animate && K.api.status() === 'playing' ? blend : 1);
    lastDrawAt = now;
  }
}

// Load the engine after binding input so DOM readiness does not wait on the 3D modules.
try {
  const { makeView } = await import('./scene.js');
  view = await makeView(canvas, {
    gpu: query.get('renderer') === 'webgpu', post: query.get('post') === '1',
    t, dialogue: !fast, cameraPreset,
    low: query.get('quality') === 'low', inspect: query.get('inspect') === '1',
  });
  // Draw the opening pose before depending on animation-frame delivery.
  frame(window.GAPlayTime());
  document.querySelector('.pad').inert = false;
  view.start(frame);
  performance.mark('ga:first-playable-frame');
  window.__GA_READY__ = true;
} catch (error) {
  brief.textContent = t('error.webgl');
  for (const button of document.querySelectorAll('button')) button.disabled = true;
  throw error;
}
