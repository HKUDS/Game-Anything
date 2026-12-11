import { createCast, depth } from './cast.js';
import { content, look, presentation } from './art-look.js';
import style from './art-settings.js';

export const quotaKey = 'quotaBoard';
export const roundKey = 'boardShift';
export const firstAction = 'place-1-0';
export const winKey = 'boardWin';
export const lossKey = 'boardMiss';
export const opening = ({ locale }) => locale.tip;

const isWater = style.slots.pieces === 'pipe';
const isBridge = style.slots.pieces === 'beam';
const icons = style.slots.symbols;
// The same three people work every theme: the installer lays pieces, the storekeeper hands out stock and the
// groundskeeper waits at the far end for the test.
const CREW = ['installer', 'storekeeper', 'groundskeeper'];
const siteCast = {
  opening: [
    { speaker: 'storekeeper', to: 'installer', line: 'siteReady' },
    { speaker: 'installer', to: 'storekeeper', line: 'newRoute' },
  ],
  bark: { speaker: 'groundskeeper', line: 'siteReady' },
  reply: (S) => S.turn === 2 && /^place-1-/.test(S.last),
};
let speak;
let latest;
let stage;
let top = 200;
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;

function detail(parent, text, attrs = {}) {
  const span = document.createElement('span');
  span.textContent = text;
  for (const [key, value] of Object.entries(attrs)) span.setAttribute(key, value);
  parent.append(span);
  return look.hint({ role: 'site-note', element: span, state: 'normal' });
}
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n);

// Desktop runs the route left to right with the two materials either side of each joint. Phones run it top to
// bottom with the materials above and below, so every named piece keeps a 44px target and an 8px gap. A short
// landscape screen keeps the desktop board, packs the rows tighter and moves the crew onto the far hill.
function geometry({ w, h, phone }, n) {
  if (!phone && h < 500) {
    const R = 56, my = top + 24 + R, k = 40;
    const x0 = 190, last = w - 290, col = (last - x0) / (n - 1);
    const lamp = last + 130;
    return {
      vertical: false, short: true, w, h, R, col, my, k, node: 13,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      start: [46, my], end: [lamp, my],
      chip: (x, y, kind) => [x + (kind ? 63 : -63), y], chipW: 100,
      undo: () => [w - 72, my + R],
      test: () => [w - 72, my - R],
      feet: top - 2,
      crew: [[w - 150, top - 2], [w - 100, top - 2], [w - 50, top - 2]],
    };
  }
  if (!phone) {
    const R = Math.min(118, h * .148);
    const my = Math.max(h * .535, top + R + 44);
    const span = Math.min(w * .56, 780);
    const col = span / (n - 1);
    const x0 = w / 2 - span / 2;
    const k = Math.min(92, h * .115);
    const start = [x0 - Math.min(150, col * .6), my], end = [x0 + span + Math.min(156, col * .66), my];
    const feet = Math.min(h - 54, my + R + 22 + 14 + 4 + 46 + k);
    return {
      vertical: false, w, h, R, col, my, k, node: 17, start, end, feet,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      chip: (x, y, kind) => [x + (kind ? 68 : -68), y], chipW: 100,
      undo: (x, y) => [x, y - 56],
      // Below the lowest row of pieces so the last joint's heavy piece never sits under the button.
      test: ([x, y]) => [x, y + R + 64],
      crew: [[Math.max(70, start[0] - 54), feet], [Math.max(150, start[0] + 34), feet], [end[0] - 160, feet]],
    };
  }
  if (h < 740) {
    // Short phones keep the route left to right and show each choice as a 44px cost token beside its joint.
    // The news line above may wrap to two lines here, so the board starts below that reserve.
    const R = 54, my = top + 18 + 24 + R, x0 = 112, col = (w - 2 * x0) / (n - 1);
    const feet = h - 6;
    return {
      vertical: false, narrow: true, w, h, R, col, my, k: 44, node: 9,
      p: (c, r) => [x0 + c * col, my + (r - 1) * R],
      start: [24, my], end: [w - 24, my],
      chip: (x, y, kind) => [x + (kind ? 35 : -35), y], chipW: 44,
      undo: () => [24, my - R],
      test: () => [w - 70, my + R + 59],
      feet,
      crew: [[20, feet], [52, feet], [84, feet]],
    };
  }
  const k = Math.min(50, h * .06);
  const feet = h - 22;
  const powerY = top + 26;
  const L = Math.min(116, (w - 158) / 2);
  // Leave a prompt's height between the power row and the first pieces.
  const c0 = powerY + 130;
  const V = Math.max(74, Math.min(92, (feet - k - 30 - 108 - c0) / (n - 1)));
  const lampY = c0 + V * (n - 1) + 108;
  return {
    vertical: true, w, h, R: L, col: V, my: c0 + V * (n - 1) / 2, k, node: 9,
    p: (c, r) => [w / 2 + (r - 1) * L, c0 + c * V],
    start: [w / 2, powerY], end: [w / 2, lampY],
    chip: (x, y, kind) => [x, y + (kind ? 37 : -37)], chipW: Math.min(92, L - 10),
    // Undo sits in an empty neighbouring lane beside the last joint, where that column's pieces used to be.
    undo: (x, y) => [x === w / 2 ? x - L : w / 2, y - 30],
    test: ([x, y]) => [x + 98, y],
    feet,
    crew: [[26, feet], [72, feet], [118, feet]],
  };
}

// The subtitle introduces the game on the ready card and the first screen; once building starts the header keeps
// only the title, the goal and the job numbers.
function subtitle(locale, started) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let line = heading.nextElementSibling;
    if (!line?.matches('.site-subtitle')) {
      line = document.createElement('p');
      line.className = 'site-subtitle';
      line.dataset.gaCopy = 'subtitle';
      heading.after(line);
    }
    if (line.textContent !== locale.subtitle) line.textContent = locale.subtitle;
    line.hidden = started && heading.matches('#mast h1');
  }
}

export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal, cues }) {
  subtitle(locale, S.turn > 0 || S.round > 0);
  const nouns = ['site-light', 'site-heavy'].map((role) => content.require(role).noun[document.documentElement.lang]);
  if (status !== 'playing') { speak = null; return; }
  speak = createCast(label, cues, t, siteCast);
  const left = Math.max(0, config.moves[S.tier] - S.moves);
  if (!S.review) {
    const spare = S.budget - S.cost;
    stat(t('budget', S), { style: 'budget', meter: { min: 0, max: S.budget, threshold: S.budget + 1, fail: 'above',
      now: S.cost, key: 'cost', title: t('budget', { cost: '', budget: '' }).replace(/[\s/]+$/, ''),
      warn: spare < config.cost[1] ? '!' : '' } });
  }
  stat(t('moves', { n: left }), { style: left <= 2 ? 'low' : '' });
  stat(t('stars', { n: S.stars }));
  const mast = Math.ceil(document.querySelector('#mast').getBoundingClientRect().bottom);
  document.documentElement.style.setProperty('--news-top', mast + 6 + 'px');
  top = mast + (layout.phone ? 56 : 12);
  const g = geometry(layout, config.length);
  // On phones the tutorial toggle shares the power row with the wait button instead of covering the header.
  document.documentElement.style.setProperty('--board-top', Math.round(g.start[1] - 22) + 'px');
  if (!g.vertical && !g.short && !g.narrow) {
    // The pieces carry their material names, so only the lamp at the far end needs a word.
    label(content.require('site-destination').noun[document.documentElement.lang], { x: g.end[0], y: g.end[1] + 52 }, { style: 'endpoint' });
  }
  if (S.review) {
    const passed = Boolean(S.lastGrade.stars);
    const [x, y] = g.p(Math.floor((config.length - 1) / 2), 0);
    label(passed ? t(isBridge ? 'bridgeLive' : isWater ? 'pipesLive' : 'relaysLive') + ' · ' + '★'.repeat(S.lastGrade.stars)
      : t(S.notice), g.narrow ? { x: g.w / 2, y: top + 8 } : g.short ? { x: g.p(1, 2)[0] + g.col / 2, y: g.p(0, 2)[1] }
      : { x: g.vertical ? g.w / 2 : x + g.col / 2, y: y - (g.vertical ? 46 : 58) },
      { style: 'verdict ' + (passed ? 'pass' : 'fail') });
    const next = button('next', t('boardNext'), { x: g.test(g.end)[0], y: g.test(g.end)[1] },
      { style: 'primary-control', hot: true, symbol: '→' });
    const preview = detail(next, '', { 'data-ga-preview': '', class: 'action-sub' });
    detail(preview, t('boardShift', { round: Math.min(config.rounds, S.round + 1), total: config.rounds }));
  } else {
    const current = S.path.length;
    for (const id of legal) {
      if (!id.startsWith('place-')) continue;
      const [, rowText, kindText] = id.split('-');
      const row = Number(rowText), kind = Number(kindText);
      const [x, y] = g.chip(...g.p(current, row), kind);
      const prompt = tutorial && row === 1 && kind === S.turn;
      const cost = config.cost[kind];
      const piece = button(id, g.narrow ? '' : nouns[kind], { x, y, w: g.chipW },
        { style: 'piece ' + (kind ? 'heavy' : 'light'), hot: prompt, symbol: g.narrow ? icons[kind] : null,
          label: t('piece', { name: nouns[kind], row: row + 1, cost }),
          prompt: prompt ? t(S.turn === 0 ? 'first' : 'next') : null });
      detail(detail(piece, '', { 'data-ga-preview': '' }), signed(cost), { 'data-ga-delta': 'cost', 'data-ga-value': String(cost) });
    }
    if (legal.has('undo')) {
      const last = S.path.at(-1);
      const [x, y] = g.undo(...g.p(current - 1, last.row));
      const undo = button('undo', g.narrow ? '' : t('undo'), { x, y, w: g.narrow ? 44 : undefined },
        { style: 'piece undo', symbol: '↶', label: t('undo') });
      const back = -config.cost[last.kind];
      detail(detail(undo, '', { 'data-ga-preview': '' }), signed(back), { 'data-ga-delta': 'cost', 'data-ga-value': String(back) });
    }
    if (legal.has('test')) {
      const [x, y] = g.test(g.end);
      const test = button('test', t('test'), { x, y }, { style: 'primary-control test', hot: current === config.length, symbol: '▶' });
      const preview = detail(test, '', { 'data-ga-preview': '', class: 'action-sub' });
      detail(preview, '★ 0–1', { 'data-ga-delta': 'good', 'data-ga-value': '0..1' });
    }
  }
  const [wx, wy] = g.vertical ? [56, g.start[1]] : g.short ? [36, g.h - 28]
    : g.narrow ? [g.w - 50, g.h - 28] : [g.w - 70, g.h - 50];
  button('wait', t('waitBoard'), { x: wx, y: wy, w: g.short ? 64 : undefined }, { style: 'idle', object: false });
}

export function overlay(type, element, style = '') {
  if (type === 'stat') return look.meter({ role: 'site-counter', element, variant: style,
    state: element.dataset.gaLevel === 'danger' || style === 'low' ? 'warning' : 'normal' });
  if (type === 'action' && /^piece /.test(style)) return look.surface({ role: 'site-piece', element, state: style.split(' ')[1] });
  if (type === 'label') return look.hint({ role: 'site-note', element, variant: style,
    state: style.startsWith('verdict ') ? style.split(' ')[1] : 'normal' });
  if (type === 'action') return look.hint({ role: 'site-control', element, variant: style });
  return look.surface({ role: 'site-panel', element, variant: type });
}

function scenery(g, length) {
  const { w, h } = g;
  look.background({ role: 'site-landscape', bounds: { x: 0, y: 0, width: w, height: h },
    horizon: g.short ? top : h * .29, variant: style.slots.terrain,
    vertical: g.vertical, start: g.start, end: g.end,
    polygon: [g.p(0, 0), g.p(length - 1, 0), g.p(length - 1, 2), g.p(0, 2)] });
  const trees = g.vertical
    ? [[.04, .29], [.96, .37], [.01, .62], [.99, .62], [.04, .91], [.96, .94]]
    : [[.025, .36], [.09, .34], [.94, .34], [.99, .37], [.03, .96], [.96, .97]];
  for (const [i, [x, y]] of trees.entries()) {
    look.entity({ role: 'site-prop', kind: 'tree', at: [w * x, h * y], size: Math.min(w, h) * (.048 + i % 3 * .008), state: 'idle' });
  }
  if (!g.vertical && !g.short && !g.narrow) {
    look.entity({ role: 'site-prop', kind: 'bench', at: [w * .74, h * .305], size: 23, state: 'idle' });
    const [x, y] = g.crew[1];
    for (const [i, contentRole] of ['site-light', 'site-heavy'].entries()) {
      look.entity({ role: 'site-prop', kind: 'stock', contentRole, at: [x + 65 + 88 * i, y - 14],
        size: 24 + i * 4, state: 'idle' });
    }
  }
}

function route(g, S, config, status) {
  const building = !S.review && status === 'playing';
  const live = !building && Boolean(S.lastGrade.stars);
  const failed = !building && !live;
  const current = S.path.length;
  const weak = S.path.findIndex(({ row, kind }, col) => S.board[col][row] && !kind);
  const cause = S.notice === 'tooWeak' ? weak : Math.max(0, current - 1);
  const path = [g.start, ...S.path.map(({ row }, col) => g.p(col, row))];
  if (current === config.length) path.push(g.end);

  if (building) {
    for (let col = Math.max(0, current - 1); col < config.length - 1; col++) {
      for (let row = 0; row < 3; row++) {
        if (col < current && S.path[col].row !== row) continue;
        for (let next = Math.max(0, row - 1); next <= Math.min(2, row + 1); next++) {
          look.link({ role: 'site-route', points: [g.p(col, row), g.p(col + 1, next)],
            state: col === current - 1 ? 'open' : 'planned' });
        }
      }
    }
    if (!current) for (const row of [1, 2]) look.link({ role: 'site-route', points: [g.start, g.p(0, row)], state: 'open' });
  }
  for (let i = 1; i < path.length; i++) {
    const kind = S.path[Math.min(i - 1, current - 1)].kind;
    look.link({ role: 'site-route', points: [path[i - 1], path[i]], width: (isBridge ? 14 : isWater ? 10 : 7) + (kind ? 7 : 0),
      variant: style.slots.pieces, state: failed ? 'failed' : live ? 'live' : 'built' });
  }
  for (let col = 0; col < config.length; col++) for (let row = 0; row < 3; row++) {
    const used = S.path[col]?.row === row;
    if (col < current && !used) continue;
    const marked = Boolean(S.board[col][row]);
    const weakPiece = used && marked && !S.path[col].kind;
    const state = failed && used && col === cause ? 'failed' : weakPiece ? 'weak' : used ? 'used'
      : building && col === current ? 'next' : 'idle';
    look.tile({ role: 'site-joint', at: g.p(col, row), size: g.node, marked, state, variant: style.slots.pieces,
      id: 'joint-' + col + '-' + row });
  }
  const size = g.vertical || g.narrow ? 19 : g.short ? 24 : 32;
  look.entity({ role: 'site-prop', kind: 'source', contentRole: 'site-source', at: g.start, size, state: 'idle' });
  look.entity({ role: 'site-prop', kind: 'destination', contentRole: 'site-destination', at: g.end, size,
    state: live ? 'live' : failed ? 'failed' : 'idle' });
  if (live) look.effect({ role: 'site-flow', path });
  return { building, current, path, cause };
}

function crew(g, S, status, effect, age, motion, time) {
  const reacting = effect && age < 830;
  const pose = (index) => {
    if (reacting) {
      if (effect.id === 'test' || effect.id === 'next' || effect.newRound) return effect.good ? 'celebrate' : 'fail';
      if (!effect.good) return index === 1 ? 'react' : 'fail';
      return index === 0 ? 'work' : 'react';
    }
    if (status === 'won') return 'celebrate';
    if (status === 'lost') return 'fail';
    return 'idle';
  };
  return g.crew.map(([x, feet], index) => {
    const state = pose(index);
    const k = g.k / 100;
    const pace = motion ? Math.sin(time * (state === 'idle' || state === 'fail' ? 3 : 15) + index * 2) : 0;
    const rise = Math.max(0, pace) * (state === 'idle' || state === 'fail' ? 2 : 5) * k;
    const y = feet - g.k - rise;
    look.entity({ role: 'site-crew', id: CREW[index], at: [x, feet], size: g.k, pose: state, facing: index === 2 ? -1 : 1,
      phase: pace, rise, index });
    return { id: CREW[index], role: 'npc', x, y, height: g.k, state, revision: S.turn, action: reacting ? effect.id : null,
      root: { x, y: feet }, bounds: { x: x - 25 * k, y, width: 50 * k, height: g.k + rise },
      face: { x: x - 16 * k, y, width: 32 * k, height: 30 * k },
      contact: rise > Math.max(2, .05 * g.k) ? null : { point: { x, y: feet - rise }, surface: { x, y: feet } },
    };
  });
}

const point = ([x, y]) => ({ x, y });

function showAction(g, S, status, effect, age, motion, { path, cause }) {
  if (!effect || effect.id === 'wait' && !effect.newRound) return;
  const terminal = status !== 'playing';
  const inspected = effect.id === 'test' || effect.newRound;
  const last = path.length - 1 - Number(path.at(-1) === g.end);
  const piece = effect.id.startsWith('place-') && !inspected;
  const at = inspected ? effect.good ? g.end : path[cause + 1] ?? g.start : path[last];
  const kind = terminal ? 'terminal-payoff' : piece ? 'contact'
    : !effect.good ? 'rejected-action' : inspected ? 'transfer' : 'state-change';
  const objectRole = inspected ? 'site-destination' : effect.id === 'next' ? 'site-source'
    : effect.id.endsWith('-1') ? 'site-heavy' : 'site-light';
  const [x, y] = piece ? g.chip(...at, Number(effect.id.at(-1))) : path[Math.max(0, last - 1)];
  const event = presentation.event({ id: effect.id, kind, at: point(at), anchors: { from: inspected ? point(g.start) : { x, y } },
    state: terminal ? status : effect.good ? 'accepted' : 'failed', objectRole, cueId: S.notice,
    ...(piece && { sourceRole: objectRole }) });
  const cue = presentation.sample(event, age, !motion);
  if (cue) look.effect(cue);
}

export function paint(c, { S, config, layout, p, locale, time, motion, status, effect, age, effectAge = age }) {
  const g = geometry(layout, config.length);
  const frame = { viewport: g, palette: p, time, reducedMotion: !motion, locale };
  let actors, board;
  look.frame(c, frame, [g.my, g.start, g.end, g.feet], () => scenery(g, config.length), () => {
    look.background({ role: 'site-weather', bounds: { x: 0, y: 0, width: g.w, height: g.h } });
    board = route(g, S, config, status);
    actors = crew(g, S, status, effect, age, motion, time);
    showAction(g, S, status, effect, effectAge, motion, board);
  });
  if (!actors) return;
  latest = { depth: depth(g.w / 2, g.my, 'layered'), actors };
  const next = board.building && board.current < config.length ? [0, 1, 2].map((row) => {
    const [x, y] = g.p(board.current, row);
    return { id: 'joint-' + board.current + '-' + row, kind: 'target', layer: c.canvas,
      bounds: { x: x - g.node, y: y - g.node, width: g.node * 2, height: g.node * 2 } };
  }) : [];
  const corners = [g.start, g.end, g.p(0, 0), g.p(0, 2), g.p(config.length - 1, 0), g.p(config.length - 1, 2)];
  const x = corners.map(([x]) => x), y = corners.map(([, y]) => y);
  const mechanic = { x: Math.min(...x) - g.node, y: Math.min(...y) - g.node,
    width: Math.max(...x) - Math.min(...x) + 2 * g.node, height: Math.max(...y) - Math.min(...y) + 2 * g.node };
  stage = { scene: 'park-site', mechanic, subjects: [
    ...actors.map(({ id, bounds, face, root, height, contact }) => ({ id, kind: 'actor', layer: c.canvas, bounds, face, root, height, contact })),
    ...next,
  ] };
  speak?.({ S, time, age, width: g.w, actors, palette: p, status });
}
