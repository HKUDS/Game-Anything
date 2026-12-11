import { line, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#31273e', shade = '#60445c', lilac = '#82768e', pink = '#cf8e87';
const ivory = '#fff0c1', amber = '#f3b96d', pine = '#496e67', moss = '#80a379', red = '#a94359';
const tile = (ctx, x, y, w, h, color) => rect(ctx, Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h, color);
const box = (ctx, x, y, w, h, fill) => {
  tile(ctx, x, y, w, h, ink);
  tile(ctx, x + 3, y + 3, w - 6, h - 7, fill);
  tile(ctx, x + 5, y + 4, w - 10, 2, ivory);
};
const fir = [
  '......g......', '.....ggg.....', '....ggggg....', '.....gggg....', '...ggggggg...',
  '..ggggggggg..', '....gggggg...', '..ggggggggg..', '.ggggggggggg.', '......i......',
];

function scenery({ ctx, time }, { bounds: { width: w, height: h }, layout, phase, variant }) {
  const y = layout.ground;
  if (phase === 'ambient') {
    for (let i = 0; i < 13; i++) {
      const x = (i * w / 13 + time * (12 + i % 3 * 7)) % w;
      tile(ctx, x, y * .78 + (i % 5) * 13, 6 + i % 3 * 3, 2, '#ffefb26b');
    }
    return;
  }
  tile(ctx, 0, 0, w, h, '#d8a193');
  tile(ctx, 0, y * .26, w, y * .30, '#e8aa92');
  tile(ctx, 0, y * .51, w, y * .51, '#ffc58b');
  const sunX = w * .79, sunY = y * .20, sun = Math.min(w * .12, 108);
  for (const [oy, span] of [[0, .60], [1, .84], [2, 1], [3, 1], [4, .84], [5, .60]]) {
    tile(ctx, sunX - sun * span / 2, sunY + oy * sun / 6, sun * span, sun / 6 + 2, ivory);
  }
  if (variant !== 'peaks') {
    for (let i = 0; i < 16; i++) tile(ctx, i * w / 15, 0, w / 17, y + 20, i % 2 ? shade : lilac);
    tile(ctx, 0, y * .52, w, 8, amber);
    tile(ctx, 0, y * .63, w, 10, ink);
    return;
  }
  for (const [layer, color] of [[0, '#c6918b'], [1, '#9e788b'], [2, '#706686'], [3, '#526572']]) {
    const step = w / (layout.phone ? 24 : 52);
    for (let x = 0; x < w + 2; x += step) {
      const a = x / w;
      const wave = .7 + .3 * Math.sin(a * (10 + layer * 5) + layer * 4);
      const crest = y * (.91 - (.66 - layer * .135) * wave);
      tile(ctx, x, crest, step + 3, y + 78 - crest, color);
      if (layer === 0) tile(ctx, x, crest, step + 2, 3, '#ffe1ae');
    }
  }
  const random = rng(183);
  for (let i = 0; i < 38; i++) {
    const x = random() * w, pitch = 1 + random() * 3 * layout.scale;
    pixelCel(ctx, fir, { g: i % 2 ? '#425e69' : '#54777a', i: '#425e69' },
      x, y * (.73 + random() * .15), pitch);
  }
}

const hiker = [
  '.....iiiii....', '....ihhhhhi...', '...ihhhhhhhi..', '...iiiiiiiiii.',
  '....issii.....', '....isssi.....', '..iciiiii.....', '..icgggggi....',
  '..icgggigi....', '..icgggiigiii.', '..icggggigsssi', '...igggggiiii.',
  '....igcgi.....', '....iiiii.....', '....ii.ii.....', '....ii.iii....', '...iii.iiii...',
];
function hikerCel({ ctx, time }, { at, size, index = 0, pose, offset = 0 }) {
  const pitch = size / 17, walk = ['work', 'walk', 'celebrate'].includes(pose);
  const hop = walk ? (Math.floor(time * 9) % 2) * pitch : 0;
  tile(ctx, at.x - pitch * 7, at.y - 2, pitch * 14, 5, '#31273e52');
  pixelCel(ctx, hiker, { i: ink, h: [amber, '#f9deb0', '#cb826e'][index % 3],
    s: '#e2a778', c: shade, g: [pine, '#aa5c68', '#517b83'][index % 3] },
  at.x - pitch * 7 + offset + (pose === 'fail' ? -pitch : 0), at.y - size - hop, pitch + .2);
  return { y: at.y - size - hop };
}

function blocks({ ctx, time }, { at, size, variant, kind }) {
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  tile(ctx, -103, -2, 206, 11, '#31273e59');
  const alt = kind === 'car' || kind === 'stage-rack';
  const towers = alt ? [[-91, 78, 62], [-12, 97, 88], [61, 63, 38]]
    : [[-94, 48, 52], [-63, 76, 50], [-30, 111, 55], [20, 83, 47], [61, 58, 41]];
  for (const [x, full, width] of towers) {
    const height = variant === 3 ? full * .75 + (x > 0 ? 24 : 0) : full;
    tile(ctx, x, -height + 10, width, height - 10, ink);
    tile(ctx, x + 5, -height + 4, width - 12, height - 8, lilac);
    tile(ctx, x + 9, -height, width - 24, 7, ivory);
    tile(ctx, x + width - 17, -height + 26, 9, height - 30, shade);
    for (let j = 0; j < 4; j++) tile(ctx, x + 11 + j * 3, -height + 22 + j * 11, 10, 3, '#a197a1');
  }
  if (variant === 0 || variant === 2) {
    for (let i = 0; i < 6; i++) {
      const x = -99 + ((i * 37 + time * 62) % 163), y = (variant === 0 ? -114 : -83) + i * 13;
      tile(ctx, x, y, 35 + i * 3, 5, variant === 0 ? ivory : shade);
      tile(ctx, x + 12, y - 5, 18, 4, variant === 0 ? ivory : '#5b4b60');
    }
  }
}

function glyph({ ctx }, { variant, cost = 0, content }) {
  rect(ctx, 0, 0, 112, 50, '#edd2a6');
  tile(ctx, 0, 41, 112, 9, '#dbac84');
  const symbol = content?.visual.symbol;
  if (symbol?.startsWith('stadium')) {
    box(ctx, 30, 12, 51, 23, variant % 2 ? pine : red);
    tile(ctx, 39, 5, 30, 11, shade);
    tile(ctx, 34, 31, 11, 9, ink);
    tile(ctx, 67, 31, 11, 9, ink);
  } else if (symbol?.startsWith('curtains')) {
    box(ctx, 41, 6, 30, 34, variant % 2 ? pine : red);
    for (let i = 0; i < 3; i++) tile(ctx, 48, 14 + i * 8, 15, 3, variant === i ? amber : ink);
  } else if (variant === 0) {
    for (let i = 0; i < 3; i++) box(ctx, 34 + i * 9, 13 + i * 3, 27, 19, amber);
    tile(ctx, 36, 31, 13, 5, red);
  } else if (variant === 1 || variant === 'attack') {
    for (let i = 0; i < 8; i++) tile(ctx, 33 + i * 4, 36 - i * 4, 8, 6, shade);
    box(ctx, 59, 7, 24, 13, lilac);
  } else if (variant === 2 || variant === 'guard') {
    box(ctx, 44, 11, 25, 28, amber);
    tile(ctx, 49, 8, 15, 5, pine);
    tile(ctx, 52, 18, 9, 14, ivory);
  } else {
    tile(ctx, 38, 7, 5, 34, ink);
    tile(ctx, 70, 7, 5, 34, ink);
    for (let y = 10; y < 37; y += 8) tile(ctx, 41, y, 30, 4, variant === 'risky' ? red : pine);
  }
  for (let i = 0; i < cost; i++) box(ctx, 102 - i * 12, 2, 9, 10, amber);
}

export const painters = {
  expedition: scenery,
  crew: hikerCel,
  lead: (host, descriptor) => hikerCel(host, { ...descriptor, index: 1, size: descriptor.size * 165 }),
  hazard: blocks,
  terrain({ ctx }, { polygon, layout: { w, h, ground }, state }) {
    shape(ctx, polygon, state === 'lost' ? shade : '#496d70', ink, 5);
    const random = rng(513);
    for (let i = 0; i < 100; i++) {
      const x = random() * w, y = ground + random() * (h - ground);
      tile(ctx, x, y, 5 + i % 8 * 2, 3, i % 2 ? '#598283' : '#3b5c62');
    }
  },
  table({ ctx }, { polygon, layout: { w, h, handY } }) {
    shape(ctx, polygon, '#5b3d53', ink, 7);
    for (let y = handY - 26; y < h; y += 33) {
      tile(ctx, 0, y, w, 3, ink);
      tile(ctx, 0, y + 4, w, 2, '#9b6268');
      for (let x = (y % 14) * 13; x < w; x += 149) tile(ctx, x, y + 10, 5, 5, shade);
    }
  },
  'route-line'({ ctx }, { points, state }) {
    for (const [i, [x, y]] of points.entries()) {
      if (!i) continue;
      const [a, b] = points[i - 1], mid = Math.round((x + a) / 4) * 2;
      const color = { trail: lilac, cleared: pine, safe: pine, risky: red }[state];
      line(ctx, [[a, b], [mid, b], [mid, y], [x, y]], color, 5);
    }
  },
  'route-stop'({ ctx }, { at, state, phase }) {
    const current = state === 'current', r = current ? 9 : 5;
    if (current) {
      tile(ctx, at.x - 3, at.y - 31, 4, 21, ink);
      tile(ctx, at.x + 1, at.y - 31, 14 + Math.floor(phase * 2) * 2, 11, red);
    }
    box(ctx, at.x - r, at.y - r, r * 2, r * 2, state === 'passed' ? moss : amber);
  },
  'route-map'({ ctx }, { polygon }) { shape(ctx, polygon, '#efcc9f', ink, 7); },
  'card-art': glyph,
  'card-stack'({ ctx }, { at: { x, y }, size: k, count }) {
    for (let i = Math.min(4, Math.floor(count / 4)); i >= 0; i--) box(ctx, x - 20 * k + i * 3, y - 26 * k - i * 3, 40 * k, 52 * k, shade);
    tile(ctx, x - 5 * k, y - 7 * k, 10 * k, 14 * k, amber);
  },
  condition({ ctx }, { box: { x, y, width, height }, value, range, state }) {
    box(ctx, x, y, width, height + 4, shade);
    const max = range[1], step = (width - 6) / max;
    for (let i = 0; i < value; i++) tile(ctx, x + 3 + step * i, y + 4, Math.max(1, step - 2), height - 4, state === 'crew' ? moss : '#ed8690');
  },
  presentation({ ctx }, { at, anchors, phase, particleCount, state, reducedMotion }) {
    const color = state === 'mistake' || state === 'lost' ? '#f39398' : ivory;
    if (anchors.from && phase < .6) {
      const t = phase / .6;
      box(ctx, at.x * t + anchors.from.x * (1 - t) - 9, at.y * t + anchors.from.y * (1 - t) - 14, 18, 28, amber);
    }
    for (let i = 0; i < Math.max(4, particleCount); i++) {
      const angle = i * 2.4, r = reducedMotion ? 20 : 10 + 37 * phase;
      tile(ctx, at.x + Math.cos(angle) * r, at.y + Math.sin(angle) * r, 6, 6, color);
    }
  },
  card() {}, intent() {},
};
