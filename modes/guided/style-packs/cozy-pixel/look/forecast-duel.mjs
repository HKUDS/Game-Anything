import { pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const dark = '#302436', plum = '#624259', tile = '#95586a', orchid = '#99657c';
const brass = '#e9ac72', cream = '#ffda9e', ember = '#fff1b6', fern = '#6d8668';
const glazes = ['#5e9882', '#ad8964', '#d89d4b', '#b75354', '#a4abc3'];
const cel = [
  '...HHHH....', '..HHHHHH...', '.HHHHHHHH..', '..CSSSSC...', '..CSSKSC...',
  '...SSS.....', '..AOOOA....', '.AAOOOAA...', '.AAOOOOAS..',
  '..AOOOO....', '..PPPPPP...', '..PP.PP....', '..DD.DD....',
];

function yard({ ctx }, { bounds: { width: w, height: h }, horizon: y, seed, variant }) {
  const random = rng(seed);
  rect(ctx, 0, 0, w, h, plum);
  for (let i = 0; i < 7; i++) rect(ctx, 0, y * i / 7, w, y / 7 + 1, ['#503954','#5d435c','#76516a','#875a73','#9e6b79','#b68184','#cc988a'][i]);
  const sx = w * .66, sy = y * .55;
  rect(ctx, sx - 17, sy - 25, 34, 50, brass);
  rect(ctx, sx - 24, sy - 17, 48, 34, brass);
  for (let x = -16; x < w; x += 16) {
    const top = Math.round((Math.sin(x / 79) * 28 + random() * 11 + y - 42) / 4) * 4;
    rect(ctx, x, top, 16, y - top + 8, orchid);
    const back = variant === 'print-room' ? 34 : random() * 42;
    rect(ctx, x, y - back + 9, 16, back + 18, '#746071');
  }
  rect(ctx, 0, y + 8, w, h - y, '#8c575b');
  for (let j = 0; j < (h - y) / 18; j++) for (let i = -1; i < w / 36; i++) {
    const x = i * 36 + (j % 2) * 18, yy = y + j * 18 + 12;
    if (random() > .42) rect(ctx, x, yy, 34, 15, random() > .58 ? tile : '#a66a67');
    if (random() > .84) rect(ctx, x + 7, yy + 4, 7, 2, '#cf8974');
  }
  for (const x of [w * .04, w * .94]) {
    for (let i = 0; i < 5; i++) rect(ctx, x - i * 5, y - 70 + 13 * i, 12 + i * 10, 15, ['#817778','#777474','#686c68','#6b796d','#5d665e'][i]);
    rect(ctx, x + 4, y + 2, 6, 22, dark);
  }
}

function air({ ctx, time }, { bounds: { width }, horizon }) {
  for (const [i, ratio] of [.05, .37, .84].entries()) {
    const x = Math.floor(((ratio * width + time * (6 + i)) % (width + 130) - 40) / 4) * 4;
    const y = Math.round(horizon * (.40 + .13 * i));
    rect(ctx, x, y, 60, 7, '#e3b19688');
    rect(ctx, x + 12, y - 7, 28, 7, '#e3b19688');
    rect(ctx, x + 45, y + 7, 28, 4, '#e3b19666');
  }
}

function instrument({ ctx, time }, { at: { x, y }, size, secondary, variant, leads, result, state }) {
  ctx.translate(x, y);
  ctx.scale(size, size);
  rect(ctx, -90, -4, 186, 12, '#402e4380');
  const machine = variant !== 'kiln';
  const bricks = [[84, -16, 5], [78, -30, 5], [75, -46, 5], [69, -62, 5], [60, -78, 5], [48, -94, 5], [33, -110, 5], [20, -122, 5]];
  rect(ctx, 29, -145, 31, 83, dark);
  rect(ctx, 33, -141, 23, 76, tile);
  rect(ctx, 24, -147, 43, 9, dark);
  for (const [half, y0, edge] of machine ? bricks.slice(0, 7).map(([, y0]) => [81, y0, 5]) : bricks) {
    rect(ctx, -half, y0, half * 2, 16, dark);
    rect(ctx, -half + edge, y0 + 1, half * 2 - 2 * edge, 12, y0 % 3 ? tile : '#ae6d67');
    for (let i = -half + 14 + (y0 % 4) * 4; i < half - 8; i += 21) rect(ctx, i, y0 + 2, 2, 10, '#674055');
  }
  rect(ctx, -39, -68, 78, 65, plum);
  rect(ctx, -32, -66, 64, 65, dark);
  rect(ctx, -27, -54, 54, 48, '#9b494f');
  rect(ctx, -23, -41, 46, 34, '#d87554');
  const active = state === 'playing' ? leads[secondary ? 2 : 1] : result;
  for (let i = 0; i < 5; i++) {
    const height = 9 + (Math.floor(time * 7 + i * 2) % 4) * 4;
    rect(ctx, -20 + i * 9, -8 - height, 7, height, i % 2 ? ember : brass);
  }
  rect(ctx, -72, -89, 38, 22, dark);
  rect(ctx, -68, -85, 30, 14, glazes[active] ?? plum);
  rect(ctx, -66, -84, 16, 3, cream);
  rect(ctx, -51, -57, 10, 14, brass);
  rect(ctx, 48, -28, 17, 11, '#d1976c');
}

function keeper({ ctx, time }, { at: { x, y }, size, facing, pose, player }) {
  ctx.translate(x, y);
  ctx.scale(facing * size, size);
  rect(ctx, -16, -1, 32, 5, '#3d2b3d80');
  const bob = Math.floor(time * 3) % 2;
  pixelCel(ctx, cel, { H: player ? '#dfad6b' : '#7e687e', C: dark, S: '#f3bf8c', K: dark,
    A: player ? '#79516a' : fern, O: player ? '#d18260' : '#aeb180', P: '#655061', D: dark },
  -22, -56 - bob, 4);
  if (pose.arm > .4) {
    rect(ctx, 13, -28 - pose.arm * 12, 12, 5, player ? glazes[0] : fern);
    rect(ctx, 23, -30 - pose.arm * 12, 5, 8, cream);
  }
}

function glyphBox(ctx, { at: { x, y }, size }) {
  const k = Math.min(size.width / 64, size.height / 48);
  ctx.translate(x - 32 * k, y - 24 * k);
  ctx.scale(k, k);
}

function sample({ ctx }, d) {
  glyphBox(ctx, d);
  const { index, variant, symbol } = d;
  const glaze = glazes[index] ?? brass;
  if (variant !== 'kiln') {
    rect(ctx, 8, 6, 48, 36, dark);
    rect(ctx, 12, 10, 40, 28, glaze);
    ctx.font = 'bold 23px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = dark; ctx.fillText(symbol, 32, 32);
    return;
  }
  rect(ctx, 16, 40, 32, 4, '#69445465');
  for (const [x, y, w] of [[3, 13, 58], [5, 18, 54], [8, 24, 48], [12, 30, 40], [20, 36, 24]]) {
    rect(ctx, x, y, w, 6, dark);
    rect(ctx, x + 4, y, w - 8, 5, glaze);
  }
  rect(ctx, 8, 13, 48, 6, dark);
  rect(ctx, 13, 13, 38, 3, '#ffe6b5');
  for (let i = 0; i <= index; i++) rect(ctx, 17 + i * 7, 22 + i % 2 * 5, 4, index === 0 ? 8 : 4, cream);
}

function flag({ ctx }, d) {
  glyphBox(ctx, d);
  ctx.translate(d.facing === -1 ? 64 : 0, 0);
  ctx.scale(d.facing ?? 1, 1);
  rect(ctx, 8, 7, 5, 35, dark);
  const color = { warmer: '#bb614f', same: '#7c805e', cooler: '#6c779a' }[d.move];
  for (const [j, w] of [47, 44, 38, 44, 47].entries()) rect(ctx, 13, 8 + j * 5, w, 5, color);
  for (let i = 0; i < 5; i++) rect(ctx, 21 + i * 4, 19 + i * ({ warmer: -2, cooler: 2, same: 0 }[d.move]), 5, 4, ember);
  rect(ctx, 41, { warmer: 10, same: 15, cooler: 20 }[d.move], 4, 10, ember);
}

function stock({ ctx }, { box: { x = 0, y = 0, width, height }, palette }) {
  rect(ctx, x, y, width, height, palette.surface);
}

function trace(host, d) {
  stock(host, d);
  const { ctx } = host;
  const { width, height } = d.box;
  for (let y = 7; y < height; y += 9) rect(ctx, 0, y, width, 1, '#ad796868');
  const span = Math.max(4, ...d.samples.map((v) => Math.abs(v - d.samples[0])));
  let previous = height / 2;
  d.samples.forEach((v, i) => {
    const x = 5 + i * (width - 10) / (d.samples.length - 1);
    const next = height / 2 - (v - d.samples[0]) * (height / 2 - 6) / span;
    if (i) {
      rect(ctx, x - (width - 10) / 6, previous, (width - 10) / 6, 2, plum);
      rect(ctx, x, Math.min(previous, next), 2, Math.abs(next - previous) + 2, plum);
    }
    rect(ctx, x - 2, next - 2, 4, 4, glazes[3]);
    previous = next;
  });
}

function record(host, d) {
  stock(host, d);
  const { ctx } = host, { width, height } = d.box, columns = Math.ceil(d.days / 2);
  const w = width / columns, h = height / 2;
  for (let i = 0; i < d.days; i++) {
    const x = (i % columns + .5) * w, y = (Math.floor(i / columns) + .5) * h;
    rect(ctx, x - w / 2, y + h * .34, w, 3, plum);
    const entry = d.history[i];
    if (!entry) continue;
    ctx.save();
    sample(host, { at: { x, y }, size: { width: w - 1, height: h * .8 }, ...d,
      index: entry.pick, symbol: d.symbols[entry.pick] });
    ctx.restore();
    rect(ctx, x + w * .22, y - h * .27, 6, 6, entry.hit ? fern : glazes[3]);
  }
}

export const painters = {
  'forecast-yard': yard, 'forecast-air': air, 'forecast-instrument': instrument, 'forecast-keeper': keeper, 'forecast-sample': sample, 'forecast-flag': flag,
  'forecast-bench': ({ ctx }, { box: { x, y, width: w, height: h } }) => {
    shape(ctx, [[x, y + 4], [x + 13, y - 15], [x + w - 18, y - 15], [x + w, y + 4]], brass, dark, 3);
    rect(ctx, x, y + 4, w, h, dark); rect(ctx, x + 5, y + 6, w - 10, h, plum);
    for (let i = 8; i < w; i += 48) rect(ctx, x + i, y + 9, 31, 2, tile);
  },
  'forecast-mast': ({ ctx }, { x, top, bottom, size }) => {
    rect(ctx, x - 13 * size, bottom, 26 * size, 4 * size, dark);
    rect(ctx, x - 3 * size, top, 6 * size, bottom - top, dark);
    rect(ctx, x, top, 2 * size, bottom - top, brass);
    rect(ctx, x - 5 * size, top - 8 * size, 10 * size, 6 * size, cream);
  },
  'forecast-cord': ({ ctx }, { points: [[x, y], [ax, ay]] }) => {
    rect(ctx, Math.min(x, ax), y, Math.abs(ax - x), 2, plum);
    rect(ctx, ax, Math.min(y, ay), 2, Math.abs(ay - y), plum);
    rect(ctx, ax - 3, ay - 3, 6, 6, cream);
  },
  'forecast-stock': stock, 'forecast-decision': stock, panel: stock, mast: stock, label: stock, plate: stock, 'forecast-trust': stock,
  'forecast-trace': trace, 'forecast-record': record,
  'forecast-stamp': ({ ctx }, { at: { x, y }, state, size: r }) => {
    rect(ctx, x-r, y-r, r*2, r*2, dark);
    rect(ctx, x-r+2, y-r+2, r*2-4, r*2-4, state === 'success' ? fern : glazes[3]);
    rect(ctx, x-2, y-2, 4, 4, cream);
    rect(ctx, x-4, y+(state === 'success' ? 0 : -4), 2, 2, cream);
    rect(ctx, x+2, y-4, 2, 2, cream);
  },
  presentation: (host, { at: { x, y }, anchors, easedPhase, particleCount, reducedMotion, state, kind, ...sampleData }) => {
    const { ctx } = host;
    const tone = state === 'lost' || state === 'danger' ? '#d85d61' : ember;
    if (kind === 'transfer' && !reducedMotion) {
      const { x: sx, y: sy } = anchors.from;
      ctx.save();
      sample(host, { ...sampleData, at: { x: sx + (x - sx) * easedPhase, y: sy + (y - sy) * easedPhase },
        size: { width: 40, height: 29 } });
      ctx.restore();
    }
    for (let i = 0, count = particleCount || 4; i < count; i++) {
      const a = i / count * Math.PI * 2, r = reducedMotion ? 16 : 9 + easedPhase * 31;
      rect(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * .7, 5, 5, tone);
    }
  },
};
