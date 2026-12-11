const plum = '#352438', bark = '#68434b', clay = '#a76151';
const timber = '#cc8b63', cream = '#ffe0a4', brass = '#e7ae5d', moss = '#7ca788';
const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function sprite(g, at, size) {
  g.translate(Math.round(at.x / 2) * 2, Math.round(at.y / 2) * 2);
  g.scale(size, size);
}
function cable(g, points, c, width, dash = []) {
  g.strokeStyle = c; g.lineWidth = width; g.lineJoin = 'bevel'; g.setLineDash(dash);
  g.beginPath();
  points.forEach(({ x, y }, i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.stroke();
}
function yard({ ctx: g }, { bounds: b, viewport: { width, height }, landmarks: { size: s } }) {
  const { x, y } = b, w = b.width, h = b.height;
  fill(g, '#4c2b44', 0, 0, width, height);
  fill(g, '#41263c', 0, y - 2 * s, width, height - y + 2 * s);
  fill(g, plum, x + s * .5, y + s, w, h);
  fill(g, bark, x, y, w, h + s * .6);
  fill(g, timber, x + 3, y + 3, w - 6, h - 6);
  for (let line = 0; line < Math.floor((h - 6) / (2 * s)); line++) {
    const row = y + 4 + 2 * s * line;
    fill(g, '#b97857', x + 4, row + s * 1.65, w - 8, 2);
    fill(g, '#dd9c71', x + 4, row + 2, w - 8, 2);
    for (let peg = x + 6 * s + (line % 3) * 3 * s; peg < x + w - s; peg += 10 * s) {
      fill(g, clay, peg, row + 2, 2, s * 1.6);
      fill(g, bark, peg - 4, row + s, 2, 2);
    }
  }
  for (let post = x + s; post < x + w - s; post += 2.8 * s) {
    fill(g, plum, post, y - s * .85, s * .7, s * 1.25);
    fill(g, brass, post + 2, y - s * .81, s * .43, 2);
    fill(g, clay, post, y + h - s * .25, s * .9, s * .65);
    fill(g, '#e9a778', post + 2, y + h - s * .3, s * .6, 2);
  }
}
function belt({ ctx: g }, { points, width, phase, state }) {
  cable(g, points.map(({ x, y }) => ({ x, y: y + width * .17 })), bark, width);
  cable(g, points, plum, width);
  cable(g, points, timber, width * .80);
  cable(g, points, '#57374a', width * .64);
  g.lineDashOffset = -Math.floor(phase * (state === 'running' ? 14 : 5)) * 2;
  cable(g, points, '#825665', width * .57, [2, width * .27]);
}
function pad({ ctx: g }, { at, size, state }) {
  sprite(g, at, size);
  fill(g, bark, -2.65, -1.7, 5.3, 3.5);
  fill(g, cream, -2.45, -1.7, 4.9, 2.8);
  fill(g, clay, -2.2, -1.42, 4.4, 2.25);
  fill(g, state === 'ready' ? brass : timber, -2, -1.22, 4, 1.82);
  for (const x of [-1.8, 1.6]) for (const y of [-1, .2]) fill(g, bark, x, y, .23, .23);
}
function machine({ ctx: g, time }, { at, size, state, content }) {
  sprite(g, at, size);
  const screen = content.visual.symbol === 'separator-screen';
  fill(g, plum, -2.45, -.57, 4.9, 1.08);
  fill(g, moss, -1.85, -3.2, 3.7, 3.3);
  fill(g, cream, -1.85, -3.4, 3.7, .34);
  fill(g, bark, -1.48, -2.86, 2.96, 2.55);
  if (screen) {
    for (let i = -1.28; i < 1.3; i += .51) fill(g, brass, i, -2.64, .27, 2.12);
    fill(g, cream, -1.36, -1.64, 2.72, .26);
  } else {
    fill(g, plum, -1.16, -2.61, 2.32, 2.06);
    const step = Math.floor(time * 8) % 2;
    fill(g, cream, -.19, -2.5, .38, 1.85);
    fill(g, brass, -1.03, -1.78, 2.06, .36);
    fill(g, moss, step ? -.75 : .3, -2.32, .45, .42);
    fill(g, moss, step ? .3 : -.75, -1.19, .45, .42);
  }
  if (state === 'upgraded') fill(g, cream, -1.42, -.20, 2.84, .26);
}
function intake({ ctx: g }, { at, size, variant }) {
  sprite(g, at, size);
  fill(g, plum, -1.96, -1.84, 3.87, 3.62);
  fill(g, clay, -1.78, -2.92, 2.88, 3.93);
  fill(g, brass, -1.78, -2.92, 2.88, .52);
  fill(g, variant ? moss : cream, -1.58, -2.17, 2.38, 1.28);
  fill(g, bark, .39, -.88, 1.26, 2.15);
}
function receiver({ ctx: g }, { at, size, state, variant }) {
  sprite(g, at, size);
  fill(g, bark, -3.9, 1.1, 7.8, 1.68);
  fill(g, plum, -3.57, -4.6, 7.14, 6.4);
  fill(g, moss, -3.26, -4.6, 6.52, 5.1);
  fill(g, '#4d765f', -3.26, -.77, 6.52, 1.26);
  fill(g, cream, -2.77, -5.35, 5.54, .78);
  fill(g, variant ? clay : brass, -2.9, -3.42, 5.8, .45);
  fill(g, plum, -1.24, -2.57, 2.48, 3.15);
  fill(g, state === 'lost' ? '#e7897e' : state === 'won' ? '#c8df99' : cream, -.45, -1.96, .90, .50);
}
function worker({ ctx: g }, { at, size, state, variant, facing }) {
  sprite(g, at, size);
  g.scale(facing, 1);
  fill(g, bark, -.72, -.15, 1.48, .3);
  fill(g, plum, -.50, -.70, .32, .67); fill(g, plum, .19, -.70, .32, .67);
  fill(g, variant ? moss : clay, -.65, -1.62, 1.3, .98);
  const dip = state === 'fail' ? .24 : 0;
  fill(g, cream, -.43, -2.29 + dip, .85, .76);
  fill(g, brass, -.64, -2.51 + dip, 1.24, .35);
  fill(g, plum, .15, -2.04 + dip, .15, .16);
  fill(g, cream, .54, state === 'celebrate' ? -2.09 : -1.35, .32, .47);
}
function cargo({ ctx: g }, { at, size, content, variant, opacity = 1 }) {
  sprite(g, at, size);
  g.globalAlpha = opacity;
  const shape = content.visual.symbol;
  fill(g, plum, -.9, -.54, 1.8, 1.08);
  fill(g, shape === 'flitter' ? cream : brass, -.76, -.44, 1.52, .86);
  if (shape === 'parcel') fill(g, variant ? clay : cream, -.20, -.44, .38, .86);
  else fill(g, moss, -.54, -.12, 1.08, .24);
}
function coverage({ ctx: g }, { points, width, state, variant }) {
  cable(g, points, state === 'guide' ? cream : variant ? brass : moss, width, [width * 1.2, width * .8]);
}
function focus({ ctx: g }, { at, size }) {
  sprite(g, at, size);
  for (const side of [-1, 1]) {
    fill(g, cream, side * 2.6 - .2, -1.77, .4, .75);
    fill(g, cream, side * 2.6 - .37, -1.77, .74, .25);
    fill(g, cream, side * 2.6 - .2, .98, .4, .75);
  }
}
function spill({ ctx: g }, { at, size }) {
  sprite(g, at, size);
  fill(g, plum, -.38, -.38, .76, .76);
  fill(g, '#ff9a95', -.30, -.1, .6, .2);
  fill(g, '#ff9a95', -.1, -.30, .2, .6);
}
function trace({ ctx: g }, { points, width, phase }) {
  g.globalAlpha = 1 - phase;
  cable(g, points, cream, width, [width * 1.5, width]);
}
export const painters = { yard, belt, pad, machine, intake, receiver, worker, portrait: worker, cargo, coverage, focus, spill, trace };
