import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const ink = '#292338', paper = '#fff1ce', violet = '#604a80', gold = '#f6bd61', red = '#e96753', teal = '#54a8a2';
export const painters = {
  'story-room'({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
    rect(g, 0, 0, w, h, '#efc4a0');
    shape(g, [[0, h*.24], [w, h*.10], [w, horizon], [0, horizon]], '#e1a381');
    const frame = [[w*.286, h*.30], [w*.739, h*.258], [w*.708, h*.555], [w*.319, h*.532]];
    shape(g, frame.map(([x, y]) => [x + 10, y + 8]), ink);
    shape(g, frame, violet, ink, 5);
    g.save();
    g.clip();
    for (let i = 0; i < 11; i++) {
      const x = w * (.28 + .044 * i), y = h * (.42 - i % 3 * .034);
      shape(g, [[x, y], [x + w*.035, y - 13], [x + w*.046, y + h*.16], [x + 3, y + h*.16]], i % 2 ? '#806a97' : '#a585a3', ink, 2);
    }
    g.restore();
    halftone(g, { x: 0, y: h*.22, width: w, height: horizon - h*.22 }, '#7f4d5359',
      { step: 9, radius: 1.4, mask: (x, y) => x < w*.12 + (y - h*.22)*.24 || x > w*.89 });
    line(g, [[0, horizon], [w, horizon - 20]], ink, 6);
  },
  'story-light'({ ctx: g, time }, { bounds: { width: w, height: h } }) {
    const x = w*.54 + Math.sin(time) * w*.022, y = h*.319;
    shape(g, [[x - 13, y], [x, y - 6], [x + 13, y], [x, y + 6]], gold, ink, 1.8);
  },
  'story-person'({ ctx: g, time }, { at: { x, y }, size, kind, state, phase = 0 }) {
    g.translate(x, y); g.scale(size / 100, size / 100);
    if (state === 'absent') {
      shape(g, [[-26, -42], [23, -49], [19, 1], [-18, 0]], violet, ink, 3); return;
    }
    const left = kind === 'creator';
    g.scale(left ? 1 : -1, 1); g.translate(phase * 5, Math.sin(time * 2.2) * .72);
    shape(g, [[-33, 1], [-24, -40], [-6, -49], [27, -36], [33, 1]], left ? teal : red, ink, 3);
    shape(g, [[-25, -39], [9, -38], [-10, -19], [-17, 0], [-32, 0]], violet);
    shape(g, [[-19, -72], [10, -79], [22, -60], [17, -46], [0, -38], [-14, -49]], '#f8c285', ink, 2.4);
    shape(g, [[-25, -62], [-23, -80], [-3, -89], [22, -77], [16, -67], [6, -73], [-2, -59]], ink);
    line(g, [[0, -62], [5, -63]], ink, 2.2); line(g, [[12, -62], [17, -65]], ink, 2.2);
    line(g, [[5, -49], [12, state === 'celebrate' ? -51 : -48], [16, -52]], ink, 1.5);
    shape(g, [[8, -10], [23, -13], [42, -16 - 10*phase], [35, -5 - 10*phase], [19, 2]], '#f8c285', ink, 2);
  },
  'story-desk'({ ctx: g }, { bounds: { y, width: w, height: h }, polygon }) {
    rect(g, 0, y, w, h, violet);
    shape(g, polygon, '#b86664', ink, 5);
    for (const i of [-1, -.54, -.25, .4, .66, 1]) line(g, [[w * (.5 + i*.34), y + 3], [w * (.5 + i*.68), y + h]], '#7b475d', 3);
    halftone(g, { x: 0, y: y + 4, width: w, height: h }, '#40264a61', { step: 9, radius: 2, mask: (x, py) => x < (py-y)*.45 || x > w - (py-y)*.45 });
  },
  'story-promise'({ ctx: g }, { at: { x, y }, size }) {
    const u = size / 100;
    shape(g, [[x - 8*u, y - 4*u], [x + 7*u, y], [x + 4*u, y + 19*u], [x - 3*u, y + 12*u], [x - 10*u, y + 15*u]], gold, ink, 2);
  },
  'story-work'({ ctx: g }, { box: { x, y, width: w, height: h }, content, state }) {
    shape(g, [[x, y + h*.22], [x + w*.21, y], [x + w*.86, y], [x + w, y + h*.18], [x + w*.92, y + h], [x + w*.02, y + h]], violet, ink, 4);
    shape(g, [[x + w*.12, y + h*.22], [x + w*.90, y + h*.15], [x + w*.85, y + h*.55], [x + w*.09, y + h*.60]], '#a191b4', ink, 3);
    const radio = content.visual.symbol === 'radio';
    for (let i = 0; i < (radio ? 7 : 4); i++) line(g, [[x + w*(.18 + i*.062), y + h*.34], [x + w*(.20 + i*.062), y + h*.45]], ink, 2.8);
    oval(g, x + w*.75, y + h*.37, w*.073, h*.098, state === 'lost' ? red : gold, ink, 3);
    shape(g, [[x + w*.09, y + h*.63], [x + w*.88, y + h*.60], [x + w*.84, y + h*.94], [x + w*.11, y + h*.94]], ink);
  },
  'story-proof'({ ctx: g }, { box: { x, y, width: w, height: h }, material, credit, permission, strip, state }) {
    shape(g, [[x + 7, y], [x + w, y + 3], [x + w - 5, y + h], [x, y + h - 3]], paper, ink, 2.6);
    if (material !== 'none') shape(g, [[x + w*.1, y + h*.67], [x + w*.24, y + h*.21], [x + w*.30, y + h*.43], [x + w*.44, y + h*.16], [x + w*.53, y + h*.65]], violet);
    if (strip) line(g, [[x + w*.12, y + h*.80], [x + w*(credit ? .61 : .30), y + h*.78]], credit ? teal : red, 3);
    if (permission || state !== 'playing') {
      const cx = x + w*.78, cy = y + h*.49;
      shape(g, [[cx - w*.1, cy], [cx, cy - h*.30], [cx + w*.1, cy], [cx, cy + h*.30]], state === 'lost' ? red : teal, ink, 1.6);
    }
  },
  'story-reach'({ ctx: g }, { box: { x, y, width: w, height }, value }) {
    for (let i = 0; i < 12; i++) shape(g, [[x, y + height], [x + 3, y], [x + w/17, y], [x + w/17 - 3, y + height]].map(([a, b]) => [a + i*w/12, b]), i < value ? gold : violet, ink, 1);
  },
  'story-target'({ ctx: g }, { box: { x, y, width: w, height: h }, kind }) {
    const corners = [[x + w*.07, y + 4], [x + w, y], [x + w*.94, y + h - 2], [x, y + h]];
    shape(g, corners.map(([a,b]) => [a + 5, b + 6]), ink);
    shape(g, corners, paper, ink, 3);
    if (kind === 'open') {
      line(g, [[x + w*.07, y + 4], [x + w*.48, y + h*.68], [x + w, y]], ink, 3);
      shape(g, [[x + w*.40, y + h*.59], [x + w*.49, y + h*.48], [x + w*.57, y + h*.60], [x + w*.47, y + h*.74]], red, ink, 2);
    } else {
      for (let i = 0; i < 3; i++) line(g, [[x + w*.17, y + h*(.29 + i*.20)], [x + w*(.80 - i*.13), y + h*(.26 + i*.2)]], ink, 3);
    }
  },
  presentation: pack.effect.roles.presentation.paint,
};
