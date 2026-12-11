export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function shape(g, points, fill, stroke, width = 1) {
  g.beginPath();
  for (const [i, [x, y]] of points.entries()) (i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

export function line(g, points, color, width = 1) {
  g.beginPath();
  for (const [i, [x, y]] of points.entries()) (i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

export function oval(g, x, y, rx, ry, fill, stroke, width = 1, rotate = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rotate, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

export function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (t, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, t));
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;

export function layer(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  return canvas;
}

export function pointsOnCurve(from, control, to, n = 32) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [lerp(lerp(from[0], control[0], t), lerp(control[0], to[0], t), t),
      lerp(lerp(from[1], control[1], t), lerp(control[1], to[1], t), t)];
  });
}

export function pixelCel(g, rows, colors, x, y, pitch = 1) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ink = colors[row[i]];
      if (ink) rect(g, x + i * pitch, y + j * pitch, pitch, pitch, ink);
    }
  });
}

export function paperGrain(g, { x = 0, y = 0, width, height }, seed, count) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const px = x + r() * width;
    const py = y + r() * height;
    rect(g, px, py, .7 + r() * 1.8, .35 + r() * .8, i % 6 ? '#754c2910' : '#fdf1cc36');
  }
  return r;
}

export function halftone(g, { x = 0, y = 0, width, height }, color, { step = 8, radius = 1.65, mask = () => true } = {}) {
  g.beginPath();
  for (let py = y; py < y + height; py += step) {
    for (let px = x; px < x + width; px += step) {
      if (!mask(px, py)) continue;
      g.moveTo(px + radius, py);
      g.arc(px, py, radius, 0, Math.PI * 2);
    }
  }
  g.fillStyle = color;
  g.fill();
}

export function pixelRunningStep(time) {
  return Math.floor(time * 12) % 2 * 2;
}
