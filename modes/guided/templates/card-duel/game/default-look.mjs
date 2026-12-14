// The original flat-vector treatment also supplies legacy palette-only style overrides.
import { line, oval, rect, shape } from './look-packs/_shared/draw.mjs';

export function legacyPainters({ sky, surface, ink, accent, danger, success, mid, ground }) {
  const dom = () => {};
  return {
    'duel-hall'({ ctx }, { bounds: { width: w, height: h }, horizon, level, cue }) {
      const glow = ctx.createRadialGradient(w / 2, h * .42, 20, w / 2, h * .42, Math.max(w, h) * .7);
      glow.addColorStop(0, surface);
      glow.addColorStop(1, cue === 'final' ? ink : level >= 7 ? danger : level >= 4 ? accent : sky);
      rect(ctx, 0, 0, w, h, glow);
      ctx.globalAlpha = .23;
      for (let x = w / 2 % 28; x < w; x += 28) line(ctx, [[x, 0], [x, h]], mid);
      for (let y = horizon % 28; y < h; y += 28) line(ctx, [[0, y], [w, y]], mid);
    },
    'duel-table'({ ctx }, { points, cue }) {
      shape(ctx, points.map(([x, y]) => [x, y + 19]), ink);
      shape(ctx, points, cue === 'final' ? danger : ground, ink, 4);
      const [a, b, c, d] = points;
      line(ctx, [[a[0] + 9, a[1] + 9], [b[0] - 9, b[1] + 9], [c[0] - 25, c[1] - 13], [d[0] + 25, d[1] - 13], [a[0] + 9, a[1] + 9]], surface, 2);
    },
    'duel-hands'({ ctx }, { at: { x, y }, size }) {
      for (const dir of [-1, 1]) oval(ctx, x + dir * 49 * size, y, 16 * size, 8 * size, '#c8916a', ink, 2, dir * .25);
    },
    'duel-rival'({ ctx, time }, { at: { x, y }, size, state }) {
      ctx.translate(x + Math.sin(time * 2.2) * 3.7, y + Math.sin(time * 2.8) * 2.3);
      ctx.scale(size, size);
      shape(ctx, [[-61, 59], [-43, 28], [-19, 19], [19, 19], [43, 28], [61, 59]], accent, ink, 3);
      oval(ctx, 0, -9, 30, 33, '#c8916a', ink, 2);
      shape(ctx, [[-29, -7], [-27, -33], [0, -45], [24, -36], [29, -17], [7, -29], [-17, -14]], ink);
      for (const a of [-13, 13]) oval(ctx, a, -8, 3, state === 'react' ? 5 : 3, ink);
      line(ctx, [[-9, 9], [2, 11], [10, 7]], ink, 2);
    },
    'duel-terminal'({ ctx }, { at: { x, y }, size }) {
      oval(ctx, x, y, 7 * size, 7 * size, ink);
      oval(ctx, x, y, 3.5 * size, 3.5 * size, surface);
    },
    'duel-wire'({ ctx }, { points }) { line(ctx, points, ink, 2.6); },
    'duel-glyph'({ ctx }, { box: { width, height } }) { rect(ctx, 0, 0, width, height, surface); },
    'duel-certificate'({ ctx }, { box, at: { x, y }, radius: r, state }) {
      const color = state === 'won' ? success : state === 'lost' ? danger : accent;
      if (box) rect(ctx, 0, 0, box.width, box.height, surface);
      oval(ctx, x, y, r, r, color);
      oval(ctx, x, y, r * .72, r * .72, null, surface, 1.4);
      const s = r * .36;
      if (state === 'won') line(ctx, [[x - s, y], [x - s * .25, y + s * .75], [x + s, y - s]], surface, 4);
      else for (const d of state === 'draw' ? [-.3, .3] : [0]) line(ctx, [[x - s, y + d * s], [x + s, y + d * s]], surface, 4);
    },
    'duel-scale'({ ctx }, { box: { width: w, height: h }, range: [lo, hi], value, target, previous, rival, bands, result }) {
      const x = (n) => 14 + (w - 28) * (n - lo) / (hi - lo);
      const y = h / 2;
      rect(ctx, 0, 0, w, h, surface);
      line(ctx, [[9, y], [w - 9, y]], mid, 4);
      line(ctx, [[x(target - bands.at(-1)), y], [x(target + bands.at(-1)), y]], success, 10);
      line(ctx, [[x(target), 6], [x(target), h - 6]], ink, 2);
      if (previous != null) oval(ctx, x(previous), y, 6, 6, null, danger, 2);
      if (rival != null) shape(ctx, [[x(rival), y - 4], [x(rival) - 8, 3], [x(rival) + 8, 3]], danger, ink, 2);
      shape(ctx, [[x(value), y + 4], [x(value) + 8, h - 4], [x(value) - 8, h - 4]], result === 'lost' ? danger : accent, ink, 2);
    },
    'duel-lock'({ ctx }, { area: { width: w, height: h }, phase }) {
      ctx.globalAlpha = (1 - phase) * .45;
      ctx.strokeStyle = success;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    },
    presentation({ ctx }, { at: { x, y }, kind, state, easedPhase, reducedMotion }) {
      const radius = kind === 'terminal-payoff' ? 15 : 10;
      ctx.globalAlpha = reducedMotion ? 1 : 1 - easedPhase * .45;
      oval(ctx, x, y, radius, radius, null, state === 'lost' ? danger : success, 3);
    },
    'duel-card': dom, 'duel-seal': dom, 'duel-dialog': dom,
    'duel-readout': dom, 'duel-prompt': dom, 'duel-label': dom,
  };
}
