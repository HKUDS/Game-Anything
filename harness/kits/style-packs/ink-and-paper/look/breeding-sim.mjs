import { line, oval, shape as poly } from '../../_shared/draw.mjs';

const ink = '#463d32', paper = '#f3e6c4', moss = '#73785e', brick = '#9c5946', umber = '#ae8d64';
const stroke = (g, points, color = ink, width = 1.3) => line(g, points, color, width);
const shape = (g, points, color, width = 1.6) => poly(g, points, color, ink, width);
function house({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
  g.fillStyle = '#dfcba5'; g.fillRect(0, 0, w, h);
  const cx = w / 2, r = Math.min(240, w * .38), y = horizon * .51;
  g.beginPath(); g.ellipse(cx, y, r, y * .64, 0, Math.PI, 0); g.lineTo(cx + r, horizon - 12);
  g.lineTo(cx - r, horizon - 12); g.closePath();
  g.fillStyle = '#e9dfbd'; g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
  g.save(); g.clip();
  oval(g, cx + r * .42, y * .73, 14, 14, '#c88360');
  for (let i = 0; i < 4; i++) {
    const ridge = Array.from({ length: 17 }, (_, j) => [cx - r + j * r / 8,
      y + y * i * .14 + Math.sin(j * .49 + i) * y * .11 + Math.cos(j * .97 + i) * y * .065]);
    poly(g, [...ridge, [cx + r, horizon], [cx - r, horizon]], ['#c3b997', '#aea88b', '#9f9f7f', '#858d72'][i]);
    stroke(g, ridge, '#686b57', .7);
  }
  g.restore();
  for (const d of [-1, 1]) {
    stroke(g, [[cx + d * r, y], [cx + d * r, horizon - 12]], ink, 3);
    stroke(g, [[cx + d * (r + 5), y + 4], [cx + d * (r + 5), horizon - 12]], umber);
  }
  poly(g, [[0, horizon - 8], [w, horizon - 8], [w, h], [0, h]], '#c5aa7d');
  stroke(g, [[0, horizon - 8], [w, horizon - 8]], ink, 2);
  for (let y = 13; y < h; y += 12) {
    for (let x = (y * 7) % 19; x < w; x += 19) {
      stroke(g, [[x, y], [x + 5 + (x % 5), y - 1]], y < horizon ? '#765b3c24' : '#765b3c42', .65);
    }
  }
  for (let x = -w; x <= 2 * w; x += Math.max(55, w / 14)) {
    stroke(g, [[cx + (x - cx) * .27, horizon], [x, h]], '#86684d70');
  }
}
function air({ ctx: g, time }, { bounds: { width: w }, horizon }) {
  for (let i = 0; i < 12; i++) {
    const x = (i * 127 + time * 10) % w, y = horizon * .38 + (i * 17 % (horizon * .44)) + Math.sin(time + i) * 7;
    stroke(g, [[x - 5, y + 1], [x, y], [x + 8, y - 2]], '#73583868', .9);
  }
}
function rail({ ctx: g }, { box: { width: w, y }, points }) {
  shape(g, [...points.map(([x, v]) => [x, v + 2]), [w, y + 8], [0, y + 8]], '#bb895e');
  shape(g, [[0, y + 8], [w, y + 8], [w, y + 19], [0, y + 19]], '#97714d');
  for (let x = 0; x < w; x += 23) stroke(g, [[x, y + 13], [x + 10, y + 11]], '#6f533b', .8);
}
function cradle({ ctx: g }, { at: { x, y }, size, state }) {
  const r = Math.max(12, size * 32);
  oval(g, x + 2, y + 6, r + 4, 6, '#63442b38');
  oval(g, x, y, r, 7, state === 'empty' ? '#836247' : '#ba926a', ink, 1.3);
  if (state === 'selected') {
    oval(g, x, y - 31 * size, r + 4, 37 * size, null, paper, 3);
    oval(g, x, y - 31 * size, r + 6, 39 * size, null, brick, 1.3);
  }
}
function specimen({ ctx: g, time }, { at, size, form, content, colours, alpha = 1, variant = 0 }) {
  const { colour, edge, short } = form, tip = short ? -61 : -88, fill = colours[colour];
  g.translate(at.x, at.y); g.scale(size, size); g.globalAlpha = alpha;
  switch (content.visual.symbol) {
    case 'clockwork':
      shape(g, [[-25, -52], [-12, -65], [15, -63], [24, -49], [22, -6], [-21, -4]], fill, 2);
      oval(g, -2, -28, 12, 19, paper, ink);
      stroke(g, [[-2, -60], [-9, tip], [4, tip - 3]], ink, 2);
      if (edge) for (const x of [-31, 28]) oval(g, x, -31, 6, 13, umber, ink);
      break;
    case 'kite':
      shape(g, [[0, tip], [31, -43], [1, -15], [-30, -43]], fill, 2);
      stroke(g, [[-30, -43], [31, -43], [0, tip], [1, -15], [-4, -8], [6, 0]]);
      if (edge) for (const side of [-1, 1]) stroke(g, [[side * 29, -43], [side * 31, -27], [side * 23, -21]], brick, 3);
      break;
    default: {
      oval(g, 0, -30, 30, 30, fill, ink, 2.4);
      oval(g, -9, -29, 15, 27, null, '#fff4d1', 1.8);
      oval(g, 6, -30, 17, 28, null, '#895f43', 1);
      const sway = Math.sin(time * 3.3 + variant) * 3;
      shape(g, [[-12, -51], [-10, tip + 19], [sway, tip], [3 + sway, tip + 18], [14, -54]], paper);
      if (edge) for (let i = -16; i <= 16; i += 8) stroke(g, [[i, -7], [i + 2, 3]], brick, 2);
    }
  }
  for (const x of [-10, 8]) oval(g, x, -35, 2.6, 3.5, ink);
  stroke(g, [[-3, -24], [0, -22], [4, -25]], ink, 1.4);
}
function patron({ ctx: g }, { at, size, state, phase, variant }) {
  const cloth = [moss, '#726479', brick, '#657b79'][variant] ?? moss;
  g.translate(at.x, at.y); g.scale(size, size);
  oval(g, 0, -4, 42, 8, '#694c3540');
  shape(g, [[-14, -79], [-30, -55], [-31, -10], [-21, 0], [24, 0], [29, -17], [25, -59], [13, -80]], cloth, 2.2);
  for (const d of [-1, 1]) {
    const hand = [d * (27 + 13 * phase), -23 - 38 * phase];
    stroke(g, [[d * 15, -64], [d * 32, -45], hand], ink, 14);
    stroke(g, [[d * 15, -64], [d * 32, -45], hand], cloth, 11);
    oval(g, ...hand, 6, 7, '#e1ac88', ink);
  }
  for (let h = -40; h < -4; h += 7) stroke(g, [[-20, h + 3], [-7, h]], '#534634');
  oval(g, 0, -100, 23, 27, '#ebc09a', ink, 2);
  shape(g, [[-29, -112], [-20, -119], [-11, -132], [15, -130], [27, -116], [32, -111], [10, -107]], cloth);
  for (const x of [-10, 9]) oval(g, x, -100, 2.5, 3.2, ink);
  stroke(g, [[-6, -88], [0, state === 'fail' ? -92 : -85], [6, -88]], ink, 2);
}
function order({ ctx: g }, { box: b, anchors: { tip }, state }) {
  const x = b.x, y = b.y, r = b.right, t = b.bottom;
  shape(g, [[x + 3, y + 4], [r - 3, y + 2], [r + 1, t - 12], [r - 13, t - 2], [x + 1, t]], paper);
  stroke(g, [[x + 7, t - 5], [r - 16, t - 7], [r - 13, t - 15], [r - 5, t - 13]], state === 'warning' ? brick : umber, 2);
  stroke(g, [[r - 12, t - 2], [tip.x, tip.y]], umber);
}
function pair({ ctx: g }, { points: [a, b], phase }) {
  g.setLineDash([9, 5]);
  g.lineDashOffset = -30 * phase;
  stroke(g, Array.from({ length: 17 }, (_, i) => {
    const k = i / 16;
    return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - 52 * Math.sin(Math.PI * k)];
  }), brick, 2.4);
}
function hatch({ ctx: g }, { at: { x, y }, phase, state }) {
  const r = 9 + phase * 22, color = state === 'matching' ? brick : moss;
  oval(g, x, y, r, r * .67, null, color, 1);
  for (const d of [-1, 1]) stroke(g, [[x + r * d, y - 4], [x + 1.3 * r * d, y - 10]], color, 2);
}
export const painters = { 'breeding-house': house, 'breeding-air': air, 'breeding-rail': rail,
  'breeding-cradle': cradle, 'breeding-specimen': specimen, 'breeding-patron': patron,
  'breeding-order': order, 'breeding-pair': pair, 'breeding-hatch': hatch };
