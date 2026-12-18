import { halftone, line, oval, rect, rng, shape } from '../../_shared/draw.mjs';

const C = { sun: '#e3a94b', flash: '#ffe593', glint: '#fff1c3', ink: '#241f3a',
  purple: '#4e3559', orchid: '#92537a', rush: '#c23f43', green: '#568569' };

function courtyard({ ctx: g }, { bounds, horizon, seed, variant }) {
  const { width: w, height: h } = bounds;
  rect(g, 0, 0, w, h, C.sun);
  shape(g, [[w * .65, 0], [w, 0], [w, h * .64], [0, h * .7]], '#ffcb71');
  shape(g, [[0, horizon + h * .19], [w, horizon - h * .02], [w, h], [0, h]], C.orchid);
  halftone(g, { x: 0, y: horizon, width: w, height: h - horizon }, '#633b6c', { step: 9, radius: 1.55,
    mask: (x, y) => y > horizon + h * .22 - .18 * h * x / w });
  const rnd = rng(seed * 5);
  for (let i = -1; i < 6; i++) {
    const x = w * i / 5, span = w * .15, y = horizon + h * (.045 + rnd() * .15);
    const crown = variant === 'pressworks' ? 0 : span * .36;
    shape(g, [[x, y], [x + span * .4, y - crown], [x + span, y - 12],
      [x + span * 1.27, h], [x - span * .1, h]], '#553d638a', '#644057', 2.5);
    shape(g, [[x + span * .25, y + h * .05], [x + span * .73, y + h * .025],
      [x + span * .84, y + h * .095], [x + span * .15, y + h * .117]], '#edab7388');
  }
  shape(g, [[0, horizon + h * .39], [w, horizon + h * .24], [w, h], [0, h]], C.purple);
  line(g, [[0, h * .14], [w * .24, h * .09]], '#ffe59388', 5);
  line(g, [[w * .53, h * .22], [w, h * .12]], '#fff1c366', 4);
}
function nearField({ ctx: g, time }, { bounds: { width: w, height: h } }) {
  for (const [i, side] of [-1, 1].entries()) {
    const x = side < 0 ? 0 : w, y = h * (.895 + i * .04);
    const sweep = Math.sin(time * 2 + i) * 7;
    shape(g, [[x, y - h * .05], [x - side * w * .15, y + sweep], [x - side * w * .09, h],
      [x, h]], C.ink);
    for (let n = 0; n < 5; n++) line(g, [[x - side * n * 10, y + 11], [x - side * (n * 10 + 28), y + 6]],
      '#e5a67d76', 2 + n % 2);
  }
}
function deck({ ctx: g }, { footprint: { x, y, width: w, height: h }, state, grip, scale: s }) {
  const end = x + w;
  for (const t of [.19, .54, .84]) {
    const u = x + w * t;
    shape(g, [[u, y + h], [u + 6 * s, y + h], [u - 3 * s, y + 29 * s], [u - 9 * s, y + 30 * s]],
      C.purple, C.ink, 1.35 * s);
  }
  shape(g, [[x, y], [end, y], [end - s * 1.1, y + h], [x + 3 * s, y + h * .91]], C.ink);
  shape(g, [[x, y], [end, y], [end - .5 * s, y + 2 * s], [x + s, y + 3 * s]], C.flash);
  g.save();
  g.beginPath();
  g.rect(x + s, y + 3 * s, Math.max(0, w - 3 * s), h - 3 * s);
  g.clip();
  for (let u = x; u < end; u += s * (grip > 1.15 ? 4 : 8)) {
    shape(g, [[u, y + h], [u + 4 * s, y + 3 * s], [u + 7 * s, y + 3 * s], [u + 2 * s, y + h]], C.orchid);
  }
  g.restore();
  const tip = state === 'launch' ? end - 5 * s : x;
  shape(g, [[tip, y], [tip + 5 * s, y], [tip + 5 * s, y + 3 * s], [tip + 2 * s, y + 3 * s]], '#f27553');
}
function gap({ ctx: g }, { polygon, scale: s }) {
  const [[a, y], [b, top], right, left] = polygon;
  shape(g, [[a, y], [b, top], right, left], C.ink);
  shape(g, [[a + s, y + 3 * s], [b - s, top + 3 * s], [a + s * 4, left[1] - s * 3]], '#69425e');
}
function dock({ ctx: g, time }, { at: { x, y }, size: s, state, content }) {
  g.translate(x, y);
  g.scale(s, s);
  shape(g, [[-8, -1], [-5, -12], [-6, -22], [1, -27], [8, -23], [9, -2]], C.orchid, C.ink, 1.85);
  const fill = state === 'secured' ? C.green : '#f1a449';
  shape(g, [[-5, -20], [2, -24], [7, -20], [5, -11], [-3, -12]], C.flash, C.ink, 1.3);
  const symbol = content?.visual.symbol;
  const cargo = symbol === 'sheet' ? [[-3, -20], [1, -22], [4, -19], [2, -14], [-2, -14]]
    : [[0, -21], [symbol === 'mineral' ? 5 : 3, -18], [0, -13], [-3, -16]];
  shape(g, cargo, fill, C.ink, .8);
  line(g, [[-5, -5], [5, -6]], C.glint, 1.8);
  const lift = Math.sin(time * 3) * 1.1;
  shape(g, [[1, -32 + lift], [3, -29 + lift], [1, -26 + lift], [-1, -29 + lift]], C.glint, C.ink, .7);
}
function courier({ ctx: g }, { at: { x, y }, size: s, pose, state }) {
  if (!pose.airborne) shape(g, [[x - 12 * s, y + 1], [x + 9 * s, y + 1], [x + 4 * s, y + 2.4 * s]], '#221c3659');
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(state === 'fail' ? -.22 : pose.airborne ? -.12 : 0);
  const stride = pose.airborne ? 4 : pose.stride * 3;
  shape(g, [[-5, -11], [4, -10], [6 - stride, -3], [9 - stride, -2], [9 - stride, -1], [3 - stride, 0],
    [1, -5], [-5 + stride, 0], [-9 + stride, -1], [-6 + stride, -4]], C.ink);
  shape(g, [[-4, -17], [4, -18], [8, -12], [3, -7], [-5, -8], [-8, -16]], C.rush, C.ink, 1.6);
  shape(g, [[-7, -15], [-10, -14], [-13, -9 + stride], [-7, -11], [-3, -12]], C.glint, C.ink, 1);
  shape(g, [[-5, -23], [2, -27], [7, -23], [9, -21], [5, -20], [4, -15], [-2, -16], [-5, -19]],
    '#e59873', C.ink, 1.45);
  shape(g, [[-5, -23], [0, -27], [4, -26], [7, -23], [11, -22], [5, -21], [-5, -21]], C.flash, C.ink, 1);
  line(g, [[2, -20], [5, -20], [4, -18]], C.ink, 1.15);
  const arm = state === 'celebrate' ? -21 : -12 + stride * .45;
  line(g, [[3, -14], [6, -11], [10, arm]], C.ink, 3.4);
  line(g, [[6, -11], [10, arm]], C.glint, 1.4);
}
function checkpoint({ ctx: g }, { at: { x, y }, size: s }) {
  line(g, [[x, y], [x, y - 25 * s]], C.ink, s * 1.4);
  shape(g, [[x, y - 24 * s], [x + 15 * s, y - 25 * s], [x + 11 * s, y - 18 * s], [x, y - 16 * s]],
    C.rush, C.ink, s);
}
function striped({ ctx: g }, { points: [[x, y], [end]], width }) {
  line(g, [[x, y], [end, y]], C.ink, width * 1.65);
  line(g, [[x, y], [end, y]], '#f27b62', width);
  for (let u = x + width; u < end - width; u += width * 1.6) {
    line(g, [[u - .6 * width, y + width * .3], [u, y - width * .3]], C.flash, width * .28);
  }
}
function tether({ ctx: g }, { points: [[x, y], [, end]], width }) {
  if (end <= y) return;
  shape(g, [[x - width, end], [x, y], [x + width, end]], '#ffe593a1');
}

export const painters = { courtyard, 'near-field': nearField, courier, 'pickup-dock': dock, checkpoint,
  gap, 'runway-deck': deck, 'fall-line': striped, 'control-tether': tether };
