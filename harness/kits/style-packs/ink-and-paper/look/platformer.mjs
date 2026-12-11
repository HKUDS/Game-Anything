import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const C = { ink: '#323932', soft: '#6f7160', rubber: '#a33d31', paper: '#f3e5c5',
  pale: '#faf0d7', green: '#516650', leaf: '#809378', brass: '#bd844e' };

function courtyard({ ctx: g }, { bounds, horizon, seed, variant }) {
  const { width: w, height: h } = bounds;
  const wash = g.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, C.paper);
  wash.addColorStop(.47, '#efdbb2');
  wash.addColorStop(1, '#ac9c77');
  rect(g, 0, 0, w, h, wash);
  oval(g, w * .7, horizon * .68, h * .065, h * .065, '#c56f4268');
  const rnd = rng(seed);
  for (let k = 0; k < 3; k++) {
    const ridge = Array.from({ length: 19 }, (_, i) =>
      [w * i / 18, horizon + h * (k * .076 + .035 * Math.sin(i * .57 + k) + rnd() * .033)]);
    shape(g, [...ridge, [w, h], [0, h]], ['#9ea58e62', '#8e997890', '#777e5b8a'][k]);
    line(g, ridge, '#4e5d5070', k + 1);
  }
  for (let i = 0; i < 5; i++) {
    const x = w * (i - .46) / 4, y = horizon + h * .37;
    if (variant === 'greenhouse') {
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + w * .02, horizon * .53, x + w * .13, horizon * .78, x + w * .32, horizon * .49);
      g.strokeStyle = '#76685464';
      g.lineWidth = 2;
      g.stroke();
    } else line(g, [[x, y], [x + w * .03, horizon + h * .04], [x + w * .15, horizon]], '#76685464', 2);
  }
  paperGrain(g, bounds, seed + 12, Math.round(w * h / 108));
}
function nearField({ ctx: g, time }, { bounds: { width: w, height: h }, variant }) {
  for (const [i, x] of [0, w * .10, w * .89, w].entries()) {
    const y = h * .975, sway = Math.sin(time * 2 + i) * 6;
    const tall = h * (.105 + i % 2 * .036);
    line(g, [[x, y], [x + 19, y - tall * .57], [x + sway, y - tall]], '#424d3d9c', 2);
    for (let j = 1; j <= 4; j++) {
      const side = j % 2 ? -1 : 1;
      const u = x + 15 + side * 10 + sway * j / 4, v = y - tall * j / 5;
      if (variant === 'greenhouse') oval(g, u, v - 11, 6, 19, '#768268a8', C.green, 1, side * .58);
      else line(g, [[x, v + 12], [u, v], [u + side * 8, v - 11]], '#545b4973', 2);
    }
  }
}
function deck({ ctx: g }, { footprint: { x, y, width: w, height: h }, state, grip, scale: s }) {
  const end = x + w;
  shape(g, [[x, y], [end, y], [end - s, y + h], [x + s, y + h * 1.16]], '#87957a', C.ink, 1.4 * s);
  line(g, [[x, y + s], [x + w * .65, y + s * .75], [end, y + s]], C.pale, s);
  for (let i = 1; i < 5; i++) {
    const u = x + w * i / 5;
    shape(g, [[u, y + h], [u + 5 * s, y + h], [u - 7 * s, y + 30 * s], [u - 10 * s, y + 30 * s]], '#5d665c89', C.soft, s);
  }
  for (let u = x + 5 * s; u < end - 5 * s; u += s * (grip > 1.15 ? 4 : 9)) {
    line(g, [[u - 3 * s, y + h - s], [u + s, y + 2 * s]], '#39453c90', .6 * s);
  }
  const tip = state === 'launch' ? end - 5 * s : x;
  line(g, [[tip, y], [tip + 5 * s, y]], C.rubber, 2 * s);
}
function gap({ ctx: g }, { polygon, scale: s }) {
  shape(g, polygon, '#544c3a63');
  const [[a, start], [b, top], [, bottom]] = polygon;
  for (let x = a + s * 6; x < b - s * 2; x += s * 3) {
    line(g, [[x, Math.max(start, top) + 6 * s], [x - 3 * s, bottom]], '#44483864', s * .44);
  }
}
function dock({ ctx: g, time }, { at: { x, y }, size: s, state, content }) {
  g.translate(x, y);
  g.scale(s, s);
  shape(g, [[-8, 0], [-6, -21], [-4, -25], [4, -25], [7, -20], [8, 0]], '#92a48c', C.ink, 1.1);
  oval(g, 0, -17, 5.3, 6, C.pale, C.ink, 1);
  const color = state === 'secured' ? C.green : C.rubber;
  const shift = Math.sin(time * 3) * .7;
  if (content?.visual.symbol === 'mineral') shape(g, [[0, -21], [3, -17], [0, -13], [-3, -17]], color);
  else if (content?.visual.symbol === 'sheet') shape(g, [[-3, -20], [2, -21], [4, -18], [3, -13], [-3, -13]], color);
  else oval(g, .5, -17 + shift, 2, 4, color, null, 1, .48);
  line(g, [[-4, -9], [3, -9], [5, -7]], C.ink, 1);
  line(g, [[0, -26], [0, -30]], C.ink, .9);
  oval(g, 0, -30, 1.7, 1.7, color);
}
function courier({ ctx: g }, { at: { x, y }, size: s, pose, state }) {
  if (!pose.airborne) oval(g, x, y, 7 * s, 1.4 * s, '#30203358');
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(state === 'fail' ? -.13 : pose.airborne ? (pose.rising ? -.09 : .1) : 0);
  const stride = pose.airborne ? 3 : pose.stride * 3;
  for (const side of [-1, 1]) {
    const z = side * stride;
    line(g, [[side * 2, -9], [z + side, -4], [z + side * 3, pose.airborne ? -2 : -.7]], C.ink, 2.7);
    line(g, [[z + side * 3 - .7, -.7], [z + side * 3 + 2, -.7]], C.pale, 1.1);
  }
  shape(g, [[-4, -18], [4, -17], [6, -12], [3, -7], [-4, -8], [-6, -13]], C.rubber, C.ink, 1);
  shape(g, [[-5, -17], [-9, -15], [-8, -8], [-5, -9]], C.brass, C.ink, .9);
  oval(g, 1, -20, 5.4, 4.8, C.pale, C.ink, 1);
  shape(g, [[-6, -21], [-4, -25], [3, -26], [6, -22], [9, -21], [-6, -20]], C.green, C.ink, 1);
  oval(g, 3.9, -19, .58, .84, C.ink);
  line(g, [[1, -15], [4, -12], [state === 'celebrate' ? 8 : 7, state === 'celebrate' ? -19 : -13]], C.pale, 1.6);
  line(g, [[-3, -15], [-1, -13], [0, -9]], '#502d286b', .9);
}
function checkpoint({ ctx: g }, { at: { x, y }, size: s }) {
  line(g, [[x, y], [x, y - 24 * s]], C.ink, s);
  shape(g, [[x, y - 24 * s], [x + 12 * s, y - 20 * s], [x, y - 16 * s]], C.rubber, C.ink, .5 * s);
}
function striped({ ctx: g }, { points: [[x, y], [end]], width }) {
  line(g, [[x, y], [end, y]], C.rubber, width);
  for (let u = x + width; u < end - width; u += width * 1.4) {
    line(g, [[u - width * .46, y + width / 2], [u, y - width / 2]], C.pale, width * .24);
  }
}
function tether({ ctx: g }, { points, width }) {
  g.setLineDash([2 * width, 4 * width]);
  line(g, points, '#3239329b', width);
}
export const painters = { courtyard, 'near-field': nearField, courier, 'pickup-dock': dock, checkpoint,
  gap, 'runway-deck': deck, 'fall-line': striped, 'control-tether': tether };
