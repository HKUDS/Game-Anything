import { pixelCel, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const ink = '#2d2833', wood = '#81515a', peach = '#e2aa83', cream = '#fff0c2', plum = '#513951', mint = '#7aba9d';
const cel = [
  '...kkkkk...', '..khhhhhk..', '.khhhhhhhk.', '.khhssshhk.', '.ksskskssk.',
  '..ksssssk..', '...ksssk...', '..kkccckk..', '.kccccccck.', 'kccccccccck',
  'kcccccwccck', 'kccccwwccck', 'kkkkkkkkkkk',
];
function pixel(g, x, y, w, h, color) {
  rect(g, Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.ceil(w / 2) * 2, Math.ceil(h / 2) * 2, color);
}
function frame(g, x, y, w, h, color) {
  pixel(g, x, y, w, h, ink);
  pixel(g, x + 4, y + 4, w - 8, h - 8, color);
}

export const painters = {
  'story-room'({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
    rect(g, 0, 0, w, h, '#d3a086');
    for (let y = 12; y < horizon; y += 28) {
      pixel(g, 0, y + 24, w, 2, '#c68e7d');
      for (let x = y % 3 * 24; x < w; x += 72) pixel(g, x, y + 2, 2, 22, '#dbaa8c');
    }
    const x = w * .31, y = h * .28, bw = w * .38, bh = h * .235;
    frame(g, x - 8, y - 8, bw + 16, bh + 16, wood);
    pixel(g, x, y, bw, bh, '#65657f');
    for (let i = 0; i < 9; i++) {
      const rise = (11 + (i * 13 % 31)) * h / 144;
      pixel(g, x + bw * i / 9, y + bh - rise, bw / 9 + 1, rise, '#494658');
      pixel(g, x + bw * (i + .4) / 9, y + bh - rise + 8, 4, 6, peach);
    }
    pixel(g, w / 2 - 3, y, 6, bh, wood);
    pixel(g, 0, horizon - 14, w, 26, plum);
  },
  'story-light'({ ctx: g, time }, { bounds: { width: w, height: h } }) {
    for (let i = 0; i < 7; i++) pixel(g, w * (.349 + i * .052), h * (.308 + i % 3 * .022),
      4, 4, (i + Math.floor(time * 2)) % 3 === 0 ? cream : '#9090a0');
  },
  'story-person'({ ctx: g, time }, { at: { x, y }, size, kind, state, phase = 0 }) {
    if (state === 'absent') { frame(g, x - size * .23, y - size * .43, size * .46, size * .43, wood); return; }
    const pitch = Math.max(2, Math.round(size * .058 / 2) * 2);
    const creator = kind === 'creator', bob = Math.floor(time * 2) % 2;
    pixelCel(g, cel, { k: ink, h: creator ? '#6b433d' : plum, s: '#f3bf94', c: creator ? '#bd6357' : '#498471', w: cream },
      Math.round((x - 5.5 * pitch + (creator ? 1 : -1) * phase * 8) / 2) * 2, y - pitch * 13 - bob * 2, pitch);
  },
  'story-desk'({ ctx: g }, { bounds: { y, width: w, height: h }, polygon }) {
    rect(g, 0, y, w, h, plum);
    shape(g, polygon, wood);
    for (let k = 1; k < 9; k++) pixel(g, 0, y + h * (k / 9) ** 1.7, w, k < 4 ? 2 : 4, k % 2 ? '#91616a' : '#684253');
  },
  'story-promise'({ ctx: g }, { at: { x, y }, size }) {
    frame(g, x - size * .092, y, size * .184, size * .12, mint);
  },
  'story-work'({ ctx: g }, { box: { x, y, width: w, height: h }, content, state }) {
    const room = content.visual.symbol;
    frame(g, x, y, w, h, plum);
    frame(g, x + w * .08, y + h * .13, w * .39, h * .39, '#697c73');
    for (let i = 0; i < (room === 'radio' ? 6 : 3); i++) {
      pixel(g, x + w * (.12 + i * .05), y + h * .20, w * .026, h * (.13 + i % 3 * .047), mint);
    }
    for (let i = 0; i < 3; i++) frame(g, x + w * (.58 + i * .13), y + h * .30, w * .09, h * .13, i === 2 && state === 'lost' ? '#d96762' : peach);
    pixel(g, x + w * .09, y + h * .57, w * .82, h * .32, ink);
  },
  'story-proof'({ ctx: g }, { box: { x, y, width: w, height: h }, material, credit, permission, strip, state }) {
    frame(g, x, y, w, h, cream);
    if (material !== 'none') frame(g, x + w * .08, y + h * .22, w * .34, h * .47, material === 'house' ? peach : mint);
    if (strip) pixel(g, x + w * .12, y + h * .76, w * (credit ? .56 : .27), 4, credit ? wood : '#b3344a');
    if (permission || state !== 'playing') frame(g, x + w * .72, y + h * .26, w * .17, h * .38, state === 'lost' ? '#d96762' : mint);
  },
  'story-reach'({ ctx: g }, { box: { x, y, width: w, height }, value }) {
    for (let i = 0; i < 12; i++) pixel(g, x + i * w / 12, y, w / 15, height, i < value ? cream : plum);
  },
  'story-target'({ ctx: g }, { box: { x, y, width: w, height: h }, state, kind }) {
    frame(g, x, y + 6, w, h, wood);
    frame(g, x, y, w, h, cream);
    if (kind === 'open') {
      for (let i = 0; i < 7; i++) for (const side of [-1, 1]) pixel(g, x + w * (.5 + side * (7 - i) * .06), y + h * (.2 + i * .057), w * .067, 4, wood);
      frame(g, x + w * .44, y + h * .54, w * .12, h * .25, '#b3525d');
    } else {
      for (let i = 0; i < 4; i++) pixel(g, x + w * .15, y + h * (.30 + i * .13), w * (.48 + i % 3 * .11), 4, state === 'ready' ? wood : plum);
    }
  },
  presentation(host, cue) {
    if (cue.kind === 'transfer' && !cue.reducedMotion) {
      const { from } = cue.anchors, t = cue.easedPhase;
      frame(host.ctx, from.x + (cue.at.x - from.x) * t - 10, from.y + (cue.at.y - from.y) * t - 6, 20, 12, cream);
    }
    pack.effect.roles.presentation.paint(host, cue);
  },
};
