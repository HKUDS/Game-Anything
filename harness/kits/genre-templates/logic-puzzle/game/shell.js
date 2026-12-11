// Browser shell adapted from the shared genre template shell for a three-wire bench.
import { geometry, paintScene } from './scene.js';
import { look, plugIcon, variant } from './art-look.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { createTutorial } from './tutorial.mjs';
import presentation from './presentation.js';

const playTime = window.GAPlayTime ?? (() => performance.now());
const $ = (selector) => document.querySelector(selector);
const ui = Object.fromEntries(['stage', 'objects', 'settings', 'stats', 'news', 'end', 'menu', 'pause', 'resume',
  'reset', 'restart', 'locale', 'sound', 'hint', 'hints', 'workbar', 'budget', 'operation', 'hint-note', 'new-layout', 'board-description']
  .map((id) => [id, $('#' + id)]));
const canvas = $('#signals');
const ctx = canvas.getContext('2d');
const audio = createPackAudio(cues);
const kernel = window.GAKernel(window.GAME_RULES);
const G = kernel.api;
const { view } = kernel.def;
const query = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const copy = {};
window.__GA_ART_STAGE__ = () => ({ scene: 'wire-bench', subjects: tester ? [
  { ...tester, layer: canvas },
  ...Array.from(ui.objects.querySelectorAll('[data-ga-world-object]'), (layer) => ({
    id: layer.dataset.gaWorldObject, kind: 'target', bounds: layer.getBoundingClientRect().toJSON(), layer,
  })),
] : [] });
// The tester's painted pose is already one of the shared life states (idle, work, celebrate, fail).
window.__GA_LIFE__ = () => ({ version: 1, actors: tester ? [{
  id: tester.id, role: 'npc', x: tester.root.x, y: tester.bounds.y, height: tester.bounds.height,
  pose: tester.pose, state: tester.pose, revision: poseRevision, action: effect?.id ?? null,
}] : [] });

const wires = 'ABC';
const plugs = ['straight', 'cross-top', 'cross-bottom'];
const TEST_ICON = 3;

let seed = (Number(query.get('seed')) >>> 0) || 1;
const requestedLanguage = query.get('lang');
const openingLanguage = document.documentElement.lang === 'en' ? 'en' : 'zh-CN';
let lang = ['en', 'zh-CN'].includes(requestedLanguage) ? requestedLanguage : openingLanguage;
let muted = true;
// Hints cost one move per level and can be switched off in the settings bar.
let hintsOn = query.get('hints') !== 'off';
let paused = false;
let guide;
let guideStep = 0;
let hint = 0;
let layout;
let start = 0;
let pauseTime = 0;
let effect = null;
let resultFocus = false;
let tester;
let poseRevision = 0;
let boardPaint;
let paintKey = 0;
let reducedClear;
let previous;
let audioClick = false;
const terminalAudio = { won: 'win', lost: 'loss', draw: 'draw' };

window.__GA__ = G;
window.__GA_READY__ = false;
const t = (key, values = {}) => (copy[lang]?.[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const fill = (el, value) => { el.textContent = value; };

function draw() {
  if (!boardPaint) return;
  const now = paused ? pauseTime : playTime();
  const age = effect ? now - effect.at : Infinity;
  const time = Math.max(0, (now - start) / 1000);
  ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
  tester = paintScene(ctx, layout, boardPaint,
    { viewport: layout, time, reducedMotion: reduced.matches, locale: lang }, paintKey, effect, age);
}

function audioState() {
  const state = document.documentElement.dataset.gaState;
  const quiet = paused || document.hidden || state === 'paused' || state === 'ready';
  if (quiet) audio.pause();
  else if (!muted) void audio.resume();
  audio.setBed(!quiet && G.status() === 'playing');
}

function react(action, prior) {
  const S = kernel.S;
  const status = G.status();
  const failed = status === 'lost' ? receiptsFor(S).indexOf(false) : -1;
  const round = failed >= 0 ? failed : prior.round;
  const board = S.boards[round];
  const resolved = S.receipts[round] ?? S.pieces;
  const probes = view.inspect(board, resolved);
  const fault = probes.find(({ ok }) => !ok);
  const probe = fault ?? probes.at(-1);
  const connector = action.type === 'wire';
  const tested = S.receipts.length > prior.round;
  const terminal = terminalAudio[status];
  const cue = terminal ? status : !S.ok ? 'rejected' : tested ? 'passed' : connector ? 'contact' : 'spent';
  const kind = terminal ? 'terminal-payoff' : !S.ok ? 'rejected-action' :
    tested ? 'transfer' : connector ? 'contact' : 'state-change';
  const slot = tested || !S.ok ? probe?.socket ?? resolved.length : resolved.length - (connector ? .5 : 0);
  const fraction = Math.max(.5, slot) / board.slots.length;
  const occurrence = String(S.turn);
  effect = { at: playTime(), ok: S.ok, id: action.id, occurrence, kind, cue,
    state: terminal ? status : S.ok ? 'pass' : 'fail', fraction, lane: probe?.lane ?? 1, piece: action.piece };
  if (audioClick) {
    audio.emit({ role: 'ack', occurrence });
    if (terminal) audio.emit({ role: terminal, occurrence });
    else {
      if (connector) audio.emit({ role: 'contact', occurrence });
      if (!S.ok) audio.emit({ role: 'mistake', occurrence });
      else if (tested || probes.some(({ ok, socket }) => ok && socket === resolved.length) && connector) {
        audio.emit({ role: 'success', occurrence });
      }
      if (!tested && prior.left > 3 && S.left <= 3) audio.emit({ role: 'pressure', occurrence });
    }
  }
  clearTimeout(reducedClear);
  if (reduced.matches) reducedClear = setTimeout(draw, 1085);
}

// Change in moves left after this action, from the same rules applied to a copy of the state.
function movesDelta(id) {
  const action = G.legalActions().find((entry) => entry.id === id);
  if (!action) return null;
  const after = JSON.parse(JSON.stringify(kernel.S));
  kernel.def.apply(after, action);
  return after.left - kernel.S.left;
}

function preview(parent, value, copy, attrs = {}) {
  const note = document.createElement('span');
  for (const [key, val] of Object.entries({ ...attrs, 'data-ga-preview': '' })) note.setAttribute(key, val);
  look.hint({ role: 'wire-preview', element: note, state: value < 0 ? 'cost' : 'gain' });
  const claim = document.createElement('span');
  claim.dataset.gaDelta = 'left';
  claim.dataset.gaValue = String(value);
  claim.textContent = copy;
  note.append(claim);
  parent.append(note);
  return note;
}

function button(id, parent, { icon, x, width } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'ga-button';
  el.dataset.gaAction = id;
  el.title = id === 'undo' || id === 'wait' ? t('turnCost') : t(id);
  if (icon !== undefined) {
    el.dataset.gaWorldObject = id;
    el.setAttribute('aria-describedby', 'board-description');
    el.classList.add('plug');
    el.style.left = x + 'px';
    el.style.width = width + 'px';
    if (icon >= 0) el.append(plugIcon(icon));
  }
  look.surface({ role: icon === undefined ? 'wire-panel' : 'wire-connector', element: el, state: 'open' });
  const label = document.createElement('span');
  label.textContent = t(id);
  el.append(label);
  el.onclick = () => act(id);
  parent.append(el);
  // Most moves cost the one move shown beside the meter. A move that closes the board shows its own
  // outcome just under the object, where the next board's fresh moves arrive.
  const delta = movesDelta(id);
  const described = [el.getAttribute('aria-describedby')].filter(Boolean);
  if (delta === -1) described.push('step-cost');
  else if (delta !== null) {
    const note = preview(icon === undefined ? ui.operation : ui.objects, delta,
      t('nextBoard', { n: (delta > 0 ? '+' : '') + delta }), { id: 'note-' + id, class: 'plug-note measure' });
    if (icon !== undefined) {
      note.style.left = el.style.left;
      note.style.width = el.style.width;
    }
    described.push(note.id);
  }
  if (described.length) el.setAttribute('aria-describedby', described.join(' '));
  return el;
}

function focusAction(id) {
  const target = ui.stage.querySelector(`[data-ga-action="${id}"]`) ??
    ui.objects.querySelector('button') ?? ui.hint;
  target?.focus({ preventScroll: true });
}

function act(id) {
  if (paused || G.status() !== 'playing') return;
  const keyboard = document.activeElement?.matches(':focus-visible');
  resultFocus = keyboard;
  if (stepFromControl(id) && keyboard && G.status() === 'playing') focusAction(id);
  resultFocus = false;
}

function stepFromControl(id) {
  audioClick = true;
  try { return G.step(id); }
  finally { audioClick = false; }
}

function showHints(board, pieces) {
  const details = hint ? view.advice(board, pieces) : null;
  const witness = details?.witness;
  ui.hint.hidden = !hintsOn;
  ui.hint.setAttribute('aria-expanded', String(hint > 0));
  fill(ui.hint, t(hint === 3 ? 'hintClose' : hint ? 'hintMore' : 'hint'));
  ui['hint-note'].hidden = !hint || G.status() !== 'playing';
  if (hint === 1) fill(ui['hint-note'], witness ? t('where', witness) : t('whereDone'));
  if (hint === 2) fill(ui['hint-note'], witness ? t('why', { ...witness, lane: witness.lane + 1, wire: wires[witness.want] }) : t('howTest'));
  if (hint === 3) fill(ui['hint-note'], details.move === 'undo' ? t('howUndo') :
    details.move === 'test' ? t('howTest') : t('how', { move: t(details.move) }));
  return witness;
}

function lossReason(S) {
  for (const [index, receipt] of S.receipts.entries()) {
    const board = S.boards[index];
    if (receipt.length < board.slots.length) return t('openLoss', { board: index + 1 });
    const fault = view.inspect(board, receipt).find(({ ok }) => !ok);
    if (fault) return t('wireLoss', { board: index + 1, bay: fault.socket,
      want: wires[fault.want], actual: wires[fault.actual] });
  }
  return t('lossReason');
}

function receiptsFor(S) {
  return S.boards.map((board, i) => {
    const receipt = S.receipts[i];
    return receipt ? receipt.length === board.slots.length && view.inspect(board, receipt).every(({ ok }) => ok) : null;
  });
}

function redraw() {
  const S = kernel.S;
  const status = G.status();
  const playing = status === 'playing';
  const won = status === 'won';
  const receipts = receiptsFor(S);
  const failed = status === 'lost' ? receipts.indexOf(false) : -1;
  const visibleRound = failed >= 0 ? failed : S.round;
  const board = S.boards[visibleRound];
  const pieces = failed >= 0 ? S.receipts[visibleRound] : S.pieces;
  const witness = showHints(board, pieces);
  const { width, height } = ui.stage.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  layout = geometry(width, height, board.slots.length, pieces.length);
  layout.dpr = dpr;
  const orders = view.trace(board, pieces);
  const probes = view.inspect(board, pieces);

  document.documentElement.lang = lang;
  document.title = t('title');
  const labels = { '#mast h1': 'title', '.subtitle': 'subtitle', '.goal': goalKey(), '#pause': 'pause', '#locale': 'language',
    '#hints': hintsOn ? 'hintsOn' : 'hintsOff',
    '#sound': muted ? 'sound' : 'mute', '#menu h2': 'paused', '#resume': 'resume', '#reset': 'restart',
    '#restart': 'repeat', '#new-layout': 'nextSeed', '#end h2': won ? 'win' : 'loss' };
  for (const [selector, key] of Object.entries(labels)) fill($(selector), t(key));
  ui.sound.setAttribute('aria-pressed', String(!muted));
  ui.hints.setAttribute('aria-pressed', String(hintsOn));
  ui.pause.disabled = !playing;
  ui.objects.inert = paused || !playing;
  ui.workbar.inert = paused || !playing;
  ui.settings.inert = paused;
  ui.stage.dataset.status = G.status();
  ui.workbar.hidden = !playing;
  ui.end.hidden = playing;
  ui.menu.hidden = !paused;
  ui.news.hidden = !S.notice || !playing || !!hint;
  ui.news.dataset.tone = S.notice && !S.ok ? 'danger' : 'success';
  fill(ui.news, S.notice ? t(S.notice) : '');
  fill($('#end [data-ga-cause]'), won ? t('winReason') : lossReason(S));
  fill($('#tally'), t('finishedCount', S));

  ui.stats.replaceChildren();
  const boardNumber = document.createElement('span');
  boardNumber.className = 'measure';
  boardNumber.textContent = t('bench', { round: visibleRound + 1, total: S.target });
  look.surface({ role: 'wire-panel', element: boardNumber });
  ui.stats.append(boardNumber);
  const remaining = document.createElement('span');
  remaining.className = 'measure remaining';
  remaining.dataset.gaMeter = 'left';
  remaining.dataset.gaMin = '0';
  remaining.dataset.gaMax = String(board.limit);
  remaining.dataset.low = String(S.left <= 3);
  look.meter({ role: 'wire-budget', element: remaining, state: S.left <= 3 ? 'warning' : 'normal' });
  remaining.textContent = t('left', { left: S.left });
  const gauge = document.createElement('i');
  gauge.className = 'gauge';
  gauge.style.setProperty('--fill', S.left / board.limit);
  remaining.prepend(gauge);

  ui.objects.replaceChildren();
  ui.operation.replaceChildren();
  ui.budget.replaceChildren();
  if (playing) {
    const legal = G.legalActions();
    const plugs = legal.filter(({ type }) => type === 'wire' || type === 'check');
    const { gap, buttonWidth, controlX } = layout;
    for (const [index, action] of plugs.entries()) {
      const x = controlX + (index - (plugs.length - 1) / 2) * (buttonWidth + gap);
      button(action.id, ui.objects, { icon: action.piece ?? TEST_ICON, x, width: buttonWidth });
    }
    for (const { id, type } of legal) {
      if (type === 'undo' || type === 'wait') button(id, ui.operation);
    }
    ui.budget.append(remaining);
    preview(ui.budget, -1, t('stepCost'), { id: 'step-cost', class: 'step-cost' });
  }

  const reads = board.checks.map(([bay, lane, want]) => {
    const probe = probes.find((item) => item.socket === bay && item.lane === lane);
    return t('boardRead', { bay, lane: lane + 1, wire: wires[want] }) + ' ' +
      t(probe ? probe.ok ? 'checkOk' : 'checkBad' : 'checkPending');
  });
  const hardware = board.slots.map((mask, i) => t('bayChoices', { bay: i + 1,
    choices: plugs.filter((_, piece) => mask & (1 << piece)).map((id) => t(id)).join(lang === 'en' ? ', ' : '、'),
  }));
  fill(ui['board-description'], [t('wireDiagram'), ...hardware, ...reads].join(' '));
  // Set on the root so the shared run controls outside #stage can sit in the emptied tray, clear of the tester.
  for (const [key, val] of Object.entries({
    '--tray-top': layout.controlsY + 'px', '--status-top': layout.controlsY + (layout.short ? 100 : 104) + 'px',
    '--bench-top': layout.y + 'px', '--board-margin': layout.x + 'px',
  })) {
    document.documentElement.style.setProperty(key, val);
  }
  for (const element of document.querySelectorAll('#mast h1, #mast .subtitle, #mast .goal')) {
    look.surface({ role: 'wire-mast', element });
  }
  for (const element of [ui.end, ui.menu, ...ui.settings.children, ui.hint, ui.restart, ui['new-layout']]) {
    look.surface({ role: 'wire-panel', element });
  }
  look.hint({ role: 'wire-notice', element: ui.news, state: S.ok ? 'pass' : 'fail' });
  look.hint({ role: 'wire-notice', element: ui['hint-note'] });
  boardPaint = { board, orders, probes, hint: witness, state: { pieces }, status, variant, receipts,
    labels: { bays: t('baysTitle'), source: t('inputs') } };
  paintKey++;
  draw();
  if (resultFocus && !playing) ui.restart.focus({ preventScroll: true });
}

// After the taught click the goal line names the next goal until the teach beat ends.
function goalKey() {
  return guideStep > 0 && kernel.S.turn <= 2 && G.status() === 'playing' ? 'next' : 'goal';
}

function restart(newSeed = seed) {
  seed = newSeed;
  paused = false;
  G.reset(seed);
}

kernel.on((event, action) => {
  hint = 0;
  if (event === 'step') {
    poseRevision++;
    react(action, previous);
  } else {
    effect = null;
    clearTimeout(reducedClear);
    audio.reset();
    audioState();
    start = playTime();
    if (event === 'reset') {
      paused = false;
      guideStep = 0;
    }
  }
  const S = kernel.S;
  previous = { round: S.round, left: S.left };
  redraw();
  if (event === 'reset') guide?.start();
  else if (event === 'restore' && S.turn > 0) {
    guideStep = presentation.tutorial.steps.length;
    guide?.skip();
  }
  else if (event === 'step') {
    if (guide?.actionApplied(action.id)) {
      guideStep++;
      fill($('.goal'), t(goalKey()));
    }
    if (kernel.S.turn > 2 && guideStep < presentation.tutorial.steps.length) guide?.skip();
  }
  document.body.classList.toggle('past-tutorial', kernel.S.turn > 2);
});

function pause(next) {
  if (G.status() !== 'playing') return;
  const now = playTime();
  if (next) pauseTime = now;
  else {
    const duration = now - pauseTime;
    start += duration;
    if (effect) effect.at += duration;
  }
  paused = next;
  audioState();
  redraw();
  (paused ? ui.resume : ui.pause).focus();
}

ui.locale.onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  const id = document.activeElement?.dataset.gaAction;
  redraw();
  guide?.setStrings(copy[lang]);
  if (id) focusAction(id);
};
ui.sound.onclick = async () => {
  muted = !muted;
  const requested = !muted;
  const enabled = await audio.setEnabled(requested);
  if (requested && !muted && !enabled) muted = true;
  audioState();
  redraw();
};
ui.pause.onclick = () => pause(true);
ui.resume.onclick = () => pause(false);
ui.restart.onclick = ui.reset.onclick = () => {
  restart();
  focusAction(presentation.tutorial.steps[0].action);
};
ui['new-layout'].onclick = () => {
  const next = ((seed + 1) >>> 0) || 1;
  query.set('seed', String(next));
  history.replaceState(null, '', '?' + query);
  restart(next);
  focusAction(presentation.tutorial.steps[0].action);
};
// Opening a hint level spends a move through the same rules as Pass; closing it is free.
ui.hint.onclick = () => {
  if (paused || !hintsOn || G.status() !== 'playing') return;
  if (hint === 3) { hint = 0; redraw(); return; }
  const level = hint + 1;
  const pass = G.legalActions().find(({ idle }) => idle);
  if (!pass || !stepFromControl(pass.id)) return;
  if (G.status() !== 'playing') return;
  hint = level;
  redraw();
};
ui.hints.onclick = () => {
  hintsOn = !hintsOn;
  hint = 0;
  query.set('hints', hintsOn ? 'on' : 'off');
  history.replaceState(null, '', '?' + query);
  redraw();
};
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') pause(!paused); });
window.addEventListener('resize', redraw);
reduced.addEventListener('change', () => {
  clearTimeout(reducedClear);
  if (effect && reduced.matches) reducedClear = setTimeout(draw, Math.max(0, 1085 - (playTime() - effect.at)));
  draw();
});
window.addEventListener('ga:run-state', audioState);
document.addEventListener('visibilitychange', audioState);
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) void audio.dispose();
});
if (query.get('sound') === 'on') document.addEventListener('pointerdown', (event) => {
  if (muted && !ui.sound.contains(event.target)) void ui.sound.onclick();
}, { once: true });

function frame() {
  if (!paused && !document.hidden && !reduced.matches) draw();
  requestAnimationFrame(frame);
}

for (const locale of ['en', 'zh-CN']) {
  const response = await fetch('./i18n/' + locale + '.json');
  if (!response.ok) throw new Error('Could not load locale: ' + locale);
  copy[locale] = await response.json();
}
restart();
guide = createTutorial({ script: presentation.tutorial, strings: copy[lang], onReplay: () => restart(),
  keepClear: () => [{ left: layout.x, right: layout.x + layout.bw, top: layout.y, bottom: layout.y + layout.bh }],
});
window.__GA_READY__ = true;
performance.mark('ga:first-playable-frame');
requestAnimationFrame(frame);
