import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

const ink = '#262033', gold = '#ffd36e', cream = '#fff1ba', rust = '#e25747';
const violet = '#745883', rock = '#453b60', teal = '#86c6b3';

export const painters = {
  'bridge-valley'({ ctx: g }, { bounds: box, banks: [l, r], horizon: y, content }) {
    const { width: w, height: h } = box;
    rect(g, 0, 0, w, h, '#dca97f');
    oval(g, w * .75, y * .37, 59, 59, gold, ink, 4);
    shape(g, [[0, y * .66], [w * .18, y * .47], [w * .27, y * .60], [w * .42, y * .45],
      [w * .59, y * .68], [w * .74, y * .56], [w, y * .76], [w, y], [0, y]], '#af8491', '#725575', 2);
    shape(g, [[0, y * .76], [w * .32, y * .61], [w * .60, y * .83], [w * .88, y * .68],
      [w, y * .79], [w, y + 1], [0, y + 1]], violet, ink, 3);
    halftone(g, box, '#69486954', { step: 8, radius: 1.6, mask: (x, yy) => yy > y * .50 + x * .035 && yy < y });
    const gap = r - l;
    rect(g, 0, y, w, h - y, '#52446e');
    shape(g, [[l + gap * .43, h], [l + gap * .32, y + 54], [r - gap * .12, y + 20],
      [r - gap * .43, y + 111], [r - gap * .24, h]], '#9e638d', ink, 3);
    for (const [edge, rim, side] of [[0, l, 1], [w, r, -1]]) {
      const lip = rim + side * gap * .17;
      shape(g, [[edge, y - 9], [rim - side * 10, y - 9], [rim, y], [rim - side * 19, y + 33],
        [lip, y + 78], [lip - side * 14, y + 138], [lip + side * 33, h], [edge, h]], rock, ink, 5);
      shape(g, [[edge, y - 9], [rim, y], [rim - side * 19, y + 33], [edge, y + 45]], '#a7656d', ink, 3);
      for (let j = 0; j < 5; j++) {
        const top = y + 65 + j * 44;
        line(g, [[edge, top], [rim + side * (j * 7 - 23), top - 19]], '#9e718b', 2);
      }
      const x = edge + side * Math.min(164, l * .63), base = y - 16, symbol = content.visual.symbol;
      shape(g, [[x - 47, base], [x - 47, base - 45], [x - 19, base - 79], [x + 52, base - 65],
        [x + 55, base]], '#d88e75', ink, 4);
      shape(g, [[x - 59, base - 47], [x - 18, base - 87], [x + 61, base - 71],
        [x + 54, base - 60], [x - 17, base - 72]], rust, ink, 4);
      shape(g, [[x + 9, base - 79], [x + 13, base - 121], [x + 28, base - 120],
        [x + 29, base - 75]], violet, ink, 4);
      shape(g, [[x - 14, base], [x - 14, base - 39], [x + 16, base - 43], [x + 17, base]],
        symbol === 'canopy' ? teal : gold, ink, 4);
    }
    halftone(g, { ...box, y: y + 45, height: h - y - 45 }, '#271e3e72',
      { step: 9, radius: 2.05, mask: (x, yy) => x < l + (yy - y) * .11 || x > r - (yy - y) * .11 });
  },
  'bridge-weather'({ ctx: g, time }, { banks: [l, r], horizon: y }) {
    for (let i = 0; i < 7; i++) {
      const dx = Math.sin(time * .9 + i) * 10, x = l + (r - l) * (.32 + i * .052) + dx;
      line(g, [[x, y + 67 + i * 23], [x + 12 + i % 3 * 7, y + 64 + i * 23]], '#e4a6a780', 2);
    }
  },
  'bridge-support'({ ctx: g }, { at: { x, y }, state, height }) {
    if (state === 'pier') shape(g, [[x - 9, y], [x + 8, y], [x + 26, y + height],
      [x - 15, y + height]], violet, ink, 5);
    shape(g, [[x - 3, y], [x + 13, y + 12], [x + 10, y + 19], [x - 15, y + 17]], gold, ink, 3.2);
  },
  'bridge-joint'({ ctx: g }, { at: { x, y } }) {
    shape(g, [[x - 6, y - 1], [x - 2, y - 6], [x + 5, y - 4], [x + 6, y + 3],
      [x + 1, y + 6], [x - 5, y + 4]], cream, ink, 2.4);
  },
  'bridge-member'({ ctx: g }, { points: [a, b], state, variant, load }) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    g.translate(a.x, a.y); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    if (variant === 'empty') {
      g.setLineDash([8, 6]); line(g, [[0, 0], [length, 0]], '#513b60a8', 2); return;
    }
    if (variant === 'cable' && state !== 'broken') {
      line(g, [[0, 0], [length * .52, 2], [length, 0]], ink, 5);
      g.setLineDash([5, 5]); line(g, [[0, 0], [length * .52, 2], [length, 0]], cream, 2); return;
    }
    const face = state === 'broken' || load < -.5 ? rust : load > .5 ? teal : variant === 'steel' ? '#a3a8bd' : gold;
    const height = variant === 'steel' ? 6 : 4;
    if (state === 'broken') {
      const mid = length / 2;
      shape(g, [[0, -height], [mid - 8, -height], [mid - 1, 1], [mid - 10, 4], [0, height]], face, ink, 2.5);
      shape(g, [[mid + 7, -height], [length, -height], [length, height], [mid + 3, height + 1]], face, ink, 2.5);
      return;
    }
    shape(g, [[0, -height], [length, -height + 1], [length - 1, height], [2, height + 1]], face, ink, 2.5);
    line(g, [[5, -height + 2], [length - 5, -height + 3]], '#fff3cfb0', 1.5);
  },
  'bridge-cart'({ ctx: g }, { at, size, tilt, axleGap, phase, content }) {
    g.translate(at.x, at.y); g.rotate(tilt); g.scale(size, size);
    const rear = -axleGap / size;
    shape(g, [[rear - 13, -28], [14, -23], [23, -13], [10, -3], [rear - 12, -7]], rust, ink, 3.5);
    line(g, [[rear - 9, -14], [16, -11]], cream, 3);
    for (const x of [rear, 0]) {
      oval(g, x, 0, 10, 9, ink);
      oval(g, x, 0, 5, 5, teal);
      line(g, [[x, 0], [x + Math.cos(phase) * 5, Math.sin(phase) * 5]], cream, 2);
    }
    for (let i = 0; i < 3; i++) {
      const x = rear * (1 - i / 2), y = -35 - i % 2 * 8;
      shape(g, [[x - 8, y + 4], [x - 4, y], [x + 9, y + 2], [x + 8, -24], [x - 7, -26]],
        content.visual.symbol === 'seedlings' ? teal : gold, ink, 2.8);
    }
  },
  'bridge-crew'({ ctx: g, time }, { at, size, pose, age }) {
    g.translate(at.x, at.y); g.scale(size, size);
    line(g, [[-13, 0], [-6, 0], [-4, -17], [5, -17], [8, 0], [15, 0]], ink, 5);
    shape(g, [[-11, -29], [8, -27], [11, -11], [-8, -12]], rust, ink, 3);
    shape(g, [[-8, -37], [-2, -45], [8, -43], [10, -32], [3, -27], [-6, -30]], '#e1a88d', ink, 3);
    shape(g, [[-13, -40], [-9, -47], [6, -48], [17, -39], [-13, -38]], gold, ink, 3);
    line(g, [[4, -36], [9, -36]], ink, 2);
    const up = pose === 'work' || pose === 'celebrate' || (pose === 'react' && age < .15);
    const hand = up ? -42 + 3 * Math.sin(time * 8) : -24;
    line(g, [[8, -24], [15, -20], [22, hand]], ink, 4);
    if (pose === 'work') shape(g, [[22, hand], [23, hand - 17], [40, hand - 16], [34, hand - 8], [23, hand - 8]], teal, ink, 2);
    if (pose === 'react') shape(g, [[16, hand - 6], [28, hand - 10], [30, hand - 5], [18, hand - 3]], gold, ink, 2);
  },
  'bridge-force'({ ctx: g }, { points: [a, b], state }) {
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    const push = state === 'push';
    for (const sign of [-1, 1]) {
      const tip = sign * (push ? 5 : 21), tail = sign * (push ? 17 : 9);
      shape(g, [[tail, -11], [tip, -6], [tail, -1]], push ? rust : teal, ink, 1.7);
    }
  },
  'bridge-axle'({ ctx: g }, { at: { x, y } }) {
    shape(g, [[x + 2, y + 6], [x - 6, y + 17], [x - 1, y + 17], [x - 3, y + 25],
      [x + 8, y + 14], [x + 3, y + 14]], gold, ink, 1.7);
  },
  'bridge-flag'({ ctx: g, time }, { at: { x, y }, state }) {
    line(g, [[x, y], [x, y - 41]], ink, 3);
    shape(g, [[x, y - 41], [x + 23, y - 39 + Math.sin(time * 3)], [x + 16, y - 34],
      [x + 20, y - 28], [x, y - 29]], state === 'cleared' ? teal : gold, ink, 2.5);
  },
  'bridge-failure'({ ctx: g }, { at: { x, y }, phase }) {
    g.globalAlpha = 1 - phase;
    for (let i = 0; i < 10; i++) {
      g.save(); g.translate(x, y); g.rotate(i * Math.PI / 5);
      shape(g, [[15 + phase * 36, 0], [34 + phase * 54, i % 2 ? -8 : -3], [43 + phase * 51, 2]], gold, ink, 1.6);
      g.restore();
    }
  },
};
