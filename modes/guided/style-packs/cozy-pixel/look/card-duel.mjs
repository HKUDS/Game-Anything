import { pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#3b2938', walnut = '#694453', wood = '#995d50', copper = '#d59166';
const cream = '#f9dfad', brass = '#edb76a', mint = '#a4b47a', rose = '#ab4852';

function hall({ ctx }, { bounds: { width: w, height: h }, horizon, seed, level, cue }) {
  const random = rng(seed);
  const final = cue === 'final', turn = cue === 'turn', loft = level >= 7, night = level >= 4;
  rect(ctx, 0, 0, w, h, final ? '#261d2d' : loft ? '#464363' : night ? '#263d51' : '#744951');
  for (let y = 0; y < horizon; y += 23) for (let x = (y % 46 ? -32 : 0); x < w; x += 64) {
    if (random() > .43) rect(ctx, x, y, 61, 20, final ? '#332739' : loft ? '#534b68' : night ? '#304859' : '#8d5656');
  }
  const opening = Math.min(w * .24, 290);
  for (const x of final ? [w * .11, w * .89] : [w * .22, w * .77]) {
    const y = horizon * .20;
    rect(ctx, x - opening / 2 - 5, y, opening + 10, horizon * .68, ink);
    rect(ctx, x - opening / 2, y + 7, opening, horizon * .56, night ? '#415972' : '#dc9162');
    if (night) {
      for (let i = 0; i < 15; i++) rect(ctx, x - opening / 2 + random() * opening, y + 9 + random() * horizon * .49, 2, 2, '#efb87c');
      rect(ctx, x + opening * .14, y + 19, 13, 13, '#e5b981');
    } else {
      rect(ctx, x - opening / 2, y + horizon * .36, opening, horizon * .20, '#ac6a5c');
      rect(ctx, x - opening * .38, y + horizon * .43, opening * .30, horizon * .12, '#865451');
    }
    rect(ctx, x - 3, y, 6, horizon * .63, ink);
    rect(ctx, x - opening / 2 - 10, y + horizon * .64, opening + 20, 6, copper);
  }
  if (loft || turn || cue === 'entry') for (const dir of [-1, 1]) {
    const x = w / 2 + dir * w * (final ? .19 : .35);
    const lamp = turn || final ? '#f8c671' : cue === 'entry' ? '#95c4d0' : '#bca3ce';
    shape(ctx, [[x - 11, 24], [x + 11, 24], [x + 80, horizon + 46], [x - 80, horizon + 46]], lamp + '33');
    rect(ctx, x - 15, 19, 30, 8, lamp);
  }
  rect(ctx, 0, horizon, w, h - horizon, final ? '#38263b' : night ? '#5b465b' : wood);
  for (let y = horizon; y < h; y += 37) rect(ctx, 0, y, w, 3, night ? '#3a344d' : copper);
}

function table({ ctx }, { points, cue, level }) {
  const drop = (dy) => points.map(([x, y]) => [x, y + dy]);
  const mat = cue === 'final' ? '#774454' : level >= 7 ? '#4e526d' : level >= 4 ? '#466568' : '#647658';
  shape(ctx, drop(18), ink);
  shape(ctx, points, cue === 'turn' ? '#efb86e' : wood, ink, 5);
  ctx.save();
  const center = (points[2][0] + points[3][0]) / 2;
  const floor = points[3][1];
  const inset = points.map(([x, y]) => [center + (x - center) * .92, y + (y === floor ? -22 : 11)]);
  ctx.beginPath();
  inset.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.clip();
  shape(ctx, inset, mat);
  const left = inset[3][0], right = inset[2][0];
  for (let y = inset[0][1]; y < floor; y += 13) {
    for (let x = left + (y % 2) * 9; x < right; x += 17) rect(ctx, x, y, 3, 2, '#ede4ac34');
  }
  ctx.restore();
}

function hands({ ctx }, { at: { x, y }, size, state, level }) {
  const s = size;
  for (const direction of [-1, 1]) {
    const left = x + direction * 45 * s - 15 * s;
    const lift = state === 'react' ? 7 * s : 0;
    rect(ctx, left, y - 14 * s - lift, 30 * s, 19 * s, ink);
    rect(ctx, left + 3 * s, y - 12 * s - lift, 24 * s, 12 * s, level >= 7 ? '#ba795d' : '#edac81');
    for (let i = 0; i < 3; i++) rect(ctx, left + (6 + 6 * i) * s, y - 2 * s - lift, 2 * s, 4 * s, '#9f6257');
  }
}

function scale({ ctx }, { box: { width: w, height: h }, range: [lo, hi], target, previous, value, rival, bands, cue, result }) {
  const x = (n) => 16 + (w - 32) * (n - lo) / (hi - lo);
  const y = Math.round(h * .50);
  rect(ctx, 0, 0, w, h, walnut);
  rect(ctx, 12, y - 6, w - 24, 12, ink);
  rect(ctx, x(target - bands.at(-1)), y - 6, x(target + bands.at(-1)) - x(target - bands.at(-1)), 12, '#9bac7d');
  for (let i = 0; i <= 20; i++) rect(ctx, x(lo + i * (hi - lo) / 20), y, 2, 5, cream);
  rect(ctx, x(target) - 2, 6, 4, h - 12, brass);
  if (previous != null) rect(ctx, x(previous) - 2, 9, 4, h - 18, '#f1ab8d');
  if (rival != null) shape(ctx, [[x(rival), y - 4], [x(rival) - 7, 4], [x(rival) + 7, 4]], cream);
  const marker = result === 'lost' ? rose : cue === 'final' ? brass : mint;
  shape(ctx, [[x(value), y + 4], [x(value) + 8, h - 4], [x(value) - 8, h - 4]], marker, ink, 2);
}

function rival({ ctx, time }, { at, size, state, level, cue }) {
  const rows = [
    '........iiiiii........', '......iihhhhhiii......', '.....ihhhhhhhhhhi.....', '....ihhhhiiiiihhhi....',
    '....iiiissssssiiii....', '.....issssssssssi.....', '....ississssissssi....', '....issssskssssssi....',
    '.....issssmmssssi.....', '......iissssssii......', '.......iisssii........', '.....iiitttttiii......',
    '...iittttpppttttii....', '..ittttttppptttttti...', '.itttttttpppttttttti..', 'ittttttttppptttttttti.',
    'ittttttttttttttttttti.', 'iiiiiiiiiiiiiiiiiiiii.'
  ];
  const pitch = 6 * size;
  if (level >= 7) {
    rect(ctx, at.x - 13 * pitch, at.y + pitch * 3, 26 * pitch, 8 * pitch, ink);
    rect(ctx, at.x - 12 * pitch, at.y + pitch * 4, 24 * pitch, 7 * pitch, '#72536c');
  }
  if (level >= 4) rows.splice(0, 4, '.......iiiiiii........', '.....iihhhhhhiii......',
    '....ihhhhhhhhhhhii....', '..iiiiiiiiiiiiiiiii...');
  pixelCel(ctx, rows, { i: ink, h: walnut, s: '#edac81', k: '#c6795f', m: state === 'react' ? cream : '#813f4e',
    t: level >= 7 ? '#8f4e59' : level >= 4 ? '#5a597d' : '#426964', p: cue === 'final' ? cream : brass }, at.x - 11 * pitch, at.y - 7 * pitch + Math.round(Math.sin(time * 2.3)) * pitch * .25, pitch);
}

function terminal({ ctx }, { at: { x, y }, size: s }) {
  rect(ctx, x - 7 * s, y - 7 * s, 14 * s, 14 * s, ink);
  rect(ctx, x - 4 * s, y - 4 * s, 8 * s, 8 * s, brass);
  rect(ctx, x - 1 * s, y - 1 * s, 3 * s, 3 * s, cream);
}

function wire({ ctx }, { points, state }) {
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], [nextX, nextY] = points[i];
    const width = Math.abs(x - nextX), height = Math.abs(y - nextY);
    const left = Math.min(x, nextX), top = Math.min(y, nextY);
    rect(ctx, left - 2, top - 2, width + 4, height + 5, ink);
    rect(ctx, left, top, width + 2, height + 2, state === 'parallel' ? cream : copper);
  }
}

function glyph({ ctx }, { box: { width: w, height: h }, state }) {
  rect(ctx, 0, 0, w, h, state === 'K2' ? '#d19b86' : '#dfb582');
  rect(ctx, 0, 0, w, 5, walnut);
  rect(ctx, 0, h - 5, w, 5, copper);
}

function lock({ ctx }, { area: { width: w, height: h }, phase }) {
  ctx.globalAlpha = 1 - phase;
  for (const x of [5, w - 27]) for (const y of [5, h - 27]) {
    rect(ctx, x, y, 22, 6, mint);
    rect(ctx, x, y + 6, 6, 16, mint);
  }
}

function certificate({ ctx }, { box, at: { x, y }, radius: r, state }) {
  if (box) {
    rect(ctx, 0, 0, box.width, box.height, cream);
    for (const top of [5, box.height - 10]) for (let left = 5; left < box.width - 9; left += 10) rect(ctx, left, top, 6, 5, copper);
  }
  rect(ctx, x - r, y - r, 2 * r, 2 * r, ink);
  rect(ctx, x - r + 5, y - r + 5, 2 * r - 10, 2 * r - 10, state === 'won' ? mint : '#e89b87');
  const stamp = state === 'won' ? ['.....ii', '....ii.', 'i..ii..', 'iiii...', '.ii....'] :
    state === 'draw' ? ['iiiiiii', '.......', 'iiiiiii'] : ['ii...ii', '.ii.ii.', '..iii..', '.ii.ii.', 'ii...ii'];
  const pitch = r / 5;
  pixelCel(ctx, stamp, { i: ink }, x - 3.5 * pitch, y - stamp.length * pitch / 2, pitch);
}

// These DOM roles take their material from the card-duel stylesheet.
const dom = () => {};
export const painters = {
  'duel-hall': hall, 'duel-table': table, 'duel-rival': rival, 'duel-hands': hands,
  'duel-terminal': terminal, 'duel-wire': wire, 'duel-glyph': glyph, 'duel-certificate': certificate,
  'duel-scale': scale, 'duel-lock': lock, 'duel-card': dom, 'duel-seal': dom,
  'duel-dialog': dom, 'duel-readout': dom, 'duel-prompt': dom, 'duel-label': dom,
};
