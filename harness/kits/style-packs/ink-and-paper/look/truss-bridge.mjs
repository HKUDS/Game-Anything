import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

const ink = '#3b3930', wash = '#a69b82', rust = '#9c4336', green = '#587358', paper = '#eee3ca';
const faint = '#665b454a', blue = '#688083';
const path = (a, b) => [[a.x, a.y], [b.x, b.y]];

export const painters = {
  'bridge-valley'({ ctx: g }, { bounds: { width: w, height: h }, banks: [l, r], horizon: y, content }) {
    rect(g, 0, 0, w, h, paper);
    const random = paperGrain(g, { x: 0, y: 0, width: w, height: h }, 113, Math.floor(w * h / 150));
    const ridge = [[0, y * .76]];
    for (let x = 0; x <= w + 9; x += 9) ridge.push([x, y * .76 + 19 * Math.sin(x / 68) + 34 * Math.sin(x / 173)]);
    shape(g, [...ridge, [w, y], [0, y]], '#d4cbb6');
    line(g, ridge, faint);
    const gap = r - l;
    shape(g, [[l, y], [r, y], [r - gap * .26, h], [l + gap * .22, h]], '#b6c7bc');
    for (const [edge, rim, side] of [[0, l, 1], [w, r, -1]]) {
      const ledge = [[edge, y], [rim, y], [rim + side * 25, y + 47], [rim + side * 18, y + 103],
        [rim + side * gap * .21, h], [edge, h]];
      shape(g, ledge, '#c5b79a', ink, 1.6);
      g.save();
      g.beginPath();
      for (const [i, [x, yy]] of ledge.entries()) (i ? g.lineTo(x, yy) : g.moveTo(x, yy));
      g.clip();
      for (let x = -80; x < w + 70; x += 7) {
        line(g, [[x, y + 3 + random() * 50], [x + (h - y) * .62, h]], faint, 1);
      }
      g.restore();
      const x = edge + side * Math.min(128, l * .44), base = y - 25;
      const roof = content.visual.symbol === 'canopy' ? base - 54 : base - 76;
      shape(g, [[x - 44, base], [x - 44, roof + 30], [x, roof], [x + 45, roof + 28], [x + 45, base]],
        '#ded0b6', ink, 1.6);
      for (let j = -35; j < 40; j += 10) line(g, [[x + j, roof + 35], [x + j, base]], faint);
      rect(g, x + 22, roof - 13, 10, 30, wash);
      line(g, [[x + 29, roof - 13], [x + 29, roof + 28]], ink, 1.4);
      for (let i = 0; i < 11; i++) {
        const px = x + (random() - .5) * 130, py = base + random() * 22;
        line(g, [[px, py], [px - 3, py - 10], [px - 6, py - 12]], green, .8);
      }
    }
    for (let i = 0; i < 34; i++) {
      const x = l + gap * (.19 + random() * .62), yy = y + random() * (h - y);
      line(g, [[x - 6, yy], [x, yy - 1], [x + 9 + random() * 10, yy]], '#eef1d184', 1.5);
    }
  },
  'bridge-weather'({ ctx: g, time }, { banks: [l, r], horizon: y }) {
    for (let i = 0; i < 5; i++) {
      const x = l + (r - l) * (.29 + i * .1), dy = 55 + i * 19;
      const offset = Math.sin(time * .7 + i) * 9;
      line(g, [[x + offset, y + dy], [x + 15 + offset, y + dy - 2], [x + 28 + offset, y + dy]], '#546f7060');
    }
  },
  'bridge-support'({ ctx: g }, { at: { x, y }, state, height }) {
    if (state === 'pier') shape(g, [[x - 7, y], [x + 8, y], [x + 20, y + height], [x - 18, y + height]], wash, ink, 1.5);
    shape(g, [[x, y], [x + 12, y + 15], [x - 12, y + 15]], paper, ink, 1.5);
    for (let i = -14; i < 13; i += 4) line(g, [[x + i, y + 20], [x + i + 4, y + 16]], ink);
  },
  'bridge-joint'({ ctx: g }, { at: { x, y } }) { oval(g, x, y, 4.5, 4.5, paper, ink, 1.8); },
  'bridge-member'({ ctx: g }, { points: [a, b], state, variant, load }) {
    const points = path(a, b), color = state === 'broken' || load < -.5 ? rust : load > .5 ? green : ink;
    if (variant === 'empty') { g.setLineDash([2, 5]); line(g, points, '#6d615fbb', 1.4); return; }
    if (variant === 'cable') { g.setLineDash([5, 3]); line(g, points, blue, 2.7); return; }
    line(g, points, color, variant === 'steel' ? 8 : 6);
    if (state === 'broken') g.setLineDash([8, 9]);
    line(g, points, variant === 'steel' ? '#a4b5b6' : '#d0a77d', variant === 'steel' ? 5 : 3.5);
    for (let i = 1; i < 9; i++) {
      const x = a.x + (b.x - a.x) * i / 9, y = a.y + (b.y - a.y) * i / 9;
      line(g, [[x - 2, y + 1], [x + 2, y - 2]], faint);
    }
  },
  'bridge-cart'({ ctx: g }, { at, size, tilt, axleGap, phase, content }) {
    g.translate(at.x, at.y); g.rotate(tilt); g.scale(size, size);
    const rear = -axleGap / size;
    shape(g, [[rear - 11, -20], [12, -22], [19, -7], [rear - 12, -6]], wash, ink, 1.6);
    for (const x of [rear, 0]) {
      oval(g, x, 0, 9, 9, paper, ink, 2);
      for (let i = 0; i < 3; i++) {
        const a = phase + i * Math.PI / 3;
        line(g, [[x - 7 * Math.cos(a), -7 * Math.sin(a)], [x + 7 * Math.cos(a), 7 * Math.sin(a)]], ink);
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = rear * (1 - i / 2), y = -30 - 6 * (i % 2);
      shape(g, [[x - 8, y], [x + 7, y], [x + 5, -20], [x - 5, -20]],
        content.visual.symbol === 'seedlings' ? green : '#c68464', ink, 1.2);
      oval(g, x, y, 8, 2, paper, ink);
    }
  },
  'bridge-crew'({ ctx: g, time }, { at, size, pose, age }) {
    g.translate(at.x, at.y); g.scale(size, size);
    line(g, [[-10, 0], [-5, 0], [-4, -18], [4, -18], [8, 0], [14, 0]], ink, 3.5);
    shape(g, [[-8, -29], [7, -28], [11, -13], [-10, -11]], green, ink, 1.5);
    for (let i = -6; i <= 6; i += 4) line(g, [[i, -22], [i - 2, -14]], faint);
    oval(g, 0, -36, 8, 9, '#d9bd99', ink, 1.5);
    shape(g, [[-13, -39], [-8, -45], [5, -46], [10, -40], [14, -39]], wash, ink, 1.6);
    oval(g, 4, -36, 1.3, 1.3, ink);
    const hand = pose === 'react' ? (age < .14 ? -39 : -22) : pose === 'work' || pose === 'celebrate'
      ? -42 + Math.sin(time * 8) * 3 : -25;
    line(g, [[7, -25], [13, -21], [19, hand]], ink, 2.6);
    if (pose === 'work') shape(g, [[19, hand], [18, hand - 16], [35, hand - 14], [19, hand - 7]], green, ink);
    if (pose === 'react') line(g, [[16, hand - 4], [23, hand - 8], [28, hand - 7]], ink, 2.6);
  },
  'bridge-force'({ ctx: g }, { points: [a, b], state }) {
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    const push = state === 'push', color = push ? rust : green;
    for (const sign of [-1, 1]) {
      const tip = sign * (push ? 9 : 20), base = sign * (push ? 16 : 13);
      line(g, [[sign * (push ? 23 : 7), -7], [tip, -7]], color, 1.8);
      line(g, [[base, -11], [tip, -7], [base, -3]], color, 1.8);
    }
  },
  'bridge-axle'({ ctx: g }, { at: { x, y } }) {
    line(g, [[x, y + 20], [x, y + 7], [x - 4, y + 11]], rust, 2);
    line(g, [[x, y + 7], [x + 4, y + 11]], rust, 2);
  },
  'bridge-flag'({ ctx: g, time }, { at: { x, y }, state }) {
    line(g, [[x, y], [x, y - 38]], ink, 1.8);
    shape(g, [[x, y - 38], [x + 19, y - 36 + Math.sin(time * 2)], [x, y - 24]], state === 'cleared' ? green : '#c68951', ink);
  },
  'bridge-failure'({ ctx: g }, { at: { x, y }, phase }) {
    g.globalAlpha = 1 - phase;
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9, dx = Math.cos(a), dy = Math.sin(a), d = 14 + 45 * phase;
      line(g, [[x + dx * d, y + dy * d], [x + dx * (d + 9), y + dy * (d + 9)]], rust, 2);
    }
  },
};
