import { line, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#372b38', plum = '#574054', soil = '#84565b', cliff = '#a97262';
const gold = '#ffd18a', cream = '#fff0c5', leaf = '#768267', water = '#534d6d';
const sprite = [
  '..gggg...', '.gggggg..', 'iiiiiii..', '..hhhhi..', '..hhihi..', '...hhh...',
  '..iiii...', '.igggiii.', '.igiihii.', '..gggi...', '..i.ii...', '..i..i...', '.ii..ii..',
];
const foliage = ['..ll...', '.llll..', 'llllll.', '.llllll', '..ill..', '..i....'];

export const painters = {
  'bridge-valley'({ ctx: g }, { bounds: { width: w, height: h }, banks: [l, r], horizon: y, content }) {
    const random = rng(342);
    rect(g, 0, 0, w, h, '#e2a580');
    for (const [i, tone] of ['#edb48a', '#f3bf92', '#f7c69b'].entries()) rect(g, 0, y * (.18 + i * .15), w, y, tone);
    rect(g, w * .76, y * .23, 48, 48, gold);
    for (const [i, tone] of ['#b58482', '#9f7480', '#795973'].entries()) {
      const ridge = [[0, y + 10]];
      for (let x = 0; x <= w + 10; x += 10) ridge.push([x, Math.round((y * (.58 + i * .13) -
        28 * Math.sin(x / (85 - i * 11) + i)) / 8) * 8]);
      shape(g, [...ridge, [w, y + 10]], tone);
    }
    const symbol = content.visual.symbol;
    for (const [i, x] of [Math.max(5, l - 125), Math.min(w - 42, r + 35)].entries()) {
      const roof = y - 102 + i * 26;
      rect(g, x, roof, 70, y - roof, soil);
      for (let k = 0; k < 5; k++) rect(g, x - 12 + k * 6, roof - 8 - k * 5, 94 - k * 12, 7, plum);
      rect(g, x + (symbol === 'relay' ? 12 : 51), roof - 46, 11, 44, ink);
      rect(g, x + 14, roof + 18, 16, 22, symbol === 'canopy' ? leaf : gold);
      rect(g, x + 20, roof + 17, 3, 24, plum);
    }
    rect(g, 0, y, w, h - y, water);
    for (const [edge, end, side] of [[0, l, 1], [w, r, -1]]) {
      for (let row = 0; y + row * 19 < h; row++) {
        const lip = end + side * Math.floor(row * .75) * 10;
        const x = Math.min(edge, lip), width = Math.abs(edge - lip);
        rect(g, x, y + row * 19, width, 19, [leaf, cliff, soil, plum][Math.min(row, 3)]);
        for (let k = 0; k < width / 14; k++) {
          const px = x + random() * width;
          rect(g, px, y + row * 19 + 4 + random() * 13, 6 + random() * 9, 2, row < 4 ? '#f5bd8448' : '#b98a7b40');
        }
      }
      for (let i = 0; i < 5; i++) pixelCel(g, foliage, { l: i % 2 ? leaf : '#5c6f62', i: plum },
        edge + side * (9 + i * 22), y - 23 - i % 3 * 8, 3);
    }
  },
  'bridge-weather'({ ctx: g, time, viewport }, { banks: [l, r], horizon: y }) {
    for (let i = 0; i < 24; i++) {
      const x = l + (r - l) * (.08 + (i * .379 % .84)), dy = 27 + i * 12;
      if (y + dy < viewport.h) rect(g, x + 2 * Math.floor(4 * Math.sin(time + i)), y + dy, 8 + i % 3 * 8, 2, '#e5b88c64');
    }
  },
  'bridge-support'({ ctx: g }, { at: { x, y }, state, height }) {
    if (state === 'pier') {
      rect(g, x - 10, y, 20, height, plum);
      for (let i = 20; i < height; i += 14) rect(g, x - 8, y + i, 10 + i % 5, 8, soil);
    }
    rect(g, x - 11, y + 2, 22, 13, ink);
    rect(g, x - 7, y + 3, 14, 8, gold);
  },
  'bridge-joint'({ ctx: g }, { at: { x, y } }) {
    rect(g, x - 6, y - 6, 12, 12, ink); rect(g, x - 2, y - 2, 4, 4, cream);
  },
  'bridge-member'({ ctx: g }, { points: [a, b], state, variant, load }) {
    const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    const face = state === 'broken' || load < -.5 ? '#ed735b' : load > .5 ? '#a7ba82'
      : { timber: gold, steel: '#a8afbb', cable: '#d6a1bb', empty: '#e1bd9d' }[variant];
    const pixels = [];
    const size = variant === 'steel' ? 10 : variant === 'timber' ? 8 : 4;
    for (let i = 0; i <= count; i++) {
      if ((variant === 'empty' && i % 4 > 1) || (state === 'broken' && Math.abs(i / count - .52) < .065)) continue;
      const x = Math.round((a.x + (b.x - a.x) * i / count) / 2) * 2;
      const y = Math.round((a.y + (b.y - a.y) * i / count) / 2) * 2;
      rect(g, x - size / 2, y - size / 2, size, size, ink);
      if (size > 4 || i % 3 !== 2) pixels.push([x, y]);
    }
    for (const [x, y] of pixels) rect(g, x - 2, y - 2, 4, 4, face);
  },
  'bridge-cart'({ ctx: g }, { at, size, tilt, axleGap, phase, content }) {
    g.translate(at.x, at.y); g.rotate(tilt); g.scale(size, size);
    const rear = -axleGap / size, cargo = content.visual.symbol;
    rect(g, rear - 10, -18, -rear + 27, 16, ink);
    rect(g, rear - 9, -16, -rear + 23, 8, '#b96851');
    for (const x of [rear, 0]) {
      rect(g, x - 8, -8, 16, 16, ink); rect(g, x - 5, -5, 10, 10, plum);
      rect(g, x - 2 + Math.floor(phase % 3), -2, 4, 4, gold);
    }
    for (let i = 0; i < 3; i++) {
      const x = rear * (1 - i / 2), y = -31 - i % 2 * 6;
      rect(g, x - 7, y + 2, 14, 15, cargo === 'seedlings' ? leaf : '#c07856');
      rect(g, x - 8, y, 16, 4, cargo === 'cells' ? '#a8afbb' : gold);
    }
  },
  'bridge-crew'({ ctx: g }, { at, size, pose, age }) {
    g.translate(at.x, at.y); g.scale(size, size);
    pixelCel(g, sprite, { g: gold, i: ink, h: '#d3946b' }, -16, -45, 3.5);
    const handY = pose === 'celebrate' || pose === 'work' || (pose === 'react' && age < .15) ? -42 : -23;
    rect(g, 7, -25, 12, 5, ink); rect(g, 16, handY, 4, 19, ink);
    rect(g, 15, handY - 4, 12, 6, pose === 'work' ? leaf : gold);
  },
  'bridge-force'({ ctx: g }, { points: [a, b], state }) {
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    const push = state === 'push';
    for (const side of [-1, 1]) {
      const tip = side * (push ? 6 : 19), tail = side * (push ? 16 : 9);
      shape(g, [[tip, -6], [tail, -10], [tail, -2]], cream, ink, 1.5);
    }
  },
  'bridge-axle'({ ctx: g }, { at: { x, y } }) {
    shape(g, [[x, y + 7], [x + 7, y + 15], [x - 7, y + 15]], gold, ink, 2);
  },
  'bridge-flag'({ ctx: g, time }, { at: { x, y }, state }) {
    line(g, [[x, y], [x, y - 39]], ink, 3);
    rect(g, x, y - 39, 14, 8, state === 'cleared' ? leaf : gold);
    rect(g, x + 14, y - 39 + 2 * Math.floor(time % 2), 8, 6, state === 'cleared' ? leaf : gold);
  },
  'bridge-failure'({ ctx: g }, { at: { x, y }, phase }) {
    g.globalAlpha = 1 - phase;
    for (let i = 0; i < 10; i++) rect(g, x + Math.cos(i * 2.4) * (14 + 52 * phase),
      y + Math.sin(i * 2.4) * (14 + 52 * phase), 6, 4, i % 2 ? gold : soil);
  },
};
