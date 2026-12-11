import { line, oval, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const plum = '#332439', deep = '#493249', rose = '#784758', clay = '#a76365';
const apricot = '#efb177', light = '#ffe4a4', mint = '#acdeae', red = '#ff9d8c';
const skiff = [
  '.....ooo.....', '....oddoo....', '...oddgccoo..', '..orrgglgccoo', 'ooorrgllgggcl',
  'odddrrrggggco', 'ooorrgglgcoo.', '..orrgggcoo..', '...oddcco....', '....ooooo....',
];
const hull = { o: plum, d: clay, r: '#cc785b', g: apricot, c: '#f9c289', l: light };
const screen = ({ x, y }) => [Math.round(x / 2) * 2, Math.round(y / 2) * 2];

function blocks(g, x, y, radius, pitch, paint) {
  for (let dy = -radius; dy < radius; dy += pitch) {
    for (let dx = -radius; dx < radius; dx += pitch) {
      if (Math.hypot(dx + pitch / 2, dy + pitch / 2) <= radius) paint(x + dx, y + dy, dx, dy);
    }
  }
}

export const painters = {
  'orbit-landscape'({ ctx: g }, { map: { w, h }, variant }) {
    rect(g, 0, 0, w, h, plum);
    const random = rng(517);
    for (let band = 0; band < 5; band++) {
      const y = h * [.24, .34, .80, .87, .96][band];
      const top = band < 2;
      const pitch = 12 + band * 2;
      const color = [deep, '#52364a', '#614052', rose, '#925462'][band];
      for (let x = 0; x < w; x += pitch) {
        const height = y + 8 * Math.round((Math.sin(x / 112 + band) * h * .05 + random() * 14) / 8);
        rect(g, x, top ? 0 : height, pitch, top ? height : h - height, color);
        rect(g, x + 2, height + (top ? -3 : 2), pitch - 5, 2, band > 2 ? clay : '#633d51');
      }
    }
    for (let i = 0; i < w * h / 4500; i++) {
      const x = Math.floor(random() * w / 4) * 4, y = Math.floor(random() * h / 4) * 4;
      if (y < h * .24 || y > h * .77 || i % 7 === 0) rect(g, x, y, 2, 2, i % 7 ? clay : apricot);
    }
    if (variant !== 'basin') rect(g, 0, h - 8, w, 8, variant === 'greenhouse' ? mint : clay);
  },
  'orbit-field'({ ctx: g }, { at, radius, body }) {
    const [x, y] = screen(at);
    const pitch = 4;
    blocks(g, x, y, radius, pitch, (a, b, dx, dy) => {
      const edge = Math.hypot(dx + 2, dy + 2) > radius - 6;
      if (edge || (Math.round((dx + dy) / pitch) & 3) === 0) rect(g, a, b, pitch, pitch, edge ? clay : '#73465b');
    });
    blocks(g, x, y, body, pitch, (a, b, dx, dy) => {
      const side = dx + dy > body * .32 ? 2 : dy < -body * .23 ? 0 : 1;
      rect(g, a, b, pitch, pitch, [apricot, clay, deep][side]);
      if (side === 0 && (Math.round(dx / 4) + Math.round(dy / 4)) % 3 === 0) rect(g, a, b, 2, 2, light);
    });
  },
  'orbit-track'({ ctx: g }, { state, at, radius, points, unsafe, clock }) {
    if (state === 'flight') {
      line(g, points, plum, 6);
      line(g, points, unsafe ? red : light, 3);
      return;
    }
    const trail = points ?? Array.from({ length: 100 }, (_, i) => {
      const angle = (i / 100 + (clock || 0) / 22000) * Math.PI * 2;
      return [at.x + radius * Math.cos(angle), at.y + radius * Math.sin(angle)];
    });
    const color = { guide: '#926679', preview: unsafe ? red : apricot, receiver: mint, dock: mint }[state];
    if (state === 'dock') g.setLineDash([3, 4]);
    if (state === 'dock') line(g, trail, color, 2);
    else trail.forEach(([x, y], i) => { if (i % (state === 'guide' ? 3 : 2) === 0) rect(g, x - 1, y - 1, 3, 3, color); });
  },
  'orbit-station'({ ctx: g }, { at, state, radius, content }) {
    const [x, y] = screen(at);
    if (state === 'remote') {
      rect(g, x - 4, y - 4, 8, 8, '#bc8391');
      rect(g, x - 2, y - 2, 4, 4, plum);
      return;
    }
    const spread = Math.round(radius);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      rect(g, x + a * spread - 3, y + b * spread - 3, 6, 6, mint);
    }
    const top = content.visual.symbol === 'greenhouse' ? mint : apricot;
    rect(g, x - 11, y - 8, 22, 17, plum);
    rect(g, x - 8, y - 6, 16, 11, top);
    rect(g, x - 4, y - 9, 8, 16, light);
    rect(g, x - 6, y + 4, 12, 3, clay);
  },
  'orbit-skiff'({ ctx: g }, { at, heading, size, glow, state, content }) {
    const [x, y] = screen(at);
    g.translate(x, y);
    g.rotate(heading);
    g.globalAlpha = state === 'fail' ? .59 : 1;
    g.scale(size, size);
    oval(g, -1, 3, 19, 12, '#21182a60');
    pixelCel(g, skiff, content.visual.symbol === 'seed' ? { ...hull, g: mint } : hull, -18, -15, 3);
    rect(g, -4, -4, 5, 5, glow > .5 ? light : apricot);
  },
  'orbit-heat'({ ctx: g }, { at, radius, clock }) {
    const [x, y] = screen(at);
    const shift = Math.floor(clock / 190);
    for (let i = 0; i < 19; i++) {
      const angle = i * 2.39996, r = radius * (.55 + ((i + shift) % 8) / 21);
      rect(g, x + Math.round(Math.cos(angle) * r / 3) * 3, y + Math.round(Math.sin(angle) * r / 3) * 3, 3, 3, clay);
    }
  },
  'orbit-move'({ ctx: g }, { state, at, heading, direction, length, points, phase }) {
    if (state === 'thrust') {
      g.translate(at.x, at.y);
      g.rotate(heading);
      for (let x = 14; x < 14 + length; x += 5) rect(g, x * direction - 2, -3 + x % 4, 4, 4, x % 2 ? light : apricot);
    } else if (state === 'wake') {
      points.forEach(([x, y], i) => rect(g, x, y, 5 - i, 5 - i, mint));
    } else {
      const r = 17 + phase * 25;
      for (const sign of [-1, 1]) rect(g, at.x + sign * r - 3, at.y - 3, 6, 6, mint);
    }
  },
  presentation({ ctx: g }, { at, easedPhase, reducedMotion, state }) {
    const r = reducedMotion ? 24 : 18 + 15 * easedPhase;
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      rect(g, at.x + r * Math.cos(angle) - 2, at.y + r * Math.sin(angle) - 2, 5, 5, state === 'lost' ? red : light);
    }
  },
  'orbit-prediction'({ ctx: g }, { at: { x, y } }) {
    shape(g, [[x, y - 7], [x + 7, y], [x, y + 7], [x - 7, y]], plum, mint, 2);
  },
  'orbit-tag'({ ctx: g }, { box: { left: x, top: y, right, bottom } }) {
    rect(g, x + 2, y + 3, right - x, bottom - y, plum);
    rect(g, x, y, right - x, bottom - y, apricot);
    rect(g, x, y, right - x, 2, light);
    return plum;
  },
  mast() {}, control() {}, panel() {}, plate() {}, label() {},
};
