import { content, look, newLook, presentation } from './art-look.js';
import style from './art-settings.js';

const { column, row, width, height, destinations, firstObstruction, spread } = window.GAME_RULES.geometry;
export const clock = false;
export const quotaKey = 'quotaSurvey';
export const roundKey = 'surveyRound';
export const winKey = 'surveyWon';
export const lossKey = 'surveyMiss';
export const opening = () => '';

let preview = null;
const resultLook = newLook();
let event;
let posed;
let slip;
let keep = [];
window.__GA_ART_STAGE__ = () => posed?.stage;
window.__GA_LIFE__ = () => posed?.life;
// Board squares the tutorial cue must leave visible: the screen, its landing square and the move squares.
window.__GA_KEEP_CLEAR__ = () => keep;
document.documentElement.dataset.gaTurn = 'round';

// Three layouts: wide (board centred, notebook right), phone portrait (notebook below) and short
// landscape (board right, header and notebook in the left column). Touch squares stay at least
// 52 px so each 44 px move target keeps an 8 px gap to its neighbour.
function field({ w, h, phone }) {
  const short = !phone && h < 560;
  const tile = Math.max(19, Math.floor(short ? Math.min(w * .46 / width, (h - 24) / height, 88)
    : Math.min(phone ? (w - 20) / width : (w - 320) / width, h * .59 / height, 88)));
  const boardW = tile * width, boardH = tile * height;
  const x = short ? Math.round(w - boardW - Math.max(16, (w - boardW) * .06)) : Math.round((w - boardW) / 2);
  const y = Math.round(short ? (h - boardH) / 2 : phone ? Math.min(Math.max(198, h * .279), h - boardH - 112) : (h - boardH) * .62);
  const point = (cell) => [x + (column(cell) + .5) * tile, y + (row(cell) + .5) * tile];
  return { x, y, tile, point, boardW, boardH, w, h, phone, short, right: x + boardW, bottom: y + boardH };
}
const SHORT = { left: 18, slip: 172, dispatch: 202, news: 220, card: 256 };

export function view({ S, layout, status, t, button, label, legal, tutorial }) {
  preview = null;
  const f = field(layout);
  document.querySelector('#news').style.top = f.phone ? (f.bottom + 100) + 'px' : f.short ? SHORT.news + 'px' : '';
  if (status !== 'playing') {
    const tally = [t('siteResults'), t('finishedCount', S), t('failedCount', S)].join(' · ');
    document.querySelector('#site-results').setAttribute('aria-label', tally);
    return;
  }
  look.meter({ role: 'readout', element: label(t('subtitle'), f.short ? { x: SHORT.left, y: SHORT.slip } : { x: f.phone ? f.x + 2 : f.x - 25, y: f.phone ? f.y - 24 : f.y + 23 },
    { style: 'site-slip', attrs: { 'data-ga-copy': 'subtitle' } }) });
  const unit = ['A', 'B'][S.part];
  const center = f.x + f.boardW / 2;
  const commandY = f.phone ? f.bottom + 44 : f.bottom + 48;
  const occluded = S.team.some((cell) => firstObstruction(S.board, cell, S.clearance).cell >= 0);
  const angular = spread(S.team, S.board.marker) >= S.minimum;
  const hint = S.part < 2 ? t('drive', { unit }) : t(occluded ? 'blockedPair' : angular ? 'readyPair' : 'nearPair');
  look.hint({ role: 'label', element: label(hint, f.short ? { x: SHORT.left, y: SHORT.dispatch } : { x: f.phone ? f.x : center, y: commandY }, { style: 'dispatch' }) });
  if (S.part < 2) {
    const choices = destinations(S.board, S.team, S.part);
    for (const [id, cell] of Object.entries(choices)) {
      if (!legal.has(id)) continue;
      const [x, y] = f.point(cell);
      const isHold = id === 'wait';
      const description = isHold ? t('stay', { unit }) : t('land', { unit, direction: t(id) });
      const prompted = tutorial && ((S.turn === 0 && id === 'east') || (S.turn === 1 && id === 'south'));
      const target = button(id, isHold ? '' : t('stepLeft', { unit }), { x, y, w: f.tile - 8 },
        { style: prompted ? 'tile guide-target' : 'tile', hot: prompted, label: description });
      if (!isHold) {
        const steps = target.querySelector('span');
        steps.className = 'steps';
        steps.dataset.gaLimit = '1/1';
        const pair = S.team.slice();
        pair[S.part] = cell;
        const angle = spread(pair, S.board.marker);
        const bearing = document.createElement('b');
        bearing.dataset.gaPreview = '';
        bearing.className = angle < S.minimum ? 'bearing narrow' : 'bearing';
        // Whole degrees, rounded down, so a shown value at the minimum always passes.
        bearing.textContent = Math.floor(angle) + '°';
        target.append(look.meter({ role: 'readout', element: bearing }));
      }
      look.hint({ role: 'control', element: target });
      target.onpointerenter = target.onfocus = () => { preview = cell; };
      target.onpointerleave = target.onblur = () => { if (preview === cell) preview = null; };
    }
  } else {
    const [x, y] = f.point(S.board.marker);
    const fix = button('record', t('fixChip'), { x, y, w: f.tile - 8 }, { hot: true, label: t('record') + ' · ' + content.require('site-marker').noun[document.documentElement.lang], style: 'tile capture' });
    const gain = Number(!occluded && angular);
    const tally = document.createElement('b');
    tally.dataset.gaPreview = '';
    const delta = document.createElement('i');
    delta.dataset.gaDelta = 'good';
    delta.dataset.gaValue = String(gain);
    delta.textContent = '+' + gain;
    tally.append(delta);
    fix.querySelector('span').append(' ', tally);
    look.hint({ role: 'control', element: fix });
    look.hint({ role: 'control', element: button('wait', t('pass'), f.short ? { x: f.x - 22, y: SHORT.dispatch } : { x: f.right, y: commandY }, { object: false, style: 'pass' }) });
  }

  const book = notebook(f);
  const legend = ['terrainLow', 'terrainHigh', 'terrainPad', 'terrainSweep'];
  for (const [i, key] of legend.entries()) {
    const { x, y, size } = book.items[i];
    look.surface({ role: 'plate', element: label(t(key), { x: x + size / 2 + 8, y }, { style: 'legend' }) });
  }
  const note = label('', book.note, { style: 'field-note' });
  const advice = document.createElement('span');
  advice.textContent = t('rule', { min: S.minimum });
  note.append(advice);
  look.surface({ role: 'plate', element: note });
}

// The survey notebook beside the board: a key drawn from the real terrain tiles, then the crew's rule.
function notebook(f) {
  if (f.phone || f.short) {
    const card = f.short ? { x: SHORT.left, y: SHORT.card, w: f.x - SHORT.left - 24, h: 116 }
      : { x: f.x, y: f.bottom + 128, w: f.boardW, h: 116 };
    const items = [0, 1, 2, 3].map((i) => ({ x: card.x + 22 + (i % 2) * card.w / 2,
      y: card.y + 22 + Math.floor(i / 2) * 30, size: 22 }));
    return { card, items, note: { x: card.x + 10, y: card.y + 90 } };
  }
  const card = { x: f.right + 34, y: f.y + 34, w: Math.max(150, Math.min(f.w - f.right - 34 - 30, 290)), h: 258 };
  const items = [0, 1, 2, 3].map((i) => ({ x: card.x + 34, y: card.y + 52 + i * 40, size: 30 }));
  return { card, items, note: { x: card.x + 14, y: card.y + 222 } };
}

const box = (x, y, width, height) => ({ x, y, width, height });
const centered = (x, y, w, h = w) => box(x - w / 2, y - h / 2, w, h);
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
const unitPhase = (age, duration) => Math.min(1, Math.max(0, age / duration));

function tile(at, size, terrain, seed) {
  look.tile({ role: 'site-tile', footprint: centered(...at, size), seed, elevation: terrain,
    state: ['floor', 'pad', 'low', 'high'][terrain] });
}

function logEntry(renderer, at, size, state) {
  renderer.meter({ role: 'site-log', box: centered(...at, size), state });
}

function resultStrip(S, dpr, state) {
  const canvas = document.querySelector('#site-results');
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || (slip?.results === S.results && slip.w === w && slip.h === h && slip.dpr === dpr)) return;
  slip = { results: S.results, w, h, dpr };
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  resultLook.frame(ctx, { viewport: { w, h }, time: 0, reducedMotion: true }, [state, S.results], () => {
    resultLook.surface({ role: 'site-result', box: box(0, 0, w, h), state });
    const columns = Math.max(1, Math.ceil(S.results.length / 2));
    const left = Math.min(108, w * .37), gap = (w - left - 8) / columns;
    S.results.forEach((ok, i) => logEntry(resultLook, [left + (i % columns + .5) * gap,
      h * (i < columns ? .29 : .71)], Math.min(30, gap - 5), ok ? 'recorded' : 'missed'));
  }, () => {});
}

export function paint(ctx, { S, config, layout, time, motion, status, effect, age, effectAge }) {
  const f = field(layout), scale = f.tile / 80, playing = status === 'playing';
  const frame = { viewport: { w: f.w, h: f.h }, time, reducedMotion: !motion, locale: document.documentElement.lang };
  const scene = style.site, pad = f.phone ? 6 : 13;
  const bounds = box(0, 0, f.w, f.h);
  const board = box(f.x - pad, f.y - pad, f.boardW + 2 * pad, f.boardH + 2 * pad);
  const subjects = [], actors = [];
  look.frame(ctx, frame, S.board.terrain, () => {
    look.background({ role: 'site-distance', bounds, area: board, variant: scene });
    look.surface({ role: 'site-board', box: board });
    S.board.terrain.forEach((terrain, index) => tile(f.point(index), f.tile, terrain, index));
  }, () => {
    look.background({ role: 'site-air', bounds, area: board, variant: scene });
    const size = f.phone ? 16 : 21, start = f.phone ? f.x : f.x - config.rounds * (size + 5) - 19;
    const logY = f.phone ? f.bottom + 75 : f.short ? SHORT.slip - size / 2 : f.y + 56;
    for (let i = 0; i < config.rounds; ++i) {
      logEntry(look, [start + size / 2 + i * (size + 5), logY + size / 2], size,
        i < S.results.length ? (S.results[i] ? 'recorded' : 'missed') : i === S.round ? 'current' : 'pending');
    }
    if (playing) {
      const { card, items } = notebook(f);
      look.surface({ role: 'site-notebook', box: box(card.x, card.y, card.w, card.h) });
      items.slice(0, 3).forEach(({ x, y, size }, i) => tile([x, y], size, [2, 3, 1][i], 0));
      look.hint({ role: 'site-sweep', box: centered(items[3].x, items[3].y, items[3].size) });
    }

    const [screen, next] = S.board.sweep.map(f.point);
    const travel = playing ? 0 : 1 - (1 - unitPhase(age, 340)) ** 3;
    look.link({ role: 'site-track', points: [screen, next], width: scale });
    if (playing) look.hint({ role: 'site-sweep', box: centered(...next, f.tile * .70) });
    look.entity({ role: 'site-screen', at: lerp(screen, next, travel), size: scale });

    const marker = f.point(S.board.marker);
    if (playing) {
      const cells = S.team.slice();
      if (preview !== null && S.part < 2) cells[S.part] = preview;
      const parallel = spread(cells, S.board.marker) < S.minimum;
      for (const cell of cells) {
        const from = f.point(cell), stop = firstObstruction(S.board, cell, S.clearance);
        look.link({ role: 'site-bearing', points: [from, lerp(from, marker, stop.at)],
          width: (preview === null ? 2 : 3) * scale, seed: cell, state: stop.cell >= 0 ? 'blocked' : parallel ? 'narrow' : 'clear' });
      }
      if (S.part < 2) for (const [id, cell] of Object.entries(destinations(S.board, S.team, S.part))) {
        if (id === 'wait') continue;
        const clear = firstObstruction(S.board, cell, S.clearance).cell < 0;
        const hot = S.turn === 0 && id === 'east' || S.turn === 1 && id === 'south';
        look.hint({ role: 'site-landing', at: f.point(cell), size: scale, state: hot ? 'guided' : clear ? 'clear' : 'blocked' });
      }
    }

    const fresh = effect && S.turn > 0 && (!motion || age < 900);
    for (const [unit, cell] of S.team.entries()) {
      const moving = effect && !effect.newRound && S.lastMark?.unit === unit && motion;
      const u = unitPhase(age, 410), here = f.point(cell);
      const [x, y] = moving ? lerp(f.point(S.lastMark.from), here, u*u*(3-2*u)) : here;
      const mood = !fresh ? 'idle' : effect.newRound ? (effect.good ? 'celebrate' : 'fail')
        : S.lastMark?.unit === unit ? (effect.id === 'wait' ? 'react' : 'walk') : 'idle';
      const id = unit ? 'rover-b' : 'rover-a';
      look.entity({ role: 'site-rover', id, at: [x, y], size: scale, variant: unit, state: mood,
        active: unit === S.part && playing, spent: playing ? S.part > unit : null, phase: motion ? unitPhase(age, 900) : 1 });
      const height = 38 * scale, root = { x, y: y + 18 * scale }, face = centered(x, y - 10 * scale, 15 * scale, 9 * scale);
      subjects.push({ id, kind: 'actor', layer: ctx.canvas, height, root, face, bounds: centered(x, y, 46 * scale, height),
        contact: { point: root, surface: root } });
      actors.push({ id, role: 'player', height, x, y: face.y, depth: y, state: mood, revision: S.turn,
        action: mood === 'idle' ? null : effect.id });
    }
    look.entity({ role: 'site-marker', at: marker, size: scale, state: playing && S.part === 2 ? 'active' : 'idle' });
    subjects.push({ id: 'marker', kind: 'target', layer: ctx.canvas, bounds: centered(...marker, 50 * scale) });
    if (effect && S.lastMark) {
      // Settlement feedback stays at the prism where the fix was attempted, across board replacement.
      const at = f.point(effect.marker ?? S.lastMark.to);
      if (event?.effect !== effect || event.x !== at[0] || event.y !== at[1]) {
        const kind = !playing ? 'terminal-payoff' : effect.newRound ? (effect.good ? 'state-change' : 'rejected-action') : 'contact';
        event = { effect, x: at[0], y: at[1], cue: presentation.event({ id: S.turn + '-' + effect.id, kind,
          objectRole: effect.newRound ? 'site-marker' : 'site-rover', at: { x: at[0], y: at[1] },
          state: !playing ? status : effect.good ? 'clear' : 'blocked' }) };
      }
      const cue = presentation.sample(event.cue, effectAge, !motion);
      if (cue) look.effect(cue);
    } else event = undefined;
  });
  posed = { stage: { scene: 'site-' + S.round, subjects }, life: { actors, depthBasis: 'screen-y' } };
  keep = playing ? [...S.board.sweep, ...(S.part < 2 ? Object.values(destinations(S.board, S.team, S.part)) : [])]
    .map((cell) => {
      const [x, y] = f.point(cell), half = f.tile / 2;
      return { left: x - half, top: y - half, right: x + half, bottom: y + half };
    }) : [];
  if (!playing) resultStrip(S, layout.dpr, status);
}
