import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { burst } from '../../_shared/look/geometry.mjs';

const ink = '#26213a', violet = '#5c4a76', red = '#bf3c4f', orange = '#e07c47';
const sun = '#edb844', cream = '#fff0b3', teal = '#327c81', lilac = '#ae7281';
const cell = (ctx, points, fill, width = 3.4) => shape(ctx, points, fill, ink, width);

function page({ ctx, time }, { bounds, layout: { ground }, phase, variant }) {
  const { width: w, height: h } = bounds;
  if (phase === 'ambient') {
    for (let i = 0; i < 11; i++) {
      const x = (i * (w + 70) / 11 + time * 28) % (w + 70) - 35;
      const y = ground * (.69 + i % 4 * .06);
      line(ctx, [[x, y], [x + 18, y - 5 - (i % 3) * 4]], '#fff0b381', 2.5);
    }
    return;
  }
  rect(ctx, 0, 0, w, h, sun);
  const at = [w * .72, ground * .48], span = Math.hypot(w, h);
  for (let i = 0; i < 17; i++) {
    const a = i * Math.PI * 2 / 17;
    shape(ctx, [at, [at[0] + Math.cos(a) * span, at[1] + Math.sin(a) * span],
      [at[0] + Math.cos(a + .14) * span, at[1] + Math.sin(a + .14) * span]], i % 2 ? orange : '#fbc968');
  }
  halftone(ctx, { width: w, height: ground }, '#49244053', {
    step: 10, radius: 1.7, mask: (x, y) => x < w * .19 || y < ground * .15 || x > w * .84,
  });
  if (variant !== 'peaks') {
    for (let i = 0; i < 8; i++) {
      const x = i * w / 7;
      cell(ctx, [[x - 30, 0], [x - 4, 0], [x + 54, ground], [x + 6, ground]], i % 2 ? violet : red);
    }
    return;
  }
  for (const [i, color] of [[0, lilac], [1, violet], [2, '#4d657a']]) {
    const edge = Array.from({ length: 13 }, (_, j) => {
      const x = (j - 1) * w / 10;
      return [x, ground * (.61 + .11 * i + Math.sin(j * (1.12 + i * .31) + i) * (.24 - .064 * i))];
    });
    cell(ctx, [...edge, [w, h], [0, h]], color);
    for (let j = 1; j < edge.length - 1; j++) {
      const [x, y] = edge[j];
      if (y < edge[j - 1][1] && y < edge[j + 1][1]) shape(ctx,
        [[x, y + 3], edge[j + 1], [x + w * .025, y + ground * .16]], '#fff1bf81');
    }
  }
}

function hero({ ctx, time }, { at, size, index = 0, pose, offset = 0 }) {
  const drive = ['walk', 'work', 'celebrate'].includes(pose) ? Math.sin(time * 12) * 6 : 0;
  ctx.translate(at.x + offset + (pose === 'fail' ? -5 : 0), at.y);
  ctx.scale(size / 100, size / 100);
  shape(ctx, [[-34, 2], [24, -9], [39, -1], [6, 7]], '#26213a6d');
  cell(ctx, [[-14, -42], [2, -39], [-4 + drive, -6], [-25 + drive, 3], [-29 + drive, -4]], violet);
  cell(ctx, [[3, -43], [18, -45], [21 - drive, -11], [32 - drive, -7], [26 - drive, 2], [13 - drive, 0]], '#4f5478');
  cell(ctx, [[-25, -66], [-10, -81], [15, -78], [25, -55], [13, -35], [-21, -40]], [teal, red, '#b56345'][index % 3]);
  shape(ctx, [[-22, -65], [-3, -74], [6, -66], [-4, -42], [-21, -44]], '#ffedac88');
  cell(ctx, [[-18, -89], [-6, -100], [14, -96], [23, -82], [15, -71], [-1, -74]], '#e5a276', 3);
  cell(ctx, [[-22, -89], [-16, -102], [5, -107], [23, -99], [28, -91], [10, -92]], cream, 3);
  line(ctx, [[12, -85], [18, -84]], ink, 3.2);
  cell(ctx, [[9, -69], [19, -67], [30, -48 - drive], [39, -49 - drive], [38, -36 - drive], [21, -39 - drive]],
    orange, 3);
  return { y: at.y - size * 1.07 };
}

function obstacle({ ctx, time }, { at, size, variant, kind }) {
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  const silhouette = kind === 'rocks'
    ? [[-102, -2], [-84, -45], [-61, -63], [-54, -96], [-22, -79], [7, -124], [29, -121], [48, -80], [66, -93], [100, -20], [101, -3]]
    : [[-100, -3], [-83, -65], [-52, -64], [-23, -107], [51, -104], [68, -78], [94, -64], [101, -4]];
  cell(ctx, silhouette, variant === 2 ? violet : '#809798', 5);
  cell(ctx, [[-93, -5], [-66, -56], [-48, -91], [-25, -53], [-42, -11]], '#a0ab9f', 3);
  cell(ctx, [[-40, -6], [-19, -69], [9, -120], [23, -118], [7, -66], [31, -33], [68, -6]], '#b3b4a5', 3);
  cell(ctx, [[7, -67], [39, -70], [65, -88], [86, -50], [98, -6], [67, -6]], violet, 3.5);
  ctx.save();
  shape(ctx, silhouette);
  ctx.clip();
  halftone(ctx, { x: -104, y: -118, width: 209, height: 117 }, '#43335690',
    { step: 7, radius: 1.8, mask: (x, y) => x + y > -80 });
  ctx.restore();
  if (variant === 0) {
    for (let i = 0; i < 6; i++) {
      const x = -101 + (i * 33 + time * 75) % 142, y = -120 + i * 16;
      shape(ctx, [[x, y], [x + 57, y - 6], [x + 42, y + 1]], cream, ink, 1.5);
    }
  } else if (variant === 3) {
    cell(ctx, [[-92, -30], [-30, -24], [0, -72], [56, -76], [49, -61], [18, -59], [-18, -12], [-90, -17]], cream, 2.3);
  } else if (variant === 2) {
    cell(ctx, [[-22, -92], [29, -112], [75, -64], [49, -34], [-10, -40]], '#332842c9', 3);
  }
}

function icon({ ctx }, { variant, cost = 0, content }) {
  rect(ctx, 0, 0, 112, 50, '#ffe3a2');
  shape(ctx, [[1, 43], [30, 11], [111, 3], [111, 42]], '#f8bd6c');
  halftone(ctx, { width: 112, height: 50 }, '#71354953', { step: 5, radius: 1, mask: (x, y) => x < 33 || y > 37 });
  const mark = content?.visual.symbol;
  if (mark?.startsWith('stadium')) {
    cell(ctx, [[27, 35], [31, 27], [45, 21], [55, 10], [74, 14], [87, 31], [84, 37]], variant % 2 ? teal : red);
    for (const x of [41, 76]) oval(ctx, x, 36, 6, 6, ink, cream, 1.3);
  } else if (mark?.startsWith('curtains')) {
    cell(ctx, [[40, 9], [71, 7], [74, 40], [38, 36]], variant % 2 ? teal : red);
    line(ctx, [[44, 22], [51, 19], [56, 31], [65, 12], [72, 20]], cream, 3);
  } else if (variant === 0) {
    oval(ctx, 56, 25, 24, 11, orange, ink, 3, -.30);
    oval(ctx, 56, 25, 15, 4, cream, ink, 2, -.30);
    line(ctx, [[33, 27], [28, 36], [37, 45], [84, 35]], ink, 4);
  } else if (variant === 1 || variant === 'attack') {
    cell(ctx, [[38, 40], [60, 12], [67, 17], [44, 45]], orange, 2.5);
    cell(ctx, [[49, 11], [66, 6], [81, 14], [76, 22], [65, 17], [47, 18]], teal, 2);
  } else if (variant === 2 || variant === 'guard') {
    cell(ctx, [[43, 13], [69, 13], [76, 37], [41, 41]], teal, 2.5);
    shape(ctx, burst(57, 26, 13, 7, 8), cream, ink, 1.2);
  } else {
    cell(ctx, [[35, 40], [44, 8], [68, 7], [77, 40], [67, 41], [63, 16], [49, 16], [44, 40]], orange, 2);
    for (let i = 0; i < 3; i++) line(ctx, [[46 - i * 2, 20 + i * 8], [65 + i * 2, 19 + i * 8]], ink, 3);
  }
  for (let i = 0; i < cost; i++) shape(ctx, burst(103 - i * 12, 7, 5.3, 3.6, 4), red, ink, 1.5);
}

export const painters = {
  expedition: page,
  crew: hero,
  lead: (host, descriptor) => hero(host, { ...descriptor, index: 1, size: descriptor.size * 160 }),
  hazard: obstacle,
  terrain({ ctx }, { polygon, layout: { w, ground }, state }) {
    cell(ctx, polygon, state === 'lost' ? violet : '#8a9889', 5);
    halftone(ctx, { width: w, y: ground - 22, height: 152 }, '#26213a66', {
      step: 9, radius: 1.4, mask: (x, y) => x < w * .24 || y > ground + 30,
    });
  },
  table({ ctx }, { polygon, layout: { w, h, handY } }) {
    cell(ctx, polygon, '#362947', 7);
    line(ctx, [[0, handY - 61], [w, handY - 79]], '#d1a36c', 2.8);
    halftone(ctx, { y: handY - 58, width: w, height: h - handY + 58 }, '#a9787b81', {
      step: 8, radius: 1.5, mask: (x, y) => x < w * .24 || x > w * .76 || y > h - 44,
    });
  },
  'route-line'({ ctx }, { points, state }) {
    const color = { trail: violet, safe: teal, cleared: teal, risky: red }[state];
    line(ctx, points, ink, state === 'trail' ? 3 : 7);
    if (state !== 'trail') line(ctx, points, color, 3.2);
  },
  'route-stop'({ ctx }, { at, state }) {
    const active = state === 'current', r = active ? 12 : 6;
    shape(ctx, burst(at.x, at.y, r, r * .63, active ? 7 : 4), state === 'passed' ? teal : cream, ink, 2);
    if (active) cell(ctx, [[at.x, at.y - 9], [at.x, at.y - 38], [at.x + 25, at.y - 34], [at.x + 2, at.y - 25]], red, 2);
  },
  'route-map'({ ctx }, { polygon }) { cell(ctx, polygon, '#ffe7a9', 5); },
  'card-art': icon,
  'card-stack'({ ctx }, { at: { x, y }, size: k, count }) {
    for (let i = Math.min(4, Math.floor(count / 4)); i >= 0; i--) {
      cell(ctx, [[x - 20 * k + i * 3, y - 24 * k - i * 3], [x + 17 * k + i * 3, y - 29 * k - i * 3],
        [x + 22 * k + i * 3, y + 25 * k - i * 3], [x - 18 * k + i * 3, y + 28 * k - i * 3]], red, 2.4);
    }
    shape(ctx, burst(x, y, 11 * k, 7 * k, 6), cream, ink, 1.4);
  },
  condition({ ctx }, { box: { x, y, width, height }, value, range, state }) {
    cell(ctx, [[x - 2, y + 1], [x + width + 2, y - 2], [x + width, y + height], [x, y + height + 1]], ink, 2.3);
    for (let i = 0; i < value; i++) {
      const step = (width - 4) / range[1], start = x + i * step + 2;
      shape(ctx, [[start + 1, y + 2], [start + step, y + 1], [start + step - 2, y + height - 1], [start, y + height - 1]],
        state === 'crew' ? '#82cdac' : '#ffb56e');
    }
  },
  presentation({ ctx }, { at, anchors, phase, state }) {
    const color = state === 'mistake' || state === 'lost' ? red : cream;
    const from = anchors.from;
    if (from && phase < .6) {
      const t = phase / .6, x = from.x + (at.x - from.x) * t, y = from.y + (at.y - from.y) * t;
      shape(ctx, [[from.x - 8, from.y], [x, y], [x + 14, y - 24]], '#ffedaa88', ink, 1.6);
      cell(ctx, [[x - 10, y - 18], [x + 7, y - 24], [x + 14, y + 4], [x - 4, y + 8]], cream, 2.8);
    } else {
      shape(ctx, burst(at.x, at.y, 31, 17, 10), color, ink, 2.8);
      shape(ctx, burst(at.x, at.y, 16, 9, 8), color === red ? cream : orange, ink, 1.4);
    }
  },
  card() {}, intent() {},
};
