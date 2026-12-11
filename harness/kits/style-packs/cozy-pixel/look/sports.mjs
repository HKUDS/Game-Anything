import { line, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const C = { ink: '#352638', cedar: '#805065', wall: '#d99478', shine: '#f6c98d',
  frost: '#bad6d1', ice: '#dbe7d8', pale: '#fcf5d7', red: '#ae4f43', green: '#35614e' };

function venue({ ctx: g }, { bounds: { width: w, height: h }, horizon, center, rinkWidth }) {
  rect(g, 0, 0, w, h, C.cedar);
  rect(g, 0, 0, w, Math.max(horizon + 52, h * .34), C.wall);
  for (let y = 6; y < h; y += 28) {
    rect(g, 0, y, w, 3, '#533b505c');
    rect(g, 0, y + 3, w, 2, '#ffd8964a');
  }
  for (const sign of [-1, 1]) {
    const edge = center + sign * (rinkWidth / 2 + 22);
    for (let i = 0; i < 7; i++) {
      const x = edge + sign * i * 67;
      rect(g, x - 24, 21, 48, horizon * .67, C.ink);
      rect(g, x - 20, 25, 40, horizon * .67 - 8, '#7f9b9a');
      rect(g, x - 20, 28, 40, 8, C.frost);
      rect(g, x - 2, 25, 4, horizon * .67 - 8, C.ink);
    }
    for (let i = 0; i < 7; i++) {
      const y = h * .40 + i * h * .086;
      const x = edge + sign * i * 5;
      const start = sign < 0 ? 0 : x;
      const width = sign < 0 ? x : w - x;
      rect(g, start, y, width, 12, C.ink);
      rect(g, start, y, width, 4, C.shine);
      rect(g, start, y + 12, width, 7, '#a96d65');
    }
  }
}

function ice({ ctx: g }, { footprint: { x, y, width: w, height: h } }) {
  rect(g, x - 9, y + 7, w + 18, h + 9, C.ink);
  rect(g, x - 4, y - 4, w + 8, h + 4, C.shine);
  rect(g, x, y, w, h, C.ice);
  for (let col = 0; col < 6; col++) rect(g, x + col * w / 6, y, w / 12, h, '#bad6d147');
  const random = rng(271);
  for (let i = 0; i < 130; i++) {
    const dx = x + random() * (w - 25), dy = y + random() * (h - 9);
    rect(g, dx, dy, 6 + random() * 14, 2, i % 3 ? C.frost : C.pale);
  }
  rect(g, x, y + h, w, 7, '#89a5a2');
}

function house({ ctx: g }, { at, rings }) {
  const colors = [C.green, C.pale, C.red, C.pale];
  for (const [i, ring] of rings.entries()) {
    for (let row = -Math.floor(ring.y / 4); row <= Math.floor(ring.y / 4); row++) {
      const width = Math.ceil(Math.sqrt(Math.max(0, 1 - (row * 4 / ring.y) ** 2)) * ring.x / 4) * 4;
      rect(g, at.x - width, at.y + row * 4 - 2, width * 2, 4, colors[i]);
    }
  }
}

function pennant({ ctx: g }, { at: { x, y }, size: s, facing, phase, variant }) {
  g.translate(x, y);
  g.scale(s * facing, s);
  rect(g, 0, -7, 4, 51, C.ink);
  const lift = Math.round(Math.sin(phase) * 1.5) * 4;
  for (let i = 0; i < 6; i++) {
    rect(g, 4 * i, i + lift * i / 6, 27 - i * 3, 4, variant === 'light' ? C.shine : C.red);
  }
}

const skater = [
  '.......iiiiii......', '......iggggggi.....', '.....iggggggggi....', '.....iiiiiiiiii....',
  '.......ippppi......', '.......ipipii......', '........ippi.......', '......iiiiiiii.....',
  '.....iggggggggi....', '....iggggssgggi....', '....iggggssgggii...', '....iggggggggigi...',
  '.....igggggggiigi..', '......iiiiiii..pi..', '......ii...ii...i..', '.....ii....ii...i..',
  '....iii.....ii..i..', '...iiii.....iiiiii.', '..iiiii.....iiiii..',
];

function athlete({ ctx: g }, { at: { x, y }, size, team, phase, pose, reach, variant }) {
  g.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
  g.scale(size * 4, size * 4);
  rect(g, -8, 0, 18, 2, '#43324441');
  const shift = pose === 'work' ? 2 : pose === 'fail' ? 1.5 : Math.floor(phase * 8) % 2;
  const jacket = team ? C.green : C.red;
  pixelCel(g, skater, { i: C.ink, g: jacket, p: '#eeb589', s: C.shine }, -9, -19 + shift);
  if (variant === 'spectator') return;
  const raised = pose === 'celebrate';
  const broom = raised ? -22 : -10 - reach;
  rect(g, 10, broom, 1, 12, C.ink);
  rect(g, 8, raised ? broom : broom + 11, 6, 2, C.shine);
  if (raised) rect(g, 6, -16, 4, 5, jacket);
}

function stone({ ctx: g }, { at: { x, y }, size, state, team, alpha, content }) {
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.scale(size.width / 12, size.height / 7);
  const color = team ? C.green : C.red;
  if (state === 'counting') rect(g, -7, -4, 14, 9, '#f8d474');
  rect(g, -5, 2, 11, 2, '#35424870');
  const body = ['..iiiiiiii..', '.iddddddddi.', 'idlllllllldi', 'idlllllllldi',
    'iddhddhdddi.', '.iddddddddi.', '..iiiiiiii..'];
  pixelCel(g, body, { i: C.ink, d: '#81808a', l: '#d8d4ca', h: '#efe4cf' }, -6, -3);
  rect(g, -3, -2, 6, 2, color);
  rect(g, team ? -1 : -2, -2, team ? 2 : 4, 1, C.pale);
  if (content.visual.symbol === 'club-stone') rect(g, -2, 2, 4, 1, C.shine);
}

function path({ ctx: g }, { points, state, alpha = 1 }) {
  g.globalAlpha = alpha;
  const hog = state === 'hog';
  if (state === 'forecast') g.setLineDash([5, 8]);
  line(g, points, hog ? C.red : state === 'trail' ? '#799c9e' : '#4c5d62', hog ? 4 : 2);
}

function stop({ ctx: g }, { at: { x, y }, size: { width, height }, state, alpha }) {
  g.globalAlpha = alpha;
  rect(g, x - width / 2, y - height / 2, width, height, C.ink);
  rect(g, x - width / 2 + 4, y - height / 2 + 3, width - 8, height - 6, state === 'coast' ? C.frost : C.shine);
}

function response({ ctx: g }, { at: { x, y }, easedPhase, particleCount, state }) {
  const count = Math.max(4, particleCount);
  const radius = 16 + easedPhase * 20;
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI * 2 / count;
    rect(g, x + Math.round(Math.cos(a) * radius / 2) * 2, y + Math.round(Math.sin(a) * radius * .56 / 2) * 2,
      4, 4, state === 'lost' || state === 'mistake' ? C.red : C.shine);
  }
}

function finale({ ctx: g }, { bounds: { width: w, height: h }, at, rinkWidth, horizon, state }) {
  const color = state === 'won' ? C.red : state === 'lost' ? C.green : C.cedar;
  for (const edge of [0, w]) {
    const left = edge === 0 ? 0 : w - w * .08;
    for (let i = 0; i < 5; i++) rect(g, left + i * w * .012, h * .51, w * .028, h * .23 - i * 8, color);
  }
  for (let i = 0; i < 11; i++) {
    const x = at.x + (i - 5) * rinkWidth / 12;
    shape(g, [[x-7,horizon-13],[x+7,horizon-13],[x+5,horizon-4],[x-5,horizon-4]], i % 2 ? color : C.shine, C.ink, 2);
  }
}

export const painters = {
  'sports-venue': venue, 'sports-pennant': pennant, 'sports-ice': ice, 'sports-house': house,
  'sports-athlete': athlete, 'sports-stone': stone, 'sports-marking': path, 'sports-path': path,
  'sports-stop': stop, 'sports-response': response, 'sports-finale': finale,
};
