import { pixelCel, rect, rng } from '../../_shared/draw.mjs';

const C = { sky: '#4c2b44', far: '#75405a', rock: '#986173', basin: '#623750',
  dark: '#302033', light: '#ffdc9d', gold: '#efab61', rail: '#875953', red: '#fa8c70', green: '#acd584' };

function courtyard({ ctx: g }, { bounds: { width: w, height: h }, horizon, seed, variant }) {
  const rnd = rng(seed);
  rect(g, 0, 0, w, h, C.sky);
  // Stepped solar disc and broad silhouettes read at the same raster as the foreground.
  const unit = Math.max(4, Math.round(h / 106)), sun = w * .76;
  for (let row = -7; row <= 7; row++) {
    const half = unit * Math.round(Math.sqrt(65 - row ** 2));
    rect(g, sun - half, horizon - 13 * unit + row * unit, 2 * half, unit, C.gold);
  }
  for (let layer = 0; layer < 3; layer++) {
    const span = unit * (6 + layer * 3);
    for (let x = 0; x < w; x += span) {
      const y = Math.round((horizon + layer * .065 * h + rnd() * .075 * h) / unit) * unit;
      rect(g, x, y, span, h - y, [C.far, C.rock, C.basin][layer]);
      rect(g, x, y, span - unit, unit, layer === 1 ? '#b57779' : C.far);
      if (variant === 'greenhouse' && layer === 1) rect(g, x + unit * 3, y - h * .24, unit, h * .35, '#ab718663');
    }
  }
  for (let x = 0; x < w; x += unit * 10) {
    const y = horizon + unit * (9 + Math.floor(rnd() * 9));
    rect(g, x, y, unit * (3 + Math.floor(rnd() * 5)), unit, '#e48d784b');
  }
}
function nearField({ ctx: g, time }, { bounds: { width: w, height: h }, horizon, variant, seed }) {
  const rnd = rng(seed * 59);
  for (let i = 0; i < 16; i++) {
    const x = Math.floor((rnd() * w + time * 13) % w / 4) * 4;
    const y = Math.floor((horizon + h * (.22 + rnd() * .53)) / 4) * 4;
    rect(g, x, y, 4 + i % 3 * 4, 4, '#ffe3a65c');
  }
  if (variant === 'greenhouse') for (const x of [w * .045, w * .18, w * .81, w * .94]) {
    const y = h * .91, s = Math.max(3, Math.round(h / 160));
    pixelCel(g, ['..3..', '.331.', '13313', '11333', '.333.', '..2..', '..2..', '.222.'],
      { 1: C.dark, 2: C.rail, 3: '#907869' }, x, y, s);
  }
}
function deck({ ctx: g }, { footprint: { x, y, width: w, height: h }, scale: s, state, grip }) {
  for (let i = 0; i < 3; i++) {
    const u = x + w * (.22 + i * .27);
    rect(g, u, y + h, 4 * s, 23 * s, C.dark);
    rect(g, u + 3 * s, y + h, 2 * s, 14 * s, C.rail);
  }
  rect(g, x, y, w, h, C.dark);
  rect(g, x, y, w, 2 * s, C.gold);
  rect(g, x, y + 2 * s, w, 4 * s, C.rail);
  for (let u = x + 6 * s; u < x + w - 3 * s; u += (grip > 1.15 ? 6 : 11) * s) {
    rect(g, u, y + 3 * s, 2 * s, 2 * s, C.light);
  }
  rect(g, state === 'launch' ? x + w - 5 * s : x, y, 5 * s, 2 * s, C.red);
}
function gap({ ctx: g }, { polygon: [[a, y], [b, top], , [, end]], scale: s }) {
  rect(g, a, Math.max(y, top), b - a, end - Math.max(y, top), '#30203365');
  for (let i = 1; i <= 3; i++) rect(g, a + i * s, end - (4 - i) * 4 * s, b - a - 2 * i * s, 4 * s, C.dark);
}
function dock({ ctx: g, time }, { at: { x, y }, size: s, state, content }) {
  const fill = state === 'secured' ? C.green : C.gold;
  pixelCel(g, ['..1111..', '..1551..', '.115511.', '.154451.', '.154451.', '.115511.', '.122221.', '11222211',
    '11111111', '..1212..', '..1212..', '.111111.'], { 1: C.dark, 2: C.rail, 4: fill, 5: C.light }, x - 8 * s, y - 24 * s, 2 * s);
  const symbol = content?.visual.symbol;
  const mark = symbol === 'mineral' ? ['.1.', '111', '.1.'] : symbol === 'sheet' ? ['11.', '111', '101'] : ['.11', '110', '10.'];
  pixelCel(g, mark, { 0: C.dark, 1: fill }, x - 2 * s, y - (29 + Math.floor(time * 3) % 2) * s, s);
}
const character = { 1: C.dark, 2: '#975259', 3: C.light, 4: '#e97c55', 5: '#c5e0ac' };
function courier({ ctx: g }, { at: { x, y }, size: s, pose, state }) {
  if (!pose.airborne) rect(g, x - 8 * s, y, 17 * s, s, '#30203385');
  const dip = state === 'fail' ? 3 : pose.airborne ? -1 : 0;
  pixelCel(g, ['..111111.', '.11444411', '114444441', '111111111', '.1333551.', '.1333151.',
    '1113311..', '12444411.', '124344441', '124344131', '.1144411.', '..11111..'], character, x - 8 * s, y - (26 - dip) * s, 2 * s);
  const stride = pose.airborne ? 3 : Math.round(pose.stride * 3);
  rect(g, x - (5 - stride) * s, y - (pose.airborne ? 6 : 4) * s, 4 * s, 4 * s, C.dark);
  rect(g, x + (1 - stride) * s, y - (pose.airborne ? 8 : 5) * s, 5 * s, 4 * s, C.dark);
  if (state === 'celebrate') rect(g, x + 8 * s, y - 18 * s, 3 * s, 8 * s, C.light);
}
function checkpoint({ ctx: g }, { at: { x, y }, size: s }) {
  rect(g, x, y - 20 * s, 2 * s, 20 * s, C.dark);
  pixelCel(g, ['11111', '14441', '1441.', '111..'], character, x, y - 23 * s, 2 * s);
}
function striped({ ctx: g }, { points: [[x, y], [end]], width }) {
  rect(g, x, y, end - x, width, C.dark);
  for (let u = x; u < end; u += width * 2) rect(g, u, y, Math.min(width, end - u), width, C.red);
}
function tether({ ctx: g }, { points: [[x, y], [, end]], width }) {
  for (let v = y; v < end; v += 6 * width) rect(g, x - width, v, 2 * width, 3 * width, '#ffdc9d64');
}

export const painters = { courtyard, 'near-field': nearField, courier, 'pickup-dock': dock, checkpoint,
  gap, 'runway-deck': deck, 'fall-line': striped, 'control-tether': tether };
