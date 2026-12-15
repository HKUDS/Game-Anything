import { backdrop, line, oval, poly, rect, seeded, sparks } from './draw.js';
import { person } from './cast.js';
import style from './art-settings.js';

const art = style.slots;

function glyph(c, kind, p, size) {
  const k = size / 56;
  c.save();
  c.scale(k, k);
  oval(c, 28, 30, 24, 20, p.ground);
  if (kind === 'safe') {
    line(c, [[8, 42], [22, 34], [36, 34], [50, 26]], p.ink, 5);
    line(c, [[8, 42], [22, 34], [36, 34], [50, 26]], p.surface, 2);
  } else if (kind === 'risky') {
    poly(c, [[6, 46], [22, 14], [34, 32], [42, 20], [52, 46]], p.mid, p.ink, 2);
    line(c, [[10, 44], [22, 18], [30, 28]], p.danger, 3);
    poly(c, [[38, 8], [48, 12], [38, 16]], p.accent, p.ink, 1);
    line(c, [[38, 8], [38, 24]], p.ink, 2);
  } else if (kind === 'attack') {
    line(c, [[14, 44], [38, 18]], p.ink, 6);
    rect(c, 32, 8, 16, 12, p.accent, 3);
    line(c, [[44, 30], [52, 26]], p.danger, 3);
    line(c, [[42, 38], [50, 40]], p.danger, 3);
  } else {
    poly(c, [[28, 8], [46, 14], [44, 32], [28, 48], [12, 32], [10, 14]], p.success, p.ink, 3);
    line(c, [[20, 28], [26, 34], [38, 20]], p.surface, 4);
  }
  c.restore();
}

function tool(c, card, p, cost = 0) {
  const x = 56, y = 25;
  oval(c, x, y, 36, 22, p.ground);
  if (art.actor === 'car') {
    const offsets = [-19, 18];
    poly(c, [[24, 30], [38, 19], [46, 12], [65, 11], [75, 23], [89, 28], [88, 38], [25, 38]], p.ink);
    poly(c, [[30, 33], [41, 23], [49, 16], [64, 16], [73, 28], [85, 32], [85, 35], [31, 35]], card % 2 ? p.success : p.accent);
    for (const offset of offsets) oval(c, x + offset, 37, 7, 7, p.night);
    for (let i = 0; i < card + 1; i++) line(c, [[19, 19 + i * 5], [28, 17 + i * 5]], p.accent, 2);
  } else if (art.scenery === 'curtains') {
    rect(c, 43, 11, 28, 30, p.ink, 4);
    for (let i = 0; i < 3; i++) line(c, [[48, 18 + i * 7], [64, 18 + i * 7]], i === card % 3 ? p.accent : p.surface, 3);
    line(c, [[70, 21], [81, 17 + card * 3]], p.ink, 3);
  } else if (card === 0) {
    for (let i = 0; i < 4; i++) oval(c, x + (i - 1.5) * 7, 24, 13, 10, i % 2 ? p.accent : p.ink);
    oval(c, x + 12, 24, 8, 6, p.ground);
    line(c, [[42, 30], [36, 40], [26, 40]], p.accent, 3);
  } else if (card === 1) {
    line(c, [[39, 40], [70, 10]], p.ink, 6);
    poly(c, [[68, 7], [77, 12], [70, 23], [62, 18]], p.accent, p.ink, 2);
    line(c, [[42, 39], [36, 34]], p.accent, 4);
  } else if (card === 2) {
    rect(c, 45, 14, 22, 26, p.ink, 4);
    rect(c, 49, 18, 14, 17, p.surface, 3);
    oval(c, x, 25, 5, 7, p.accent);
    line(c, [[48, 14], [49, 9], [62, 9], [64, 14]], p.ink, 3);
  } else {
    poly(c, [[38, 10], [55, 14], [74, 8], [74, 36], [56, 43], [38, 36]], p.surface, p.ink, 2);
    line(c, [[43, 30], [53, 22], [59, 30], [68, 16]], p.accent, 3);
  }
  // Energy gems in the corner: one per point the card costs.
  for (let i = 0; i < cost; i++) {
    poly(c, [[102 - i * 15, 2], [109 - i * 15, 9], [102 - i * 15, 16], [95 - i * 15, 9]], p.accent, p.ink, 1.5);
  }
}

function peaks(c, g, p, S, time) {
  const { w, h, ground } = g;
  const sunset = S.round > 12;
  const sun = g.phone ? [w * .76, ground - 180] : [w * .77, ground - 255];
  oval(c, ...sun, 61 * g.scale, 61 * g.scale, (sunset ? p.danger : p.surface) + 'df');
  for (let level = 0; level < 4; level++) {
    const shape = [[-60, h]];
    for (let i = 0; i <= 19; i++) {
      const stretch = i / 19;
      const x = w * stretch;
      const height = (.42 - .079 * level) * (.39 + .61 * Math.abs(Math.sin(stretch * (5.2 + level) + 1.6 * level)));
      const edge = seeded(i * 3 + level * 22) * .067;
      shape.push([x, ground - h * (height + edge)]);
    }
    shape.push([w, h]);
    poly(c, shape, [p.mid, p.success, p.night, p.ink][level]);
    const ridge = shape.slice(1, -1);
    line(c, ridge, p.surface + (level === 0 ? 'b5' : '35'), 2);
    for (let i = 1; i < ridge.length - 2; i++) {
      const [x, y] = ridge[i];
      const [a, b] = ridge[i + 1];
      if (level < 2 && y < b && y < ridge[i - 1][1]) {
        poly(c, [[x, y + 1], [a, b], [a + w * .026, b + h * .09], [x + w * .012, y + h * .05]],
          p.surface + (level ? '45' : '9a'));
      }
    }
  }
  // Slow clouds cross the high sky.
  for (let i = 0; i < 4; i++) {
    const span = w + 320;
    const x = (seeded(i + 300) * span + time * (16 + i * 5)) % span - 160;
    const y = h * (.1 + seeded(i + 310) * .12);
    const r = (34 + i * 7) * g.scale;
    for (const [dx, dy, f] of [[-1.1, .25, .7], [0, 0, 1], [1.05, .2, .75]]) {
      oval(c, x + dx * r, y + dy * r, r * f * 1.25, r * f * .62, p.surface + '9e');
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = w * seeded(i + 80), y = ground - seeded(i + 205) * 92 * g.scale;
    const k = (17 + i % 5 * 5) * g.scale;
    const drift = Math.sin(time * 1.2 + i) * g.scale * 2;
    line(c, [[x, y], [x + drift, y - k * 1.23]], p.night, k * .12);
    poly(c, [[x - k * .37, y - k * .25], [x + drift, y - k * 1.31], [x + k * .42, y - k * .22]], p.night);
    poly(c, [[x - k * .22, y - k * .38], [x + drift, y - k * 1.24], [x + k * .1, y - k * .28]], p.mid + 'a4');
  }
}
function stadium(c, g, p, isStage) {
  const { w, h, ground } = g;
  const horizon = h * .26;
  poly(c, [[0, horizon], [w, horizon], [w, h], [0, h]], p.night);
  if (isStage) {
    for (let i = 0; i < 23; i++) {
      const x = w * i / 22;
      poly(c, [[x, 0], [x + w / 36, 0], [x + w / 42, ground + 44], [x - 6, ground + 44]],
        i % 2 ? p.mid : p.ink);
    }
    poly(c, [[w * .31, 0], [w * .36, 0], [w * .89, ground + 73], [w * .40, ground + 73]], p.surface + '2a');
    poly(c, [[w * .73, 0], [w * .76, 0], [w * .48, ground + 86], [w * .08, ground + 86]], p.surface + '22');
  } else {
    for (let i = 0; i < 90; i++) {
      const x = seeded(i) * w, y = horizon + seeded(i + 51) * 53;
      rect(c, x, y, 7, 6, i % 3 ? p.mid : p.surface);
    }
    for (let i = 0; i < 7; i++) {
      const x = i * w / 6;
      line(c, [[x, horizon - 33], [x, ground + 20]], p.ink, 5);
      rect(c, x - 17, horizon - 33, 34, 12, p.surface, 2);
    }
    for (let i = 0; i < 6; i++) line(c, [[0, horizon + i * 15], [w, horizon + i * 15]], p.mid + '99', 1);
  }
}

function hero(c, x, y, k, p, time, hit) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 0, 0, 76, 18, '#1114254a');
  const offset = Math.sin(time * 4) * 4;
  c.translate(hit, offset);
  if (art.actor === 'car') {
    poly(c, [[-87, -12], [-79, -55], [-41, -60], [-18, -93], [42, -91], [66, -55], [96, -45], [103, -14]], p.ink, p.surface, 4);
    poly(c, [[-73, -33], [-59, -56], [-29, -60], [-13, -84], [35, -81], [59, -50], [94, -42], [95, -29]], p.accent);
    poly(c, [[-20, -58], [-8, -78], [31, -75], [50, -56]], p.mid);
    for (const a of [-57, 66]) {
      oval(c, a, -10, 24, 22, p.ink);
      oval(c, a, -10, 12, 12, p.ground);
      oval(c, a, -10, 5, 5, p.surface);
    }
    rect(c, 78, -37, 19, 8, p.surface, 2);
  } else {
    line(c, [[-17, -48], [-25, -18], [-43, -4]], p.ink, 24);
    line(c, [[13, -50], [23, -16], [40, -4]], p.ink, 24);
    poly(c, [[-41, -101], [-22, -126], [27, -123], [48, -75], [26, -39], [-39, -40]], p.accent, p.ink, 4);
    rect(c, -62, -111, 33, 60, p.mid, 8);
    line(c, [[17, -110], [40, -79], [69, -81]], p.accent, 20);
    rect(c, 60, -91, 36, 28, p.ink, 4);
    rect(c, 69, -88, 22, 20, p.surface, 3);
    oval(c, 2, -141, 29, 31, p.ink);
    oval(c, 7, -135, 22, 22, style.pack === 'monochrome-dither' ? p.ground : '#f4b68b');
    poly(c, [[-30, -146], [-22, -168], [10, -174], [30, -162], [37, -143]], p.surface, p.ink, 4);
    rect(c, 11, -140, 8, 7, p.ink, 3);
  }
  c.restore();
}
function obstacle(c, x, y, k, p, time, intent) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 0, 0, 91, 20, '#11142552');
  c.translate(0, Math.sin(time * 3) * 5);
  if (art.obstacle === 'car') {
    poly(c, [[-102, -13], [-100, -49], [-70, -61], [-39, -90], [23, -90], [58, -59], [95, -46], [99, -14]], p.ink, p.surface, 4);
    poly(c, [[-96, -36], [-70, -54], [-43, -67], [-31, -81], [20, -82], [59, -56], [88, -47], [93, -31]], p.danger);
    for (const a of [-67, 65]) {
      oval(c, a, -13, 23, 23, p.ink);
      oval(c, a, -13, 11, 11, p.mid);
    }
    line(c, [[-96, -34], [-71, -35]], p.surface, 7);
  } else if (art.obstacle === 'stage-rack') {
    poly(c, [[-85, -9], [-69, -111], [-30, -132], [74, -113], [90, -11]], p.ink, p.surface, 4);
    for (let i = 0; i < 48; i++) rect(c, -63 + 18 * (i % 8), -105 + Math.floor(i / 8) * 16, 7, 7, i % 3 ? p.mid : p.surface);
    if (intent === 0) line(c, [[-95, -30], [-58, -38], [-5, -94], [18, -142], [32, -151]], p.surface, 6);
  } else {
    for (let i = 0; i < 6; i++) {
      const dx = i * 29 - 75, dy = 45 + seeded(i + 9) * (intent === 3 ? 100 : 70);
      poly(c, [[dx - 41, 0], [dx - 18, -dy * .62], [dx + 4, -dy], [dx + 29, -dy * .55], [dx + 43, 0]],
        i % 2 ? p.ground : p.mid, p.ink, 3);
      poly(c, [[dx - 18, -dy * .62], [dx + 4, -dy], [dx + 29, -dy * .55], [dx + 5, -dy * .65]], p.surface + '89');
    }
  }
  c.restore();
}

// Draw and discard piles as stacked card backs beside the hand.
function pile(c, x, y, count, k, p) {
  const n = Math.min(5, Math.ceil(count / 4));
  for (let i = Math.max(1, n) - 1; i >= 0; i--) {
    const dx = i * 3 * k, dy = -i * 3 * k;
    rect(c, x - 22 * k + dx, y - 30 * k + dy, 44 * k, 60 * k, p.ink, 5 * k);
    rect(c, x - 19 * k + dx, y - 27 * k + dy, 38 * k, 54 * k, count ? p.mid : p.night, 4 * k);
    if (count) line(c, [[x - 12 * k + dx, y - 18 * k + dy], [x + 12 * k + dx, y + 18 * k + dy]], p.surface + '55', 2);
  }
}


export const painters = {
  'expedition'({ ctx, palette: p, time }, { layout: g, round, phase }) {
    if (phase !== 'fixed') return;
    backdrop(ctx, g.w, g.h, p.sky, p.mid);
    if (art.scenery === 'peaks') peaks(ctx, g, p, { round }, time);
    else stadium(ctx, g, p, art.scenery === 'curtains');
  },
  terrain({ ctx, palette: p }, { polygon, state, layout: { w, h, ground } }) {
    poly(ctx, polygon, state === 'lost' ? p.night : p.ground, p.ink, 2);
    for (let i = 0; i < 110; i++) {
      const x = seeded(i + 50) * w, y = ground + seeded(i + 90) * (h - ground);
      line(ctx, [[x, y], [x + 3 + seeded(i) * 13, y - 2]], p.ink + '29', 1 + i % 2);
    }
  },
  table({ ctx, palette: p }, { polygon, layout: { w, h, handY } }) {
    poly(ctx, polygon, p.night, p.ink, 4);
    for (let i = 0; i < 35; i++) {
      const x = seeded(i * 7) * w, y = handY - 45 + seeded(i) * (h - handY + 45);
      line(ctx, [[x, y], [x + 26, y - 1]], p.surface + '20', 1);
    }
  },
  crew({ ctx, palette, time }, { at, size, index, pose }) {
    return person(ctx, at.x, at.y, size, palette, { index, time, state: pose });
  },
  lead({ ctx, palette, time }, { at, size, offset }) {
    hero(ctx, at.x, at.y, size, palette, time, offset);
  },
  hazard({ ctx, palette, time }, { at, size, variant }) {
    obstacle(ctx, at.x, at.y, size, palette, time, variant);
  },
  'card-art'({ ctx, palette }, { variant, cost }) {
    rect(ctx, 0, 0, 112, 50, palette.surface);
    if (typeof variant === 'number') return tool(ctx, variant, palette, cost);
    ctx.translate(28, -3);
    glyph(ctx, variant, palette, 56);
  },
  'card-stack'({ ctx, palette }, { at, count, size }) {
    pile(ctx, at.x, at.y, count, size, palette);
  },
  'route-map'({ ctx, palette }, { polygon }) {
    poly(ctx, polygon, palette.surface, palette.ink, 4);
  },
  'route-line'({ ctx, palette: p }, { points, state }) {
    const color = { trail: p.mid, cleared: p.success, safe: p.success, risky: p.danger }[state];
    if (state === 'safe' || state === 'risky') line(ctx, points, p.ink, 7);
    line(ctx, points, color, 4);
  },
  'route-stop'({ ctx, palette: p }, { at: { x, y }, state, phase }) {
    const radius = state === 'current' ? 11 : 5;
    oval(ctx, x, y, radius, radius, p.ink);
    oval(ctx, x, y, radius - 2, radius - 2, state === 'passed' ? p.success : p.accent);
    if (state !== 'current') return;
    oval(ctx, x, y, 15 + phase * 14, 15 + phase * 14, p.accent + '55');
    line(ctx, [[x, y], [x, y - 38]], p.ink, 3);
    poly(ctx, [[x, y - 38], [x + 24, y - 34 + phase * 8], [x, y - 24]], p.danger, p.ink, 1.5);
  },
  condition({ ctx, palette: p }, { box: { x, y, width, height }, value, range, state }) {
    rect(ctx, x, y, width, height, p.ink, 4);
    rect(ctx, x + 2, y + 2, Math.max(0, (width - 4) * value / range[1]), height - 4,
      state === 'crew' ? p.success : p.danger, 3);
    for (let i = 1; i < range[1]; i++) line(ctx, [[x + width * i / range[1], y + 1], [x + width * i / range[1], y + height - 1]], p.ink, 1);
  },
  presentation({ ctx, palette: p }, cue) {
    sparks(ctx, cue.at.x, cue.at.y, cue.phase * 620, cue.state === 'lost' || cue.state === 'mistake' ? p.danger : p.surface, 1);
  },
  card() {}, intent() {},
};
