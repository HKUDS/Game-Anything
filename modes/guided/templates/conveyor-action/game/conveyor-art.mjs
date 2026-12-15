import { clamp, line, oval, rect, shape } from './draw.mjs';

export function backdrop(g, { bounds, image }, color) {
  const { width: w, height: h } = bounds;
  rect(g, 0, 0, w, h, color);
  if (!image) return false;
  const scale = Math.max(w / image.width, h / image.height);
  g.drawImage(image, (w - image.width * scale) / 2, (h - image.height * scale) * .4,
    image.width * scale, image.height * scale);
  rect(g, 0, 0, w, h, color + '35');
  return true;
}

export function prop(g, { at, size, squash = 1 }) {
  g.translate(at.x, at.y);
  g.scale(size * squash, size / squash);
}

export function worker(g, { at, size, facing }) {
  g.translate(at.x, at.y);
  g.scale(size * facing, size);
}

export function dial(g, { at: { x, y, r }, range: [lo, hi], thresholds, value, leadTo }, colors, weight) {
  const [ink, paper, dark, ...bands] = colors;
  const angle = (v) => Math.PI * (1 + clamp((v - lo) / (hi - lo)));
  line(g, [[x, y], [x, leadTo]], dark, weight * 2.5);
  g.beginPath();
  g.arc(x, y, r, Math.PI, 0);
  g.closePath();
  g.fillStyle = paper;
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = weight;
  g.stroke();
  const edges = [lo, ...thresholds, hi];
  for (const [i, band] of bands.entries()) {
    const a = angle(edges[i]), b = angle(edges[i + 1]), mid = (a + b) / 2;
    g.beginPath();
    g.arc(x, y, r * .78, a, b);
    g.strokeStyle = band;
    g.lineWidth = r * .17;
    g.stroke();
    g.font = 'bold ' + Math.max(14, r * .2) + 'px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.fillText(String(i + 1), x + Math.cos(mid) * r * .53, y + Math.sin(mid) * r * .53);
  }
  const a = angle(value);
  line(g, [[x, y], [x + Math.cos(a) * r * .88, y + Math.sin(a) * r * .88]], ink, weight);
  oval(g, x, y, r * .08, r * .08, ink);
}

export function tally(g, { x, y, width }, value, ink, paper) {
  if (!value) return;
  g.font = 'bold 16px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  oval(g, x + width - 10, y - 10, 12, 12, paper, ink, 2);
  g.fillStyle = ink;
  g.fillText(String(value), x + width - 10, y - 10);
}

export function parcel(g, symbol, colors, angular = false) {
  const [ink, body, light] = colors;
  const bag = symbol === 'bag';
  if (bag) line(g, [[-.14, -.25], [-.14, -.51], [.14, -.51], [.14, -.25]], ink, .07);
  const cut = angular ? .11 : .035;
  shape(g, [[-.5 + cut, -.3], [.5 - cut, -.3], [.5, -.3 + cut], [.5, .29], [-.5, .29], [-.5, -.3 + cut]], body, ink, .045);
  if (bag) {
    line(g, [[-.5, .06], [.5, .06]], light, .08);
    rect(g, -.31, .29, .12, .1, ink);
    rect(g, .19, .29, .12, .1, ink);
  } else {
    line(g, [[-.47, -.28], [0, .1], [.47, -.28]], ink, .03);
    rect(g, .27, -.21, .13, .12, light);
  }
}

export function miss(g, state, color) {
  if (state !== 'missed') return;
  line(g, [[-.12, -.12], [.12, .12]], color, .068);
  line(g, [[.12, -.12], [-.12, .12]], color, .068);
}

export const lamp = (state, colors) => colors[['idle', 'ready', 'moving', 'locked'].indexOf(state)];
