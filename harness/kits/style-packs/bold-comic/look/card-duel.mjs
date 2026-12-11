import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { burst, TAU } from '../../_shared/look/geometry.mjs';

const ink = '#292137', dark = '#57384a', yellow = '#f4c55c', pale = '#fff0ae';
const orange = '#dd814b', coral = '#da655a', mint = '#9ec7a2', teal = '#548e82';

function hall({ ctx }, { bounds: b, horizon, level, cue }) {
  const { width: w, height: h } = b;
  const final = cue === 'final', stage = level >= 7, turn = cue === 'turn';
  rect(ctx, 0, 0, w, h, final ? '#30203e' : stage ? '#755583' : level >= 4 ? '#4e7889' : yellow);
  if (final || turn) {
    const vanish = [w * .50, horizon * .65];
    const reach = Math.hypot(w, h);
    const edge = (a) => [vanish[0] + Math.cos(a) * reach, vanish[1] + Math.sin(a) * reach];
    for (let i = 0; i < 13; i++) {
      const a = i * TAU / 13;
      shape(ctx, [vanish, edge(a), edge(a + .17)], final ? (i % 2 ? '#a54e68' : '#d78673') : (i % 2 ? mint : '#9fc8c4'));
    }
  } else if (stage) {
    for (const dir of [-1, 1]) {
      const x = w * (.50 + dir * .34);
      shape(ctx, [[x - 50, 0], [x + 44, 0], [x + 80, horizon], [x - 70, horizon]], dark, ink, 5);
      line(ctx, [[x - 30, 0], [x - 42, horizon]], coral, 5);
      line(ctx, [[x + 25, 0], [x + 49, horizon]], coral, 5);
    }
  } else if (cue === 'entry' || level >= 4) {
    for (let i = -1; i <= 8; i++) {
      const x = i * w / 7;
      shape(ctx, [[x, horizon], [x + w * .04, 0], [x + w * .10, 0], [x + w * .055, horizon]], cue === 'entry' ? '#91c1bc' : '#7aaeb1', ink, 3);
    }
  } else {
    for (const dir of [-1, 1]) {
      const x = w * (.50 + dir * .32);
      shape(ctx, [[x - w * .11, horizon], [x - w * .12, 11], [x + w * .12, 22], [x + w * .11, horizon]], pale, ink, 5);
      shape(ctx, [[x - w * .10, horizon], [x - w * .11, 66], [x + w * .110, 96], [x + w * .108, horizon]], orange);
      line(ctx, [[x, 19], [x, horizon]], ink, 4);
    }
  }
  halftone(ctx, b, '#30203d69', { step: 8, radius: 1.8, mask: (x, y) => Math.abs(x - w * .5) > w * .23 || y > h * .67 });
  line(ctx, [[0, horizon], [w, horizon]], ink, 5);
}

function table({ ctx }, { points, area, level, cue }) {
  shape(ctx, points.map(([x, y]) => [x, y + 21]), dark, ink, 6);
  shape(ctx, points, cue === 'final' ? coral : yellow, ink, 6);
  const mid = area.width * .50, floor = points[3][1];
  const mat = points.map(([x, y]) => [mid + (x - mid) * .93, y + (y === floor ? -18 : 11)]);
  const tint = cue === 'final' ? '#8f527e' : level >= 7 ? '#a66b99' : level >= 4 ? teal : '#d49a63';
  shape(ctx, mat, tint, ink, 4);
  ctx.beginPath();
  mat.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.clip();
  halftone(ctx, area, '#2d253b60', { step: 7, radius: 1.35, mask: (x, y) => Math.abs(x - mid) > area.width * .20 || y > area.height * .79 });
}

function hands({ ctx }, { at: { x, y }, size, state, level }) {
  ctx.translate(x, y - (state === 'react' ? 8 : 0) * size);
  for (const dir of [-1, 1]) {
    ctx.save(); ctx.scale(size * dir, size);
    shape(ctx, [[35, -11], [52, -18], [69, -11], [71, 2], [54, 8], [39, 6]], level >= 7 ? pale : '#d49067', ink, 3.5);
    line(ctx, [[45, -2], [49, 5], [61, 2]], ink, 2.4);
    ctx.restore();
  }
}

function scale({ ctx }, { box: { width: w, height: h }, range: [lo, hi], value, target, previous, rival, bands, result }) {
  const x = (n) => 14 + (w - 28) * (n - lo) / (hi - lo);
  const y = h * .53;
  rect(ctx, 0, 0, w, h, yellow);
  shape(ctx, [[5, y - 8], [w - 5, y - 10], [w - 9, y + 7], [8, y + 8]], pale, ink, 3);
  line(ctx, [[x(target - bands.at(-1)), y], [x(target + bands.at(-1)), y]], mint, 9);
  for (let i = 0; i <= 12; i++) {
    const tick = x(lo + i * (hi - lo) / 12);
    line(ctx, [[tick, y - 4], [tick - 1, y + 5]], ink, 1.4);
  }
  line(ctx, [[x(target) + 2, 6], [x(target) - 2, h - 5]], ink, 3);
  if (previous != null) oval(ctx, x(previous), y, 7, 6, null, coral, 3, -.2);
  if (rival != null) shape(ctx, [[x(rival), y - 5], [x(rival) - 8, 3], [x(rival) + 9, 2]], coral, ink, 2);
  shape(ctx, [[x(value), y + 3], [x(value) + 10, h - 4], [x(value) - 9, h - 3]], result === 'lost' ? coral : mint, ink, 2.6);
}

function wire({ ctx }, { points, state }) {
  ctx.lineJoin = 'bevel';
  line(ctx, points, ink, 6);
  line(ctx, points.map(([x, y]) => [x, y - .7]), state === 'parallel' ? coral : pale, 2.4);
}

function terminal({ ctx }, { at: { x, y }, size: s }) {
  shape(ctx, [[x - 7 * s, y - 4 * s], [x + 2 * s, y - 8 * s], [x + 7 * s, y - 2 * s],
    [x + 5 * s, y + 6 * s], [x - 4 * s, y + 7 * s]], yellow, ink, 2.6);
  oval(ctx, x, y, 2.6 * s, 2.1 * s, ink);
}

function rival({ ctx, time, reducedMotion }, { at, size, state, level, cue }) {
  const sway = reducedMotion ? 0 : Math.sin(time * 2.1) * 3.6;
  const lift = reducedMotion ? 0 : Math.cos(time * 2.6) * 2.2;
  ctx.translate(at.x + sway, at.y + lift);
  ctx.scale(size, size);
  if (level >= 7) shape(ctx, [[-83, 64], [-74, 31], [-43, 17], [49, 18], [74, 33], [84, 64]], '#744667', ink, 5);
  if (cue === 'final') shape(ctx, [[-41, -1], [-31, -42], [0, -63], [38, -44], [46, -5]], coral, ink, 4);
  else if (level >= 4) shape(ctx, [[-40, -4], [-35, -32], [36, -32], [46, -11]], teal, ink, 4);
  shape(ctx, [[-67, 64], [-58, 36], [-30, 23], [-9, 19], [27, 21], [56, 30], [69, 64]],
    level >= 7 ? coral : level >= 4 ? dark : teal, ink, 4.3);
  shape(ctx, [[-25, -27], [-12, -40], [22, -36], [34, -14], [29, 12], [9, 27], [-17, 20], [-29, 2]],
    '#d49067', ink, 3.7);
  shape(ctx, [[-35, -17], [-28, -41], [8, -53], [28, -42], [32, -30], [51, -24], [28, -18],
    [0, -24], [-23, -11]], yellow, ink, 4.1);
  shape(ctx, [[-30, -11], [-17, -16], [-3, -10], [-1, -1], [-19, 1], [-26, -4]], pale, ink, 3);
  shape(ctx, [[3, -10], [29, -15], [22, -2], [9, 2]], pale, ink, 3);
  for (const x of [-15, 14]) rect(ctx, x, -9, 5, state === 'react' ? 8 : 6, ink);
  line(ctx, [[-6, 13], [8, 14], [18, state === 'react' ? 8 : 11]], ink, 3.1);
  shape(ctx, [[-17, 30], [6, 40], [26, 28], [16, 56], [0, 47], [-14, 60]], pale, ink, 2.6);
}

function glyph({ ctx }, { box: b, state }) {
  const { width: w, height: h } = b;
  rect(ctx, 0, 0, w, h, state === 'K2' ? '#f9c097' : pale);
  shape(ctx, [[0, h - 4], [w * .63, 0], [w, 0], [w, h - 12], [0, h]], '#fff7ce');
  halftone(ctx, b, '#74464e6a', { step: 5, radius: 1.1, mask: (x, y) => x < 16 + y * .4 || x > w - 14 });
}

function lock({ ctx }, { area: { width: w, height: h }, phase }) {
  ctx.globalAlpha = (1 - phase) * .78;
  shape(ctx, [[0, h * .32], [w * .17, h * .75], [w * .22, h * .71], [w * .17, h * .91], [w * .63, h],
    [w * .07, h], [0, h * .8]], mint, ink, 2.6);
}

function certificate({ ctx }, { box: b, at: { x, y }, radius: r, state }) {
  if (b) {
    rect(ctx, 0, 0, b.width, b.height, pale);
    halftone(ctx, b, '#9b5d674e', { step: 7, radius: 1.2, mask: (x, y) => x < b.width * .16 || y > b.height * .88 });
  }
  shape(ctx, burst(x, y, r, r * .81, 12, .13), state === 'won' ? mint : coral, ink, 3.7);
  oval(ctx, x, y, r * .62, r * .47, pale, ink, 2.1, -.16);
  const s = r * .28;
  if (state === 'won') line(ctx, [[x - s, y], [x - s * .16, y + s * .69], [x + s, y - s]], ink, 4.4);
  else for (const dy of (state === 'draw' ? [-.31, .32] : [0])) line(ctx, [[x - s, y + dy * s], [x + s, y + dy * s]], ink, 4.4);
}

const dom = () => {};
export const painters = {
  'duel-hall': hall, 'duel-table': table, 'duel-rival': rival, 'duel-hands': hands,
  'duel-terminal': terminal, 'duel-wire': wire, 'duel-glyph': glyph, 'duel-certificate': certificate,
  'duel-scale': scale, 'duel-lock': lock, 'duel-card': dom, 'duel-seal': dom,
  'duel-dialog': dom, 'duel-readout': dom, 'duel-prompt': dom, 'duel-label': dom,
};
