import { look, presentation, settings } from './art-look.js';

const K = window.GAME_RULES;
const { sheet } = K;
const byLane = { left: -1, center: 0, right: 1 };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const ease = (t) => 1 - (1 - t) ** 2;
const point = ([x, y]) => ({ x, y });

export function geometry(w, h, dpr) {
  const phone = w < 700;
  const tight = h < 690;
  const rinkWidth = phone ? Math.min(w * .91, 430) : Math.min(w * .50, h * .78, 660);
  const cx = w * (phone ? .5 : .59);
  const top = phone ? (tight ? Math.max(158, h * .31) : h * .277) : Math.max(76, h * .102);
  const floor = h - (phone ? 126 : 92);
  const sx = rinkWidth / (sheet.side * 2);
  const sy = Math.max(120, floor - top) / 1065;
  const P = (x, y) => [cx + sx * x, top + (232 - y) * sy];
  const spread = phone ? rinkWidth * .32 : 154;
  return { w, h, dpr, phone, rinkWidth, cx, top, floor, sx, sy, P, spread,
    buttonWidth: phone ? Math.min(96, spread - 14) : w >= 1100 ? 138 : 126 };
}

// Moves sit on the delivery end of the sheet: the lane a rock leaves from is where the button stands.
export function controls(S, action, r) {
  const { id } = action;
  if (S.mode === 'measure') {
    return { x: r.cx, y: r.h - 70, w: r.phone ? 172 : 204, style: 'advance', mark: 'forward', label: 'waitMeasure', object: true };
  }
  if (S.mode === 'brush') {
    const lane = id === 'wait' ? -1 : id === 'sweep' ? 0 : 1;
    return { x: r.cx + lane * r.spread, y: r.floor, w: r.buttonWidth, style: 'brush',
      mark: ['coast', 'broom', 'hard'][lane + 1], label: ['waitBrush', 'sweep', 'hardShort'][lane + 1], object: true };
  }
  if (id === 'wait') {
    // On a wide screen the pass button hangs from the right edge (scene.css anchors its right side),
    // so a wider label grows away from the right-lane shots instead of into them.
    return { x: r.phone ? r.cx : r.w - 18, y: r.h - (r.phone ? 27 : 42), style: 'pass', label: 'waitAim' };
  }
  const lane = byLane[id.split('-')[1]];
  const draw = action.type === 'draw';
  return { x: r.cx + r.spread * lane, y: r.floor + (draw ? -16 : 40), w: r.buttonWidth,
    style: 'shot ' + action.type, mark: draw ? 'draw-icon' : 'hit-icon', label: draw ? 'drawShort' : 'hitShort',
    impact: draw ? 'low' : 'high', object: true };
}

export function annotate(S, r, label) {
  if (S.mode === 'aim' && S.turn > 0) {
    const key = S.ice.speed < -50 ? 'roadShort' : S.ice.speed > 0 ? 'roadLong' : 'roadEven';
    const [x, y] = r.P(0, sheet.hog);
    label(key, 'ice-sign annotation', r.phone ? { x: r.cx - r.rinkWidth / 2 + 46, y: r.floor - 66 }
      : { x: r.cx - r.rinkWidth / 2 - 70, y });
  }
  const [x, y] = r.P(0, sheet.hog);
  if (!r.phone) label('hog', 'hog-sign annotation', { x: x + r.rinkWidth / 2 + 52, y });
}

// Feedback sits at the object acted on: the club rock that just stopped, or the house after a count.
export function noticeAnchor(S, r) {
  if (S.mode === 'brush') return null;
  const house = () => { const [x, y] = r.P(0, -sheet.house - 20); return { x, y: y + 6 }; };
  if (S.mode === 'measure' || S.notice === 'newEnd') return house();
  const shot = S.lastShots.find(({ rock }) => rock.team === 0);
  if (!shot) return house();
  const [x, y] = r.P(...shot.path.at(-1));
  return { x, y: y + 22 };
}

function stage(r) {
  const { P, w, h, sx, sy, floor, rinkWidth, cx, top } = r;
  const bounds = { x: 0, y: 0, width: w, height: h };
  look.background({ role: 'sports-venue', bounds, horizon: top, center: cx, rinkWidth, variant: settings.venue });
  const x = cx - rinkWidth / 2;
  look.tile({ role: 'sports-ice', footprint: { x, y: top, width: rinkWidth, height: floor - top + 37 } });
  look.tile({ role: 'sports-house', at: point(P(0, 0)), rings: [sheet.house, 122, 61, 15].map(
    (radius) => ({ x: radius * sx, y: radius * sy })) });
  for (const [state, points] of [
    ['center', [P(0, 232), P(0, -787)]],
    ['tee', [P(-sheet.side, 0), P(sheet.side, 0)]],
    ['back', [P(-sheet.side, sheet.back), P(sheet.side, sheet.back)]],
    ['hog', [P(-sheet.side, sheet.hog), P(sheet.side, sheet.hog)]],
  ]) look.link({ role: 'sports-marking', state, points });
}

function athlete(x, y, size, team, phase, reach = 0, pose = 'idle', variant = 'thrower') {
  look.entity({ role: 'sports-athlete', at: { x, y }, size, team, pose, phase, reach, variant });
}

function stands(r, time) {
  for (const side of [-1, 1]) {
    for (let row = 0; row < (r.phone ? 2 : 3); row++) {
      const [x, y] = r.P(side * sheet.side, -94 - row * 235);
      const offset = r.phone ? -side * 11 : side * (row % 2 ? 54 : 87);
      look.background({ role: 'sports-pennant', at: { x: x + offset, y }, facing: side,
        size: r.phone ? .47 : 1, phase: time * 6 + row * 2 + side * 1.4, variant: row % 2 ? 'light' : 'dark' });
    }
    for (let row = 0; row < (r.phone ? 1 : 4); row++) {
      const [x, y] = r.P(side * sheet.side, -65 - row * 150);
      const stride = Math.sin(time * 5 + row * .9);
      const offset = (r.phone ? 11 : 45) + (row % 2) * 18;
      athlete(x + side * offset + stride * (r.phone ? 5 : 10), y + Math.abs(stride) * 4,
        (r.phone ? .48 : .69) + (row % 3) * .06, side > 0 ? 1 : 0, time + row * .43, 0, 'idle', 'spectator');
    }
  }
}

let activeRock;
function stone(r, rock, mark = false, alpha = 1, active = false) {
  const at = point(r.P(rock.x, rock.y));
  const size = { width: Math.max(30, sheet.rock * r.sx * 2 + 6),
    height: Math.max(21, sheet.rock * r.sy * 2 + 7) };
  if (active) activeRock = { ...at, ...size };
  look.entity({ role: 'sports-stone', at, size, team: rock.team, alpha,
    state: mark ? 'counting' : active ? 'active' : 'resting' });
}

export const DELIVER_MS = 1000;
export const SHOT_MS = 450;
const BEAT_MS = 600;
const RETURN_MS = 500;
// The rock waits a little up the sheet from the hack so the lane buttons never cover it, and the
// slide ends before the hog line, where the rules require the release.
const HACK = sheet.hack + 88;
const SLIDE = 65;
const HOME = { x: 36, y: HACK + 17 };
const behind = (rock) => ({ x: rock.x + 36, y: rock.y + 17 });

// Where the rock leaves the thrower's hand for the selected line, before any sweeping.
function release(S) {
  const { x, bend } = K.destination(S.ice, S.selected, 0);
  return { x: x - bend, y: HACK + SLIDE, team: 0 };
}

export const shotTime = (S, effect) => effect ? SHOT_MS * S.lastShots.length : 0;

// The club thrower is the acting character. Their place on the sheet is continuous within an end:
// set in the hack, slide out with the rock, call the sweep at release, then walk back.
let witness = { at: { ...HOME } };
export const throwerAt = () => ({ ...witness.at });
function thrower(S, effect, age, status) {
  const shots = shotTime(S, effect);
  const start = effect?.start ?? HOME;
  if (S.mode === 'brush') {
    const end = behind(release(S));
    const u = effect?.from === 'aim' ? ease(clamp(age / DELIVER_MS, 0, 1)) : 1;
    return { at: { x: mix(start.x, end.x, u), y: mix(start.y, end.y, u) }, pose: 'work' };
  }
  if (!effect) return { at: { ...HOME }, pose: status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : 'idle' };
  if (status !== 'playing') {
    return { at: start, pose: age < shots ? 'work' : status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : 'react' };
  }
  const hold = shots + (effect.from === 'measure' ? 0 : BEAT_MS);
  const u = ease(clamp((age - hold) / RETURN_MS, 0, 1));
  const at = { x: mix(start.x, HOME.x, u), y: mix(start.y, HOME.y, u) };
  if (effect.from === 'measure') return { at, pose: age < BEAT_MS ? 'walk' : 'idle' };
  if (effect.from === 'aim') return { at, pose: age < hold ? 'react' : 'idle' };
  const pose = age < shots ? 'work' : age < hold ? (S.ok ? 'celebrate' : 'react') : u < 1 ? 'walk' : 'idle';
  return { at, pose };
}

function showDelivery(r, S, age, effect) {
  const end = release(S);
  const u = effect?.from === 'aim' ? ease(clamp(age / DELIVER_MS, 0, 1)) : 1;
  const lead = { x: mix(0, end.x, u), y: mix(HACK, end.y, u), team: 0 };
  // Where the rock would stop with each sweep level still affordable: coast, sweep, hard sweep.
  const levels = [0, 1, 2].filter((cost) => cost <= S.energy);
  const reveal = clamp((u - .15) / .85, 0, 1);
  for (const cost of levels) {
    const stop = K.destination(S.ice, S.selected, cost);
    const to = r.P(stop.x, stop.y);
    const from = r.P(end.x, end.y);
    const mid = r.P(mix(end.x, stop.x, .25), (stop.y + end.y) / 2);
    if (!cost) look.link({ role: 'sports-path', state: 'forecast', points: [from, mid, to], alpha: reveal });
    look.hint({ role: 'sports-stop', at: point(to), state: ['coast', 'sweep', 'hard'][cost],
      size: { width: 26 - cost * 4, height: 14 - cost * 2 }, alpha: reveal });
  }
  stone(r, lead, false, 1, true);
}

function pathAt(path, u) {
  const i = Math.min(path.length - 2, Math.floor(u * (path.length - 1)));
  const t = u * (path.length - 1) - i;
  return [mix(path[i][0], path[i + 1][0], t), mix(path[i][1], path[i + 1][1], t)];
}

function animateShots(r, S, effect, age, time) {
  const startsRound = S.rivalThrows === 1 && !S.throws && effect.id === 'wait';
  const index = Math.floor(age / SHOT_MS);
  const shot = S.lastShots[index];
  if (!shot || startsRound && index > 0) return false;
  const previous = index === 0 ? startsRound ? S.fixture.setup.map(([team,x,y], i) =>
    ({ team, x: x * S.fixture.mirror, y, id: i + 1 })) : effect.before : S.lastShots[index - 1].after;
  const local = age % SHOT_MS;
  const u = ease(clamp(local / (SHOT_MS * .72), 0, 1));
  const settle = clamp((local - SHOT_MS * .7) / (SHOT_MS * .3), 0, 1);
  const rockId = shot.rock.id;
  const old = previous.filter((rock) => rock.id !== rockId);
  for (const rock of old) {
    const after = shot.after.find(({ id }) => id === rock.id);
    if (!settle || !after) stone(r, rock, false, after ? 1 : 1 - settle);
    else stone(r, { ...rock, x: mix(rock.x, after.x, settle), y: mix(rock.y, after.y, settle) });
  }
  // Shots leave from the release point, just short of the hog line.
  const path = shot.path.map((point, i) => i ? point : [point[0], Math.max(point[1], HACK + SLIDE)]);
  const [x, y] = pathAt(path, u);
  const landing = shot.after.some(({ id }) => id === rockId);
  stone(r, { ...shot.rock, x, y }, false, landing ? 1 : 1 - settle, shot.rock.team === 0);
  const [nodeX, nodeY] = r.P(x, y);
  look.link({ role: 'sports-path', state: 'trail', points: [[nodeX, nodeY + 6], [nodeX, nodeY + 18],
    [nodeX + (shot.rock.team === 0 ? -5 : 5), nodeY + 32]], alpha: 1 });
  const swept = shot.rock.team === 0 && ['sweep', 'sweep-hard'].includes(effect.id);
  if (swept && u < .95) {
    const scale = r.phone ? .55 : .78;
    athlete(nodeX - (r.phone ? 26 : 40), nodeY + 16, scale, 0, time * (effect.id === 'sweep-hard' ? 2 : 1.4), 1, 'work');
    if (effect.id === 'sweep-hard') athlete(nodeX + (r.phone ? 26 : 40), nodeY + 16, scale, 0, time * 2 + .5, 1, 'work');
  }
  return true;
}

function cues(r, S, effect, age, status, reducedMotion, settleNow) {
  const shots = shotTime(S, effect);
  if (status !== 'playing' && (settleNow || age >= shots)) {
    look.effect({ role: 'sports-finale', state: status, at: point(r.P(0, 0)),
      bounds: { x: 0, y: 0, width: r.w, height: r.h }, rinkWidth: r.rinkWidth, horizon: r.top });
  }
  if (!effect || !Number.isFinite(age)) return;
  const sample = (kind, suffix, at, since, state, anchors) => {
    const event = presentation.event({ id: effect.id + '-' + suffix, kind, at, state, anchors,
      objectRole: 'sports-stone', cueId: kind === 'terminal-payoff' ? state : undefined });
    const cue = presentation.sample(event, settleNow ? age : age - since, reducedMotion);
    if (cue) look.effect({ ...cue, role: 'sports-response' });
  };
  if (effect.from === 'aim' && S.mode === 'brush') {
    const launched = release(S);
    sample('transfer', 'release', point(r.P(launched.x, launched.y)), DELIVER_MS * .66, 'released',
      { from: point(r.P(0, HACK)) });
  }
  for (const [i, shot] of S.lastShots.entries()) {
    if (shot.touched) sample('contact', i, point(r.P(...shot.touched)), SHOT_MS * (i + .7), 'contact');
  }
  const last = S.lastShots.find(({ rock }) => rock.team === 0);
  const destination = point(last ? r.P(...last.path.at(-1)) : r.P(0, 0));
  if (status === 'playing' && effect.from === 'brush' && last) {
    sample('state-change', 'landed', destination, shots, S.ok ? 'success' : 'mistake');
  }
  if (status !== 'playing') {
    sample('terminal-payoff', 'result', destination, shots, status);
  }
}

export function paint(c, { S, layout: r, time, age, cueAge, effect, status, reducedMotion, locale }) {
  activeRock = null;
  let paintedActor;
  look.frame(c, { viewport: r, time, reducedMotion, locale }, settings.venue, () => stage(r), () => {
    stands(r, time);
    const shots = shotTime(S, effect);
    const animating = effect && age < shots && S.lastShots.length && animateShots(r, S, effect, age, time);
    if (!animating) {
      const marked = new Set(S.mode === 'measure' ? K.score(S.stones).counting : []);
      for (const rock of S.stones) stone(r, rock, marked.has(rock.id));
      if (S.mode === 'brush') showDelivery(r, S, age, effect);
    }
    const actor = thrower(S, effect, age, status);
    if (status === 'playing' && S.mode === 'aim' && !animating) {
      stone(r, { x: 0, y: HACK + Math.sin(time * 3.8) * 2, team: 0 }, false, 1, true);
    }
    const scale = r.phone ? .7 : .92;
    const [x, foot] = r.P(actor.at.x, actor.at.y);
    athlete(x, foot, scale, 0, time, S.mode === 'brush' ? 1 : .4, actor.pose);
    cues(r, S, effect, cueAge, status, reducedMotion, reducedMotion || !Number.isFinite(age));
    paintedActor = [x, foot, scale, actor];
  });
  publish(c, r, ...paintedActor, effect);
}

export const actionObject = () => activeRock && { ...activeRock };

// Painted-frame witnesses for staging and character checks, in page pixels.
const poses = new Map();
function publish(c, r, x, foot, scale, actor, effect) {
  const action = effect?.id ?? null;
  const key = action && effect.at;
  let entry = poses.get('thrower');
  if (!entry || entry.state !== actor.pose || entry.key !== key) {
    entry = { state: actor.pose, key, revision: (entry?.revision ?? -1) + 1 };
    poses.set('thrower', entry);
  }
  const height = 78 * scale;
  const face = { x: x - 13 * scale, y: foot - 74 * scale, width: 26 * scale, height: 27 * scale };
  const root = { x, y: foot };
  witness = { at: actor.at, stage: { scene: 'sheet', subjects: [{ id: 'thrower', kind: 'actor', layer: c.canvas, root, height, face,
    bounds: { x: x - 24 * scale, y: foot - height, width: 58 * scale, height },
    contact: { point: root, surface: { x, y: foot } } }] },
    life: { actors: [{ id: 'thrower', role: 'player', x: face.x + face.width / 2, y: face.y, height,
      state: entry.state, action, revision: entry.revision }] } };
}
window.__GA_ART_STAGE__ = () => witness.stage;
window.__GA_LIFE__ = () => witness.life;
