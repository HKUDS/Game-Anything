import { clamp, line, rect } from './_shared/draw.mjs';

export function local(ctx, at, scale = 1) {
  ctx.translate(at.x, at.y);
  ctx.scale(scale, scale);
}

export function segments(points, time, step, callback) {
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], [u, v] = points[i];
    const length = Math.hypot(u - x, v - y);
    for (let n = (time * step) % step; n < length; n += step) {
      const t = n / length;
      callback(x + (u - x) * t, y + (v - y) * t, i - 1);
    }
  }
}

export function column(g, { box: { x, y, width: w, height: h }, range: [lo, hi], value, next, target, tolerance, state }, p, mark) {
  const at = (n) => y + h * (1 - clamp((n - lo) / (hi - lo)));
  rect(g, x - 3, y - 3, w + 6, h + 6, p.ink);
  rect(g, x, y, w, h, p.surface);
  rect(g, x, at(target + tolerance), w, at(target - tolerance) - at(target + tolerance), p.success);
  rect(g, x + w * .35, at(value), w * .36, y + h - at(value), state === 'warning' ? p.danger : p.mid);
  mark(g, x, w, at(value), at(next), p);
}

export function trace(g, { box: { width: w, height: h }, range: [lo, hi], target, tolerance, samples }, p, draw) {
  const y = (value) => h - 5 - (value - lo) / (hi - lo) * (h - 10);
  rect(g, 0, 0, w, h, p.surface);
  g.globalAlpha = .22;
  rect(g, 0, y(target + tolerance), w, y(target - tolerance) - y(target + tolerance), p.success);
  g.globalAlpha = 1;
  const points = samples.map((value, i) => [6 + i / Math.max(1, samples.length - 1) * (w - 12), y(value)]);
  if (points.length > 1) line(g, points, p.ink, 1.5);
  points.forEach(([x, y], i) => draw(g, x, y, Math.abs(samples[i] - target) <= tolerance ? p.success : p.danger));
}

const ICONS = {
  warning: 'M10 1.5 19 18H1Z M9 7h2v5H9Z M9 14h2v2H9Z',
  reading: 'M8 2.5a2 2 0 0 1 4 0V11a4 4 0 1 1-4 0Z M9.3 6h1.4v6.5H9.3Z',
  strain: 'M6 7a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0Z M3 8h14l-2 10H5Z',
  credibility: 'M10 18 2.4 10.2A4.6 4.6 0 0 1 10 5a4.6 4.6 0 0 1 7.6 5.2Z',
  checks: 'M4 3h12v15H4Z M6.4 10.6 7.8 9.2l2 2 4-4 1.4 1.4L9.8 14Z',
  flag: 'M3 1h2v18H3Z M5 2h12l-3 4 3 4H5Z',
  furled: 'M3 1h2v18H3Z M5 12h4v6H5Z',
  won: 'M10 .5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z M5.2 10.2 6.8 8.6l2.2 2.2 4.6-4.6 1.6 1.6-6.2 6.2Z',
  lost: 'M10 .5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z M6.2 7.6l1.4-1.4L10 8.6l2.4-2.4 1.4 1.4L11.4 10l2.4 2.4-1.4 1.4L10 11.4l-2.4 2.4-1.4-1.4L8.6 10Z',
};

export function glyph(g, { name, signal }, p, width, offset = 0) {
  const color = { warning: p.danger, tighten: p.danger, ease: p.mid, steady: p.success,
    primary: p['on-accent'], won: p.success, lost: p.danger }[signal ?? name] ?? p.ink;
  const shape = new Path2D(ICONS[name]);
  if (offset) {
    g.save();
    g.translate(offset, offset);
    g.fillStyle = p.ground;
    g.fill(shape, 'evenodd');
    g.restore();
  }
  g.fillStyle = color;
  g.fill(shape, 'evenodd');
  if (width) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(shape);
  }
}

export function queueMarks(g, beads, p, pin) {
  for (const { x, y, move, due } of beads) {
    const size = move === undefined ? 4 : 6 + Math.abs(move) * 6;
    const color = move === undefined ? p.mid : move < 0 ? p.danger : move > 0 ? p.success : p.surface;
    pin(g, x, y, size, color, due ? p.surface : p.ink);
    if (move) {
      line(g, [[x-3,y],[x+3,y]], p.surface, 1.6);
      if (move > 0) line(g, [[x,y-3],[x,y+3]], p.surface, 1.6);
    }
  }
}
