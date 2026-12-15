import settings from './art-settings.js';
import { look, presentation } from './art-look.js';

const { config } = window.GAME_RULES;
const { art, archive } = settings;
const STOP = 90, SLIDE = 520, LAND = 760, REACT = 1300;
const low = Math.min(...config.sizes), high = Math.max(...config.sizes);
const pad = (high - low) * .1;
const dialRange = [low - pad, high + pad];
const crew = ['lead', 'spotter', 'loader'];
const poses = ['idle', 'celebrate', 'fail', 'react'];
let canvas, screen, view, backdrop = [], density, gateShown, lastTime = 0;

function image(name) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = './assets/art/' + name + '.webp';
  });
}

export async function mount(surface) {
  canvas = surface;
  screen = canvas.getContext('2d', { alpha: false });
  if (archive) backdrop = await Promise.all(['wide', 'tall'].map(image));
}

export function resize(layout) {
  view = layout;
  density = Math.max(layout.pixelRatio, devicePixelRatio || 1);
  canvas.width = Math.round(layout.width * density);
  canvas.height = Math.round(layout.height * density);
  gateShown = null;
}

function geo() {
  const { width: w, height: h } = view;
  const phone = w < 680;
  const beltY = h * (phone ? .45 : .5);
  const gx = w * .5;
  const spread = phone ? w * .32 : Math.min(w * .26, 330);
  const crateW = phone ? Math.min(w * .28, 118) : Math.min(spread * .7, 220);
  const crateH = crateW * (phone ? 1 : .62);
  const unit = phone ? Math.min(w * .058, 24) : Math.min(h * .044, 34);
  const gauge = phone ? { x: w * .25, y: h * .304, r: Math.min(w * .13, 50) }
    : { x: gx - Math.min(w * .13, 170), y: h * .25, r: Math.min(h * .11, 88) };
  return { w, h, phone, beltY, gx, spread, crateW, crateH, crateTop: h * (phone ? .69 : .73), unit, gauge,
    beltH: unit * 1.7, x0: -unit * 3, crate: (i) => gx + (i - 1) * spread };
}

export function points(layout) {
  view = layout;
  const g = geo();
  return {
    'bin-1': [g.crate(0), g.crateTop + g.crateH * .4], 'bin-2': [g.crate(1), g.crateTop + g.crateH * .4],
    'bin-3': [g.crate(2), g.crateTop + g.crateH * .4],
    wait: g.phone ? [g.w * .2, g.beltY + 66] : [g.w * .16, g.beltY + g.h * .11],
  };
}

export function promptPoint(id, [x], layout) {
  view = layout;
  const g = geo();
  const edge = g.phone ? 96 : 120;
  return [Math.max(edge, Math.min(g.w - edge, x)), g.crateTop - (g.phone ? 28 : 36)];
}

export function readouts(state, positions, layout, pending) {
  view = layout;
  const g = geo();
  const clockRunning = state.round >= 2;
  const gateLabel = state.warmup ? 'gateReady' : clockRunning && (state.remaining < config.settle ? 'gateLocked' :
    state.settle || (pending && pending !== 'wait') ? 'gateMoving' : null);
  const seconds = Math.ceil(state.warmup * config.tickMs / 1000);
  const gatePoint = g.phone ? [g.w * .73, g.beltY - g.beltH - 49] : [g.gx + g.w * .11, g.beltY - g.beltH - 34];
  return [
    { key: 'size', values: state, point: [g.gauge.x, g.gauge.y + g.gauge.r * .36] },
    ...(gateLabel ? [{ key: gateLabel, values: { seconds }, point: gatePoint }] : []),
    ...[0, 1, 2].map((i) => ({
      key: ['cutLow', 'cutMid', 'cutHigh'][i],
      values: { low: config.cuts[0], last: config.cuts[1] - 1, high: config.cuts[1], top: config.cuts[0] - 1 },
      point: [g.crate(i), g.crateTop + g.crateH * .83],
    })),
  ];
}

const floorX = (g) => g.gx - g.spread * .5;
const floorY = (g) => g.crateTop + g.crateH * (g.phone ? .2 : .55);

function flight(g, result, age, unit, surface) {
  const ix = result.routed;
  const start = [g.gx - unit * .2, surface];
  const mouth = ix < 0 ? [floorX(g), floorY(g)] : [g.crate(ix), g.crateTop - unit * .1];
  if (age < STOP) return { x: start[0], y: start[1], squash: 1.18 };
  if (age < SLIDE) {
    const u = (age - STOP) / (SLIDE - STOP);
    const e = u * u;
    const lift = ix < 0 ? Math.sin(Math.PI * Math.min(1, u * 1.3)) * unit * 2.4 : Math.sin(Math.PI * u) * unit * .6;
    return { x: start[0] + (mouth[0] - start[0]) * e, y: start[1] + (mouth[1] - start[1]) * e - lift, squash: 1 };
  }
  const v = Math.min(1, (age - SLIDE) / (LAND - SLIDE));
  const hop = Math.sin(Math.PI * v) * unit * (1 - v) * 1.4;
  return { x: mouth[0], y: mouth[1] - hop, squash: v < .2 ? 1.25 - v : 1 };
}


function actor(g, index, pose, time, age, motion, revision, action) {
  const places = g.phone
    ? [[.13, .985, .145], [.87, .63, .145], [.87, .985, .145]]
    : [[.10, .96, .245], [.84, .65, .235], [.91, .96, .245]];
  const [x, y, scale] = places[index];
  const height = g.h * scale, width = height * .6;
  const facing = index === 0 ? 1 : -1;
  const root = { x: x * g.w, y: y * g.h };
  const lift = motion && pose === 'celebrate' ? Math.abs(Math.sin(age / 150 + index)) * height * .08 : 0;
  const sway = motion ? Math.sin(time * 2.6 + index) * height * .015 : 0;
  const at = { x: root.x + sway, y: root.y - lift };
  const bounds = { x: at.x - width / 2, y: at.y - height, width, height };
  look.entity({ role: 'conveyor-worker', id: crew[index], at, size: height, facing, pose, variant: index });
  const face = { x: at.x - height * .12, y: bounds.y + height * .11, width: height * .24, height: height * .2 };
  return {
    actor: { id: crew[index], role: 'npc', x: at.x, y: bounds.y, height, revision, state: pose, action },
    subject: { id: crew[index], kind: 'actor', layer: canvas, bounds, height, face, root,
      contact: pose === 'celebrate' ? null : { point: at, surface: { x: at.x, y: root.y } } },
  };
}

let witness = { actors: [], subjects: [], payload: null };
window.__GA_LIFE__ = () => ({ actors: witness.actors });
window.__GA_ART_STAGE__ = () => ({ scene: art.site ?? 'sorting-floor', subjects: witness.subjects });
window.__GA_CONVEYOR_FRAME__ = () => ({ payload: witness.payload });

function workpiece(x, y, reading, unit, seed, state, squash = 1) {
  const scale = art.item === 'letter' ? .7 + .42 * Math.log(reading / low) / Math.log(high / low)
    : art.item === 'bag' ? .72 + .55 * (reading - low) / (high - low) : reading / config.cuts[1];
  const size = unit * scale * 2.65;
  look.entity({ role: 'conveyor-payload', at: { x, y }, size, seed, state, squash });
  return { x: x - size / 2, y: y - size * .66, width: size, height: size * 1.16 };
}

export function paint({ state, status, layout, time, age, revealAge = age, result, history = [], motion, fraction, pending }) {
  view = layout;
  const g = geo();
  const dt = Math.max(0, Math.min(.1, time - lastTime));
  lastTime = time;
  const { w, h, unit, beltY, beltH, gx, x0, crateTop, crateW, crateH } = g;
  const end = gx - unit * .4, top = beltY - beltH * .55;
  const speed = state.round >= config.rounds / 2 ? 1.7 : 1;
  const span = state.round < 2 ? config.travel[state.tier][0] : state.travel;
  const stripe = x0 + (end - x0) * (1 - (config.settle - 1) / span);
  const target = [-.95, 0, .95][state.gate] ?? 0;
  gateShown = gateShown == null || !motion ? target : gateShown + (target - gateShown) * Math.min(1, dt * 14);
  const locked = state.round >= 2 && state.remaining < config.settle;
  const queued = state.settle ? state.command : pending && pending !== 'wait' ? Number(pending.at(-1)) - 1 : -2;
  const playing = status === 'playing', reacting = playing && result && age < REACT;
  const landed = history.filter((_, k) => k < history.length - 1 || !result || age >= LAND || !motion || !playing);
  const surface = () => top - unit * .82;
  const crewFrames = [];
  let payload = null;
  const worker = (k) => {
    const pose = status === 'won' ? 1 : status === 'lost' ? 2 : !reacting ? 0
      : result.ok ? Number(age >= STOP) : result.routed < 0 || k === (result.routed === 0 ? 0 : 2) ? 3 : 2;
    crewFrames.push(actor(g, k, poses[pose], time, age, motion, history.length, pose ? result?.id ?? null : null));
  };

  screen.setTransform(density, 0, 0, density, 0, 0);
  look.frame(screen, { viewport: { w, h }, time, reducedMotion: !motion, locale: document.documentElement.lang }, archive, () => {
    look.background({ role: 'conveyor-floor', bounds: { x: 0, y: 0, width: w, height: h },
      horizon: beltY - beltH, image: backdrop[Number(w < h)] });
  }, () => {
    worker(1);
    look.link({ role: 'conveyor-belt', box: { x: x0, y: top, width: end - x0, height: beltH }, phase: time * unit * speed });
    look.hint({ role: 'conveyor-cutoff', box: { x: stripe - unit * .33, y: top, width: unit * .66, height: beltH * .55 },
      state: locked ? 'warning' : 'ready' });
    for (let i = 0; i < 3; i++) {
      const at = { x: g.crate(i), y: crateTop };
      look.link({ role: 'conveyor-chute', points: [[gx, beltY + beltH * .35], [at.x, at.y + 4]], width: g.phone ? 20 : 30,
        state: state.gate === i ? 'active' : queued === i ? 'queued' : 'idle', phase: time });
      const items = landed.filter((entry) => entry.routed === i);
      const box = { x: at.x - crateW / 2, y: at.y, width: crateW, height: crateH };
      look.entity({ role: 'conveyor-bin', at, box, variant: i, state: 'back' });
      const per = g.phone ? 4 : 5;
      items.slice(-per * 2).forEach((item, k) => {
        const col = k % per, row = Math.floor(k / per);
        workpiece(at.x + (col - (per - 1) / 2) * crateW * .75 / per, at.y - unit * (.25 + row * .8),
          item.size, unit * .44, item.seed, item.ok ? 'sorted' : 'missed');
      });
      look.entity({ role: 'conveyor-bin', at, box, variant: i, state: 'front', value: items.filter((entry) => entry.ok).length });
    }
    landed.filter((entry) => entry.routed < 0).slice(-6).forEach((item, k) =>
      workpiece(floorX(g) + (k % 3 - 1) * unit * 1.2, floorY(g) - Math.floor(k / 3) * unit,
        item.size, unit * .56, item.seed, 'missed'));
    look.entity({ role: 'conveyor-gate', at: { x: gx, y: beltY }, size: unit * 1.8, angle: gateShown,
      state: locked ? 'locked' : state.settle ? 'moving' : state.gate >= 0 ? 'ready' : 'idle' });
    look.meter({ role: 'conveyor-dial', at: g.gauge, range: dialRange, thresholds: config.cuts, value: state.size,
      leadTo: top });
    if (playing) {
      const waiting = state.round < 2 || state.warmup;
      const progress = waiting ? 0 : Math.max(0, Math.min(1, (state.travel - state.remaining + fraction) / state.travel));
      const from = waiting ? gx * (g.phone ? .49 : .38) : x0;
      payload = workpiece(from + (end - unit * .6 - from) * progress, surface(), state.size, unit, state.round, 'live');
    }
    look.entity({ role: 'conveyor-hopper', at: { x: x0 + unit * 3, y: top }, size: unit * (g.phone ? 2.1 : 3), phase: time });
    if (result && history.length && playing && motion && age < LAND) {
      const last = history.at(-1);
      const p = flight(g, result, age, unit, surface());
      workpiece(p.x, p.y, last.size, age < SLIDE ? unit : unit * (1 - .38 * Math.min(1, (age - SLIDE) / 200)),
        last.seed, 'transfer', p.squash);
    }
    worker(0);
    worker(2);
    if (result && revealAge < SLIDE + 900) {
      const from = { x: gx - unit * .2, y: surface() };
      const at = result.routed < 0 ? { x: floorX(g), y: floorY(g) } : { x: g.crate(result.routed), y: crateTop - unit * .1 };
      const kind = !playing ? 'terminal-payoff'
        : motion && age < STOP ? 'contact' : result.ok ? 'transfer' : 'rejected-action';
      const event = presentation.event({ id: 'sort-' + history.length + '-' + kind, kind,
        objectRole: 'conveyor-bin', sourceRole: 'conveyor-payload', at: kind === 'contact' ? from : at,
        anchors: { from }, state: !playing ? status : result.ok ? 'sorted' : 'missed',
        deltas: { sorted: result.ok ? 1 : 0 } });
      const elapsed = motion && playing && kind !== 'contact' ? revealAge - SLIDE : revealAge;
      const cue = presentation.sample(event, elapsed, !motion);
      if (cue) look.effect({ ...cue, role: 'conveyor-feedback', size: unit });
    }
  });
  witness = { actors: crewFrames.map(({ actor }) => actor), subjects: crewFrames.map(({ subject }) => subject), payload };
}

export function decorate(element, kind, state) {
  const role = 'conveyor-' + kind;
  return kind === 'readout' || kind === 'prompt' ? look.hint({ element, role, state }) : look.surface({ element, role, state });
}

// The tally is a deadline meter: correct sorts against the quota, due when the last item lands.
// It warns once the items left leave little or no room for misses.
export function meter(el, state, tally, labels) {
  const remaining = config.rounds - state.round;
  const needed = state.target - state.good;
  const level = needed <= 0 ? 'ok' : needed >= remaining ? 'danger' : needed >= remaining - 2 ? 'caution' : 'ok';
  const warning = level === 'ok' ? '' : needed > remaining ? labels.quotaOut : needed === remaining ? labels.quotaNoSlack : labels.quotaTight;
  Object.assign(el.dataset, { gaMeter: 'good', gaDeadline: 'round', gaDue: String(config.rounds),
    gaTarget: String(state.target), gaLevel: level });
  const name = document.createElement('span');
  name.dataset.gaMeterLabel = '';
  name.textContent = labels.quota;
  const parts = [name, ' ' + tally];
  if (warning) {
    const flag = document.createElement('span');
    flag.dataset.gaWarning = '';
    flag.className = 'quota-warning';
    flag.textContent = warning;
    parts.push(' ', flag);
  }
  look.meter({ element: el, role: 'conveyor-quota', state: level });
  el.replaceChildren(...parts);
  // A missed quota is the only way to lose, so the result card's cause names this meter.
  const cause = document.querySelector('#end [data-ga-cause]');
  if (cause) cause.dataset.gaCause = 'good';
}
