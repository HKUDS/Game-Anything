import art from './art-settings.js';
import { newLook } from './art-look.js';

export const quotaKey = 'quota';
export const lossKey = 'rivalAhead';

const posts = [0, 1, 2];
const badge = ['◆', '●', '▲', '■'];
export const look = newLook();
const ledgerLook = newLook();
const portraitLook = newLook();

function crewIcon(rate, top) {
  const chart = document.createElement('span');
  chart.className = 'crew-icon';
  chart.setAttribute('aria-hidden', 'true');
  const best = Math.max(...rate);
  for (const value of rate) {
    const bar = document.createElement('i');
    bar.style.setProperty('--speed', (20 + 74 * value / top) + '%');
    chart.append(look.meter({ element: bar, role: 'readout', variant: value === best ? 'speed-best' : 'speed-bar', state: 'normal' }));
  }
  return look.meter({ element: chart, role: 'readout', variant: 'crew-speed', state: 'normal' });
}

function board({ w, h, phone }) {
  const x = phone ? 13 : Math.max(42, (w - 1260) / 2);
  const width = w - 2 * x;
  const compact = phone && h < 700;
  const top = phone ? (compact ? 166 : 178) : Math.max(139, h * .184);
  const height = phone ? Math.min(356, h * (compact ? .38 : .425)) : Math.min(425, h * .515);
  const rail = [top + height * .32, top + height * (phone ? .82 : .84)];
  const xs = [.23, .50, .77].map((u) => x + width * u);
  const bench = top + height + (phone ? 36 : 57);
  return { x, width, top, height, rail, xs, bench, mid: w / 2, phone, compact, bottom: h };
}

export function view({ S, config, layout, t, locale, button, label, stat, legal }) {
  const b = board(layout);
  const { x, width, top, height, rail, xs, bench, mid, phone } = b;
  document.documentElement.style.setProperty('--dispatch-bench', bench + 'px');
  document.documentElement.style.setProperty('--dispatch-placement-cue', rail[0] + (phone ? 76 : 100) + 'px');
  const slotWidth = phone ? width * .248 : Math.min(210, width * .23);
  const sealX = x + width * .92;
  const preparing = S.mode === 'hire' || S.mode === 'place';
  stat(preparing ? t('budgetLeft', { n: S.cash }) : t('batchSize', { n: S.card.jobs.length }), { style: 'cash' });
  if (!legal.size) return;
  label(t('yourLine'), { x: x + 16, y: top + 10 }, { style: 'rail-side your-side' });
  label(t('rivalLine'), { x: x + 16, y: top + height * .48 + (phone ? 18 : 13) }, { style: 'rail-side rival-side' });
  label(t('clockLimit', { n: S.card.ticks }), { x: x + width - 14, y: top + 10 },
    { style: 'rail-clock', attrs: { 'data-race-clock': '' } });

  const review = S.mode === 'review';
  if (review) {
    const format = (who) => t('dispatchCount', { n: S.race[who].count });
    const offset = phone ? 74 : 42;
    label(format('player'), { x: sealX, y: rail[0] - offset }, { style: 'rail-count player-count', attrs: { 'data-race-count': 'player' } });
    label(format('rival'), { x: sealX, y: rail[1] - offset }, { style: 'rail-count rival-count', attrs: { 'data-race-count': 'rival' } });
  }

  for (const slot of posts) {
    const loads = S.card.jobs.map((job) => job[slot]);
    const total = loads.reduce((a, v) => a + v, 0);
    const short = locale.posts[slot];
    const y = rail[0] + (phone ? 46 : 64);
    if (legal.has('place-' + slot)) {
      button('place-' + slot, short, { x: xs[slot], y, w: slotWidth }, {
        hot: slot === 1 && S.turn === 1,
        style: 'socket',
        preview: { text: t('load', { n: total }) },
        label: t('placeAt', { name: short, n: total, rate: config.crew[S.pick].rate[slot] }),
      });
    } else {
      label(short + ' · ' + total, { x: xs[slot], y }, { style: 'post-name', attrs: { 'aria-label': t('placeLoad', { name: short, n: total }) } });
    }
  }

  const y = bench + (b.compact ? 50 : phone ? 66 : 48);
  if (S.mode === 'hire') {
    const hires = [...legal].filter((id) => id.startsWith('hire-'));
    const gap = phone ? 10 : 16;
    const cardWidth = Math.min(phone ? 88 : 206, (width - (hires.length - 1) * gap) / hires.length);
    const step = cardWidth + gap;
    const top = Math.max(...config.crew.flatMap(({ rate }) => rate));
    hires.forEach((id, i) => {
      const crew = Number(id.at(-1));
      const { cost, rate } = config.crew[crew];
      const name = locale.crew[crew];
      button(id, name, { x: mid + (i - (hires.length - 1) / 2) * step, y, w: cardWidth }, {
        hot: id === 'hire-1' && S.turn === 0,
        style: 'hire hire-' + crew,
        symbol: badge[crew],
        icon: crewIcon(rate, top),
        preview: { text: String(cost), style: 'cost' },
        label: t('hireCard', { name, cost, a: rate[0], b: rate[1], c: rate[2] }),
      });
    });
  } else if (S.mode === 'place') {
    const rate = config.crew[S.pick].rate;
    label(t('placeCue', { name: locale.crew[S.pick], a: rate[0], b: rate[1], c: rate[2] }), {
      x: mid, y: bench + (phone ? 35 : 12),
    }, { style: 'tray-caption selected-crew' });
  } else {
    const id = S.mode === 'ready' ? 'release' : 'next';
    if (!review) {
      label(t('fullBays'), { x: mid, y: bench - (phone ? 10 : 14) }, { style: 'tray-caption' });
    } else {
      const p = S.race.player;
      const r = S.race.rival;
      const jam = p.blockedTicks.indexOf(Math.max(...p.blockedTicks));
      const explanation = p.count === r.count
        ? t('tiebreak', { a: p.time, b: r.time })
        : p.blockedTicks[jam] ? t('jamRecap', { name: locale.posts[jam] }) : t('bellRecap');
      label(explanation, { x: mid, y: bench - (phone ? 10 : 14) },
        { style: 'tray-caption race-reveal' });
    }
    const last = S.round === config.rounds - 1;
    const preview = id === 'release'
      ? { text: t('winsPreview'), delta: { key: 'good', value: '0..1', text: '+0–1' } }
      : { text: last ? t('finalTally', { good: S.good, target: S.target }) : t('nextHeat', { n: S.round + 2, total: config.rounds }) };
    button(id, t(id === 'next' && last ? 'finish' : id), { x: mid, y: y - (phone ? 8 : 4), w: phone ? 202 : 252 },
      { hot: true, style: 'lever', symbol: S.mode === 'ready' ? '▶' : '➜', preview });
  }
  const waitAt = Math.min(b.bottom - 31, y + (phone ? 69 : 67));
  button('wait', t('wait'), { x: phone ? x + 47 : x + width - 54, y: waitAt, w: phone ? 86 : 102 },
    { style: 'pass', object: false, label: t('idle-' + S.mode) });
}

const box = (x, y, width, height) => ({ x, y, width, height });
const at = (x, y) => ({ x, y });
const freight = (x, y, size, index) => look.entity({
  role: 'shipment', at: at(x, y), size, index, variant: art.scene,
});

let raceCounter;
const TICK_MS = 230;
const ACT_MS = 720;
const replayEnd = (run) => 140 + TICK_MS * run.frames.length;

// Each actor's pose revision advances whenever a new pose or a new action takes effect.
let cast = [];
let serial = 0;
let lastEffect = null;
const poses = new Map();
function pose(id, state, action, key) {
  let entry = poses.get(id);
  if (!entry || entry.state !== state || entry.key !== key) {
    entry = { state, key, revision: (entry?.revision ?? -1) + 1 };
    poses.set(id, entry);
  }
  return { state, action, revision: entry.revision };
}
function frameAt(race, age, motion) {
  const position = motion ? Math.max(0, age - 140) / TICK_MS : race.frames.length;
  return { i: Math.min(race.frames.length - 1, Math.floor(position)), u: Math.min(1, position % 1) };
}

function animateCounts(S, age, motion) {
  if (!S.race) { raceCounter = undefined; return; }
  const { i } = frameAt(S.race.player, age, motion);
  const player = document.querySelector('[data-race-count=player]');
  const bell = document.querySelector('[data-race-clock]');
  if (raceCounter?.i === i && raceCounter.race === S.race && raceCounter.node === player) return;
  raceCounter = { i, race: S.race, node: player };
  if (bell) bell.textContent = bell.textContent.replace(/\d+/, String(S.card.ticks - i - 1));
  for (const who of ['player', 'rival']) {
    const node = document.querySelector('[data-race-count="' + who + '"]');
    if (node) {
      const value = S.race[who].frames[i].count;
      node.textContent = node.textContent.replace(/\d+/, String(value));
    }
  }
}

function lanes(b, S, time, motion, replayMotion, age, effect) {
  const { x, width, rail, xs, phone } = b;
  const s = phone ? .87 : 1.49;
  for (const [index, y] of rail.entries()) {
    const start = x + width * .045;
    const last = x + width * .93;
    const lane = index ? 'rival' : 'player';
    const lineUp = index ? S.card.rival : S.line;
    const run = S.race?.[lane];
    const f = run ? frameAt(run, age, replayMotion) : null;
    const frame = f && run.frames[f.i];
    const next = f && run.frames[f.i + 1];
    const spacing = 18 * s;
    look.link({ role: 'conveyor', points: [[start, y + 10], [last, y + 10]], width: 21 * s,
      phase: motion ? (time * (index ? 29 : 23) * s) % spacing / spacing : 0, variant: lane });
    const side = index ? 'rival' : 'crew';
    const finished = run && (!replayMotion || age >= replayEnd(run));
    const outcome = S.history.at(-1) ?? 0;
    for (const slot of posts) {
      const id = side + '-' + slot;
      let state = 'idle';
      let action = null;
      if (finished && S.mode === 'review' && outcome) state = (outcome > 0) === !index ? 'celebrate' : 'fail';
      else if (frame?.queue[slot].length) [state, action] = ['work', effect?.id ?? null];
      else if (!index && effect?.id === 'place-' + slot && age < ACT_MS) [state, action] = ['work', effect.id];
      const selected = !index && S.mode === 'place';
      look.tile({ role: 'station-footing', at: at(xs[slot], y), size: s, state: selected ? 'active' : 'idle', variant: lane });
      look.entity({ role: 'machine', at: at(xs[slot], y), size: s, slot, state, variant: art.scene });
      const crew = lineUp[slot];
      if (crew >= 0) {
        const heading = time * 7;
        const hop = state === 'celebrate' ? -7 - 3 * Math.sin(heading * 1.6) : state === 'fail' ? 5 : 0;
        const root = at(xs[slot] - 23 * s, y + (4 + hop) * s);
        look.entity({ role: 'line-worker', at: root, size: s, state, crew, variant: lane });
        cast.push({ id, role: 'npc', x: root.x, y: root.y - 42 * s, height: 42 * s,
          ...pose(id, state, action, action && serial) });
      }
    }
    const arrival = xs[0] - (phone ? 50 : 100);
    const gap = (xs[1] - xs[0]) / 2;
    const padX = [arrival, xs[0] + gap, xs[1] + gap, last];
    for (let i = 0; i < 2; i++) {
      const full = frame?.blocked[i];
      const px = padX[i + 1];
      look.entity({ role: 'handoff-bay', at: at(px, y), size: s, value: S.card.bays[i], state: full ? 'blocked' : 'clear' });
      if (full) look.hint({ role: 'queue-warning', at: at(px, y - 21 * s),
        points: [[xs[i], y + 16 * s], [px, y + 16 * s]], size: s, state: 'blocked',
        phase: !motion || Math.sin(time * 16) > 0 ? 1 : 0 });
    }
    if (!frame) {
      for (let q = 0; q < 3; q++) freight(arrival + q * s * 5, y - (q + .55) * 8 * s, 9 * s, q);
    } else {
      for (const slot of posts) {
        for (const [j, job] of frame.queue[slot].slice(0, 3).entries()) {
          if (next?.moved[slot] === job) continue;
          freight(padX[slot] + j * s * 2, y - (j + .45) * 8 * s, s * 9, job);
        }
        const moving = next?.moved[slot];
        if (moving !== undefined && moving >= 0) {
          freight(padX[slot] + (padX[slot + 1] - padX[slot]) * f.u,
            y - 7 * s - Math.sin(f.u * Math.PI) * s * 12, s * 10, moving);
        }
      }
    }
    look.entity({ role: 'dispatch-gate', at: at(last, y), size: s, variant: lane });
    look.effect({ role: 'arrival-light', at: at(start, y - 23 * s), size: s, variant: lane,
      phase: motion ? 7 + Math.sin(time * 8 + index * 2) * 3 : 7 });
  }
}

let staging;
let life = null;
const gestures = { hire: 'work', place: 'work', release: 'work', next: 'walk', wait: 'react' };
function dispatcher(c, b, S, time, motion, effect, age) {
  const scale = b.phone ? .66 : 1.04;
  const x = b.x + b.width * (b.phone ? .066 : .099);
  const y = b.rail[0] + (b.compact ? 14 : -10);
  const active = Boolean(effect && age < ACT_MS);
  const outcome = S.history.at(-1) ?? 0;
  const settled = S.mode === 'review' && S.race && (!motion || age >= replayEnd(S.race.player));
  const state = active ? gestures[effect.id.split('-')[0]] : settled && outcome ? (outcome > 0 ? 'celebrate' : 'fail') : 'idle';
  const lift = state === 'celebrate' ? 6 + (motion ? 3 * Math.sin(time * 9) : 0) : 0;
  const slump = state === 'fail' ? 6 : 0;
  const root = { x, y };
  const height = (75 + lift - slump) * scale;
  const face = box(x - 10 * scale, y - height + 7 * scale, 24 * scale, 25 * scale);
  look.entity({ role: 'dispatcher', at: at(x, y - lift + slump), size: scale,
    state, phase: motion ? Math.sin(Math.max(0, age) * Math.PI / ACT_MS) : 1 });
  staging = { scene: art.scene, subjects: [{
    id: 'dispatcher', kind: 'actor', layer: c.canvas, root, height, face,
    bounds: { x: x - 20 * scale, y: y - height, width: 55 * scale, height },
    contact: { point: root, surface: { x, y } },
  }] };
  const action = active ? effect.id : null;
  cast.push({ id: 'dispatcher', role: 'player', x: face.x + face.width / 2, y: face.y, height,
    ...pose('dispatcher', state, action, action && serial) });
}
window.__GA_ART_STAGE__ = () => staging;
window.__GA_LIFE__ = () => life;

export function drawLedger(canvas, S) {
  const w = 640, h = 112;
  const screen = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.ceil(screen.width * dpr);
  canvas.height = Math.ceil(screen.height * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ledgerLook.frame(c, { viewport: { w, h }, reducedMotion: true }, 0,
    () => ledgerLook.surface({ role: 'dispatch-ledger', box: box(0, 0, w, h) }),
    () => S.history.forEach((outcome, i) => ledgerLook.meter({ role: 'heat-seal',
      at: at((i + .5) / S.history.length * (w - 32) + 16, h * .5), value: outcome,
      state: outcome > 0 ? 'won' : outcome < 0 ? 'lost' : 'draw' })));
}

let bubble;
let portrait;
let spoken;
function speechCue(S, time, age, effect, replayMotion) {
  if (S.turn === 0 && time < 3.4) {
    return time < 1.7
      ? { id: 'open-1', speaker: 'rival-1', to: 'rival-2', key: 'talk.open1', kind: 'exchange' }
      : { id: 'open-2', speaker: 'rival-2', to: 'rival-1', key: 'talk.open2', kind: 'exchange' };
  }
  if (!effect) return null;
  const turn = 'turn-' + S.turn;
  // The opening tips confirm the first placements themselves; later crew answer for themselves.
  if (effect.id.startsWith('place-') && S.turn > 2 && age < 1500) {
    return { id: turn, speaker: 'crew-' + effect.id.at(-1), key: 'bark.placed', kind: 'bark' };
  }
  if (S.mode === 'review' && S.race) {
    const end = replayMotion ? replayEnd(S.race.player) : 0;
    if (age < Math.min(1200, end)) return { id: turn, speaker: 'crew-1', key: 'bark.release', kind: 'bark' };
    const outcome = S.history.at(-1) ?? 0;
    if (age >= end && age < end + 2400) {
      return { id: turn + '-result', speaker: 'rival-1', kind: 'bark',
        key: outcome > 0 ? 'bark.rivalLost' : outcome < 0 ? 'bark.rivalWon' : 'bark.tied' };
    }
  }
  return null;
}

function speak({ S, b, locale, time, age, effect, status, replayMotion }) {
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'annotation speech';
    bubble.setAttribute('aria-live', 'polite');
    bubble.hidden = true;
    portrait = document.createElement('canvas');
    portrait.width = portrait.height = 50;
    const words = document.createElement('span');
    words.dataset.gaLifeLine = '';
    portrait.setAttribute('aria-hidden', 'true');
    bubble.append(portrait, words);
    look.hint({ element: bubble, role: 'label', variant: 'speech', state: 'normal' });
    document.getElementById('stage').append(bubble);
  }
  const flow = document.documentElement.dataset.gaState;
  const cue = status === 'playing' && flow !== 'ready' && flow !== 'paused' ? speechCue(S, time, age, effect, replayMotion) : null;
  const actor = cue && cast.find(({ id }) => id === cue.speaker);
  bubble.hidden = !actor;
  if (!actor) return;
  const id = cue.id + '-' + cue.key;
  const words = bubble.lastChild;
  if (spoken !== id || words.textContent !== locale[cue.key]) {
    spoken = id;
    words.textContent = locale[cue.key];
    Object.assign(bubble.dataset, { gaLifeSpeech: id, speaker: actor.id, kind: cue.kind,
      recipient: cue.to ?? '', exchange: cue.kind === 'exchange' ? 'opening' : '' });
    const c = portrait.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    const variant = actor.id.startsWith('rival') ? 'rival' : 'player';
    portraitLook.frame(c, { viewport: { w: 25, h: 25 }, reducedMotion: true }, variant,
      () => portraitLook.entity({ role: 'worker-portrait', at: at(12.5, 25), variant }), () => {});
  }
  const half = bubble.offsetWidth / 2;
  // Speakers at the first post talk to their right, so the bubble stays off the dispatcher.
  const lead = actor.id.endsWith('-0') ? actor.x - 12 + half : actor.x;
  const center = Math.min(b.x + b.width - half - 4, Math.max(b.x + half + 4, lead));
  bubble.style.left = Math.round(center) + 'px';
  bubble.style.top = Math.round(actor.y - 4) + 'px';
  bubble.style.setProperty('--tail', Math.round(actor.x - center) + 'px');
}

export function paint(c, { S, layout, locale, time, motion, fast, status, effect, age }) {
  const b = board(layout);
  const replayMotion = motion && !fast && status === 'playing';
  if (effect !== lastEffect) {
    lastEffect = effect;
    serial++;
  }
  cast = [];
  look.frame(c, { viewport: layout, time, reducedMotion: !motion, locale }, art.scene, () => {
    look.background({ role: 'dispatch-hall', bounds: box(0, 0, layout.w, layout.h),
      horizon: b.top, bench: b.bench, variant: art.scene });
    look.surface({ role: 'line-board', box: box(b.x, b.top, b.width, b.height) });
  }, () => {
    lanes(b, S, time, motion, replayMotion, age, effect);
    dispatcher(c, b, S, time, motion, effect, age);
    if (effect) {
      const id = effect.id;
      const placing = id.startsWith('place-');
      const x = placing ? b.xs[Number(id.at(-1))] : b.mid;
      const y = placing ? b.rail[0] - 29 : b.rail[0] + 7;
      look.effect({ role: 'dispatch-response', at: at(x, y), age, duration: 1050,
        strength: layout.phone ? .64 : 1, state: motion ? 'animated' : 'still' });
    }
  });
  speak({ S, b, locale, time, age, effect, status, replayMotion });
  // The machines are drawn in an oblique cutaway: across the line, back along their top faces, up.
  const s = b.phone ? .87 : 1.49;
  const [ox, oy] = [b.xs[0], b.rail[0] + 18 * s];
  life = { actors: cast.map(({ id, role, x, y, height, state, action, revision }) => ({ id, role, x, y, height, state, action, revision })),
    depth: { mode: 'layered', origin: { x: ox, y: oy }, across: { x: ox + 30 * s, y: oy },
      away: { x: ox + 18 * s, y: oy - 18 * s }, raised: { x: ox, y: oy - 30 * s } } };
  animateCounts(S, age, replayMotion);
  const ticking = Boolean(S.race && replayMotion && age < 140 + TICK_MS * S.race.player.frames.length);
  document.documentElement.toggleAttribute('data-ga-race-running', ticking);
}
