import { line, oval, paperGrain, pointsOnCurve, rect, rng, shape } from '../../_shared/draw.mjs';

const c = { ink: '#303932', sepia: '#6f5d4a', haze: '#b9b49b', paper: '#f8ebcb', tan: '#dec799',
  earth: '#ab9373', moss: '#61745a', crimson: '#a84e38', blue: '#7e8b81' };

function site({ ctx: g }, { bounds, at: { x, y }, size: s, horizon, variant }) {
  const w = bounds.width;
  const wash = g.createLinearGradient(0, 0, 0, horizon);
  wash.addColorStop(0, '#e9d5ad');
  wash.addColorStop(.70, '#cdb58c');
  wash.addColorStop(1, '#9d9c83');
  rect(g, 0, 0, w, horizon + 1, wash);
  oval(g, x + s * .48, y - s * .7, s * .27, s * .27, '#d3916970');
  const random = rng(59);
  for (let i = 0; i < 4; i++) {
    const ridge = Array.from({ length: 20 }, (_, j) => [j * w / 19,
      horizon * (.52 + i * .12 + random() * .09)]);
    shape(g, [...ridge, [w, horizon], [0, horizon]], ['#8c8a6d3d', '#7f83684d', '#69755f66', '#687164ab'][i]);
    for (let j = 1; j < ridge.length; j += 3) line(g, [ridge[j - 1], ridge[j]], '#5a60443d', 1 + i * .3);
  }
  if (variant === 'belfry') {
    shape(g, [[x - s * .36, y], [x - s * .31, y - s * .58], [x - s * .39, y - s * .64],
      [x + s * .01, y - s * .96], [x + s * .39, y - s * .64], [x + s * .30, y - s * .57], [x + s * .34, y]],
    '#62634f', c.ink, 2.4);
    oval(g, x, y - s * .36, s * .164, s * .215, '#e6c889', c.ink, 2);
    rect(g, x - s * .165, y - s * .35, s * .33, s * .20, '#e6c889');
    line(g, [[x - s * .16, y - s * .16], [x + s * .17, y - s * .15]], c.ink, 3);
  } else {
    shape(g, [[x - s * .73, y], [x - s * .7, y - s * .3], [x - s * .28, y - s * .61],
      [x + s * .34, y - s * .61], [x + s * .68, y - s * .29], [x + s * .7, y]],
    variant === 'glasshouse' ? '#84987aa8' : '#7c8f89a8', c.ink, 2);
    for (let i = -3; i <= 3; i++) line(g, [[x + s * .19 * i, y], [x + s * .11 * i, y - s * .47]], c.sepia, 2);
  }
  for (let i = 0; i < 55; i++) {
    const xx = random() * w, yy = horizon - random() * 25;
    line(g, [[xx - 5, yy + 6], [xx, yy - 5], [xx + 2, yy]], '#47493569', 1.3);
  }
  paperGrain(g, { ...bounds, height: horizon }, 895, Math.ceil(w * horizon / 95));
}

function bench({ ctx: g }, { footprint: { x, y, width: w, height: h }, polygon }) {
  const bounds = { x: 0, y, width: w + 2 * x, height: h };
  rect(g, 0, y, bounds.width, h, '#76674f');
  shape(g, polygon, '#cfb68e', c.sepia, 3);
  const random = rng(78);
  for (let i = 0; i < 130; i++) {
    const xx = random() * bounds.width, yy = y + random() * h;
    line(g, [[xx, yy], [xx + 8 + random() * 58, yy + random() * 2]], '#82694f39', .9);
  }
  for (let i = 1; i <= 6; i++) {
    const yy = y + h * (i / 7) ** 1.4;
    line(g, [[0, yy], [bounds.width * .36, yy + 3], [bounds.width, yy - 1]], '#87725260', 1.7);
  }
  paperGrain(g, bounds, 152, Math.ceil(bounds.width * h / 125));
  line(g, [[0, y + h - 7], [bounds.width, y + h - 11]], '#5e4b3b', 8);
}

function signal({ ctx: g, time }, { at: { x, y }, size: s, variant }) {
  if (variant === 'belfry') {
    g.translate(x, y - s * .45);
    g.rotate(Math.sin(time * 2.4) * .19);
    shape(g, [[-s * .06, 0], [s * .063, 0], [s * .129, s * .18], [-s * .13, s * .18]], '#805439', c.ink, 1.8);
    oval(g, 0, s * .183, s * .027, s * .035, c.ink);
    line(g, [[-s * .07, s * .14], [s * .07, s * .14]], c.tan, 2);
  } else {
    for (let i = 0; i < 8; i++) {
      const u = (time * .48 + i * .23) % 1;
      oval(g, x + (i - 4) * s * .10, y - s * (.34 - u * .25), 2 + u * 3, 1.3, '#f9f1d779');
    }
  }
}

function keeper({ ctx: g }, { at: { x, y }, size: s, anchors: { hand }, state }) {
  g.translate(x, y);
  g.scale(s, s);
  oval(g, 0, -.03, .30, .029, '#50412b49');
  line(g, [[-.15, -.39], [-.16, -.19], [-.22, -.035]], c.ink, .109);
  line(g, [[.12, -.37], [.14, -.20], [.19, -.032]], c.ink, .113);
  shape(g, [[-.18, -.74], [.14, -.73], [.24, -.37], [.06, -.30], [-.23, -.35]], '#6c816a', c.ink, .019);
  shape(g, [[-.17, -.68], [-.10, -.66], [.025, -.38], [-.20, -.37]], '#3b50418a');
  line(g, [[.12, -.65], [.23, -.60], [hand.x, hand.y]], c.ink, .077);
  shape(g, [[hand.x - .02, hand.y - .07], [hand.x + .15, hand.y - .085],
    [hand.x + .16, hand.y + .04], [hand.x, hand.y + .06]], c.paper, state === 'fail' ? c.crimson : c.sepia, .015);
  oval(g, -.023, -.823, .151, .13, '#cf9e76', c.ink, .018);
  oval(g, .043, -.826, .012, .015, c.ink);
  shape(g, [[-.23, -.873], [-.16, -.98], [.07, -.99], [.15, -.912], [.23, -.887],
    [.12, -.868], [-.20, -.845]], '#71634d', c.ink, .022);
}

function page(g, { x, y, width: w, height: h }, fill) {
  const corners = [[x + 1, y + 2], [x + w - 10, y], [x + w, y + 9], [x + w - 2, y + h],
    [x, y + h - 3]];
  shape(g, corners.map(([xx, yy]) => [xx + 3, yy + 5]), '#67534280');
  shape(g, corners, fill, c.sepia, 1.6);
  line(g, [[x + w - 10, y + 2], [x + w - 11, y + 11], [x + w - 1, y + 10]], '#9c7954', 1);
}

function exhibit({ ctx: g }, { box: b, state, content }) {
  const { x, y, width: w, height: h } = b;
  page(g, b, state === 'locked' ? '#e6d6b6' : c.paper);
  const cx = x + w / 2, py = y + (h < 70 ? 13 : 18);
  if (state === 'coached') line(g, [[x + 5, y + 5], [x + w - 15, y + 4]], c.crimson, 2.5);
  if (content.visual.symbol === 'event-strip') {
    line(g, [[cx - 23, py + 4], [cx - 10, py + 2], [cx - 5, py - 6], [cx + 1, py + 5],
      [cx + 7, py - 3], [cx + 12, py + 3], [cx + 24, py + 2]], c.sepia, 1.6);
  } else if (content.visual.symbol === 'clock-check') {
    oval(g, cx, py, 7, 7, c.tan, c.sepia, 1.4);
    line(g, [[cx, py - 5], [cx, py], [cx + 4, py + 1]], c.ink, 1.2);
  } else {
    shape(g, [[cx - 11, py - 6], [cx + 11, py - 7], [cx + 12, py + 6], [cx - 11, py + 7]], c.tan, c.sepia, 1.2);
    line(g, [[cx - 6, py - 2], [cx + 7, py - 2]], c.sepia, 1.2);
  }
}
function ticket({ ctx: g }, { box: b, state }) {
  page(g, b, state === 'available' ? c.paper : '#e2c9a5');
  if (state === 'rejected') line(g, [[b.x + 6, b.y + b.height - 4], [b.x + b.width - 7, b.y + 5]], '#a84e3850', 2);
}
function docket({ ctx: g }, { box: b, state }) {
  page(g, b, c.paper);
  if (b.height > 180) line(g, [[b.x + 16, b.y + 14], [b.x + b.width - 16, b.y + 12]], state === 'won' ? c.moss : c.crimson, 4);
}
function feed({ ctx: g, time }, { box: { x, y, width: w, height: h } }) {
  rect(g, x, y, w, h, '#705b4d30');
  for (let i = 0; i < w / 16; i++) {
    const xx = x + (i * 16 + time * 19) % w;
    line(g, [[xx, y + h * .25], [xx, y + h * (i % 2 ? .64 : .78)]], '#7054406d', 1.3);
  }
}
function cord({ ctx: g }, { points, curve, phase }) {
  const full = curve ? pointsOnCurve(points[0], curve, points.at(-1), 28) : points;
  const path = full.slice(0, Math.max(1, Math.ceil(full.length * phase)));
  line(g, path, '#5c473a54', 6);
  line(g, path, c.crimson, 2.6);
  for (const [x, y] of [path[0], path.at(-1)]) oval(g, x, y, 4.5, 4, c.crimson, c.sepia, 1);
}
function trace({ ctx: g }, { box: b, value, state }) {
  page(g, b, c.paper);
  const { x, y, width: w, height: h } = b;
  const points = Array.from({ length: 21 }, (_, i) => [x + 8 + i * (w - 16) / 20, y + h / 2 + [0, 2, 0, -9, 12][i % 5]]);
  line(g, points.slice(0, Math.ceil(value * points.length)), state === 'solved' ? c.moss : c.crimson, 2.2);
}
function feedback({ ctx: g }, { at: { x, y }, phase, tone, reducedMotion }) {
  const tint = tone === 'danger' ? c.crimson : c.moss;
  const r = reducedMotion ? 12 : 7 + phase * 17;
  g.globalAlpha = reducedMotion ? 1 : 1 - phase * .6;
  oval(g, x, y, r * 1.6, r * .66, null, tint, 2.4, -.14);
  if (tone === 'danger') {
    line(g, [[x - 4, y - 4], [x + 4, y + 4]], tint, 1.8);
    line(g, [[x + 4, y - 4], [x - 4, y + 4]], tint, 1.8);
  } else line(g, [[x - 5, y], [x - 1, y + 3], [x + 6, y - 6]], tint, 1.8);
}

export const painters = { 'inquiry-site': site, 'evidence-bench': bench, 'incident-signal': signal, keeper,
  'paper-feed': feed, 'exhibit-strip': exhibit, 'exhibit-log-a': exhibit, 'exhibit-log-b': exhibit, 'exhibit-clock': exhibit,
  'trigger-a': ticket, 'trigger-b': ticket, 'trigger-c': ticket, 'case-docket': docket,
  'case-trace': trace, 'evidence-cord': cord, 'presentation-event': feedback };
