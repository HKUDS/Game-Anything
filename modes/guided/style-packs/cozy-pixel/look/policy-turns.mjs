import { pixelCel, rect, shape, line, rng } from '../../_shared/draw.mjs';
import { column, glyph, local, queueMarks, segments, trace } from '../../look-primitives.mjs';

const cap = ['..1111..', '.111111.', '11111111', '.122221.', '.122321.', '..2222..', '..3333..', '.333333.',
  '.533335.', '55333355', '..4444..', '..4..4..', '.44..44.'];
const rock = [[-1,-.38],[-.78,-.38],[-.78,-.67],[-.38,-.67],[-.38,-.94],[.38,-.94],[.38,-.67],[.78,-.67],
  [.78,-.38],[1,-.38],[1,.38],[.78,.38],[.78,.67],[.38,.67],[.38,.94],[-.38,.94],[-.38,.67],[-.78,.67],[-.78,.38],[-1,.38]];

export const painters = {
  'policy-landscape'({ ctx: g, palette: p }, { bounds: { width: w, height: h }, depth, at }) {
    rect(g, 0, 0, w, h, p.sky);
    const random = rng(74);
    for (let i = 0; i < 180; i++) {
      g.globalAlpha = i % 3 ? .18 : .38;
      rect(g, Math.floor(random() * w / 4) * 4, 90 + random() * (depth - 90), 4, 4, p.surface);
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      for (let x = 0; x < w; x += 12) {
        const y = at.y - 56 + i * 52 + Math.round(Math.sin(x / (105 + i * 45) + i * 2) * 7) * 6;
        rect(g, x, y, 12, h - y, [p.mid, p.accent, p.ink][i]);
      }
    }
    for (let row = 0; row < 4; row++) {
      const y = depth - 16 + 23 * row;
      rect(g, 0, y, w, 13, row < 2 ? p.mid : p.night);
      for (let x = row * 15; x < w; x += 65) rect(g, x, y + 5, 30, 4, p.ground);
    }
  },
  'policy-site'({ ctx: g, palette: p, time }, { at, size, state, content }) {
    local(g, at, size);
    const symbol = content.visual.symbol;
    const roof = symbol === 'dome' ? [[-110,30],[-110,-16],[-84,-16],[-84,-50],[-48,-50],[-48,-70],[48,-70],[48,-50],[84,-50],[84,-16],[110,-16],[110,46]]
      : [[-110,46],[-110,-16],[-92,-16],[-92,-38],[-70,-38],[-70,-62],[70,-62],[70,-38],[94,-38],[94,-16],[110,-16],[110,46]];
    shape(g, roof, p.night, p.ink, 9);
    rect(g, -103, -12, 206, 54, p.ground);
    const lit = state === 'lost' || state === 'warning' ? '#e78565' : '#ffe3ad';
    for (let x = -93; x < 95; x += 32) {
      rect(g, x, -20, 26, 49, lit);
      rect(g, x + 4, -18, 6, 45, p.surface);
      rect(g, x + 9, 16 - Math.round(Math.sin(time + x) * 3), 17, 13, symbol === 'kiln' ? p.danger : p.success);
    }
    rect(g, -114, 33, 228, 14, p.accent);
    rect(g, -108, 34, 216, 4, p.surface);
  },
  'policy-instrument'({ ctx: g, palette: p, time }, { at, size, value, state, content }) {
    local(g, at, size);
    rect(g, -.88, .49, 1.76, .55, p.ink);
    shape(g, rock, p.ground, p.ink, .09);
    shape(g, rock.map(([x,y]) => [x * .78, y * .78]), p.night);
    const tooth = content.visual.symbol === 'baffle' ? [0, .2, .4, .6] : [0, .25, .5];
    for (let spoke = 0; spoke < 5; spoke++) {
      const a = Math.floor(time * (5 + value * 4)) * .14 + spoke * Math.PI * .4;
      for (const step of tooth) rect(g, Math.round(Math.cos(a + step) * (.55 - step / 2) * 9) / 9 - .1,
        Math.round(Math.sin(a + step) * (.55 - step / 2) * 9) / 9 - .1, .21, .23, p.surface);
    }
    rect(g, -.13, -.13, .26, .26, state === 'lost' ? p.danger : p.accent);
    rect(g, -.065, -.065, .13, .13, p.surface);
  },
  'policy-crew'({ ctx: g, palette: p, time }, { at, size, facing, pose, variant }) {
    local(g, at, size);
    g.scale(facing, 1);
    rect(g, -21, -2, 42, 6, p.night);
    pixelCel(g, cap, { 1: p.ground, 2: p.surface, 3: variant === 'fan-hand' ? p.accent : p.success, 4: p.night, 5: p.surface },
      -20, -65 - (pose === 'idle' ? 0 : Math.round(Math.sin(time * 8)) * 2), 5);
    if (pose !== 'idle') rect(g, 14, -43, 10, 8, p.surface);
  },
  'policy-mast'({ ctx: g, palette: p, time }, { at: { x, base, top }, size, flags, signal }) {
    rect(g, x - 6 * size, top, 12 * size, base - top, p.ink);
    rect(g, x - 3 * size, top, 5 * size, base - top, p.ground);
    rect(g, x - 10 * size, top - 7 * size, 20 * size, 13 * size, p.surface);
    flags.forEach(({ y, signal: id }) => rect(g, x - (id && id === signal ? 44 : 23) * size, y - 3 * size,
      (id && id === signal ? 39 + Math.round(Math.sin(time * 4)) * 3 : 18) * size, 8 * size, p.ground));
  },
  'policy-duct'({ ctx: g, palette: p, time }, { points, width, beads, strength }) {
    line(g, points, p.night, width + 9);
    line(g, points, p.mid, width);
    segments(points, time * (1.2 + strength * 3), 18, (x, y) =>
      rect(g, x - 3, y - 3, 6, 6, p.ground));
    queueMarks(g, beads, p, (g, x, y, r, fill, rim) => {
      rect(g, x-r-2, y-r-2, 2*r+4, 2*r+4, rim);
      rect(g, x-r, y-r, 2*r, 2*r, fill);
    });
  },
  'policy-rail'({ ctx: g, palette: p }, { points, width, stops }) {
    line(g, points, p.ink, width + 10);
    line(g, points, p.ground, width);
    stops.forEach(({ x, y }) => rect(g, x - 9, y - 8, 18, 16, p.ink));
  },
  'policy-column'({ ctx, palette }, d) {
    column(ctx, d, palette, (g, x, w, y, next, p) => {
      rect(g, x - 5, y - 2, w + 10, 4, p.ink);
      rect(g, x + w, next - 4, 8, 8, p.surface);
    });
  },
  'policy-trace'({ ctx, palette }, d) {
    trace(ctx, d, palette, (g, x, y, color) => rect(g, x - 3, y - 3, 6, 6, color));
  },
  'policy-glyph'({ ctx, palette }, descriptor) {
    ctx.clearRect(0, 0, 20, 20);
    glyph(ctx, descriptor, palette, 0, 1);
  },
  'policy-selection'({ ctx: g, palette: p }, { at, size, state }) {
    const ink = state === 'lost' ? p.danger : p.surface;
    for (const x of [-1, 1]) for (const y of [-1, 1]) rect(g, at.x + x * size - 4, at.y + y * size - 4, 8, 8, ink);
  },
  'policy-response'({ ctx: g, palette: p }, { at, easedPhase, particleCount, state }) {
    const color = state === 'lost' || state === 'broken' ? p.danger : p.surface;
    const n = Math.max(4, particleCount);
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n, radius = 18 + easedPhase * 30;
      rect(g, at.x + Math.cos(a) * radius - 3, at.y + Math.sin(a) * radius - 3, 6, 6, color);
    }
  },
};
