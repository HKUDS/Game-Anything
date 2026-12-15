import { line, pixelCel, pointsOnCurve, rect, rng, shape } from '../../_shared/draw.mjs';

const c = { ink: '#38273d', night: '#493954', dusk: '#58425f', shade: '#785466',
  wood: '#99615f', edge: '#c78969', amber: '#ffc37d', paper: '#fff0c0', green: '#638468', red: '#b64454' };

const p = (g, x, y, w, h, color) => rect(g, Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h, color);
const frame = (g, x, y, w, h, color, edge = c.ink) => {
  p(g, x, y + 4, w, h - 8, edge);
  p(g, x + 4, y, w - 8, h, edge);
  p(g, x + 4, y + 4, w - 8, h - 8, color);
};

function site({ ctx: g }, { bounds: { width: w }, at: { x, y }, size: s, horizon, variant }) {
  p(g, 0, 0, w, horizon, c.night);
  for (let i = 0; i < 4; i++) p(g, 0, horizon * (.25 + .17 * i), w, horizon * .18, [c.dusk, c.shade, '#966873', '#a77374'][i]);
  const random = rng(58);
  for (let i = 0; i < 28; i++) {
    const xx = random() * w, top = horizon * (.58 + random() * .35), wide = w / 26;
    p(g, xx, top, wide, horizon - top, c.dusk);
    p(g, xx + wide * .25, top - wide * .19, wide * .56, wide * .24, c.dusk);
    if (i % 2) p(g, xx + wide * .6, top + 8, 4, 6, c.edge);
  }
  for (let i = 0; i < 24; i++) p(g, random() * w, random() * horizon * .63 + 8, 2 + i % 2 * 2, 2, '#f4c38781');
  p(g, x - s * .44, y - s * .63, s * .88, s * .63, c.ink);
  if (variant === 'belfry') {
    for (let i = 0; i < 7; i++) p(g, x - s * (.46 - i * .062), y - s * (.65 + i * .045),
      s * (.92 - i * .124), s * .07, c.ink);
    p(g, x - s * .24, y - s * .49, s * .48, s * .39, c.edge);
    p(g, x - s * .19, y - s * .44, s * .38, s * .29, c.amber);
  } else {
    p(g, x - s * .36, y - s * .56, s * .72, s * .47, variant === 'glasshouse' ? '#84987b' : '#88839d');
    for (let i = -2; i <= 2; i++) {
      p(g, x + i * s * .14, y - s * .56, 4, s * .47, c.ink);
      p(g, x + i * s * .14, y - s * .24, s * .08, 5, c.paper);
    }
  }
  p(g, 0, horizon - 10, w, 10, c.ink);
  p(g, 0, horizon - 10, w, 2, c.edge);
}

function bench({ ctx: g }, { footprint: { x, y, width: w, height: h }, polygon }) {
  p(g, 0, y, w + x * 2, h, c.night);
  shape(g, polygon, c.wood, c.ink, 4);
  for (let row = 0; row < 8; row++) {
    const yy = y + h * row / 8, spread = x * (1 - row / 8) * 1.45;
    p(g, spread, yy, w + x * 2 - spread * 2, 3, c.shade);
    p(g, spread + 4, yy + 5, w + x * 2 - spread * 2 - 8, 2, '#e6a27a50');
  }
  p(g, 0, y + h - 9, w + 2 * x, 9, c.ink);
}

function signal({ ctx: g, time }, { at: { x, y }, size: s, variant }) {
  const shift = Math.round(Math.sin(time * 2.4) * 2) * 2;
  if (variant === 'belfry') {
    p(g, x + shift - s * .08, y - s * .38, s * .16, s * .16, c.ink);
    p(g, x + shift - s * .116, y - s * .27, s * .232, s * .054, c.ink);
    p(g, x + shift - 3, y - s * .22, 6, 6, c.ink);
  } else {
    for (let i = 0; i < 5; i++) p(g, x + (i - 2) * s * .11, y - s * (.31 - ((time * .6 + i * .21) % 1) * .11),
      4, 4, c.paper);
  }
}

const keeperCel = [
  '.....iiiii.....', '....iaaaaai....', '...iaaaaaaai...', '..iiiiiiiiiii..',
  '....iffffi.....', '....iffifi.....', '.....iffi......', '...iiggggii....',
  '..iggggggggi...', '..iggggggggi...', '..igaggaggii...', '...igggggi.....',
  '...iiiigii.....', '...ii..ii......', '..iii..iii.....', '..iii..iii.....',
];
function keeper({ ctx: g }, { at: { x, y }, size: s, anchors: { hand }, state }) {
  const colors = { i: c.ink, a: c.amber, f: '#df9c78', g: c.green };
  const pitch = Math.max(2, Math.floor(s / keeperCel.length / 2) * 2);
  p(g, x - s * .31, y - 2, s * .68, 5, c.ink);
  pixelCel(g, keeperCel, colors, Math.round(x - 7 * pitch), Math.round(y - 16 * pitch), pitch);
  const hx = x + hand.x * s, hy = y + hand.y * s;
  p(g, x + s * .14, hy, hx - x - s * .09, pitch * 2, c.ink);
  frame(g, hx - 1, hy - pitch * 1.2, pitch * 3, pitch * 2.5, state === 'fail' ? c.red : c.paper);
}

function exhibit({ ctx: g }, { box: { x, y, width: w, height: h }, state, content }) {
  frame(g, x + 4, y + 7, w, h, c.ink);
  frame(g, x, y, w, h, state === 'locked' ? '#e3d4b4' : c.paper, state === 'coached' ? c.amber : c.ink);
  p(g, x + 5, y + 5, w - 10, 3, state === 'coached' ? c.wood : c.edge);
  const cx = x + w / 2, top = y + (h < 70 ? 7 : 12), symbol = content.visual.symbol;
  if (symbol === 'event-strip') {
    p(g, cx - 24, top, 48, 12, c.shade);
    for (let i = -5; i <= 5; i++) p(g, cx + i * 4 - 1, top + 2, 2, i % 2 ? 4 : 8, c.paper);
  } else if (symbol === 'clock-check') {
    frame(g, cx - 8, top - 1, 16, 15, c.edge);
    p(g, cx - 1, top + 2, 2, 7, c.ink);
    p(g, cx, top + 7, 4, 2, c.ink);
  } else {
    p(g, cx - 10, top - 1, 20, 13, c.shade);
    p(g, cx - 6, top + 2, 12, 2, c.paper);
    p(g, cx - 6, top + 6, 8, 2, c.paper);
  }
}

function ticket({ ctx: g }, { box: { x, y, width: w, height: h }, state }) {
  frame(g, x + 3, y + 4, w, h, c.ink);
  frame(g, x, y, w, h, state === 'available' ? c.paper : '#debc9c');
  p(g, x + 5, y + 5, 3, h - 10, state === 'rejected' ? c.red : c.edge);
}

function docket(host, desc) {
  const { x, y, width: w, height: h } = desc.box;
  ticket(host, { ...desc, state: 'available' });
  const bad = ['lost', 'unsolved'].includes(desc.state);
  if (h > 180) {
    for (let i = 0; i < 9; i++) p(host.ctx, x + 10 + i * (w - 20) / 9, y + 11, (w - 20) / 9 - 4, 6, bad ? c.red : c.green);
  }
}

function feed({ ctx: g, time }, { box: { x, y, width: w, height: h } }) {
  p(g, x, y, w, h, '#6e4b5280');
  for (let i = 0; i < Math.ceil(w / 24); i++) {
    const xx = x + (i * 24 + Math.floor(time * 18) * 2) % w;
    p(g, xx, y + 4, Math.min(8, x + w - xx), 3, '#e4aa8070');
  }
}

function cord({ ctx: g }, { points, curve, phase }) {
  const path = curve ? pointsOnCurve(points[0], curve, points.at(-1), 24) : points;
  const head = path.slice(0, Math.max(1, Math.ceil(path.length * phase)));
  const snap = head.map(([x, y]) => [Math.round(x / 4) * 4, Math.round(y / 4) * 4]);
  line(g, snap, c.ink, 6);
  line(g, snap, c.amber, 2);
  for (const [x, y] of [snap[0], snap.at(-1)]) p(g, x - 4, y - 4, 8, 8, c.ink);
}

function trace({ ctx: g }, { box: { x, y, width: w, height: h }, value, state }) {
  frame(g, x - 4, y, w + 8, h, c.paper);
  for (let i = 0; i <= 18 * value; i++) {
    const yy = y + h / 2 - [0, 4, 0, -7, 9, 0][i % 6];
    p(g, x + i * (w - 10) / 18, yy - 5, (w - 10) / 18 + 1, 8, state === 'solved' ? c.green : c.red);
  }
}

function feedback({ ctx: g }, { at: { x, y }, phase, kind, tone, reducedMotion }) {
  const tint = tone === 'danger' ? c.red : c.amber;
  const spread = reducedMotion ? 25 : 10 + Math.floor(phase * 6) * 8;
  for (const side of [-1, 1]) {
    p(g, x + side * spread - 4, y - 6, 8, 8, tint);
    p(g, x + side * (spread + 10), y + (kind === 'transfer' ? -8 : 6), 4, 4, tint);
  }
}

export const painters = { 'inquiry-site': site, 'evidence-bench': bench, 'incident-signal': signal, keeper,
  'paper-feed': feed, 'exhibit-strip': exhibit, 'exhibit-log-a': exhibit, 'exhibit-log-b': exhibit, 'exhibit-clock': exhibit,
  'trigger-a': ticket, 'trigger-b': ticket, 'trigger-c': ticket, 'case-docket': docket,
  'case-trace': trace, 'evidence-cord': cord, 'presentation-event': feedback };
