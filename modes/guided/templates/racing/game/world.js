import { look, presentation } from './art-look.mjs';
import art from './art-settings.js';

const trackWidth = 58;
const routes = [
  // The starting gate is at the lower edge. Each cubic joins at a timing stripe.
  [
    [294, 355], [177, 341, 158, 315, 164, 261], [165, 211, 171, 156, 171, 112],
    [183, 55, 286, 49, 342, 76], [385, 100, 405, 137, 450, 137], [504, 137, 566, 137, 621, 137],
    [689, 135, 738, 70, 803, 80], [864, 82, 918, 122, 895, 177],
    [876, 222, 852, 269, 837, 298], [795, 352, 746, 355, 684, 355],
    [571, 355, 414, 355, 294, 355],
  ],
  [
    [324, 339], [225, 349, 160, 315, 168, 258], [174, 224, 198, 161, 206, 120],
    [227, 73, 285, 61, 342, 71], [404, 82, 436, 142, 487, 141], [535, 141, 578, 141, 621, 141],
    [692, 126, 739, 66, 801, 74], [867, 83, 910, 123, 885, 178],
    [867, 217, 829, 246, 802, 279], [766, 324, 723, 340, 648, 340],
    [554, 340, 449, 341, 324, 339],
  ],
  [
    [321, 363], [217, 369, 152, 340, 155, 280], [158, 236, 167, 188, 180, 146],
    [197, 93, 247, 74, 312, 98], [362, 116, 377, 138, 426, 133], [484, 126, 560, 103, 632, 90],
    [693, 79, 746, 51, 801, 64], [882, 81, 914, 117, 870, 181],
    [847, 216, 822, 255, 803, 290], [779, 340, 744, 363, 678, 363],
    [563, 364, 440, 362, 321, 363],
  ],
];
const [start, ...segments] = routes[art.course];
const starts = [start, ...segments.map((segment) => segment.slice(4))];
const size = segments.length;

function pose(index, t) {
  const [x0, y0] = starts[index];
  const [x1, y1, x2, y2, x3, y3] = segments[index];
  const u = 1 - t;
  const f = (a, b, c, d) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
  const g = (a, b, c, d) => u * u * (b - a) + 2 * u * t * (c - b) + t * t * (d - c);
  const angle = Math.atan2(g(y0, y1, y2, y3), g(x0, x1, x2, x3));
  return { x: f(x0, x1, x2, x3), y: f(y0, y1, y2, y3), angle };
}

function offset(index, t, side) {
  const a = pose(index, t);
  return [a.x - Math.sin(a.angle) * side, a.y + Math.cos(a.angle) * side];
}

function inner(index) {
  const a = pose(index, .17);
  const b = pose(index, .83);
  const angle = b.angle - a.angle;
  return Math.sin(angle) >= 0 ? 1 : -1;
}

const routePath = new Path2D();
routePath.moveTo(...start);
for (const points of segments) routePath.bezierCurveTo(...points);
routePath.closePath();

export function layoutFor({ w, h, phone }) {
  const compact = phone && h < 690;
  const mapWidth = phone ? w * 1.07 : Math.min(1110, w - 120);
  const mapHeight = phone ? Math.min(390, h * (compact ? .225 : .39)) : Math.min(480, h * .59);
  const left = (w - mapWidth) / 2;
  const top = phone ? (compact ? 170 : Math.max(156, h * .185)) : Math.max(105, h * .145);
  const sx = mapWidth / 1000, sy = mapHeight / 430;
  const map = (x, y) => [left + sx * x, top + sy * y];
  const dashW = Math.min(w - (phone ? 22 : 90), 840);
  const base = phone ? (compact ? h - 156 : h * .70) : Math.min(h * .775, top + mapHeight + 22);
  // Rows leave room for two-line pedals: the pedal name over the split time it adds.
  const pitch = phone ? Math.min(76, h * .09) : 74;
  const xs = phone ? [.31, .55, .79] : [.32, .49, .66];
  return { w, h, phone, compact, mapWidth, mapHeight, left, top, sx, sy, map, dashW, base, pitch,
    control: (col, row) => ({
      x: w / 2 + (xs[col] - .5) * dashW, y: base + row * pitch,
      w: dashW * (phone ? .215 : .151),
    }),
    labelX: w / 2 - dashW * (phone ? .43 : .32),
    coast: { x: phone ? w * .51 : w / 2 + dashW * .372, y: phone ? base + pitch * 1.93 : base + pitch / 2,
      w: phone ? dashW * .27 : dashW * .136 },
  };
}

const turns = segments.map((_, index) => {
  const curve = (side, from, to) => {
    const path = new Path2D();
    for (let i = 0; i <= 30; i++) {
      const point = offset(index, from + i * (to - from) / 30, side);
      if (i) path.lineTo(...point);
      else path.moveTo(...point);
    }
    return path;
  };
  return { wetPath: curve(0, 0, 1), lanes: [curve(inner(index) * 11, .11, .95), curve(-inner(index) * 13, .11, .95)],
    rakes: Array.from({ length: 11 }, (_, i) => [offset(index, (i + 1) / 12, -23), offset(index, (i + 1) / 12 + .045, 23)]) };
});
const gates = segments.map((_, index) => ({ ...pose(index, 0), finish: index === 0 }));
const kerbs = [0, 2, 3, 5, 6, 8].flatMap((index) => Array.from({ length: 7 }, (_, i) => ({
  points: [offset(index, .09 + i * .10, inner(index) * 28), offset(index, .13 + i * .10, inner(index) * 28)],
  alternate: i % 2 === 0,
})));
const pennants = [[52, 90], [90, 347], [390, 196], [496, 301], [688, 195], [772, 245], [932, 77], [924, 348]];

export function drawWorld(c, V, S, p, { time, age, motion, status, effect, ready }) {
  const active = S.round % size;
  const track = { projection: V, path: routePath, width: trackWidth };
  const flag = (index, won) => look.entity({ ...track, role: 'flag', state: won ? 'finish' : 'active',
    point: offset(index, .09, -inner(index) * 41) });
  const cue = (index, wet, upcoming) => look.hint({ ...track, ...turns[index], role: 'line-choice',
    state: upcoming ? 'next' : 'active', wet, arrow: pose(index, .58 + .05 * Math.sin(time * 2.8)) });
  look.frame(c, { viewport: V, time, reducedMotion: !motion, palette: p, art }, p.pack, () => {
    look.background({ role: 'grounds', projection: V, variant: art.setting });
    look.link({ ...track, role: 'circuit' });
    look.tile({ ...track, role: 'kerbs', kerbs });
    look.entity({ ...track, role: 'gates', gates });
  }, () => {
    look.entity({ ...track, role: 'pennants', points: pennants });
    if (status === 'playing') {
      if (S.next) cue((active + 1) % size, S.next.wet, true);
      cue(active, S.sector.wet, false);
      flag(active, false);
    }
    // The kart glides a sector at an even on-screen speed (eased in and out), well under eight kart heights a second, so it reads at any frame rate.
    const duration = 1250, ramp = .25;
    const moved = motion && effect && age >= 0 && age < duration;
    const u = moved ? age / duration : 0;
    const t = u < ramp ? u * u / (2 * ramp * (1 - ramp))
      : u > 1 - ramp ? 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp)) : (u - ramp / 2) / (1 - ramp);
    const past = (active + size - 1) % size;
    const place = (k) => {
      const position = moved ? .13 + (status === 'playing' ? k : .87 * k) : status === 'playing' ? .13 : 0;
      const index = moved && position < 1 ? past : active;
      const progress = moved && index === active ? position - 1 : position;
      const drift = moved && !effect.good ? 12 * Math.sin(Math.PI * k) : 0;
      const side = (moved ? (S.previousLine ? -7 : 8) * (1 - k) : 0) * inner(index) + drift;
      return { index, progress, drift, xy: V.map(...offset(index, progress, side)) };
    };
    let k = t;
    if (moved) {
      const steps = 32, lengths = [0];
      let last = place(0).xy;
      for (let i = 1; i <= steps; i++) {
        const next = place(i / steps).xy;
        lengths.push(lengths[i - 1] + Math.hypot(next[0] - last[0], next[1] - last[1]));
        last = next;
      }
      const goal = t * lengths[steps];
      const i = Math.max(1, lengths.findIndex((length) => length >= goal));
      const span = lengths[i] - lengths[i - 1];
      k = (i - 1 + (span > 0 ? (goal - lengths[i - 1]) / span : 0)) / steps;
    }
    const { index, progress, drift, xy: [x, y] } = place(k);
    const a = pose(index, progress);
    const angle = Math.atan2(Math.sin(a.angle) * V.sy, Math.cos(a.angle) * V.sx);
    const carScale = V.phone ? 1.08 : 1.37;
    const idle = motion ? Math.sin(time * 8) * .34 : 0;
    const heading = angle + drift * .026;
    const reacting = effect && age >= 0 && age < duration;
    const state = reacting ? !effect.good ? 'fail' : status === 'won' ? 'celebrate' : 'walk' : 'idle';
    const kart = { x, y: y + idle, angle: heading, scale: carScale };
    look.entity({ ...kart, role: 'kart', contentRole: 'kart', state });
    recordKart(c.canvas, x, y + idle, heading, carScale, S.turn, effect, state);
    if (reacting) {
      const terminal = status !== 'playing';
      const transfer = effect.notice === 'charged' || effect.notice === 'surged';
      const event = effect.presentation ??= presentation.event({
        id: 'gate-' + S.turn, objectRole: 'kart', kind: terminal ? 'terminal-payoff' : transfer ? 'transfer' : 'contact',
        at: kart, state: status, cueId: terminal ? status === 'won' ? 'win' : 'loss' : effect.notice,
      });
      const frame = presentation.sample(event, age, !motion);
      if (frame && (terminal || transfer || !effect.good)) {
        const result = terminal ? status === 'won' ? 'win' : 'loss' : !effect.good ? 'slide' : 'boost';
        look.effect({ ...frame, ...kart, role: 'reaction', state: result, progress: motion ? t : 0 });
      }
    }
    if (status === 'playing' && !ready) {
      look.hint({ ...kart, role: 'nose', angle });
      const { w, h, phone, dashW, base, pitch } = V;
      const left = (w - dashW) / 2, top = base - (phone ? 47 : 39);
      const bottom = phone ? top + 24 : Math.min(h - 25, base + pitch * 1.36);
      look.surface({ role: 'cockpit', box: { x: left, y: top, width: dashW, height: bottom - top }, rows: [base, base + pitch] });
      look.meter({ role: 'charge', x: left + dashW * (phone ? .70 : .83), y: top + 7, value: S.charge });
      if (!phone) look.meter({ role: 'speed', x: left + dashW * .098, y: base + pitch * .5, value: S.speed });
    } else if (status === 'won') flag(0, true);
  });
}

let paintedKart;
function recordKart(layer, x, y, angle, scale, revision, effect, state) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const halfW = (Math.abs(cos) * 22 + Math.abs(sin) * 12) * scale;
  const halfH = (Math.abs(sin) * 22 + Math.abs(cos) * 12) * scale;
  const helmet = { x: x - cos * 3 * scale, y: y - sin * 3 * scale };
  const tire = { x: x + (cos * 10 - sin * 8) * scale, y: y + (sin * 10 + cos * 8) * scale };
  paintedKart = {
    id: 'kart', role: 'player', kind: 'actor', layer, state, revision, action: effect?.id,
    x: helmet.x, y: helmet.y, height: halfH * 2, root: { x, y },
    bounds: { x: x - halfW, y: y - halfH, width: halfW * 2, height: halfH * 2 },
    face: { x: helmet.x - 5 * scale, y: helmet.y - 5 * scale, width: 10 * scale, height: 10 * scale },
    contact: { point: tire, surface: tire },
  };
}

const roadSamples = segments.flatMap((_, index) => Array.from({ length: 16 }, (_, k) => pose(index, k / 16)));

// The nearest spot to the waiting kart where a w×h note sits on open ground: off the road
// (so the kart never drives under it), inside the map and clear of every rect in avoid.
export function noticeSpot(V, S, w, h, avoid) {
  const [kx, ky] = V.map(...offset(S.round % size, .13, 0));
  const [ix, iy] = V.map(500, 215);
  const road = roadSamples.map(({ x, y }) => V.map(x, y));
  const clear = trackWidth / 2 * Math.max(V.sx, V.sy) + 8;
  const fits = (cx, cy) => {
    const left = cx - w / 2, right = cx + w / 2, top = cy - h / 2, bottom = cy + h / 2;
    if (left < 8 || right > V.w - 8 || top < V.top || bottom > V.top + V.mapHeight) return false;
    if (avoid.some((r) => left < r.right + 6 && right > r.left - 6 && top < r.bottom + 6 && bottom > r.top - 6)) return false;
    return road.every(([x, y]) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)) >= clear);
  };
  // Try the infield side first, then sweep round the kart, widening the ring each pass.
  const toward = Math.atan2(iy - ky, ix - kx);
  const angles = Array.from({ length: 16 }, (_, k) => toward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8);
  for (let ring = 0; ring < 10; ring++) {
    for (const a of angles) {
      const cos = Math.cos(a), sin = Math.sin(a), reach = clear + ring * 16;
      const x = kx + cos * (reach + w / 2 * Math.abs(cos)), y = ky + sin * (reach + h / 2 * Math.abs(sin));
      if (fits(x, y)) return { x, y };
    }
  }
  return { x: ix, y: iy };
}

export function kartWitness() {
  return paintedKart;
}
