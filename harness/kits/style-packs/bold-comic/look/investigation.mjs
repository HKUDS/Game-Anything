import { halftone, line, oval, pointsOnCurve, rect, shape } from '../../_shared/draw.mjs';
import { burst } from '../../_shared/look/geometry.mjs';

const c = { ink: '#292137', purple: '#51445c', plum: '#75516a', red: '#ae424e', orange: '#d66d56',
  gold: '#f5ba60', light: '#fff0b9', teal: '#398779', bright: '#93c3a3' };
const panel = (g, points, fill, width = 3.5) => shape(g, points, fill, c.ink, width);

function site({ ctx: g }, { bounds: { width: w }, at: { x, y }, size: s, horizon, variant }) {
  rect(g, 0, 0, w, horizon, c.orange);
  for (let i = 0; i < 10; i++) {
    const far = -w * .65 + w * .235 * i;
    shape(g, [[x, y - 10], [far, 0], [far + w * .13, 0]], i % 3 ? c.gold : '#f6ce79');
  }
  const skyline = Array.from({ length: 28 }, (_, i) => [i * w / 27, horizon * [.81, .79, .67, .69, .86, .88][i % 6]]);
  panel(g, [...skyline, [w, horizon], [0, horizon]], c.plum, 3);
  halftone(g, { x: 0, y: 0, width: w, height: horizon }, '#462c586d',
    { step: 9, radius: 1.5, mask: (xx, yy) => yy > horizon * .67 || xx < w * .28 });
  if (variant === 'belfry') {
    panel(g, [[x - s * .42, y], [x - s * .30, y - s * .53], [x - s * .43, y - s * .61],
      [x + s * .05, y - s * .98], [x + s * .41, y - s * .65], [x + s * .32, y - s * .55], [x + s * .41, y]], c.purple, 5);
    panel(g, [[x - s * .18, y - s * .13], [x - s * .16, y - s * .47], [x + s * .04, y - s * .55],
      [x + s * .18, y - s * .42], [x + s * .18, y - s * .13]], c.light, 4);
    line(g, [[x - s * .31, y - s * .66], [x + s * .048, y - s * .91]], c.bright, 4);
  } else {
    panel(g, [[x - s * .67, y], [x - s * .66, y - s * .39], [x - s * .22, y - s * .64],
      [x + s * .43, y - s * .66], [x + s * .68, y - s * .36], [x + s * .69, y]],
    variant === 'glasshouse' ? c.teal : c.purple, 5);
    for (let i = -2; i <= 2; i++) line(g, [[x + i * s * .24, y - 6], [x + i * s * .14, y - s * .51]], c.light, 4);
  }
  const rule = [[0, horizon - 2], [w * .44, horizon - 4], [w, horizon - 12]];
  line(g, rule, c.ink, 10);
  line(g, rule, c.light, 3);
}

function bench({ ctx: g }, { footprint: { x, y, width: w, height: h }, polygon }) {
  const width = w + x * 2;
  rect(g, 0, y, width, h, c.ink);
  panel(g, polygon, '#c28175', 5);
  const center = [width * .56, y];
  for (const offset of [-.32, -.08, .26, .59, .85]) {
    const left = width * offset;
    shape(g, [center, [left, y + h], [left + width * .125, y + h]], '#8e5c7284');
  }
  halftone(g, { x: 0, y, width, height: h }, '#51314b69',
    { step: 8, radius: 1.4, mask: (xx, yy) => yy > y + h * .49 || xx < x * 1.2 || xx > width - x });
  panel(g, [[0, y + h - 9], [width, y + h - 15], [width, y + h], [0, y + h]], c.plum);
}

function signal({ ctx: g, time }, { at: { x, y }, size: s, variant }) {
  const shift = Math.sin(time * 2.4) * s * .036;
  if (variant === 'belfry') {
    panel(g, [[x + shift - s * .065, y - s * .43], [x + shift + s * .066, y - s * .42],
      [x + shift + s * .12, y - s * .24], [x + shift - s * .13, y - s * .25]], c.orange, 3);
    oval(g, x + shift, y - s * .226, s * .025, s * .021, c.ink);
  } else {
    for (let i = -2; i <= 2; i++) line(g, [[x + s * i * .11, y - s * .37 + shift],
      [x + s * i * .145, y - s * .23 + shift]], c.bright, 3);
  }
}

function keeper({ ctx: g }, { at: { x, y }, size: s, anchors: { hand }, state }) {
  g.translate(x, y);
  g.scale(s, s);
  const figure = (points, fill) => panel(g, points, fill, .029);
  shape(g, [[-.32, 0], [-.22, -.06], [.30, -.05], [.39, -.014]], '#33223a85');
  figure([[-.18, -.44], [.12, -.42], [.19, -.06], [.24, -.025], [.08, -.012],
    [0, -.27], [-.07, -.02], [-.25, -.014]], c.purple);
  figure([[-.21, -.74], [.11, -.75], [.24, -.37], [-.13, -.34], [-.26, -.40]], c.teal);
  figure([[-.19, -.69], [-.06, -.62], [.07, -.39], [-.19, -.40]], c.bright);
  figure([[.06, -.69], [.17, -.67], [hand.x + .05, hand.y - .025],
    [hand.x + .02, hand.y + .075], [.13, -.58]], '#398779');
  figure([[hand.x - .03, hand.y - .05], [hand.x + .15, hand.y - .10],
    [hand.x + .19, hand.y + .056], [hand.x + .02, hand.y + .081]], state === 'fail' ? '#f59876' : c.light);
  figure([[-.15, -.90], [.15, -.90], [.17, -.80], [.08, -.73], [-.11, -.76]], '#e78f68');
  figure([[-.24, -.87], [-.18, -.97], [.03, -1], [.18, -.94], [.26, -.879], [.00, -.868]], c.gold);
  line(g, [[.055, -.834], [.108, -.847]], c.ink, .019);
}

function slip(g, { x, y, width: w, height: h }, fill, marked = false) {
  const points = [[x + 1, y + 3], [x + w - 8, y], [x + w, y + 8], [x + w - 1, y + h - 3],
    [x + 7, y + h], [x, y + h - 6]];
  shape(g, points.map(([xx, yy]) => [xx + 4, yy + 6]), c.ink);
  panel(g, points, fill, marked ? 4 : 3);
  shape(g, [[x + w - 15, y + 1], [x + w - 8, y + 1], [x + w - 1, y + 8], [x + w - 15, y + 9]],
    marked ? c.red : c.gold, c.ink, 1.7);
}
function exhibit({ ctx: g }, { box: b, state, content }) {
  slip(g, b, state === 'locked' ? '#e5c99f' : c.light, state === 'coached');
  const x = b.x + b.width / 2, y = b.y + (b.height < 70 ? 13 : 18);
  const symbol = content.visual.symbol;
  if (symbol === 'event-strip') {
    panel(g, [[x - 25, y + 5], [x - 19, y - 6], [x + 25, y - 8], [x + 20, y + 5]], c.orange, 2);
    line(g, [[x - 17, y], [x - 6, y], [x - 2, y - 4], [x + 3, y + 3], [x + 7, y - 2], [x + 17, y - 2]], c.ink, 1.4);
  } else if (symbol === 'clock-check') {
    oval(g, x, y, 8, 7, c.gold, c.ink, 2);
    line(g, [[x, y - 5], [x, y], [x + 5, y + 1]], c.ink, 1.6);
  } else {
    panel(g, [[x - 12, y - 6], [x + 11, y - 7], [x + 11, y + 5], [x - 12, y + 7]], c.teal, 2);
    line(g, [[x - 7, y], [x + 6, y - 1]], c.light, 2);
  }
}
function ticket({ ctx: g }, { box: b, state }) {
  slip(g, b, state === 'available' ? c.light : '#e1bba2', state === 'rejected');
}
function docket({ ctx: g }, { box: b, state }) {
  slip(g, b, c.light);
  if (b.height > 180) {
    const { x, y, width: w } = b;
    panel(g, [[x + 11, y + 12], [x + w - 15, y + 7], [x + w - 16, y + 22], [x + 10, y + 26]],
      state === 'won' ? c.teal : c.red, 2);
  }
}
function feed({ ctx: g, time }, { box: { x, y, width: w, height: h } }) {
  rect(g, x, y, w, h, '#51445c40');
  for (let i = 0; i < w / 22; i++) {
    const xx = x + (i * 22 + time * 34) % w;
    line(g, [[xx - 4, y + h - 4], [xx + 5, y + 4]], '#fff0b995', 2.5);
  }
}
function cord({ ctx: g }, { points, curve, phase }) {
  const full = curve ? pointsOnCurve(points[0], curve, points.at(-1), 24) : points;
  const path = full.slice(0, Math.max(1, Math.ceil(full.length * phase)));
  line(g, path, c.ink, 7);
  line(g, path, c.gold, 3);
  for (const [x, y] of [path[0], path.at(-1)]) panel(g, [[x - 6, y], [x, y - 5], [x + 6, y], [x, y + 5]], c.gold, 2);
}
function trace({ ctx: g }, { box: b, value, state }) {
  slip(g, b, c.light);
  const { x, y, width: w, height: h } = b;
  const path = Array.from({ length: 21 }, (_, i) => [x + 8 + i * (w - 19) / 20, y + h / 2 + [0, 0, -10, 12, -3][i % 5]]);
  const points = path.slice(0, Math.ceil(path.length * value));
  line(g, points, c.ink, 6);
  line(g, points, state === 'solved' ? c.teal : c.red, 3.5);
}
function feedback({ ctx: g }, { at: { x, y }, phase, kind, tone, reducedMotion }) {
  const reach = reducedMotion ? 19 : 13 + phase * 31;
  const tint = tone === 'danger' ? c.orange : c.light;
  g.globalAlpha = reducedMotion ? 1 : 1 - phase * .66;
  panel(g, burst(x, y, reach, reach * .33, kind === 'transfer' ? 6 : 9, .17), tint, 2.3);
}

export const painters = { 'inquiry-site': site, 'evidence-bench': bench, 'incident-signal': signal, keeper,
  'paper-feed': feed, 'exhibit-strip': exhibit, 'exhibit-log-a': exhibit, 'exhibit-log-b': exhibit, 'exhibit-clock': exhibit,
  'trigger-a': ticket, 'trigger-b': ticket, 'trigger-c': ticket, 'case-docket': docket,
  'case-trace': trace, 'evidence-cord': cord, 'presentation-event': feedback };
