import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

const ink = '#2b223a', plum = '#573453', gold = '#f4c66d', cream = '#fff1af', flame = '#b84652', blue = '#42607a';
const tau = Math.PI * 2;

function flash(g, x, y, radius, color, points = 9) {
  const vertices = Array.from({ length: points * 2 }, (_, i) => {
    const angle = i * Math.PI / points;
    const r = i % 2 ? radius * .63 : radius;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  });
  shape(g, vertices, color, ink, 2.5);
}

export const painters = {
  'orbit-landscape'({ ctx: g }, { map: { w, h, cx, cy }, variant }) {
    rect(g, 0, 0, w, h, variant === 'greenhouse' ? '#b6aa79' : '#e8a965');
    // A wide panel of light leaves the plotted approaches legible.
    shape(g, [[-.1 * w, .26 * h], [.70 * w, .10 * h], [1.1 * w, .30 * h],
      [w, .82 * h], [.24 * w, .91 * h], [-.05 * w, .70 * h]], '#f5ca82');
    const land = [
      [[0, 0], [w, 0], [w, h * .16], [w * .62, h * .08], [w * .34, h * .22], [w * .21, h * .17], [0, h * .35]],
      [[0, h * .84], [w * .23, h * .88], [w * .36, h * .77], [w * .66, h * .91], [w, h * .73], [w, h], [0, h]],
    ];
    for (const [i, points] of land.entries()) {
      shape(g, points, i ? '#c07576' : '#d59079', plum, 3);
      g.save();
      g.clip();
      halftone(g, { width: w, height: h }, '#6639509c', { step: 7, radius: i ? 1.9 : 1.35 });
      g.restore();
    }
    for (let i = 0; i < 23; i++) {
      const a = i * 2.39996;
      const end = Math.hypot(w, h);
      const start = end * (.40 + i % 4 * .026);
      const v = [Math.cos(a), Math.sin(a)];
      shape(g, [[cx + v[0] * start, cy + v[1] * start], [cx + v[0] * end - v[1] * 7, cy + v[1] * end + v[0] * 7],
        [cx + v[0] * end + v[1] * 7, cy + v[1] * end - v[0] * 7]], '#4d2b4236');
    }
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.strokeRect(5, 5, w - 10, h - 10);
  },
  'orbit-field'({ ctx: g }, { at: { x, y }, radius: r, body: b }) {
    oval(g, x, y, r, r, '#dc6a6948', flame, 2.2);
    g.save();
    g.clip();
    halftone(g, { x: x - r, y: y - r, width: r * 2, height: r * 2 }, '#9e485780', { step: 6, radius: 1.35 });
    g.restore();
    const shard = [[-.99, .18], [-.60, -.61], [-.24, -.82], [.21, -.61], [.74, -.81], [.96, .14], [.68, .60], [-.2, .78]];
    const p = (xx, yy) => [x + xx * b, y + yy * b];
    shape(g, shard.map(([xx, yy]) => p(xx, yy)), blue, ink, 3.5);
    shape(g, [p(-.99,.18), p(-.24,-.82), p(.03,-.26), p(-.28,.34)], '#a8b0ad', ink, 2.2);
    shape(g, [p(.03,-.26), p(.74,-.81), p(.96,.14), p(.59,.46)], '#8f5875', ink, 2);
    shape(g, [p(-.28,.34), p(.03,-.26), p(.59,.46), p(-.20,.78)], '#2e3b56', ink, 2);
    line(g, [p(-.73,.03), p(-.28,-.50), p(-.21,-.53)], cream, 2.5);
  },
  'orbit-track'({ ctx: g }, { at, radius, points, state, unsafe, clock }) {
    if (state === 'flight') {
      line(g, points, cream, 7);
      line(g, points, unsafe ? flame : ink, 3);
      return;
    }
    if (state === 'guide') g.globalAlpha = .45;
    g.setLineDash({ guide: [2, 5], receiver: [10, 5], preview: [4, 4], dock: [3, 3] }[state]);
    if (state === 'receiver') g.lineDashOffset = -clock / 85;
    if (points) line(g, points, state === 'preview' ? flame : plum, state === 'dock' ? 2 : 3.1);
    else oval(g, at.x, at.y, radius, radius, null, state === 'guide' ? plum : blue, state === 'guide' ? 1.2 : 2.6);
  },
  'orbit-station'({ ctx: g }, { at: { x, y }, state, radius, content }) {
    if (state === 'remote') {
      shape(g, [[x, y - 5], [x + 5, y], [x, y + 5], [x - 5, y]], cream, ink, 2);
      return;
    }
    flash(g, x, y, radius + 3, state === 'ready' ? '#94c6a3' : cream, 8);
    oval(g, x, y, 8, 7, content.visual.symbol === 'greenhouse' ? '#94c6a3' : gold, ink, 2.5);
    rect(g, x - 1, y - 4, 3, 8, ink);
  },
  'orbit-skiff'({ ctx: g }, { at: { x, y }, heading, size, state, content, glow }) {
    g.translate(x, y);
    g.rotate(heading);
    g.scale(size, size);
    g.globalAlpha = state === 'fail' ? .64 : 1;
    const hull = [[19, 0], [9, -5], [-6, -8], [-16, -14], [-12, -2], [-16, 13], [-4, 7], [8, 5]];
    shape(g, hull.map(([a, b]) => [a + 2, b + 3]), ink);
    shape(g, hull, content.visual.symbol === 'seed' ? '#88b49b' : cream, ink, 2.5);
    shape(g, [[14, 0], [4, -4], [-3, 0], [3, 3]], glow > .5 ? gold : '#e99168', ink, 1.5);
    line(g, [[-11, 4], [-4, 4], [5, 2]], flame, 2.3);
  },
  'orbit-heat'({ ctx: g }, { at: { x, y }, radius: r, clock }) {
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8 + Math.sin(clock / 500) * .04;
      const cos = Math.cos(a), sin = Math.sin(a);
      shape(g, [[x + cos * r, y + sin * r], [x + cos * (r - 12) - sin * 4, y + sin * (r - 12) + cos * 4],
        [x + cos * (r - 6) + sin * 2, y + sin * (r - 6) - cos * 2]], flame);
    }
  },
  'orbit-move'({ ctx: g }, { state, at, heading, direction: d, length, points, phase }) {
    if (state === 'thrust') {
      g.translate(at.x, at.y);
      g.rotate(heading);
      shape(g, [[d * 13, -6], [d * (15 + length), -2], [d * (20 + length * .6), 0], [d * (18 + length), 3], [d * 13, 6]], gold, ink, 2);
    } else if (state === 'wake') {
      for (const [i, [x, y]] of points.entries()) line(g, [[x - 9 + i, y + 3], [x + 9 - i, y - 3]], cream, 3.5 - i / 2);
    } else {
      g.globalAlpha = 1 - phase * .8;
      flash(g, at.x, at.y, 21 + phase * 24, gold);
    }
  },
  presentation({ ctx: g }, { at, easedPhase, reducedMotion, state }) {
    g.globalAlpha = reducedMotion ? .86 : 1 - easedPhase * .38;
    flash(g, at.x, at.y, reducedMotion ? 25 : 20 + easedPhase * 16, state === 'lost' ? '#e9908e' : cream);
  },
  'orbit-prediction'({ ctx: g }, { at: { x, y } }) {
    flash(g, x, y, 9, cream, 4);
  },
  'orbit-tag'({ ctx: g }, { box: { left: x, top: y, right, bottom } }) {
    rect(g, x + 3, y + 3, right - x, bottom - y, ink);
    shape(g, [[x + 2, y], [right, y], [right - 2, bottom], [x, bottom]], cream, ink, 1.5);
    return ink;
  },
  mast() {}, control() {}, panel() {}, plate() {}, label() {},
};
