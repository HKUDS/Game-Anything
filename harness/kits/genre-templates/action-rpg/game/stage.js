import { threatens, walkable } from './geometry.js';
import { look, presentation } from './art-look.js';
import { actFor, latchBanks, roomScenery } from './rooms.js';

const unit = (n) => Math.min(1, Math.max(0, n));
const ease = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);
const screen = (x, y) => ({ x, y });
const box = (x, y, width, height) => ({ x, y, width, height });

// Canvas and DOM use the same projected cell centers. Depth increases toward the player.
export function floorPlan({ w, h }) {
  const small = w < 680;
  const compact = !small && h < 600;
  const tight = small || compact;
  const top = compact ? 7 : small ? Math.min(248, h * .315) : Math.min(192, h * .255);
  const end = compact ? h - 7 : h - (small ? 180 : 145);
  const dx = compact ? Math.min(64, (h - 14) / 7, (w - 382) / 7) : small ? (w - 10) / 7 : Math.min((w - 80) / 7.9, 112);
  const dy = compact ? dx : (end - top) / 7;
  const cx = compact ? Math.round(w - 18 - 3.5 * dx) : Math.round(w / 2);
  const taper = compact ? 0 : small ? Math.max(0, Math.min(.065, (dx - 52) / (dx * .86))) : .225;
  const depth = compact ? 0 : small ? Math.min(.02, Math.max(0, (dy - 52) / (2 * dy))) : .075;
  const project = (x, y) => screen(cx + x * dx * (1 + taper * y / 3.5),
    top + (y + 3.5) * dy - depth * dy * (3.5 - y) * (3.5 + y) / 3.5);
  const cy = project(0, 0).y;
  const face = (x0, y0, x1, y1) => [
    project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1),
  ].map(({ x, y }) => [x, y]);
  const cell = (x, y) => {
    const polygon = face(x - .5, y - .5, x + .5, y + .5);
    const xs = polygon.map(([x]) => x);
    const left = Math.min(...xs);
    return { polygon, rect: box(left, polygon[0][1], Math.max(...xs) - left, polygon[3][1] - polygon[0][1]) };
  };
  const feet = (x, y) => project(x, y + .44);
  let name, info, row, foot, dock;
  if (compact) {
    const column = cx - 3.5 * dx - 14;
    const lx = Math.round(column / 2 + 4);
    const gap = Math.min(84, column / 5);
    name = screen(lx, h - 213);
    info = [screen(lx, h - 178), screen(lx, h - 140)];
    row = { y: h - 33, xs: [0, 1, 2, 3].map((i) => lx + (i - 1.5) * gap) };
    dock = (i) => screen(lx + (i - 2) * gap, h - 91);
    foot = { cost: screen(lx, h - 118), hint: screen(lx, h - 265) };
  } else {
    name = screen(cx, small ? top - 63 : top - 23);
    info = small ? [screen(w * .25, top - 24), screen(w * .75, top - 24)]
      : [screen(cx - 2.55 * dx, top - 23), screen(cx + 2.55 * dx, top - 23)];
    row = { y: h - 32, xs: [.14, .38, .62, .86].map((portion, i) =>
      small ? Math.round(w * portion) : cx + (i - 1.5) * 128) };
    dock = (i) => screen(i === 4 ? (small ? w * .80 : cx + 210) :
      (small ? 27 : cx - 136) + i * (small ? 54 : 65), h - 92);
    foot = { cost: screen(cx, end + (small ? 19 : 17)), hint: screen(small ? w * .18 : cx - 358, end + 26) };
  }
  const body = compact ? .70 : small ? Math.max(.8, Math.min(1.46, h / 580)) : Math.min(1.77, h / 452);
  const drive = compact ? .73 : small ? Math.min(1.18, w / 335) : Math.min(1.66, w / 700);
  return { cx, cy, dx, dy, top, end, small, compact, tight, name, info, row, foot, dock, body, drive,
    feet, cell, face, project };
}

export const driveContact = (f) => screen(f.cx, f.cy + f.dy * .12 - 25 * f.drive);

function fixed(layout, f, S) {
  const { w, h } = layout;
  look.background({ id: 'bay', role: 'room', bounds: box(0, 0, w, h), horizon: f.top,
    landmarks: [], seed: S.bay * 97 + 1, variant: S.enemy.visual });
  roomScenery(look, f, S.enemy, S.bay, S.mode === 'bench', walkable);
}

function installedBanks(f, S, status) {
  const e = S.enemy;
  const act = actFor(S.bay);
  const released = e.latches - (status === 'won' ? 0 : e.left);
  const count = act === 'vault' ? 3 : 2;
  const nodes = latchBanks(e, released, count);
  nodes.forEach(({ active, left }, i) => {
    const at = f.project(nodes.length === 3 ? [-2.1, 0, 2.1][i] : [-1.55, 1.55][i], i === 1 && count === 3 ? -2.35 : -1.7);
    const hub = f.project(0, -.19);
    const state = !left ? 'spent' : active && status === 'lost' ? 'locked' : active && e.stance === 'warn' ? 'warning' : active ? 'active' : 'standby';
    look.link({ id: 'feed-' + i, role: 'room-edge', variant: 'feed', act, state,
      points: [[at.x, at.y], [at.x, hub.y], [hub.x, hub.y]] });
    look.entity({ id: 'latch-bank-' + i, role: 'latch-bank', kind: 'prop', act, state, left, at,
      size: f.small ? .70 : f.compact ? .62 : 1.06 });
  });
}

function serviceShutter(f, S, status, effect, age, motion) {
  const at = f.project(0, -2.54);
  const released = S.enemy.latches - S.enemy.left;
  const lifting = effect?.releaseDelta && !effect.newBay && motion;
  const travel = released - (lifting ? 1 - ease(unit(age / 380)) : 0);
  const lift = (status === 'won' ? 1 : unit(travel / S.enemy.latches)) * f.dy * .81;
  const span = Math.min(f.dx * .88, 83);
  const floor = at.y + f.dy * .3;
  const jambs = [at.x - span / 2, at.x + span / 2];
  for (const [i, x] of jambs.entries()) {
    look.link({ id: 'lift-guide-' + i, role: 'drive-axis', width: 4 * f.drive, direction: 'y',
      state: 'open', points: [[x, floor - f.dy * 1.2], [x, floor]] });
  }
  look.entity({ id: 'service-shutter', role: 'latch-bank', kind: 'prop', variant: 'shutter',
    state: status === 'won' ? 'spent' : 'locked', at: screen(at.x, floor - lift),
    size: Math.min(1.32, span / 56), left: 0 });
  const hub = driveContact(f);
  look.link({ id: 'service-feed', role: 'room-edge', variant: 'feed', state: status === 'lost' ? 'locked' :
    released ? 'spent' : 'active', act: actFor(S.bay),
    points: [[hub.x, hub.y], [jambs[1] + 10 * f.drive, hub.y - f.dy * .5], [jambs[1], floor]] });
}

function route(f, S, status, effect, age, motion) {
  const width = Math.min(f.dx * 3.22, 294);
  const y = f.compact ? f.name.y - 23 : f.top - (f.small ? 89 : 46);
  look.meter({ id: 'route', role: 'route', at: screen(f.compact ? f.name.x : f.cx, y),
    width, value: S.good, range: [0, S.target], current: S.bay, state: status, cuts: [3, 7] });
  if (status === 'playing' && effect?.newBay) {
    const fitted = effect.id.startsWith('fit-');
    const at = fitted ? f.feet(S.x, S.y) : f.project(0, 3.48);
    const cue = presentation.event({ id: 'entry', kind: 'transfer', state: 'entry', at,
      ...(fitted ? { objectRole: 'mechanic', cueId: 'fitting', anchors: { from: f.project(0, 0) } }
        : { objectRole: 'drive', cueId: 'entry' }) });
    const frame = presentation.sample(cue, age, !motion);
    if (frame) look.effect({ ...frame, width: f.dx * 2.8, height: f.dy * .32 });
  }
}

function marks(f, S, status) {
  const { dx, dy, cell, feet } = f;
  const e = S.enemy;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    if (!(i || j)) continue;
    const { rect, polygon } = cell(i, j);
    const blocked = e.blocked && e.pad[0] === i && e.pad[1] === j;
    const contact = e.contacts.some(([x, y]) => x === i && y === j);
    if (status === 'playing' && (blocked || contact)) look.hint({ id: 'lane:' + i + ':' + j, role: 'lane',
      box: rect, polygon, state: blocked ? 'blocked' : 'contact', targetId: 'drive' });
    if (status === 'playing' && walkable(e, i, j) && e.stance === 'warn' && threatens(e, i, j)) {
      look.hint({ id: 'warning:' + i + ':' + j, role: 'danger', box: rect, polygon,
        state: e.clock === 1 ? 'urgent' : 'warning', targetId: 'drive' });
    if (blocked) look.entity({ id: 'shutter', kind: 'prop', role: 'latch-bank', variant: 'shutter', state: 'locked',
      left: 0, at: f.project(i, j - .05), size: f.small ? .57 : .88 });
    }
  }
  if (status !== 'playing') return;
  const { x, y } = feet(S.x, S.y);
  look.hint({ id: 'position', role: 'footing', at: screen(x, y),
    box: box(x, y, Math.min(dx * .56, 48), Math.min(dy * .4, 22)), targetId: 'mechanic' });
}

function drive(f, S, effect, age, motion, status, open) {
  const { cx, cy } = f;
  const enemy = S.enemy;
  const locked = enemy.stance === 'warn';
  const gone = status === 'won';
  const hit = effect?.contact && effect.good && motion && age < 310 && !effect.newBay;
  const state = gone ? 'cleared' : status === 'lost' ? 'locked' : hit ? 'impact' : locked ? 'warning' : 'open';
  const scale = f.drive * (1 + .065 * Math.min(S.round, 3)) * (S.bay === 9 ? 1.19 : 1);
  const recoil = hit ? Math.sin(unit(age / 310) * Math.PI) * 9 : 0;
  const x = cx - Math.sign(effect?.fromX || 1) * recoil, y = cy + f.dy * .12 - recoil / 2;
  const phase = motion && hit ? unit(age / 420) : 1;
  look.entity({ id: 'drive', kind: 'prop', role: 'drive', variant: enemy.visual, at: screen(x, y), size: scale,
    state, phase, latches: enemy.latches, left: gone ? 0 : enemy.left, sign: enemy.sign,
    widthScale: f.small ? .80 : 1, anchors: { impact: screen(x, y) } });
  const count = Math.max(enemy.latches, 1);
  const pitch = Math.min(23 * f.drive, 92 * f.drive / count);
  for (let i = 0; i < count; i++) {
    const pinX = x + (i - (count - 1) / 2) * pitch;
    const released = gone || i < count - enemy.left;
    const head = y - (released ? 52 : 36) * scale;
    look.link({ id: 'latch-pin-' + i, role: 'drive-axis', direction: 'y',
      points: [[pinX, head], [pinX, head + 12 * scale]], width: 6 * f.drive,
      state: released ? 'open' : 'warning' });
  }
  const horizontal = enemy.axis === 'x';
  look.link({ id: 'axle', role: 'drive-axis', points: horizontal
    ? [[x - 38 * scale * (f.small ? .74 : 1), y - 3 * scale], [x + 38 * scale * (f.small ? .74 : 1), y - 3 * scale]]
    : [[x, y - 27 * scale], [x, y + 13 * scale]], direction: enemy.axis, width: 4 * scale,
    state: locked && status === 'playing' ? 'warning' : 'open' });
  if (open && !gone) {
    const top = y - 20 * scale;
    look.hint({ id: 'in-reach', role: 'reach', at: screen(x, top), targetId: 'drive',
      box: box(x, top, (f.small ? 95 : 128) * scale, 104 * scale) });
  }
  return box(cx - 58 * scale, y - 72 * scale, 116 * scale, 97 * scale);
}

// The cast witness and staging witness come from the same frame that paints the mechanic.
let revision = 0;
let lastEffect = null;
let actorFrame = null;
let staging = null;
const poseFor = (kind, status, active) => status === 'lost' ? 'fail' : status === 'won' ? 'celebrate' :
  !active ? 'idle' : kind.startsWith('move-') ? 'walk' : kind === 'dodge' || kind === 'wait' ? 'react' : 'work';

function worker(f, S, time, effect, age, motion, status, spot) {
  const { dx, dy, body } = f;
  const kind = effect?.newBay ? '' : effect?.id || '';
  const settling = motion && age < 245 ? 1 - ease(age / 245) : 0;
  const moved = kind.startsWith('move-') || kind === 'dodge';
  const glide = moved && motion && age < 320 ? 1 - smooth(age / 320) : 0;
  const at = spot ?? f.feet(S.x + (glide ? (effect.fromX - S.x) * glide : 0),
    S.y + (glide ? (effect.fromY - S.y) * glide : 0));
  const faceOffset = S.x === 0 && !spot ? (f.small ? 12 : 23) : 0;
  const clipped = effect?.clipped && age < 370 && motion;
  const flinch = clipped ? Math.sin(unit(age / 370) * Math.PI) * 19 : 0;
  const x = at.x - faceOffset + (S.x < 0 ? -flinch : flinch);
  const ground = at.y;
  const face = spot || S.x <= 0 ? 1 : -1;
  const working = (kind.endsWith('strike') || kind.startsWith('fit-') || kind === 'patch') && motion && age < 285;
  const gesture = working ? Math.sin(unit(age / 285) * Math.PI) * 9 : spot && motion ? (1 - Math.cos(time * 2.6)) * 6 : 0;
  const sway = Math.sin(time * 3.8) * 1.65;
  const brace = kind === 'wait' && motion && age < 400 ? 7 * Math.sin(unit(age / 400) * Math.PI) : 0;
  const crouch = status === 'lost' ? 32 : kind === 'dodge' ? 14 * settling : brace + flinch * .53;
  const cheer = status === 'won' ? 4 + 3 * Math.sin(time * 6) : 0;
  const ty = ground - 8 * body;
  const height = 69 * body;
  const top = ty - 58 * body + (sway + crouch - cheer) * body;
  const headX = x + (face * gesture - 12) * body;
  const headY = ty + (-53 + sway + crouch - cheer) * body;
  const state = clipped && status === 'playing' ? 'react' : poseFor(kind, status, Boolean(kind) && age < 620);
  if (glide && settling > .03) look.effect({ id: 'step-trail', role: 'trail', at: screen(x, ground),
    direction: Math.atan2((effect.fromY - S.y) * dy, (effect.fromX - S.x) * dx), strength: settling, age, duration: 320 });
  if (S.bay >= 3) look.entity({ id: 'kit', kind: 'prop', role: 'kit', act: actFor(S.bay),
    at: screen(x - face * 16 * body, ty + (-22 + sway + crouch - cheer) * body), size: body, facing: face, state: S.gear });
  look.entity({ id: 'mechanic', kind: 'actor', role: 'mechanic', variant: S.gear, at: screen(x, ground), size: body,
    facing: face, pose: state, state: status, phase: motion ? unit(age / (moved ? 320 : 285)) : 0,
    anchors: { foot: screen(x, ground), face: screen(headX, headY),
      hand: screen(x + face * (19 + gesture) * body, ty + (-20 - gesture * .7 - cheer * 2) * body) } });

  if (effect !== lastEffect) {
    lastEffect = effect;
    if (effect) revision++;
  }
  actorFrame = { id: 'mechanic', role: 'player', x, y: top, height, revision, action: effect?.id ?? null, state };
  return { x, ground, top, height, headX, headY };
}

// Visual events read the kernel's accepted action and event list. They never alter the grid.
function feedback(f, S, age, effect, motion) {
  const phase = motion ? unit(age / 530) : 1;

  if (!effect || effect.newBay || phase >= 1 && motion) return;
  if (effect.contact) {
    const at = screen(f.cx, f.cy - 30 * f.drive);
    const hit = effect.releaseDelta > 0;
    const cue = presentation.event({ id: 'impact', kind: hit ? 'contact' : 'rejected-action',
      state: hit ? 'released' : 'rejected', at,
      objectRole: 'drive', sourceRole: 'mechanic', cueId: hit ? 'release' : 'rejected',
      deltas: { release: effect.releaseDelta }, anchors: { from: f.feet(effect.fromX, effect.fromY) } });
    const frame = presentation.sample(cue, age, !motion);
    if (frame) look.effect(frame);
  }
  if (effect.fired) {
    const source = effect.warning;
    const cue = presentation.event({ id: 'fired', kind: 'state-change', state: 'sweep',
      objectRole: 'drive', cueId: 'sweep', at: f.project(0, 0) });
    const frame = presentation.sample(cue, age, !motion);
    if (frame) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      if (!(x || y) || !walkable(source, x, y) || !threatens(source, x, y)) continue;
      look.effect({ ...frame, id: 'fired:' + x + ':' + y, at: f.project(x, y), polygon: f.cell(x, y).polygon });
    }
  }
  if (motion && (effect.clipped || effect.id === 'patch' || effect.id === 'dodge')) {
    look.effect({ id: 'recovery', role: 'recovery', at: f.feet(S.x, S.y), age, duration: 530,
      direction: 0, strength: 1 - phase, tone: effect.clipped ? 'bad' : 'good', seed: S.turn });
  }
}

function publish(canvas, S, f, m, target) {
  const box = canvas.getBoundingClientRect();
  const at = (x, y) => ({ x: box.left + x, y: box.top + y });
  const s = f.body;
  const corner = at(m.x - 18 * s, m.top);
  const head = at(m.headX, m.headY);
  const feet = at(m.x, m.ground);
  staging = {
    scene: S.mode === 'bench' ? 'bench-' + S.round : 'bay-' + S.round,
    subjects: [
      { id: 'mechanic', kind: 'actor', layer: canvas, root: { x: m.x, y: m.ground }, height: m.height,
        bounds: { ...corner, width: 42 * s, height: m.ground - m.top },
        face: { ...head, width: 25 * s, height: 25 * s },
        contact: { point: feet, surface: feet } },
      ...(target ? [{ id: 'drive', kind: 'target', layer: canvas,
        bounds: { ...at(target.x, target.y), width: target.width, height: target.height } }] : []),
    ],
  };
}
window.__GA_ART_STAGE__ = () => staging;
window.__GA_LIFE__ = () => actorFrame && { actors: [actorFrame] };

export function drawStage(output, { S, config, layout, time, age, effect, motion, status }) {
  const f = floorPlan(layout);
  const { cx, cy, dx, top, body, tight } = f;
  look.frame(output, { viewport: layout, time, reducedMotion: !motion, locale: output.canvas.ownerDocument.documentElement.lang }, [S.bay, S.mode, S.enemy.bridge],
    () => fixed(layout, f, S), () => {
      const entryPhase = motion ? unit(age / 500) : 1;
      route(f, S, status, effect, age, motion);
      if (status !== 'playing') {
        const at = f.project(0, 0);
        const cue = presentation.event({ id: 'terminal-payoff', kind: 'terminal-payoff', state: status,
          objectRole: 'drive', cueId: status, at });
        const frame = presentation.sample(cue, age, !motion);
        look.effect({ ...(frame ?? { role: 'payoff', at, state: status, phase: 1 }),
          width: f.dx * 6, height: f.dy * 4.8 });
        if (status === 'won') look.effect({ id: 'open-exit', role: 'payoff', state: 'exit', at: f.project(0, -3.53),
          phase: entryPhase, width: f.small ? 67 : f.compact ? 58 : 126, height: f.small ? 60 : f.compact ? 53 : 108 });
      }
      const width = Math.min(layout.w - 15, dx * 8.8);
      look.background({ id: 'dust', role: 'ambient', bounds: box(cx - width / 2, top - 72, width, cy - top + f.dy * 2.6),
        depth: 1, seed: S.round * 97 + 1 });
      let mechanic, target = null;
      if (S.mode === 'bench') {
        mechanic = worker(f, S, time, effect, age, motion, status, screen(cx, cy - 46));
        const slot = tight ? 85 : 140;
        look.entity({ id: 'workbench', kind: 'prop', role: 'bench', at: screen(cx, cy),
          size: { width: tight ? 268 : 410, height: 115 }, anchors: { quick: screen(cx - slot, cy - 16), long: screen(cx + slot, cy - 16) } });
      } else {
        const open = S.enemy.stance === 'open' && !S.cooldown && S.enemy.contacts.some(([x, y]) => x === S.x && y === S.y);
        installedBanks(f, S, status);
        serviceShutter(f, S, status, effect, age, motion);
        marks(f, S, status);
        if (S.y < 0) {
          mechanic = worker(f, S, time, effect, age, motion, status);
          target = drive(f, S, effect, age, motion, status, open);
        } else {
          target = drive(f, S, effect, age, motion, status, open);
          mechanic = worker(f, S, time, effect, age, motion, status);
        }
      }
      publish(output.canvas, S, { body }, mechanic, target);
      feedback(f, S, age, effect, motion);
    });
}
