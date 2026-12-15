import { createRuntime } from './env-runtime.mjs';
import { createTutorial } from './tutorial.mjs';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { content, look } from './art-look.js';
import { makeScene } from './scene.js';
import presentation from './presentation.js';

const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries([
  'stage', 'title', 'subtitle', 'goal', 'locale', 'sound', 'pause', 'machine', 'scene-band', 'tools', 'slip',
  'trust-meter', 'trust-label', 'trust-value', 'trust-count', 'trust-warning',
  'warning-meter', 'warning-label', 'warning-value', 'warning-flag',
  'sheet', 'speaker', 'stake-hold', 'lines', 'clock', 'clock-fill', 'clock-text', 'news',
  'end', 'result-title', 'result-cause', 'result-calls', 'result-record', 'restart', 'change-shift',
  'menu', 'pause-title', 'change-label', 'shift-select', 'tier-label', 'tier-select', 'start-shift', 'resume', 'reset', 'end-reset',
  'ready', 'ready-title', 'ready-goal', 'ready-rules', 'start',
].map((id) => [id, $(id)]));
const mark = document.querySelector('.dispatch-mark');
const desk = document.querySelector('.desk');
const rules = window.GAME_RULES;
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const fast = query.has('fast');
const languages = ['en', 'zh-CN'];
const localeTables = new Map();
const HOLD_MS = 900;
const MARK_MS = 1600;
const audio = createPackAudio(cues);
const icons = {
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2h2.4v20H4zM7.4 3.5h12.2l-3.3 4.6 3.3 4.6H7.4z"/></svg>',
  handset: '<svg viewBox="0 0 64 56" aria-hidden="true"><path class="body" d="M6 34c0-14 11-26 26-26s26 12 26 26l-9 4-4-11c-8-3-18-3-26 0l-4 11z"/>' +
    '<rect class="face" x="14" y="38" width="36" height="14" rx="3"/><path class="mark" d="M22 45h20"/></svg>',
  stamp: '<svg viewBox="0 0 64 56" aria-hidden="true"><path class="body" d="M26 4h12v18c6 2 10 6 10 12H16c0-6 4-10 10-12z"/>' +
    '<rect class="face" x="8" y="36" width="48" height="14" rx="2"/><path class="mark" d="M20 43l6 4 12-8"/></svg>',
  hold: '<svg viewBox="0 0 64 56" aria-hidden="true"><rect class="body" x="10" y="8" width="44" height="40" rx="6"/>' +
    '<rect class="face" x="22" y="18" width="7" height="20"/><rect class="face" x="35" y="18" width="7" height="20"/></svg>',
};
let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let sound = false;
let flow = 'ready';
let choosingShift = false;
let tutorial;
let hasActed = false;
let lastFrame = 0;
let sceneTime = 0;
let elapsed = 0;
let changedAt = -Infinity;
let lastCallCount = 0;
let revision = 0;
let currentRun = null;
let viewState;
let visible;
let kernel;
let feedback;
let feedbackAt;
let occurrenceId = 0;
const actor = () => ({ state: 'idle', prev: 'idle', at: -Infinity, revision: 0, action: null, hold: false });
const cast = { caller: actor(), clerk: actor() };
const drawing = makeScene(ui.machine, { band: ui['scene-band'], slip: ui.slip });
for (const id of ['slip', 'ready', 'end', 'menu']) {
  look.surface({ role: id === 'slip' ? 'plate' : 'panel', element: ui[id] });
}
for (const id of ['locale', 'sound', 'pause', 'start', 'restart', 'change-shift', 'start-shift', 'resume', 'reset', 'end-reset']) {
  look.hint({ role: 'control', element: ui[id] });
}

window.__GA_READY__ = false;
const copy = () => localeTables.get(lang);
const t = (key, params = {}) => (copy()?.[key] ?? key).replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match);
const valueLabel = (value) => copy().values[value] ?? String(value);
const numeral = (n) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n);
const set = (id, text) => { if (ui[id].textContent !== text) ui[id].textContent = text; };
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const range = (lo, hi) => signed(lo) + '…' + signed(hi);
function delta(key, lo, hi, label) {
  const node = element('span', label + ' ' + (lo === hi ? signed(lo) : range(lo, hi)));
  node.dataset.gaDelta = key;
  node.dataset.gaValue = lo === hi ? String(lo) : lo + '..' + hi;
  return node;
}

function expectedLabel({ test, expected, tolerance }) {
  if (test === 'within' && Number(tolerance)) return t('rangeWithin', { value: expected, tolerance });
  if (test === 'minimum') return t('rangeMin', { value: expected });
  if (test === 'maximum') return t('rangeMax', { value: expected });
  return valueLabel(expected);
}

function caption(claim) {
  return t('evidence', { field: copy().fields[claim.id], expected: expectedLabel(claim), claim: valueLabel(claim.claim) });
}

function shownPose(a) {
  if (a.hold) return a.state;
  return sceneTime - a.at < HOLD_MS ? a.state : 'idle';
}
function react(id, state, action, hold = false) {
  const a = cast[id];
  Object.assign(a, { prev: shownPose(a), state, at: sceneTime, revision, action, hold });
}
function calm() {
  for (const a of Object.values(cast)) Object.assign(a, { state: 'idle', prev: 'idle', at: -Infinity, action: null, hold: false });
  const S = kernel.S;
  if (S.verdict) {
    const pose = S.verdict === 'acquit' ? 'celebrate' : 'fail';
    for (const a of Object.values(cast)) Object.assign(a, { state: pose, prev: pose, hold: true });
  }
}

// Every step moves the crew: the caller talks or reacts, the clerk listens, stamps or slumps.
function castReaction(id, call) {
  revision++;
  const S = kernel.S;
  if (S.verdict) {
    const pose = S.verdict === 'acquit' ? 'celebrate' : 'fail';
    react('clerk', pose, id, true);
    react('caller', pose, id, true);
  } else if (call?.kind === 'sustained') {
    react('clerk', 'work', id);
    react('caller', 'react', id);
  } else if (call?.kind === 'passed') {
    react('clerk', 'work', id);
    react('caller', 'celebrate', id);
  } else if (call) {
    react('clerk', 'fail', id);
    react('caller', 'react', id);
  } else if (id === 'arm') {
    react('clerk', 'work', id);
    react('caller', 'react', id);
  } else {
    react('caller', 'work', id);
    react('clerk', 'react', id);
  }
}

function legalMap() {
  return new Map(G.legalActions().filter((action) => !action.idle).map((action) => [action.id, action]));
}

function slipLine(id, check, claim, legal, index) {
  const line = element('button', '', 'line');
  line.type = 'button';
  const field = element('span', copy().fields[id], 'field');
  field.insertAdjacentHTML('afterbegin', icons.flag);
  line.append(field);
  line.append(element('b', expectedLabel(check), 'sheet'));
  const heard = element('b', claim === undefined ? t('receive') : valueLabel(claim), 'heard');
  heard.toggleAttribute('data-blank', claim === undefined);
  line.append(heard);
  if (legal) {
    line.dataset.gaAction = id;
    line.setAttribute('aria-keyshortcuts', String(index + 1));
    line.setAttribute('aria-describedby', 'stake-hold');
    line.onclick = () => act(id);
  } else line.disabled = true;
  return look.surface({ role: 'record-line', element: line, state: legal ? 'active' : 'reading' });
}

function tool(id, kind, label, preview, keys, primary = false) {
  const btn = element('button', '', 'tool ' + kind);
  btn.type = 'button';
  btn.dataset.gaAction = id;
  btn.setAttribute('aria-keyshortcuts', keys);
  if (primary) btn.dataset.primary = '';
  btn.insertAdjacentHTML('afterbegin', icons[kind]);
  const tag = element('span', '', 'tag');
  tag.append(element('span', label), preview);
  btn.append(tag);
  btn.onclick = () => act(id);
  return look.surface({ role: 'desk-tool', element: btn, variant: kind, state: primary ? 'primary' : 'available' });
}

// Warning change for this ruling: a wrong hold spends one (never the protected last one in the
// opening act), and the ruling that closes an act refills the card for the next act.
function warningStakes(S, hold) {
  const closes = S.i === S.orders[S.a].length - 1 && S.a < S.orders.length - 1;
  const after = (left) => closes && left > 0 ? rules.warningCard : left;
  const outcomes = [after(S.patience), ...(hold ? [after(Math.max(S.a === 0 ? 1 : 0, S.patience - 1))] : [])];
  return [Math.min(...outcomes) - S.patience, Math.max(...outcomes) - S.patience];
}

function limit(left, max) {
  const node = element('small', left + '/' + max);
  node.dataset.gaPreview = '';
  node.dataset.gaLimit = left + '/' + max;
  return node;
}

function animateClock() {
  const S = viewState;
  const possibleTime = visible.phase === 'armedWait' ? rules.armSeconds : rules.windowSeconds[S.tier];
  const liveTime = timerActive() && visible.phase !== 'ask' ? elapsed / 1000 : 0;
  const remainder = Math.max(0, visible.secondsLeft - liveTime);
  const tenth = Math.ceil(remainder * 10) / 10;
  const text = visible.phase === 'ask' ? (visible.claims.length ? t('onAir') : t('ready')) : t('elapsed', { time: numeral(tenth) });
  set('clock-text', text);
  ui.clock.toggleAttribute('data-low', remainder <= 1 && visible.phase !== 'ask');
  ui['clock-fill'].style.transform = 'scaleX(' + (visible.phase === 'ask' ? 0 : remainder / possibleTime) + ')';
  ui.clock.setAttribute('aria-valuemax', possibleTime);
  ui.clock.setAttribute('aria-valuenow', tenth);
  look.meter({ role: 'dispatch-meter', element: ui.clock, state: ui.clock.hasAttribute('data-low') ? 'danger' : 'ok' });
}

function meters(S, scenario, total) {
  const target = scenario.thresholds.acquit;
  const done = S.calls.length;
  const remaining = total - done;
  const gap = target - S.jury;
  // Danger means the shift can still end short: behind the pace, or one call left without a safe margin.
  const danger = !S.verdict && (remaining <= 1 ? S.jury - 6 < target : gap > 4 * (remaining - 1));
  set('trust-label', t('trust'));
  set('trust-value', S.jury + '/' + target);
  set('trust-count', t('due', { done, total }));
  Object.assign(ui['trust-meter'].dataset, { gaMin: 0, gaMax: Math.max(S.jury, target + total * 5),
    gaDeadline: 'calls.length', gaDue: total, gaTarget: target, gaLevel: danger ? 'danger' : 'ok' });
  ui['trust-warning'].hidden = !danger;
  set('trust-warning', gap > 0 ? t('behind', { gap }) : t('lastCall'));
  const warned = !S.verdict && S.patience <= 1;
  set('warning-label', t('patience'));
  set('warning-value', S.patience + '/' + rules.warningCard);
  Object.assign(ui['warning-meter'].dataset, { gaMin: 0, gaMax: rules.warningCard, gaThreshold: 0, gaFail: 'below',
    gaLevel: warned ? 'danger' : 'ok' });
  ui['warning-flag'].hidden = !warned;
  set('warning-flag', t('lastWarning'));
  for (const id of ['trust-meter', 'warning-meter']) {
    look.meter({ role: 'dispatch-meter', element: ui[id], state: ui[id].dataset.gaLevel });
  }
}

function render() {
  viewState = kernel.S;
  visible = rules.observe(viewState);
  const S = viewState;
  const { phase, checks, claims } = visible;
  const scenario = rules.config.scenarios.find(({ id }) => id === S.taskId);
  const total = S.orders.reduce((sum, act) => sum + act.length, 0);
  const result = G.status();
  const finished = result !== 'playing';
  const lastCall = S.calls.at(-1);
  const root = document.documentElement;
  root.lang = lang;
  if (finished) flow = 'ended';
  else if (flow === 'ended') flow = 'playing';
  root.dataset.gaState = flow;
  root.dataset.gaTurn = 'calls.length';
  document.title = t('title');
  ui.stage.dataset.status = result;
  set('title', t('title'));
  set('subtitle', t('subtitle'));
  ui.subtitle.hidden = S.calls.length > 0;
  set('goal', t('aim', { target: scenario.thresholds.acquit }));
  set('locale', t('language'));
  ui.locale.setAttribute('aria-label', t('languageHint'));
  ui.sound.setAttribute('aria-label', t(sound ? 'mute' : 'sound'));
  ui.sound.setAttribute('aria-pressed', sound);
  ui.pause.setAttribute('aria-label', t('pause'));
  set('ready-title', t('title'));
  set('ready-goal', t('goal', { target: scenario.thresholds.acquit }));
  set('ready-rules', t('rules'));
  for (const id of ['start', 'reset', 'restart', 'resume']) set(id, t(id));
  set('end-reset', t('reset'));
  meters(S, scenario, total);
  ui.clock.setAttribute('aria-label', t('clock'));

  const focus = document.activeElement;
  const restoreFocus = focus?.matches(':focus-visible') && Boolean(focus?.dataset.gaAction);
  const legal = legalMap();
  const heard = new Map(claims.map(({ id, value }) => [id, value]));
  set('sheet', t('subject'));
  set('speaker', content.require('caller').noun[lang]);
  const objections = checks.some(({ id }) => legal.has(id));
  ui['stake-hold'].replaceChildren(...(objections ? [delta('jury', -5, 5, t('trust')), delta('patience', ...warningStakes(S, true), t('stakeWarn'))] : []));
  ui['stake-hold'].hidden = !objections;
  // Holds are legal only on the lines this call carries; keys 1–3 follow the slip from the top.
  ui.lines.replaceChildren(...checks.map((check, index) => slipLine(check.id, check, heard.get(check.id), legal.has(check.id), index)));
  const tools = [];
  if (legal.has('wait')) {
    const max = checks.length + 1;
    const used = Math.round(S.elapsed / rules.waitSeconds);
    const btn = tool('wait', 'handset', t(claims.length ? 'listen' : 'pickUp'), limit(max - used, max), 'Space', !claims.length);
    btn.classList.toggle('live', !claims.length && flow === 'playing');
    tools.push(btn);
  }
  if (legal.has('arm')) tools.push(tool('arm', 'hold', t('arm'), limit(1, 1), 'A'));
  if (legal.has('pass')) {
    const preview = element('small', '');
    preview.dataset.gaPreview = '';
    preview.append(delta('jury', -6, 7, t('trust')));
    const [refill] = warningStakes(S, false);
    if (refill && phase === 'decide') preview.append(delta('patience', refill, refill, t('stakeWarn')));
    tools.push(tool('pass', 'stamp', t('pass'), preview, 'Enter', true));
  }
  ui.tools.replaceChildren(...tools);
  ui.tools.inert = ui.lines.inert = flow !== 'playing';
  ui.slip.hidden = finished;

  const bad = lastCall?.delta < 0;
  ui['scene-band'].dataset.tone = bad ? 'danger' : 'success';
  ui.news.replaceChildren();
  // The call that closes an act also hands the clerk a fresh warning card for the next one.
  ui['warning-meter'].toggleAttribute('data-refilled', Boolean(newAct()));
  if (lastCall) {
    ui.news.append(element('span', t(lastCall.perfect ? 'perfect' : lastCall.kind) + ' · ' + signed(lastCall.delta)));
    if (bad && lastCall.evidence) ui.news.append(element('small', caption(lastCall.evidence)));
  }
  ui.news.dataset.tone = lastCall ? (bad ? 'danger' : 'success') : '';
  for (const element of [ui.news, mark, ui['stake-hold']]) {
    look.hint({ role: 'dispatch-feedback', element, state: bad ? 'danger' : 'success' });
  }
  updateMark();
  animateClock();

  ui.ready.hidden = flow !== 'ready';
  ui.pause.hidden = flow !== 'playing';
  ui.menu.hidden = flow !== 'paused' && !choosingShift;
  ui.end.hidden = !finished || choosingShift;
  desk.inert = flow === 'paused' || choosingShift;
  const verdict = { acquit: 'sent', hung: 'stalled', guilty: 'lost', contempt: 'stopped' }[S.verdict];
  if (verdict) {
    set('result-title', t(verdict));
    ui['result-cause'].dataset.gaCause = S.verdict === 'contempt' ? 'patience' : 'jury';
    set('result-cause', t(S.verdict === 'contempt' ? 'causeWarnings' : S.verdict === 'acquit' ? 'causeWon' : 'causeShort',
      { jury: S.jury, target: scenario.thresholds.acquit }));
    set('result-calls', t('resultCalls', S));
    set('result-record', t(S.record));
  }
  set('change-shift', t('changeShift'));
  set('pause-title', t('paused'));
  set('change-label', t('changeShift'));
  set('tier-label', t('difficulty'));
  set('start-shift', t('beginShift'));
  ui.resume.hidden = finished;
  if (restoreFocus) (ui.tools.querySelector('[data-primary]') || desk.querySelector('[data-ga-action]') || ui.restart).focus({ preventScroll: true });
  drawing.invalidate();
}

function newAct() {
  const S = viewState;
  return !S.verdict && S.calls.length > 0 && S.i === 0 && S.a > 0;
}

// The wall sign stamps a hold or a mistake; the first call of a new act names the act instead.
function updateMark() {
  const S = viewState;
  const last = S.calls.at(-1);
  const recent = last && sceneTime - changedAt < MARK_MS;
  const act = recent && newAct();
  const text = !recent ? '' : act ? copy().acts[rules.config.scenarios.find(({ id }) => id === S.taskId).acts[S.a].id]
    : last.kind === 'sustained' ? t('hold') : last.delta < 0 ? t(last.kind) : '';
  if (mark.textContent !== text) mark.textContent = text;
  mark.toggleAttribute('data-act', Boolean(act));
}

// Coach tips follow the shift's state, whichever input moved it, so a later call never shows the first tip.
function advanceTutorial() {
  if (!tutorial) return;
  const S = kernel.S;
  document.body.classList.toggle('past-tutorial', S.calls.length >= 2 || (S.calls.length === 1 && S.shown > 0));
  if (S.tier === 2 || S.calls.length >= 2 || (S.calls.length === 1 && S.calls[0].kind !== 'passed')) {
    tutorial.skip();
    return;
  }
  if (S.calls.length === 0 && S.shown >= 1) tutorial.actionApplied('wait');
  if (S.calls.length === 1) tutorial.actionApplied('pass');
}

function onState(event, action) {
  elapsed = 0;
  const S = kernel.S;
  if (event === 'reset' || event === 'restore') {
    changedAt = -Infinity;
    feedback = null;
    audio.reset();
    audio.setBed(flow === 'playing' && !S.verdict);
    lastCallCount = S.calls.length;
    hasActed = false;
    mark.classList.remove('stamp');
    calm();
    if (event === 'reset') {
      sceneTime = 0;
      for (const a of Object.values(cast)) a.at = -Infinity;
      document.body.classList.remove('past-tutorial');
      tutorial?.start();
    }
  } else if (flow === 'ready') {
    flow = 'playing';
  }
  const changed = S.calls.length > lastCallCount;
  if (event === 'step') {
    const id = action?.id ?? action;
    const call = changed ? S.calls.at(-1) : null;
    castReaction(id, call);
    const status = G.status();
    const kind = status !== 'playing' ? 'terminal-payoff' : call ? call.delta < 0 ? 'rejected-action' : 'state-change' : 'contact';
    const state = status !== 'playing' ? status : call ? call.delta < 0 ? 'rejected' : call.kind === 'sustained' ? 'held' : 'clear' : 'contact';
    feedback = { id: 'dispatch-' + revision, kind, state, ...(call && { deltas: { trust: call.delta } }) };
    feedbackAt = sceneTime;
  }
  if (changed) {
    changedAt = sceneTime;
    lastCallCount = S.calls.length;
  }
  render();
  if (event === 'step') advanceTutorial();
  if (changed && mark.textContent) {
    mark.classList.remove('stamp');
    void mark.offsetWidth;
    mark.classList.add('stamp');
  }
}

const runtime = createRuntime(presentation.manifest, presentation.identity, (definition) => {
  kernel = window.GAKernel(definition);
  kernel.on(onState);
  return kernel;
}, rules);
const G = runtime.api;
G.env = runtime;
const step = G.step;
G.step = (action) => flow === 'paused' ? false : step(action);
window.__GA__ = G;
const pauseFocus = kernel.pauseFocus(ui.menu, ui.resume, () => choosingShift ? ui['shift-select'] : ui.pause);

function act(id, timed = false) {
  if (flow !== 'playing' || G.status() !== 'playing') return;
  const calls = viewState.calls.length;
  const shown = viewState.shown;
  const actIndex = viewState.a;
  const warnings = viewState.patience;
  hasActed = true;
  if (!G.step(id)) return;
  const occurrence = 'dispatch-' + ++occurrenceId;
  if (!timed) audio.emit({ role: 'ack', occurrence });
  const status = G.status();
  const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[status];
  if (terminal) audio.emit({ role: terminal, occurrence });
  else if (viewState.calls.length > calls) {
    audio.emit({ role: viewState.calls.at(-1).delta > 0 ? 'success' : 'mistake', occurrence });
    if (viewState.a > actIndex || (warnings > 1 && viewState.patience === 1)) audio.emit({ role: 'pressure', occurrence });
  } else if (viewState.shown > shown) audio.emit({ role: 'contact', occurrence });
  if (status !== 'playing') ui.restart.focus({ preventScroll: true });
}

function menu(open) {
  if (open) pauseFocus.remember();
  if (flow === 'ended') choosingShift = open;
  else flow = open ? 'paused' : 'playing';
  if (open) {
    const options = (entries) => entries.map(([value, label]) => {
      const option = element('option', label);
      option.value = value;
      return option;
    });
    ui['shift-select'].replaceChildren(...options(Object.entries(copy().scenarios)));
    ui['tier-select'].replaceChildren(...options([0, 1, 2].map((tier) => [tier, t('tier' + tier)])));
    ui['shift-select'].value = viewState.taskId;
    ui['tier-select'].value = viewState.tier;
  }
  render();
  pauseFocus.show(open, !open);
  if (open) {
    audio.pause();
    ui['shift-select'].focus({ preventScroll: true });
  } else {
    if (G.status() !== 'playing') ui.restart.focus({ preventScroll: true });
    if (!document.hidden) void audio.resume();
  }
}

function restart(ready = false) {
  pauseFocus.show(false);
  choosingShift = false;
  flow = ready ? 'ready' : 'playing';
  if (currentRun) {
    runtime.reset(currentRun);
    render();
  } else G.reset(seed);
  if (viewState.tier === 2) tutorial?.skip();
  if (ready) ui.start.focus({ preventScroll: true });
  else ui.tools.querySelector('[data-primary]')?.focus({ preventScroll: true });
}

function start() {
  if (flow !== 'ready') return;
  flow = 'playing';
  if (!document.hidden) void audio.resume();
  audio.emit({ role: 'ack', occurrence: 'start-' + ++occurrenceId });
  audio.setBed(!document.hidden);
  ui.start.blur();
  render();
}

function timerActive() {
  if (fast || document.hidden || flow !== 'playing' || G.status() !== 'playing') return false;
  const S = viewState;
  if (S.phase === 'ask') return S.tier === 2 || (hasActed && S.shown > 0);
  return hasActed && (S.calls.length > 0 || S.tier === 2);
}

function frame(now) {
  const dt = lastFrame ? Math.max(0, Math.min(100, now - lastFrame)) : 0;
  if (flow === 'playing' || flow === 'ended' && !choosingShift) sceneTime += dt;
  if (timerActive()) {
    elapsed += dt;
    const S = viewState;
    const wait = S.phase === 'ask' ? (S.tier === 2 ? 880 : 1200) : 1000 * Math.min(visible.secondsLeft, rules.waitSeconds);
    if (elapsed >= wait) act('wait', true);
    else if (S.phase !== 'ask') animateClock();
  }
  lastFrame = now;
  updateMark();
  const S = viewState;
  const last = S.calls.at(-1);
  const playing = G.status() === 'playing';
  drawing.paint(sceneTime, { cast, locale: lang, status: G.status(), feedback, feedbackAt,
    age: sceneTime - changedAt, ok: last?.delta > 0, stopped: last?.kind === 'sustained',
    paused: flow === 'paused' || choosingShift,
    talking: playing && visible.phase === 'ask' && visible.claims.length > 0,
    ringing: playing && flow === 'playing' && visible.phase === 'ask' && !visible.claims.length && S.tier !== 2 });
  requestAnimationFrame(frame);
}

ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  tutorial.setStrings(copy());
  render();
};
ui.sound.onclick = async () => {
  sound = !sound;
  const occurrence = 'sound-' + ++occurrenceId;
  const enabled = await audio.setEnabled(sound);
  if (enabled && sound) audio.emit({ role: 'ack', occurrence });
  render();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.pause();
  else if (flow === 'playing' && !choosingShift) void audio.resume();
});
window.addEventListener('pagehide', ({ persisted }) => {
  if (persisted) audio.pause();
  else void audio.dispose();
});
ui.pause.onclick = ui['change-shift'].onclick = () => menu(true);
ui.resume.onclick = () => menu(false);
ui.start.onclick = start;
ui.restart.onclick = () => restart();
ui.reset.onclick = ui['end-reset'].onclick = () => restart(true);
ui['start-shift'].onclick = () => {
  const split = Object.entries(presentation.manifest.env.tasks.splits)
    .find(([, { from, to }]) => seed >= from && seed <= to);
  const [name, { from }] = split ?? ['showcase', presentation.manifest.env.tasks.splits.showcase];
  currentRun = { seed: split ? seed : from + seed % 10000, split: name,
    difficulty: Number(ui['tier-select'].value), scenario: ui['shift-select'].value };
  restart();
};
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') {
    if (flow === 'playing') menu(true);
    else if (flow === 'paused' || choosingShift) menu(false);
    return;
  }
  if (flow === 'ready' && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    start();
    return;
  }
  if ((flow === 'paused' || flow === 'ended') && event.key.toLowerCase() === 'r') { restart(true); return; }
  if (flow !== 'playing' || event.target.matches('button,select,input') && ['Enter', ' '].includes(event.key)) return;
  const key = event.key.toLowerCase();
  const id = { enter: 'pass', ' ': 'wait', a: 'arm' }[key] ?? (/^[1-3]$/.test(key) ? visible.checks[key - 1]?.id : undefined);
  if (id && G.legalActions().some((action) => action.id === id)) {
    event.preventDefault();
    act(id);
  }
});

await Promise.all(languages.map(async (locale) => {
  const response = await fetch('./i18n/' + locale + '.json');
  if (!response.ok) throw new Error('Locale unavailable: ' + locale);
  localeTables.set(locale, await response.json());
}));
G.reset(seed);
tutorial = createTutorial({ script: presentation.tutorial, strings: copy(), onReplay: restart });
window.__GA_READY__ = true;
requestAnimationFrame(frame);
