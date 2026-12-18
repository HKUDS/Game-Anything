import presentation from './presentation.js';
import { createDuel } from './duel.mjs';
import witness from './structure-witness.json' with { type: 'json' };
import { createPackAudio } from './audio/mixer.mjs';
import palette from './audio/cues.mjs';
import { createGauge, createHallPainter, paintCertificate, paintGlyph } from './scene.js';
import { content, newLook, presentation as effects } from './art-look.js';
import { cardRole } from './look-roles.mjs';

const byId = (id) => document.getElementById(id);
const text = (id, value) => { byId(id).textContent = value; };
const { manifest } = presentation;
const rules = window.GAME_RULES;
const { config } = rules;
const { api: G, kernel } = createDuel(manifest, { id: manifest.id, version: manifest.version, digest: 'browser' }, window.GAKernel, rules, witness);
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) || 1;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const hall = createHallPainter(byId('hall-canvas'));
const gauge = createGauge(byId('meter-canvas'));
const look = newLook();
// The true-peak meter consumes one 48 kHz master, regardless of the device default.
const audio = createPackAudio(palette, { sampleRate: 48000 });
for (const [method, role, selector] of [
  ['surface', 'duel-seal', '#target-ticket, #lock'],
  ['surface', 'duel-dialog', '#ready, #menu, #end'],
  ['meter', 'duel-readout', '.score, #work, #heat'],
  ['hint', 'duel-prompt', '#hint'],
  ['hint', 'duel-label', '.nameplate'],
]) for (const element of document.querySelectorAll(selector)) look[method]({ role, element });

let lang = query.get('lang') === 'en' ? 'en' : 'zh-CN';
let mode = 'ready';
let lastChange = -1;
let frozenAt = performance.now();
// Start the presentation clock at zero, independent of asset loading time.
let frozenDuration = frozenAt;
let sound = false;
let dirty = true;
let lastRival = [];
let settledTurn = -1;
let tested;
let placementOrigin;
let tableEvent, playerAction;
const playTime = (now = performance.now()) => (frozenAt ?? now) - frozenDuration;
const dictionaries = {};
const t = (key, values = {}) => dictionaries[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const formats = new Map(manifest.i18n.locales.map(locale =>
  [locale, new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })]));
const number = (value) => formats.get(lang).format(value);
const socket = (index) => index === 0 ? 'A' : 'B';
const metric = (value) => [number(value), t('unit')].filter(Boolean).join(' ');
const cueFor = (S) => S.level + 1 === config.beats.length ? 'final' :
  S.events.includes('target-changed') || S.reveal === 'turn' ? 'turn' : S.level === 3 ? 'entry' : '';
const verdictFor = (S) => S.reveal === 'final' ? S.winningMarks === rules.marksNeeded ? 'won' : 'lost' : null;
const cardName = (rule) => content.require(cardRole(rule)).noun[lang];

window.__GA__ = G;
window.__GA_READY__ = false;
window.__GA_ART_STAGE__ = () => ({ scene: 'duel-table', subjects: [gauge.subject(), ...hall.subjects()].filter(Boolean) });
window.__GA_LIFE__ = () => ({ actors: [...hall.subjects(), gauge.subject()].filter(Boolean) });

function setMode(next) {
  const now = performance.now();
  if (next === 'ready') {
    frozenAt = now;
    frozenDuration = now;
  } else if (next === 'paused') frozenAt ??= now;
  else if (frozenAt !== null) {
    frozenDuration += now - frozenAt;
    frozenAt = null;
  }
  mode = root.dataset.gaState = next;
  syncAudio();
}

function syncAudio() {
  if (mode === 'paused' || document.hidden) audio.pause();
  else if (mode === 'playing') void audio.resume();
}

function createCard(card, id, bench, legal, coached, work) {
  const element = document.createElement(card ? 'button' : 'div');
  element.className = 'fitting';
  if (!card) return look.surface({ role: 'duel-card', element, state: 'spent' });
  element.classList.add('ga-button');
  element.type = 'button';
  element.dataset.gaCard = '';
  element.dataset.gaAction = element.dataset.gaWorldObject = id;
  element.dataset.rule = card.rule;
  if (coached) element.dataset.coached = '';
  element.disabled = !legal;
  const glyph = document.createElement('canvas');
  glyph.className = 'fitting-icon';
  glyph.setAttribute('aria-hidden', 'true');
  paintGlyph(glyph, card.rule);
  const name = document.createElement('strong');
  name.textContent = cardName(card.rule);
  const amount = document.createElement('span');
  amount.className = 'part-value';
  const list = card.inputs.flat();
  const poolingCopies = card.rule === 'K3' && card.copies > 1 &&
    rules.config.slots.K3.parameters.reducer === 'divide by independent count';
  amount.textContent = card.rule !== 'K3' ? list.map(number).join('+') :
    list.every((value) => value === list[0]) ? number(list[0]) + '×' + list.length : number(list[0]) + '≠' + number(list[1]);
  const sources = document.createElement('span');
  sources.className = 'part-sources';
  if (poolingCopies) sources.textContent = t('sourceCount', { count: list.length / card.copies });
  const projected = rules.place(bench.groups, card);
  const forecast = document.createElement('span');
  forecast.className = 'part-preview';
  forecast.dataset.gaPreview = '';
  forecast.textContent = projected ? '→ ' + number(rules.readBoard(projected)) : '—';
  const cost = document.createElement('span');
  cost.dataset.gaDelta = 'benches.0.work';
  cost.dataset.gaValue = String(-card.cost);
  cost.textContent = socket(card.socket) + ' −' + card.cost;
  forecast.append(cost);
  const lastUse = legal && !bench.hand.some((other) => other && other !== card && other.rule === card.rule &&
    other.cost <= bench.work - card.cost && rules.place(projected, other));
  const limit = document.createElement('span');
  limit.className = 'part-limit';
  if (lastUse) {
    limit.dataset.gaLimit = bench.work + '/' + work;
    limit.textContent = limit.dataset.gaLimit;
  }
  const accessibleAmount = [amount.textContent, sources.textContent].filter(Boolean).join(', ');
  element.setAttribute('aria-label', t('card', { join: name.textContent, amount: accessibleAmount, socket: socket(card.socket),
    cost: card.cost, preview: projected ? metric(rules.readBoard(projected)) : '' }));
  element.append(glyph, name, amount, forecast, limit);
  if (poolingCopies) {
    element.dataset.sources = '';
    element.append(sources);
  }
  element.onclick = () => act(id);
  return look.surface({ role: 'duel-card', contentRole: cardRole(card.rule), element,
    state: !legal ? 'unavailable' : coached ? 'coached' : 'available', variant: card.rule });
}

function tableCard(card) {
  const canvas = document.createElement('canvas');
  canvas.className = 'played';
  canvas.dataset.rule = card.rule;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', cardName(card.rule));
  paintGlyph(canvas, card.rule);
  return canvas;
}

const decidingCard = (placed) => (placed.findLast(({ card }) => card.rule === 'K4') ?? placed.at(-1))?.card;

function groups(id, bench, visible, previous = [], circuit = 'open') {
  const node = byId(id);
  const newPlacement = placementOrigin && id === 'own-groups';
  if (!visible) {
    node.setAttribute('aria-label', previous.length ? t('rival') : t('closed'));
    if (previous.length) {
      node.replaceChildren(...previous.map(({ card }) => {
        const canvas = tableCard(card);
        if (settledTurn === kernel.S.turn) {
          canvas.classList.add('landing');
          canvas.style.setProperty('--from-y', '-58px');
        }
        return canvas;
      }));
    } else {
      node.innerHTML = '<span class="played card-back"></span><span class="played card-back"></span>';
    }
    return;
  }
  node.removeAttribute('aria-label');
  const placed = bench.placed;
  const lead = decidingCard(placed);
  node.replaceChildren(...bench.groups.map((group, i) => {
    const tile = document.createElement('div');
    tile.className = 'socket';
    const label = document.createElement('b');
    label.setAttribute('aria-label', t('socket', { name: socket(i) }));
    label.textContent = socket(i) + ' ' + (Array.isArray(group) ? group.map(number).join('+') : number(group));
    tile.append(label);
    for (const entry of placed.filter(({ card }) => card.socket === i)) {
      const canvas = tableCard(entry.card);
      if (newPlacement && entry === placed.at(-1)) canvas.classList.add('landing');
      if (entry.card === lead && id === 'own-groups') canvas.dataset.conducts = circuit;
      tile.append(canvas);
    }
    return tile;
  }));
  if (newPlacement && !reduced.matches) {
    const landed = node.querySelector('.landing');
    if (landed) {
      const rect = landed.getBoundingClientRect();
      landed.style.setProperty('--from-x', (placementOrigin.x - rect.x) + 'px');
      landed.style.setProperty('--from-y', (placementOrigin.y - rect.y) + 'px');
    }
  }
}

function updateResult(S, status) {
  const [own, rival] = S.benches;
  const last = S.record.at(-1);
  const lead = own.score > rival.score || own.score === rival.score && own.error < rival.error - 1e-9;
  const cause = own.score < S.quota ? 'lossQuota' : !lead ? 'lossCause' :
    !last.seal ? 'lossFinal' : 'lossSeal';
  text('result-title', t(status === 'won' ? 'win' : status === 'lost' ? 'loss' : 'draw'));
  byId('end').querySelector('[data-ga-cause]').textContent = t(status === 'won' ? 'winCause' :
    status === 'lost' ? cause : 'drawCause');
  if (status === 'lost') byId('end').querySelector('[data-ga-cause]').prepend(
    t('marks') + ' ' + S.winningMarks + '/' + rules.marksNeeded + ' · ');
  text('tally', t('tally', { yours: own.score, theirs: rival.score }));
  text('tie-errors', t('errors', { yours: metric(own.error), theirs: metric(rival.error) }));
  text('last-reading', t('reveal', { own: metric(last.readings[0]), rival: metric(last.readings[1]),
    margin: metric(last.errors[1] - last.errors[0]) }));
  paintCertificate(byId('result-art'), status);
}

function eventAtSeat(S) {
  const verdict = verdictFor(S);
  const move = S.last;
  const placement = move?.seat === 0 && move.kind === 'connect';
  if (S.finished || !verdict && !placement) return null;
  const card = verdict ? S.benches[0].placed.find(({ card }) => card.rule === 'K4')?.card : move.card;
  const seat = byId('own-groups').children[card?.socket ?? 0].getBoundingClientRect();
  const stage = byId('hall-canvas').getBoundingClientRect();
  return effects.event({
    id: 'move-' + S.turn,
    objectRole: 'duel-terminal',
    ...(card && { sourceRole: cardRole(card.rule) }),
    at: { x: seat.left + seat.width / 2 - stage.left, y: seat.bottom - stage.top + 13 },
    ...(verdict ? { kind: 'terminal-payoff', state: verdict, cueId: 'verdict' } :
      { kind: 'transfer', cueId: 'transfer', deltas: { transfer: S.benches[0].reading - move.from } }),
  });
}

function update() {
  dirty = false;
  const S = kernel.S;
  const beat = config.beats[S.level];
  const [own, rival] = S.benches;
  const status = G.status();
  const playing = status === 'playing';
  audio.setVolume(.56 + beat.tension * .22);
  audio.setBed(mode === 'playing' && playing && S.reveal !== 'final' && !beat.rest.active);
  const revealed = Boolean(S.reveal || !playing);
  const record = S.record.at(-1);
  const targetChanged = S.events.includes('target-changed');
  const firstFit = S.round === 0 && S.turn === 1 && !own.hand[0];
  const tip = S.turn === 0 || firstFit || !S.reveal && rules.practiceTrial(S) && !(own.tried & (own.tried - 1));
  const bands = rules.bandsFor(S);
  const points = rules.grade(own.reading, S.target, bands);
  const circuit = !playing ? status === 'won' ? 'powered' : 'tripped'
    : !revealed ? tested?.result ?? 'open' : S.reveal === 'final'
      ? verdictFor(S) === 'won' ? 'charged' : 'stalled'
      : (beat.required ? record.seal : record.points[0] > 0) ? 'charged' : 'stalled';
  const legal = new Set(G.legalActions().map(({ id }) => id));
  root.lang = lang;
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-ga-copy]')) element.textContent = t(element.dataset.gaCopy);
  for (const id of ['pause', 'resume', 'reset', 'start', 'locale', 'lock']) text(id, t(id === 'locale' ? 'language' : id));
  text('details-label', t('details'));
  text('result-details', t('details'));
  text('ready-goal', t('goal'));
  text('ready-title', t('title'));
  text('menu-title', t('paused'));
  text('restart', t('again'));
  text('end-reset', t('back'));
  byId('locale').dataset.gaLocaleSwitch = lang === 'en' ? 'zh-CN' : 'en';
  const soundButton = byId('sound');
  soundButton.textContent = '♪';
  soundButton.title = t(sound ? 'mute' : 'sound');
  soundButton.setAttribute('aria-label', soundButton.title);
  soundButton.setAttribute('aria-pressed', String(sound));
  byId('arena').inert = mode === 'ready' || mode === 'paused';
  byId('ready').hidden = mode !== 'ready';
  byId('menu').hidden = mode !== 'paused';
  byId('pause').hidden = mode !== 'playing' || !playing;
  byId('rack').hidden = !playing;
  byId('end').hidden = playing;
  text('heat', (S.level + 1) + ' / ' + config.beats.length);
  byId('heat').setAttribute('aria-label', t('level', { act: beat.act.at(-1), n: S.level + 1 }));
  text('own-label', t('reading'));
  text('target-label', t('target'));
  text('reward-label', t(revealed ? 'points' : 'award'));
  text('own-reading', metric(own.reading));
  text('target-value', targetChanged ? number(record.target) + ' → ' + metric(S.target) : metric(S.target));
  text('lock-points', beat.rest.active ? '—' : '+' + (revealed ? record.points[0] : points));
  for (const [side, bench, label] of [[0, own, 'you'], [1, rival, 'rival']]) {
    const node = byId(side ? 'rival-score' : 'own-score');
    const reading = revealed && side ? metric(bench.reading) + ' · ' : '';
    const lastPoints = record?.points[side] ? ' (+' + record.points[side] + ')' : '';
    node.textContent = reading + bench.score + lastPoints;
    node.setAttribute('aria-label', t(label) + ' · ' + node.textContent + ' ' + t('points'));
    node.title = t(label) + ' · ' + bench.score + ' ' + t('points');
  }
  text('work', '◇ ' + own.work + '/' + S.work);
  byId('work').hidden = revealed;
  byId('work').dataset.gaMax = S.work;
  byId('work').setAttribute('aria-label', t('work', { left: own.work, max: S.work }));
  byId('arena').dataset.reveal = S.reveal ?? '';
  byId('arena').dataset.finished = String(!playing);
  byId('arena').dataset.cue = cueFor(S);
  byId('arena').dataset.circuit = circuit;
  const piece = byId('tested-piece');
  piece.hidden = revealed || !tested?.card || !tested.result;
  if (!piece.hidden) {
    paintGlyph(piece, tested.card.rule);
    piece.dataset.conducts = circuit;
  }
  for (const id of ['lock', 'undo', 'continue']) {
    const button = byId(id);
    button.hidden = !playing || (id === 'lock' ? revealed : id === 'undo' ? !legal.has(id) : !revealed);
    button.disabled = !legal.has(id);
  }
  const marks = byId('win-marks');
  const warning = byId('score-warning');
  marks.hidden = S.reveal !== 'final' || !playing;
  marks.dataset.gaLevel = S.winningMarks >= rules.marksNeeded ? 'ok' : 'danger';
  warning.hidden = S.winningMarks >= rules.marksNeeded;
  text('marks-label', t('marks'));
  text('marks-value', S.winningMarks + '/' + rules.marksNeeded);
  text('score-warning', t('missingMarks'));
  text('final-heat', '· ' + config.rounds);
  const heat = t('deal', { n: S.heat + 1, total: beat.heats.length });
  text('detail-rules', t('rules'));
  text('detail-round', byId('heat').getAttribute('aria-label') + ' · ' + heat);
  text('detail-cards', [...new Set(own.hand.filter(Boolean).map(({ rule }) => t(rule)))].join(' · '));
  text('detail-phase', S.reveal === 'final' ? t('final') : S.reveal === 'turn' ? t('turn') :
    beat.rest.active ? t('practice') : beat.required ? t('seal', { n: own.seals[S.level], total: beat.required }) : '');
  text('detail-note', targetChanged ? t('hold', { before: metric(record.target), after: metric(S.target) }) :
    S.reveal === 'practice' ? t('review') : S.reveal ? t('reveal', { own: metric(record.readings[0]),
      rival: metric(record.readings[1]), margin: metric(record.errors[1] - record.errors[0]) }) :
    t('tolerance', { error: number(bands.at(-1)) }));
  groups('own-groups', own, true, [], circuit);
  groups('rival-groups', rival, revealed, settledTurn === S.turn ? lastRival : []);
  tableEvent = eventAtSeat(S);
  if (!playing) {
    updateResult(S, status);
    return;
  }
  const hand = byId('hand');
  const hint = byId('hint');
  hint.hidden = !tip;
  delete hint.dataset.gaPrompt;
  delete hint.dataset.gaConfirmed;
  if (S.turn === 0) hint.dataset.gaPrompt = 'card-0';
  if (firstFit) hint.dataset.gaConfirmed = 'card-0';
  hint.textContent = firstFit ? t('confirm') + ' ' + t('next') :
    S.turn === 0 ? t('goal') + ' ' + t('first', { join: t('K1') }) : t('preview');
  hand.setAttribute('aria-label', t('hand'));
  hand.replaceChildren(...own.hand.map((card, slot) => createCard(card, 'card-' + slot, own,
    legal.has('card-' + slot), S.turn === 0 && slot === 0, S.work)));
  text('continue', t(S.reveal === 'final' ? 'result' : 'continue'));
  if (legal.has('undo')) {
    text('undo', t('undo', { n: config.practiceUndos - own.undos }));
    const preview = document.createElement('span');
    preview.dataset.gaPreview = '';
    const delta = document.createElement('span');
    delta.dataset.gaDelta = 'benches.0.work';
    delta.dataset.gaValue = own.placed.at(-1).card.cost;
    delta.textContent = ' +' + delta.dataset.gaValue + ' ◇';
    preview.append(delta);
    byId('undo').append(preview);
  }
}

function focusAction(preferred) {
  const action = preferred && byId(preferred);
  const fallback = byId('rack').querySelector('[data-coached]:not(:disabled), button:not([hidden]):not(:disabled)');
  ((action && !action.disabled && !action.hidden ? action : null) ?? fallback)?.focus({ preventScroll: true });
}

function show(next, focus) {
  setMode(next);
  update();
  if (focus) byId(focus).focus();
  else focusAction();
}

let audioEpisode = 0, soundChange = 0;
function audioImpact(id, occurrence) {
  byId(id).dataset.gaAudioOccurrence = occurrence;
}

function restart(next) {
  G.reset(seed);
  byId('details').open = false;
  byId('end').querySelector('details').open = false;
  show(next, next === 'ready' ? 'start' : null);
}

function act(id) {
  if (mode !== 'playing' || G.status() !== 'playing') return;
  const control = [...document.querySelectorAll('[data-ga-action]')].find((node) => node.dataset.gaAction === id);
  const keyboard = control?.matches(':focus-visible');
  const { round, level } = kernel.S;
  const isCard = id.startsWith('card-');
  placementOrigin = isCard ? control?.getBoundingClientRect() : null;
  if (!G.step(id)) { placementOrigin = null; return; }
  if (id === 'lock') settledTurn = kernel.S.turn;
  else if (kernel.S.round !== round) lastRival = [];
  update();
  placementOrigin = null;
  const S = kernel.S;
  const occurrence = audioEpisode + '/move-' + S.turn;
  const emit = (role, material, intensity) => audio.emit({ occurrence, role, material, intensity });
  emit('ack');
  const verdict = verdictFor(S);
  if (verdict && !S.finished) {
    audioImpact('marks-value', occurrence);
    emit(verdict === 'won' ? 'win' : 'loss');
  } else if (isCard) {
    audioImpact('own-reading', occurrence);
    emit('contact', 'card-seat');
  }
  else if (id === 'undo') {
    // A practice undo consumes one of the limited retries.
    audioImpact('own-reading', occurrence);
    emit('mistake', 'card-miss');
  } else if (id === 'lock' && !config.beats[level].rest.active) {
    audioImpact('lock-points', occurrence);
    if (S.record.at(-1).points[0] > 0) emit('success', 'card-score');
    else emit('mistake', 'card-miss');
  }
  if (S.level !== level && config.beats[S.level].act !== config.beats[level].act ||
      S.events.includes('target-changed')) {
    emit('pressure', undefined, config.beats[S.level].tension);
  }
  if (G.status() !== 'playing') {
    // Paint the result seal in the input frame, together with the result panel.
    paint(performance.now());
    byId('restart').focus();
  }
  else if (keyboard) focusAction(isCard ? 'lock' : kernel.S.reveal ? 'continue' : null);
}

kernel.on((event, action) => {
  if (event !== 'step') playerAction = undefined;
  else if (action.id === 'continue' || kernel.S.last?.seat === 0) playerAction = action.id;
  dirty = true;
  lastChange = event === 'step' ? playTime() : -1;
  const S = kernel.S;
  if (event !== 'step') tested = null;
  else if (S.last?.seat === 0) {
    tested = S.last.kind === 'lock' ? { card: decidingCard(S.benches[0].placed),
      count: S.record.length, sealRequired: Boolean(config.beats[S.level].required) } : null;
  } else if (tested && S.record.length > tested.count) {
    const { points, seal } = S.record.at(-1);
    tested.result = (tested.sealRequired ? seal : points[0] > 0) ? 'charged' : 'stalled';
  }
  if (event !== 'step' || S.last?.seat === 0 && S.last.kind === 'lock') {
    lastRival = [];
    settledTurn = -1;
  }
  if (event !== 'step') {
    audioEpisode++;
    audio.reset();
    if (mode === 'paused' || document.hidden) audio.pause();
  }
  if (event === 'step' && S.last?.seat === 1 && S.last.kind === 'connect') lastRival = S.benches[1].placed.slice();
});
byId('locale').onclick = () => {
  lang = lang === 'en' ? 'zh-CN' : 'en';
  query.set('lang', lang);
  history.replaceState(null, '', '?' + query);
  update();
};
byId('sound').dataset.gaAudio = 'mute';
byId('sound').onclick = () => {
  sound = !sound;
  const change = ++soundChange;
  const occurrence = audioEpisode + '/sound-' + change;
  void audio.setEnabled(sound).then((enabled) => {
    if (!enabled || !sound || change !== soundChange) return;
    audioImpact('sound', occurrence);
    audio.emit({ role: 'ack', occurrence });
  });
  update();
};
byId('start').onclick = () => {
  show('playing');
  const occurrence = audioEpisode + '/opening';
  audioImpact('target-value', occurrence);
  audio.emit({ role: 'ack', occurrence });
};
byId('pause').onclick = () => { byId('details').open = false; show('paused', 'resume'); };
byId('resume').onclick = () => show('playing', 'pause');
byId('reset').onclick = byId('end-reset').onclick = () => restart('ready');
byId('restart').onclick = () => {
  restart('playing');
  const occurrence = audioEpisode + '/retry';
  audioImpact('target-value', occurrence);
  audio.emit({ role: 'ack', occurrence });
};
for (const id of ['lock', 'undo', 'continue']) byId(id).onclick = () => act(id);
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('resize', () => { dirty = true; });

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
  const { key } = event;
  if (mode === 'paused' && key === 'Tab') {
    const buttons = [...byId('menu').querySelectorAll('button')];
    const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement !== edge) return;
    (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
  } else if (mode === 'ready' && (key === 'Enter' || key === ' ') && document.activeElement === byId('start')) byId('start').click();
  else if (key === 'Escape' && mode === 'playing') byId('pause').click();
  else if (key === 'Escape' && mode === 'paused') byId('resume').click();
  else if (mode === 'paused' && key.toLowerCase() === 'r') byId('reset').click();
  else if ('1234'.includes(key) && key.length === 1 && !byId('details').open) act('card-' + (Number(key) - 1));
  else return;
  event.preventDefault();
});

function paint(timestamp) {
  if (dirty) update();
  const time = playTime(timestamp), S = kernel.S;
  const age = lastChange < 0 ? Infinity : Math.max(0, time - lastChange);
  const status = G.status(), cue = cueFor(S);
  const [own, rival] = S.benches;
  const bands = rules.bandsFor(S);
  const revealed = S.reveal || status !== 'playing';
  const previous = S.events.includes('target-changed') ? S.record.at(-1).target : undefined;
  const common = { time, playerAction, reduced: reduced.matches, age, last: S.last, cue, turn: S.turn };
  hall.draw({ ...common, level: S.level + 1, verdict: status === 'playing' ? null : status, event: tableEvent });
  gauge.draw({ ...common, reading: own.reading, target: S.target, bands, previous,
    points: rules.grade(own.reading, S.target, bands), rival: revealed ? rival.reading : undefined, result: status });
}

function frame(timestamp) {
  paint(timestamp);
  requestAnimationFrame(frame);
}

await Promise.all(manifest.i18n.locales.map(async (locale) => {
  const response = await fetch('./i18n/' + locale + '.json');
  if (!response.ok) throw new Error('Locale could not load: ' + locale);
  dictionaries[locale] = await response.json();
}));
Object.assign(byId('win-marks').dataset, { gaMax: rules.marksNeeded, gaTarget: rules.marksNeeded, gaDue: config.rounds });
G.reset(seed);
show('ready', 'start');
window.__GA_READY__ = true;
requestAnimationFrame(frame);
