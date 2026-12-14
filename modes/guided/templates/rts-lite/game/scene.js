import { seeded } from './draw.js';
import { look, newLook, presentation, settings } from './art-look.js';
import { createCast, depth } from './cast.js';

export const clock = true;
export const quotaKey = 'dryCrossings';
export const roundKey = 'wave';
export const winKey = 'winReason';
export const lossKey = 'overflowReason';
export const opening = () => '';

const sides = [0, 1];
const lerp = (a, b, f) => a + (b - a) * f;
const crossX = [0.25, 0.75];
const stockX = [0.19, 0.81];
const bend = [-1, 1];

function place(layout) {
  const { w, h, phone } = layout;
  // Short landscape screens use the full width so the two fronts keep room for their orders.
  const low = !phone && h < 520;
  const wide = low ? w : Math.min(w, h * 1.95);
  const frame = { x: (w - wide) / 2, w: wide, scale: Math.min(w / 880, h / 680) };
  const X = (fraction) => frame.x + wide * fraction;
  const Y = (fraction) => h * fraction;
  const pos = (x, y) => ({ x: X(x), y: Y(y) });
  const short = phone && h < 680;
  const band = (desktop, portrait, narrow) => short ? narrow : phone ? portrait : desktop;
  return {
    ...frame, X, Y, W: w, H: h, low, short,
    posts: crossX.map((x) => pos(x, band(.302, .296, .368))),
    crosses: crossX.map((x) => pos(x, band(.485, .427, .513))),
    builds: crossX.map((x) => pos(x, band(.397, .37, .438))),
    // On wide screens the order on the yard side sits on the stock row, below every pump and haul route,
    // so no truck or crew drives under it.
    sends: crossX.map((x, lane) => {
      const inner = (index) => !phone && !low && index === 1 - lane;
      const at = (index, side, portrait, narrow) => inner(index) ? pos(x + .08 * (lane ? -1 : 1), .835)
        : pos(phone ? x : x + side * (low ? .074 : .067), band(.641, portrait, narrow));
      return [at(0, -1, .534, .6), at(1, 1, .604, .695)];
    }),
    pumps: crossX.map((x) => [pos(x - .06, band(.569, .473, .551)), pos(x + .055, band(.569, .477, .553))]),
    stocks: stockX.map((x, i) => pos(x + (low ? [.03, -.03][i] : 0), band(.835, .822, .855))),
    piles: stockX.map((x) => pos(x, band(.756, .762, .806))),
    yard: pos(.5, band(.785, .705, .81)),
  };
}

function capacity(S, config, lane) {
  return config.base + config.build.gain * Number(S.built[lane]) +
    S.units.reduce((sum, unit, i) => sum +
      (unit.lane === lane && unit.eta === 0 ? config.pumps[i].gain : 0), 0);
}

let speak;
const hint = (element, role = 'label', state = 'normal', variant = '') =>
  look.hint({ element, role, state, variant });
const meter = (element) => look.meter({ element, role: 'readout' });

export function dress() {
  for (const element of document.querySelectorAll('#ready,#end,#menu')) look.surface({ element, role: 'panel' });
  for (const element of document.querySelectorAll('#mast h1,#mast .goal,#mast .tagline')) {
    look.surface({ element, role: 'plate' });
  }
  for (const element of document.querySelectorAll('#settings button,#ready button,#menu button,#end button')) {
    hint(element, 'control');
  }
}

const portraitHost = newLook();
function paintPortrait(ctx, actor, p) {
  const { width: w, height: h } = ctx.canvas;
  portraitHost.frame(ctx, { viewport: { w, h }, palette: p, time: 0, reducedMotion: true },
    p.pack, () => portraitHost.surface({ role: 'portrait', box: { x: 0, y: 0, width: w, height: h } }),
    () => portraitHost.entity({ role: 'worker', at: { x: w / 2, y: h * 1.14 }, size: w / 21,
      variant: actor.id, state: 'idle' }));
}


export function view({ S, config, layout, status, t, tutorial, button, label, stat, legal }) {
  const map = place(layout);
  document.querySelector('.tagline').textContent = t('subtitle');
  const etaLabel = (cost, time) => t(time === 1 ? 'etaOne' : 'eta', { cost, time });
  const nowPlaying = status === 'playing';
  for (const el of document.querySelectorAll('#stats .measure')) meter(el);
  meter(stat(t('supplies', { n: S.stock })));
  // The surge clock is a countdown, not a scored meter: it turns red for the last two orders before the water.
  const clock = stat(t('surgeIn', { time: Math.max(0, S.time * 7) }),
    { style: 'surge-clock' + (nowPlaying && S.time <= 2 ? ' due' : '') });
  clock.id = 'clock';
  meter(clock);
  if (!nowPlaying) {
    speak = null;
    const captions = S.report.map(([west, east], index) =>
      t('crestReport', { n: index + 1, west: t(west.spill ? 'spillMark' : 'dryMark'), east: t(east.spill ? 'spillMark' : 'dryMark') }));
    crossingReport.setAttribute('aria-label', captions.join(' '));
    return;
  }
  speak = createCast((...args) => hint(label(...args), 'label', 'normal', 'radio'), null, t, {
    opening: [
      { speaker: 'scout-tech', to: 'rig-tech', line: 'signalHeadsUp', group: 'yard-radio' },
      { speaker: 'rig-tech', to: 'scout-tech', line: 'signalCopy', group: 'yard-radio' },
    ],
    // The crew member who was given the order answers it, so the bubble sits over the moving unit.
    bark: { speaker: S.last.startsWith('send-1') ? 'rig-tech' : S.last.startsWith('send-0') ? 'scout-tech' : 'driver',
      line: 'signalDispatch' },
  }, paintPortrait);

  const width = layout.phone ? Math.min(124, layout.w * .34) : Math.min(155, map.w * (map.low ? .12 : .13));
  // An order given on the last step before the surge also shows how many crossings it keeps dry.
  const dryGain = (id) => {
    if (S.time !== 1) return 0;
    const next = JSON.parse(JSON.stringify(S));
    const order = window.GAME_RULES.actions(next).find((action) => action.id === id);
    if (!order) return 0;
    window.GAME_RULES.apply(next, order);
    return next.good - S.good;
  };
  const mark = (id, key, values, place, symbol, style, sub, wide = width) => {
    if (!legal.has(id)) return;
    const order = button(id, t(key, values), { ...place, w: wide }, { symbol, style, sub,
      hot: tutorial && (id === 'gather-0' && S.turn === 0 || id === 'build-0' && S.turn === 1) });
    hint(order, 'control', order.hasAttribute('data-primary') ? 'primary' : 'normal', style.split(' ')[1]);
    const preview = order.querySelector('.action-sub');
    preview.dataset.gaPreview = '';
    const gain = dryGain(id);
    if (gain && gain === surge) order.setAttribute('aria-describedby', 'surge-forecast');
    else if (gain) preview.append(gainChip(gain, 'dry-gain'));
  };
  const gainChip = (n, style) => {
    const chip = document.createElement('b');
    Object.assign(chip.dataset, { gaDelta: 'good', gaValue: String(n) });
    chip.className = style;
    chip.textContent = (n > 0 ? '+' : '') + n;
    return hint(chip, 'delta');
  };
  // On the last step the dry tally forecasts the surge; an order that would change that result carries its own badge.
  const surge = dryGain('wait');
  const tally = document.querySelector('[data-ga-meter="good"]');
  if (surge && tally) {
    const forecast = document.createElement('span');
    forecast.id = 'surge-forecast';
    forecast.dataset.gaPreview = '';
    forecast.append(gainChip(surge, 'dry-gain forecast-gain'));
    tally.append(forecast);
  }
  if (S.turn > 1) {
    const duty = S.hauler.job === 'idle' ? 'idleCrew' : S.hauler.job === 'build' ? 'crewBuilding' : 'crewMoving';
    hint(label(t(duty, { n: S.hauler.eta }), map.yard, { style: 'crew-duty' }));
  }

  for (const lane of sides) {
    const ready = capacity(S, config, lane);
    const name = t(lane === 0 ? 'left' : 'right');
    const covered = ready >= S.flow[lane];
    hint(label(name + ' · ' + t('flow', { available: ready, needed: S.flow[lane] }), map.posts[lane],
      { style: 'flow-tag ' + (covered ? 'ready' : 'short') }), 'label', covered ? 'ready' : 'short');
    mark('build-' + lane, 'build', { n: config.build.gain }, map.builds[lane], '▤', 'map-order build-order',
      etaLabel(config.build.cost, config.build.ticks));
    if (S.built[lane]) hint(label(t('builtMarker'), map.builds[lane], { style: 'built-tag' }));
    for (const index of sides) {
      const pump = config.pumps[index];
      const ticks = config.travel[lane] + pump.lag + Number(S.units[index].lane >= 0);
      mark('send-' + index + '-' + lane, index === 0 ? 'small' : 'large', { n: pump.gain },
        map.sends[lane][index], index === 0 ? '●' : '■', 'map-order unit-order', etaLabel(pump.cost, ticks));
    }
  }
  for (const index of sides) {
    const parts = config.sources[index];
    mark('gather-' + index, index === 0 ? 'near' : 'far', {}, map.stocks[index], '◆', 'map-order stock-order',
      etaLabel('+' + parts.yield, parts.first), map.low ? Math.min(150, map.w * .17) : width);
  }
  hint(button('wait', t('waitClock'), { x: layout.w - (layout.phone ? 46 : 58), y: layout.h - (map.short ? 28 : 32) },
    { object: false, style: 'idle' }), 'control');
}

function junction(map, lane, f) {
  const flowX = crossX[lane] + bend[lane] * ((f - .52) ** 2 * .45 + .023 * Math.sin((f - .52) * 10));
  return [map.X(flowX), lerp(map.posts[lane].y - map.H * .062, map.H * .755, f)];
}

const crossingSize = (map) => Math.min(140, Math.max(86, map.W * .112));
const point = ([x, y]) => ({ x, y });

function terrain(map) {
  const { W, H, X, Y, crosses, yard } = map;
  look.background({ role: 'valley', bounds: { x: 0, y: 0, width: W, height: H } });
  for (const lane of sides) {
    const points = Array.from({ length: 31 }, (_, i) => junction(map, lane, i / 30));
    look.link({ role: 'waterway', points, width: Math.min(65, W * .126) });
    const { x, y } = crosses[lane];
    look.link({ role: 'roadway', state: 'track', width: 16,
      points: [[yard.x, yard.y + 1], [lerp(yard.x, x, .39), Y(.664)], [x, y + 12]] });
    look.link({ role: 'roadway', state: 'track', width: 10,
      points: [[map.piles[lane].x, map.piles[lane].y], [yard.x, yard.y]] });
  }
  const y = crosses[0].y;
  look.link({ role: 'roadway', state: 'road', width: Math.min(55, Math.max(40, W * .07)),
    points: [[-15, y + 14], [X(.19), y], [X(.415), y], [X(.55), y - 10], [X(.81), y], [W + 16, y - 9]] });
  for (const at of crosses) look.entity({ role: 'crossing', at, size: crossingSize(map), state: 'open' });

  const pockets = [[.04, .37], [.40, .34], [.61, .33], [.96, .36], [.05, .56], [.96, .59],
    [.34, .68], [.66, .68], [.12, .91], [.86, .91], [.42, .92], [.61, .94]];
  pockets.forEach(([x, y], j) => {
    for (let i = 0; i < 4; i++) {
      const scatter = seeded(j * 5 + i) - .5;
      const size = Math.max(.43, map.scale) * (.66 + seeded(i * 7 + j) * .45);
      look.entity({ role: 'tree', at: { x: X(x + scatter * .08), y: Y(y + i * .012 - scatter * .016) },
        size, variant: settings.site, seed: j * 7 + i });
    }
  });
  look.entity({ role: 'station', at: { x: yard.x, y: yard.y - Math.min(31, W * .047) },
    size: Math.max(.77, map.scale * 1.13), variant: settings.site });
}

let priorPose = new Map();
let life = { actors: [], depth: null };
let stage;
window.__GA_LIFE__ = () => life;
window.__GA_ART_STAGE__ = () => stage;

function actorFrame(id, role, x, y, height, state, action, turn) {
  const previous = priorPose.get(id);
  const changed = previous?.state !== state || previous?.turn !== turn && action;
  const actor = { id, role, x, y, height, state, action, turn,
    revision: (previous?.revision ?? 0) + Number(Boolean(changed)) };
  priorPose.set(id, actor);
  return actor;
}

// A new order can land before a truck finishes its last glide, or send it straight home. Each truck drives from
// where it was last drawn toward its route position at no more than a few body heights a second, so it never
// jumps between frames. A reset, a replay of several orders at once or reduced motion places it directly.
const drawn = new Map();
function continuous(id, point, { turn, time, motion, height }) {
  const glide = drawn.get(id);
  if (!glide || !motion || turn < glide.turn || turn > glide.turn + 1) {
    drawn.set(id, { ...point, turn, time });
    return point;
  }
  const reach = 5 * height * Math.min(.1, Math.max(0, time - glide.time));
  const dx = point.x - glide.x, dy = point.y - glide.y, gap = Math.hypot(dx, dy);
  const f = gap <= reach ? 1 : reach / gap;
  Object.assign(glide, { x: glide.x + dx * f, y: glide.y + dy * f, turn, time });
  return { x: glide.x, y: glide.y };
}

function unitAt(from, to, unit, age) {
  if (!unit.total || !unit.eta) return to;
  const settle = Math.max(0, Math.min(1, age / 950));
  const moved = Math.max(0, Math.min(1, (unit.total - unit.eta - 1 + settle) / unit.total));
  return { x: lerp(from.x, to.x, moved), y: lerp(from.y, to.y, moved) };
}

function ripples(map, S, time) {
  for (const lane of sides) {
    const reach = .40 + (8 - S.time) * .015;
    const pointOnStream = (f) => point(junction(map, lane, f));
    const marks = Array.from({ length: 7 }, (_, i) => {
      const f = (i / 7 + time * (.145 + .009 * S.flow[lane])) % 1;
      return { ...pointOnStream(f), width: Math.min(map.W * .07, 55) * (.4 + .6 * Math.sin(f * Math.PI)) };
    }).filter(({ y }) => Math.abs(y - map.crosses[lane].y) >= 35);
    look.background({ role: 'current', at: pointOnStream(reach), size: 9 + S.flow[lane] * 1.4, marks });
  }
}

function crossingStates(map, S, status, effect, age, motion) {
  const last = S.report.at(-1);
  for (const lane of sides) {
    const at = map.crosses[lane];
    const size = crossingSize(map);
    const state = S.built[lane] ? 'built' : S.hauler.job === 'build' && S.hauler.place === lane ? 'building' : 'open';
    if (state !== 'open') look.entity({ role: 'crossing', at, size, state });
    if (last && (effect?.newRound || status !== 'playing')) {
      const flooded = last[lane].spill > 0;
      look.effect({ role: 'crest', at, size, state: flooded ? 'flooded' : 'dry',
        phase: motion ? Math.max(0, Math.min(1, age / 950)) : 1 });
    }
  }
}

function actionResponse(map, S, effect, age, motion, status) {
  if (!effect) return;
  const [type, a, b] = effect.id.split('-');
  const at = type === 'gather' ? map.piles[Number(a)] : type === 'build' ? map.crosses[Number(a)] :
    type === 'send' ? map.pumps[Number(b)][Number(a)] : map.yard;
  const reveal = (event, elapsed) => {
    const sample = presentation.sample(presentation.event(event), elapsed, !motion);
    if (sample) look.effect({ ...sample, role: 'order-response' });
  };
  if (status !== 'playing' || effect.newRound) {
    for (const entry of S.report.at(-1)) {
      const state = entry.spill ? 'flooded' : 'dry';
      reveal({ id: S.turn + ':' + entry.lane, kind: status === 'playing' ? 'state-change' : 'terminal-payoff',
        objectRole: 'crossing', at: map.crosses[entry.lane], state, cueId: state }, age);
    }
  } else {
    if (type !== 'wait') {
      reveal({ id: S.turn + ':' + effect.id, kind: 'transfer',
        objectRole: type === 'gather' ? 'stockpile' : type === 'build' ? 'crossing' : 'vehicle',
        at, anchors: { from: map.yard }, state: 'accepted' }, age);
    }
    if (S.events.includes('built')) {
      reveal({ id: S.turn + ':culvert', kind: 'contact', objectRole: 'crossing',
        at: map.crosses[S.hauler.place], state: 'accepted' }, age);
    }
    if (S.events.includes('delivered')) {
      reveal({ id: S.turn + ':parts', kind: 'contact', objectRole: 'stockpile', at: map.yard,
        cueId: 'delivered', state: 'accepted' }, age);
    }
  }
}

function route(a, b, variant) {
  look.link({ role: 'dispatch', variant, points: [[a.x, a.y], [lerp(a.x, b.x, .65), lerp(a.y, b.y, .35)], [b.x, b.y]] });
}

const crossingReport = document.querySelector('#crossing-report');
const reportLook = newLook();
let reportKey;

function paintReport(rows, p, dpr) {
  const { width, height } = crossingReport.getBoundingClientRect();
  if (!width || !height || !rows.length) return;
  const key = JSON.stringify([width, height, dpr, p.pack, rows]);
  if (key === reportKey) return;
  reportKey = key;
  crossingReport.width = Math.round(width * dpr);
  crossingReport.height = Math.round(height * dpr);
  const ctx = crossingReport.getContext('2d');
  ctx.scale(dpr, dpr);
  reportLook.frame(ctx, { viewport: { w: width, h: height }, palette: p, time: 0, reducedMotion: true }, key,
    () => reportLook.surface({ role: 'crest-report', box: { x: 0, y: 0, width, height }, rows,
      font: getComputedStyle(crossingReport).fontFamily }), () => {});
}

export function paint(c, { S, p, layout, time, motion, status, effect, age, eventAge }) {
  const map = place(layout);
  const { W, H, yard, piles } = map;
  const k = Math.max(.86, Math.min(1.48, map.scale * 1.10));
  const key = [W, H, layout.dpr, p.pack].join(':');
  look.frame(c, { viewport: { w: W, h: H }, time, reducedMotion: !motion, palette: p }, key, () => {
    drawn.clear();
    terrain(map);
  }, () => {
    ripples(map, S, time);
    crossingStates(map, S, status, effect, age, motion);
    look.tile({ role: 'stockpile', at: piles[0], size: k, count: S.nearLeft * 2, variant: 'near' });
    look.tile({ role: 'stockpile', at: piles[1], size: k, count: 7, variant: 'far' });
    const truckHome = { x: yard.x + 38 * k, y: yard.y - 12 };
    const glide = { turn: S.turn, time, motion, height: 25 * k };
    const target = S.hauler.job === 'build' ? map.crosses[S.hauler.place] :
      S.hauler.place >= 0 ? piles[S.hauler.place] : truckHome;
    const hauler = continuous('hauler', S.hauler.job === 'idle' ? truckHome :
      S.hauler.job === 'gather' && S.events.includes('delivered') ? truckHome : unitAt(truckHome, target, S.hauler, age), glide);
    if (S.hauler.job !== 'idle') route(truckHome, target, 'hauler');
    look.entity({ role: 'vehicle', at: hauler, size: k, variant: 'hauler', state: S.hauler.job === 'idle' ? 'idle' : 'active' });

    const actors = [];
    for (const index of sides) {
      const unit = S.units[index];
      const home = { x: yard.x + (index ? 108 : -112) * k, y: yard.y - 17 };
      const destination = unit.lane >= 0 ? map.pumps[unit.lane][index] : home;
      const origin = unit.from >= 0 ? map.pumps[unit.from][index] : home;
      if (unit.eta > 0) route(origin, destination, index ? 'rig' : 'scout');
      const at = continuous('unit-' + index, unitAt(origin, destination, unit, age), glide);
      look.entity({ role: 'vehicle', at, size: k, variant: index ? 'rig' : 'scout',
        state: unit.lane < 0 ? 'idle' : unit.eta ? 'active' : 'work' });
      const px = at.x - 27 * k;
      const action = effect?.id.startsWith('send-' + index + '-') ? effect.id : null;
      const state = unit.eta > 0 ? 'walk' : unit.lane >= 0 ? 'work' : 'idle';
      look.entity({ role: 'worker', at: { x: px, y: at.y }, size: k, variant: index ? 'rig-tech' : 'scout-tech',
        state, signal: Boolean(action) });
      actors.push(actorFrame(index ? 'rig-tech' : 'scout-tech', 'npc', px, at.y - 25 * k, 25 * k, state, action, S.turn));
    }
    const action = effect && !effect.id.startsWith('send-') ? effect.id : null;
    const signal = Boolean(action) && age < 360;
    const driverState = signal ? 'react' : S.hauler.job === 'build' ? 'work' : S.hauler.job === 'gather' ? 'walk' : 'idle';
    const px = hauler.x + 28 * k;
    look.entity({ role: 'worker', at: { x: px, y: hauler.y }, size: k, variant: 'driver', state: driverState, signal });
    const driver = actorFrame('driver', 'player', px, hauler.y - 25 * k, 25 * k, driverState, action, S.turn);
    life = { actors: [driver, ...actors], depth: depth(yard.x, yard.y) };
    stage = { scene: settings.site, subjects: life.actors.map(({ id, x, y, height }) => {
      const feet = { x, y: y + height };
      return { id, kind: 'actor', layer: c.canvas, height, root: feet, contact: { point: feet, surface: feet },
        bounds: { x: x - height * .23, y, width: height * .46, height },
        face: { x: x - height * .13, y: y + height * .08, width: height * .26, height: height * .28 } };
    }) };
    speak?.({ S, time, age: S.last === 'wait' ? Infinity : age, width: W, actors: life.actors, palette: p, status });
    actionResponse(map, S, effect, eventAge, motion, status);
  });
  if (status !== 'playing') paintReport(S.report, p, layout.dpr);
}
