import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#343e35', brush = '#736650', paper = '#f6e8c7', pale = '#fff4d6';
const sepia = '#b2986d', green = '#768a71', brick = '#9e5140', wash = '#e4d0a6';

function hall({ ctx }, { bounds: b, horizon, seed, level, cue }) {
  const { width: w, height: h } = b;
  const final = cue === 'final', pavilion = level >= 7, rainy = level >= 4;
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, final ? '#454957' : pavilion ? '#8c776a' : rainy ? '#748a89' : '#aeb69b');
  fade.addColorStop(.64, final ? '#a07662' : rainy ? '#d5d4b6' : paper);
  rect(ctx, 0, 0, w, h, fade);
  if (pavilion) {
    const ring = Math.min(w * .23, horizon * .66);
    oval(ctx, w * .50, horizon * .63, ring, ring, final ? '#d9aa79' : '#d8b38f', brush, 2);
    for (const dir of [-1, 1]) {
      const x = w * (.5 + dir * .32);
      shape(ctx, [[x - 32, 0], [x + 19, 0], [x + 50, horizon], [x - 54, horizon]], '#5e463f', ink, 2);
      line(ctx, [[x - 18, 0], [x - 34, horizon]], '#dbac827d', 3);
    }
  } else {
    for (const x of [w * .20, w * .80]) {
      const sw = w * .18;
      shape(ctx, [[x - sw, horizon], [x - sw * .9, 22], [x + sw * .94, 28], [x + sw, horizon]], rainy ? '#c1ceca' : '#e9e0b8', brush, 2);
      for (const n of [-.5, 0, .5]) line(ctx, [[x + sw * n, 26], [x + sw * n * 1.07, horizon]], '#6b6c58aa', rainy ? 2.6 : 1.4);
      const random = rng(seed + Math.round(x));
      for (let i = 0; i < 32; i++) {
        const px = x + (random() - .5) * sw * 1.6, py = 30 + random() * horizon * .78;
        if (rainy) line(ctx, [[px, py], [px - 4, py + 19]], '#617f87a0', 1.2);
        else oval(ctx, px, horizon - random() * horizon * .28, 3 + random() * 6, 3, '#6e865774', null, 1, -.4);
      }
    }
  }
  if (cue === 'entry') line(ctx, [[0, horizon - 4], [w, horizon + 2]], '#496465', 6);
  if (cue === 'turn') shape(ctx, [[w * .25, 0], [w * .46, 0], [w * .8, horizon * 2.1], [w * .44, horizon * 2.1]], '#fff3bf60');
  for (let i = 0; i <= 10; i++) line(ctx, [[w * (.29 + i * .042), horizon], [w * (-.35 + i * .17), h]], '#57483853', 1.6);
  paperGrain(ctx, b, seed, Math.ceil(w * h / 57));
}

function table({ ctx }, { points, area, level, cue }) {
  shape(ctx, points.map(([x, y]) => [x, y + 22]), '#715746', ink, 2.5);
  shape(ctx, points, '#cda177', brush, 4);
  const cx = area.width / 2, bottom = points[3][1];
  const mat = points.map(([x, y]) => [cx + (x - cx) * .91, y + (y === bottom ? -20 : 10)]);
  const dye = cue === 'final' ? '#92655e' : level >= 7 ? '#9d805f' : level >= 4 ? '#69888a' : '#819074';
  shape(ctx, mat, dye, '#f1dbab', 3);
  ctx.beginPath();
  mat.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.clip();
  for (let x = 0; x <= area.width; x += 9) line(ctx, [[cx + (x - cx) * .46, mat[0][1]], [x, bottom]], '#f5e1ba3b', 1);
  paperGrain(ctx, area, 615, Math.ceil(area.width * area.height / 40));
}

function hands({ ctx, time }, { at: { x, y }, size: s, state, level }) {
  const lift = state === 'react' ? 4 : Math.sin(time * 2) * 2;
  for (const dir of [-1, 1]) {
    const xx = x + dir * 49 * s;
    oval(ctx, xx, y + 2, 22 * s, 7 * s, '#41342865', null, 1, dir * .13);
    oval(ctx, xx, y - lift, 16 * s, 9 * s, level >= 7 ? '#98674c' : '#c38f68', ink, 2, dir * .22);
    line(ctx, [[xx - 5 * s, y + 4 * s - lift], [xx, y + 6 * s - lift], [xx + 10 * s, y + 4 * s - lift]], '#6d4e3d', 1.4);
  }
}

function scale({ ctx }, { box: { width: w, height: h }, range: [lo, hi], value, target, previous, rival, bands, result }) {
  const x = (n) => 16 + (w - 32) * (n - lo) / (hi - lo);
  const y = h * .53;
  rect(ctx, 0, 0, w, h, paper);
  line(ctx, [[10, y - 1], [w * .49, y], [w - 10, y - 1]], brush, 2);
  line(ctx, [[x(target - bands.at(-1)), y], [x(target + bands.at(-1)), y - 1]], green, 9);
  for (let i = 0; i <= 20; i++) {
    const tick = x(lo + i * (hi - lo) / 20);
    line(ctx, [[tick, y - 4], [tick - 1, y + (i % 5 ? 4 : 8)]], ink, 1.1);
  }
  line(ctx, [[x(target), 6], [x(target), h - 6]], ink, 2.5);
  if (previous != null) oval(ctx, x(previous), y, 6, 7, null, brick, 2, -.25);
  if (rival != null) shape(ctx, [[x(rival), y - 5], [x(rival) - 7, 3], [x(rival) + 8, 4]], '#8b624f', ink, 1);
  shape(ctx, [[x(value), y + 2], [x(value) + 8, h - 3], [x(value) - 7, h - 5]], result === 'lost' ? brick : '#54765e', ink, 1.4);
}

function wire({ ctx }, { points, state }) {
  const color = state === 'parallel' ? brick : ink;
  const wet = points.map(([x, y], i) => [x + (i % 2 ? .45 : -.8), y + (i % 2 ? .65 : -.55)]);
  line(ctx, wet, color, 3);
  line(ctx, wet.map(([x, y]) => [x - 1.15, y + 1.2]), '#5b513b4e', 1);
}

function terminal({ ctx }, { at: { x, y }, size: s }) {
  oval(ctx, x, y, 6 * s, 5 * s, pale, ink, 1.8, -.3);
  oval(ctx, x + s, y - s, 2.1 * s, 2.7 * s, ink, null, 1, -.4);
}

function rival({ ctx, time, reducedMotion }, { at, size, state, level, cue }) {
  const sway = reducedMotion ? 0 : Math.sin(time * 2.1) * 3.6;
  const lift = reducedMotion ? 0 : Math.cos(time * 2.6) * 2.2;
  ctx.translate(at.x + sway, at.y + lift);
  ctx.scale(size, size);
  if (level >= 7) shape(ctx, [[-70, 60], [-59, 28], [-31, 11], [24, 11], [59, 27], [70, 60]], '#765651', ink, 2.4);
  if (cue === 'final') shape(ctx, [[-41, -34], [-26, -54], [10, -57], [32, -41], [42, -31]], '#6d524e', ink, 2);
  else if (level >= 4) line(ctx, [[-42, -31], [-13, -40], [36, -33]], brick, 6);
  shape(ctx, [[-60, 62], [-53, 33], [-33, 23], [-18, 15], [21, 15], [43, 22], [57, 40], [62, 62]],
    level >= 7 ? '#ae7869' : level >= 4 ? '#666e8a' : '#798c74', ink, 2.4);
  shape(ctx, [[-18, 15], [0, 35], [12, 16], [29, 21], [16, 50], [0, 37], [-17, 52], [-32, 23]], paper, brush, 1.6);
  oval(ctx, -1, -11, 28, 33, '#c38f68', ink, 1.8, .1);
  shape(ctx, [[-29, -9], [-34, -26], [-24, -44], [0, -49], [24, -38], [31, -23], [25, -11],
    [15, -30], [-9, -22], [-20, -9]], ink, null, 1);
  for (const x of [-13, 13]) {
    oval(ctx, x, -9, 10, 7, '#eddabd75', ink, 1.6, -.06);
    oval(ctx, x + 1, -9, 2, state === 'react' ? 3.5 : 2.1, ink);
  }
  line(ctx, [[-3, -9], [3, -9]], ink, 1.7);
  line(ctx, [[-8, 9], [1, state === 'react' ? 13 : 10], [10, 8]], brick, 1.8);
  for (const x of [-48, -37, 33, 43]) line(ctx, [[x, 45], [x + 3, 60]], '#3e493988', 1.2);
}

function glyph({ ctx }, { box: b, state }) {
  const { width: w, height: h } = b;
  rect(ctx, 0, 0, w, h, paper);
  oval(ctx, w * .48, h * .66, w * .45, h * .25, state === 'K2' ? '#c78a6c59' : '#acb49b77', null, 1, -.12);
  paperGrain(ctx, b, 13, 130);
}

function lock({ ctx }, { area: { width: w, height: h }, phase }) {
  ctx.globalAlpha = (1 - phase) * .56;
  line(ctx, [[4, h - 9], [w * .31, h - 14], [w * .72, h - 7], [w - 4, h - 13]], '#315e48', 8);
  line(ctx, [[8, h - 21], [w * .63, h - 17], [w - 10, h - 18]], '#315e48', 2);
}

function certificate({ ctx }, { box: b, at: { x, y }, radius: r, state }) {
  const color = state === 'won' ? '#456b50' : brick;
  if (b) {
    const { width: w, height: h } = b;
    rect(ctx, 0, 0, w, h, paper);
    paperGrain(ctx, b, 94, Math.ceil(w * h / 26));
    shape(ctx, [[5, 6], [w - 8, 9], [w - 5, h - 6], [9, h - 9]], null, brush, 1.55);
  }
  oval(ctx, x, y, r, r * .96, color, ink, 1.8, -.16);
  oval(ctx, x, y, r * .78, r * .74, null, pale, 2.1, .2);
  const s = r * .36;
  if (state === 'won') line(ctx, [[x - s, y], [x - .19 * s, y + s], [x + s, y - s]], pale, 4.6);
  else for (const dy of (state === 'draw' ? [-.3, .3] : [0])) line(ctx, [[x - s, y + dy * s], [x + s, y + dy * s]], pale, 4.4);
}

const dom = () => {};
export const painters = {
  'duel-hall': hall, 'duel-table': table, 'duel-rival': rival, 'duel-hands': hands,
  'duel-terminal': terminal, 'duel-wire': wire, 'duel-glyph': glyph, 'duel-certificate': certificate,
  'duel-scale': scale, 'duel-lock': lock, 'duel-card': dom, 'duel-seal': dom,
  'duel-dialog': dom, 'duel-readout': dom, 'duel-prompt': dom, 'duel-label': dom,
};
