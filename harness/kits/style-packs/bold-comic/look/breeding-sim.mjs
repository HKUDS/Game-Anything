import { halftone, line, oval, shape } from '../../_shared/draw.mjs';

const ink = '#39203d', sun = '#ffecac', cape = '#793b69', teal = '#408379', red = '#b0415a';
const panel = (g, points, fill, width = 3) => shape(g, points, fill, ink, width);
function burst(x, y, rx, ry) {
  return Array.from({ length: 20 }, (_, i) => {
    const a = i * Math.PI / 10, d = i % 2 ? .61 : 1;
    return [x + rx * d * Math.cos(a), y + ry * d * Math.sin(a)];
  });
}
function house({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
  const cx = w * .53, width = Math.min(w * .78, 744), top = horizon * .34;
  g.fillStyle = '#b782a3'; g.fillRect(0, 0, w, h);
  const frame = [[cx - width * .4, top], [cx + width * .5, top - 23], [cx + width * .37, horizon], [cx - width * .5, horizon]];
  panel(g, frame, '#ffdda1', 5);
  g.save(); g.clip();
  const x = cx + width * .21, y = top + 41;
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7;
    shape(g, [[x, y], [x + w * Math.cos(a), y + w * Math.sin(a)],
      [x + w * Math.cos(a + .21), y + w * Math.sin(a + .21)]], '#e7a478');
  }
  const roofs = Array.from({ length: 17 }, (_, i) => [cx - width / 2 + i * width / 16,
    horizon - 25 - (i * 43 % 58)]);
  panel(g, [...roofs, [cx + width / 2, horizon], [cx - width / 2, horizon]], '#b36c99', 2);
  g.restore();
  for (const k of [-.45, .24]) line(g, [[cx + width * k + 32, top], [cx + width * k - 26, horizon]], ink, 5);
  panel(g, [[0, horizon + 13], [w, horizon - 14], [w, h], [0, h]], '#bd7b84', 5);
  halftone(g, { width: w, height: h }, '#722e5c48', { step: 9, radius: 1.7,
    mask: (x, y) => y > horizon + 20 || (y > top && y < horizon && Math.abs(x - cx) > width * .44) });
}
function air({ ctx: g, time }, { bounds: { width: w }, horizon }) {
  for (let i = 0; i < 10; i++) {
    const x = i * w / 9 + Math.sin(time * 2 + i) * 8;
    const y = horizon * .52 + i * 41 % (horizon * .38);
    if (i % 3) line(g, [[x - 8, y + 3], [x + 6, y - 2]], '#fff1cfa8', 2.5);
    else shape(g, burst(x, y, 7, 9), sun);
  }
}
function rail({ ctx: g }, { box: { y, width: w }, points }) {
  panel(g, [...points.map(([x, v]) => [x, v - (x % 9)]), [w, y + 15], [0, y + 25]], '#eea477', 3.4);
  line(g, [[0, y + 11], [w, y + 2]], ink, 5);
  for (let x = 0; x < w; x += 19) line(g, [[x, y + 13], [x + 9, y + 7]], '#a44f5b', 1.4);
}
function cradle({ ctx: g }, { at: { x, y }, size, state }) {
  const r = Math.max(13, size * 31), f = state === 'empty' ? '#9a5c72' : sun;
  if (state === 'selected') panel(g, burst(x, y - 27 * size, r * 1.3, 52 * size), '#ffde81', 1.6);
  panel(g, [[x - r, y - 4], [x + r, y - 8], [x + r * .8, y + 5], [x - r * .65, y + 9]], f, 2.4);
}
function specimen({ ctx: g, time }, { at, size, form, content, colours, alpha = 1, variant = 0 }) {
  const { colour, edge, short } = form, top = short ? -65 : -90, fill = colours[colour];
  g.translate(at.x, at.y); g.scale(size, size); g.globalAlpha = alpha;
  const sway = Math.sin(time * 3.9 + variant) * 3;
  const symbol = content.visual.symbol;
  const sides = symbol === 'kite' ? [[sway, top], [35, -47], [4, -10], [-34, -47]]
    : symbol === 'clockwork' ? [[-25, -58], [-13, -58], [-9, top], [8, top], [9, -58], [25, -58], [27, -5], [-23, -4]]
      : [[-26, -54], [-16, -59], [-6, -75], [sway + 6, top], [14, -59], [32, -45], [31, -17], [17, -2], [-18, -1], [-31, -19]];
  panel(g, sides, fill, 3.6);
  g.save(); g.clip();
  shape(g, [[-35, -58], [-19, -61], [24, -9], [11, 2]], '#fff3bfba');
  halftone(g, { x: 10, y: -49, width: 23, height: 50 }, '#73355480', { step: 5, radius: 1.1 });
  g.restore();
  if (edge) for (const d of [-1, 1]) {
    panel(g, [[d * 22, -18], [d * 34, -11], [d * 22, -3], [d * 17, -11]], sun, 1.9);
  }
  for (const x of [-12, 4]) panel(g, [[x, -39], [x + 8, -40], [x + 6, -30], [x + 1, -29]], ink, 1);
  line(g, [[-6, -20], [0, -16], [6, -21]], ink, 2.6);
}
function patron({ ctx: g }, { at, size, state, phase, variant }) {
  const color = [teal, cape, red, '#525d88'][variant] ?? cape;
  g.translate(at.x, at.y); g.scale(size, size);
  panel(g, [[-46, -11], [27, -17], [43, -2], [8, 4], [-37, 3]], '#984965', 2);
  panel(g, [[-22, -79], [23, -77], [32, -49], [22, -8], [-23, -6], [-36, -49]], color, 4);
  for (const d of [-1, 1]) {
    const extend = 35 + 14 * phase, lift = 43 + 28 * phase;
    panel(g, [[d * 18, -59], [d * extend, -lift], [d * (extend - 7), -lift + 14], [d * 26, -32]], color);
    oval(g, d * extend, -lift + 3, 7, 9, '#f2b18f', ink, 2.8);
  }
  panel(g, [[-25, -107], [-17, -120], [24, -115], [27, -94], [13, -77], [-13, -76], [-27, -88]], '#f5bd9a', 3.9);
  panel(g, [[-30, -106], [-20, -128], [9, -134], [29, -122], [36, -109], [1, -112]], color, 3.8);
  for (const x of [-12, 7]) line(g, [[x, -100], [x + 7, state === 'fail' ? -96 : -101]], ink, 3.5);
  line(g, [[-6, -88], [1, state === 'fail' ? -91 : -83], [8, -89]], ink, 2.7);
  panel(g, [[-9, -66], [10, -68], [11, -30], [-6, -28]], sun, 2);
}
function order({ ctx: g }, { box: b, anchors: { tip }, state }) {
  const x = b.x, y = b.y, right = b.right, bottom = b.bottom;
  const pts = [[x + 7, y + 4], [right - 7, y], [right, y + b.height * .54], [tip.x, tip.y],
    [right - 6, bottom - 7], [x + 7, bottom], [x, y + b.height * .58]];
  shape(g, pts.map(([x, y]) => [x + 4, y + 5]), ink);
  panel(g, pts, state === 'warning' ? '#ffc7bb' : sun, 3.3);
}
function pair({ ctx: g }, { points: [a, b], phase }) {
  const d = b.x < a.x ? -1 : 1;
  const mid = (a.x + b.x) / 2, y = Math.min(a.y, b.y) - 54;
  const pts = [[a.x, a.y], [mid - 16 * d, y + 5], [mid - 4 * d, y + 24], [mid + 14 * d, y], [b.x, b.y]];
  g.globalAlpha = 1 - phase * .5;
  line(g, pts, ink, 8);
  line(g, pts, sun, 4);
}
function hatch({ ctx: g }, { at: { x, y }, phase, state }) {
  const r = 12 + phase * 21;
  g.globalAlpha = 1 - phase * .47;
  panel(g, burst(x, y, r, r * .7), state === 'matching' ? sun : '#fdd7dc', 2.6);
}
export const painters = { 'breeding-house': house, 'breeding-air': air, 'breeding-rail': rail,
  'breeding-cradle': cradle, 'breeding-specimen': specimen, 'breeding-patron': patron,
  'breeding-order': order, 'breeding-pair': pair, 'breeding-hatch': hatch };
