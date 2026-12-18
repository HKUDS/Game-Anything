import { line, pixelCel, rect, shape } from '../../_shared/draw.mjs';
import { local } from '../../_shared/look/geometry.mjs';

const ink = '#40283c', plum = '#664452', timber = '#a76054', glow = '#ffd495', cream = '#fff1c3';
const green = '#738767', red = '#b74350', peach = '#eea37e';
const fill = (g, pts, color) => shape(g, pts, color);
const edge = (g, pts, color = ink, width = 2) => line(g, pts, color, width);
const lerp = (a, b, u) => a.map((n, i) => n + (b[i] - n) * u);
const ledge = (g, x, y, w, h, color) => {
  rect(g, x, y, w, h, ink);
  rect(g, x + 3, y + 3, w - 6, h - 6, color);
  rect(g, x + 4, y + 4, w - 8, 2, cream);
};

function wall({ ctx: g }, { polygon: [a, b, c, d], side, windows, scale: k }) {
  fill(g, side, plum);
  fill(g, [a, b, c, d], '#946061');
  for (let i = 1; i < 10; i++) {
    const [left, right] = [lerp(a, d, i / 10), lerp(b, c, i / 10)];
    edge(g, [left, right], '#b77d70', 2 * k);
    for (let j = i % 2; j < 9; j++) edge(g, [lerp(left, right, j / 9),
      lerp(lerp(a, d, (i + 1) / 10), lerp(b, c, (i + 1) / 10), j / 9)], '#b77d70', 1.6 * k);
  }
  edge(g, [a, d, c, b], ink, 6 * k);
  for (const [bl, br, tr, tl] of windows) {
    shape(g, [bl, br, tr, tl], glow, ink, 6 * k);
    const [base, top] = [lerp(bl, br, .55), lerp(tl, tr, .55)];
    fill(g, [bl, br, lerp(br, tr, .34), lerp(bl, tl, .34)], '#e4a07a');
    edge(g, [base, top], timber, 5 * k);
    edge(g, [lerp(bl, tl, .46), lerp(br, tr, .46)], timber, 4 * k);
    edge(g, [[bl[0] - 9 * k, bl[1]], [br[0] + 9 * k, br[1]]], plum, 8 * k);
  }
}

function stock({ ctx: g }, { at, lamp, scale: k, index }) {
  g.save();
  local(g, at, k);
  rect(g, -49, -3, 98, 7, ink);
  for (let i = 0; i < 5; i++) {
    const height = (i + index) % 3 * 7 + 15;
    ledge(g, -41 + i * 17, -height, 14, height, i % 2 ? green : timber);
  }
  g.restore();
  local(g, lamp, k);
  rect(g, -2, -18, 4, 20, ink);
  rect(g, -13, -5, 26, 8, timber);
  rect(g, -18, 3, 36, 5, glow);
}

function deck({ ctx: g }, { polygon: [a, b, c, d], base, scale: k, state }) {
  fill(g, [d, c, base[2], base[3]], plum);
  fill(g, [b, c, base[2], base[1]], ink);
  fill(g, [a, b, c, d], state === 'lost' ? '#ad6262' : '#bc7860');
  for (let i = 1; i < 11; i++) {
    const l = lerp(a, b, i / 11), r = lerp(d, c, i / 11);
    edge(g, [l, r], '#754955', 1.7 * k);
    edge(g, [lerp(l, r, .6), lerp(l, r, .67)], '#efae7a', 3 * k);
  }
}

function counter({ ctx: g }, { polygon: [a, b, c, d], base, scale: k, index }) {
  shape(g, [d, c, base[2], base[3]], [timber, red, green][index], ink, 2 * k);
  fill(g, [b, c, base[2], base[1]], plum);
  shape(g, [a, b, c, d], glow, ink, 2.5 * k);
  edge(g, [lerp(a, d, .2), lerp(b, c, .2)], cream, 3 * k);
  edge(g, [lerp(d, base[3], .86), lerp(c, base[2], .86)], plum, 4 * k);
}

const face = ['..iiiiii..', '.ihhhhhh i'.replace(' ', ''), 'ihhhhhhhhi', 'ihihhhihhi',
  'ihhhhhhhhi', '.ihhoohhi.', '..iiiiii..'];
function person({ ctx: g }, { at, size: k, index, content, pose, stride, rise, hand }) {
  const shirt = [red, green, '#d58e4f', '#8f615f'][index];
  rect(g, at.x - 20 * k, at.y - 3 * k, 40 * k, 8 * k, '#492c426c');
  local(g, { x: at.x, y: at.y - rise * k }, k);
  rect(g, -14 + stride * 7, -25, 10, 24, ink);
  rect(g, 4 - stride * 7, -25, 10, 24, ink);
  ledge(g, -19, -47, 38, 28, shirt);
  rect(g, -10, -42, 20, 16, cream);
  edge(g, [[12, -38], [23, hand]], shirt, 9);
  rect(g, 19, hand - 4, 9, 8, peach);
  pixelCel(g, face, { i: ink, h: peach, o: pose === 'fail' ? plum : red }, -20, -73, 4);
  if (content.visual.symbol === 'cap') {
    rect(g, -12, -83, 24, 6, cream);
    rect(g, -18, -77, 36, 7, glow);
  } else rect(g, -16, -72, 32, 5, shirt);
}

function tool({ ctx: g, time }, { at, size: k, content }) {
  local(g, at, k);
  const { symbol } = content.visual;
  if (symbol === 'bowl') {
    fill(g, [[-43,-17],[-34,-26],[34,-26],[43,-17],[35,-4],[24,2],[-24,2],[-35,-4]], ink);
    fill(g, [[-38,-15],[-29,-22],[29,-22],[37,-15],[23,-10],[-23,-10]], '#f4b56c');
    rect(g, -24, -16, 34, 4, cream);
    edge(g, [[11,-16],[33,-52]], ink, 6);
    edge(g, [[15,-22],[31,-48]], timber, 3);
  } else if (symbol === 'oven') {
    ledge(g, -40, -54, 80, 56, timber);
    ledge(g, -32, -42, 64, 34, '#7d3445');
    for (let i = 0; i < 6; i++) {
      const h = 7 + Math.max(0, Math.round(Math.sin(time * 7 + i) * 5));
      rect(g, -25 + i * 9, -13 - h, 6, h, i % 2 ? glow : '#ee874c');
    }
    rect(g, -15, -49, 30, 3, cream);
  } else if (symbol === 'bicycle') {
    for (const x of [-23, 23]) ledge(g, x - 15, -32, 30, 30, plum);
    edge(g, [[-23,-17],[-9,-44],[8,-17],[-23,-17],[23,-17],[16,-44],[31,-49]], glow, 4);
  } else {
    const print = ['screen', 'ink', 'print'].includes(symbol);
    for (let i = 0; i < 3; i++) ledge(g, -36 + i * 10, -18 - i * 11, print ? 54 : 50, 21, print ? plum : timber);
    edge(g, [[-13,-28],[12,-28]], glow, 2);
  }
}

function parcel({ ctx: g }, { at, size }) {
  local(g, at, size);
  ledge(g, -14, -9, 28, 21, '#c78d61');
  rect(g, -3, -9, 6, 21, cream);
}

function marker({ ctx: g }, { at, scale: k, state }) {
  local(g, at, k);
  if (state === 'active') {
    fill(g, [[-32,0],[-17,-10],[16,-10],[32,0],[16,10],[-17,10]], glow);
    edge(g, [[-22,2],[22,2]], cream, 3);
    return;
  }
  ledge(g, -10,-10,20,20, state === 'good' ? green : red);
  edge(g, state === 'good' ? [[-5,0],[-1,4],[5,-5]] : [[-5,0],[5,0]], cream, 2.5);
}

export const painters = {
  background: { 'room-wall': wall, 'room-stock': stock },
  tile: { 'room-deck': deck, 'room-counter': counter },
  link: { 'room-counter-edge': ({ ctx: g }, { points, state, scale }) => edge(g, points, state === 'active' ? cream : plum, 4 * scale) },
  entity: { 'room-person': person, 'room-tool': tool, 'room-parcel': parcel },
  hint: { 'room-marker': marker },
};
