import { pixelCel, rect, shape, line } from '../../_shared/draw.mjs';

function room({ ctx: g, palette: p }, { bounds: { width: w, height: h }, horizon: y }) {
  rect(g, 0, 0, w, h, p.sky);
  for (let x = 0; x < w; x += 112) {
    rect(g, x, 0, 4, y, p.ground);
    rect(g, x + 9, 0, 3, y, p.surface);
  }
  rect(g, 0, y - 12, w, 12, p.mid);
  rect(g, 0, y, w, h - y, p.ground);
  rect(g, 0, y, w, 8, p.ink);
  rect(g, 0, y + 8, w, 5, p.surface);
  for (let x = 0; x < w; x += 80) rect(g, x, y + 24, 54, 3, p.mid);
}

function machine({ ctx: g, palette: p, time }, { box: b, content, state, phase }) {
  g.translate(b.x, b.y);
  g.scale(b.width / 160, b.height / 120);
  rect(g, 0, 0, 160, 120, p.ink);
  rect(g, 3, 3, 154, 104, p.night);
  rect(g, 10, 10, 140, 7, p.mid);
  for (const x of [18, 63, 108]) {
    rect(g, x, 23, 33, 41, p.ground);
    rect(g, x + 3, 26, 27, 35, p.mid);
    rect(g, x + 15, 26, 3, 35, p.ink);
  }
  shape(g, [[5, 108], [54, 58], [111, 58], [155, 108]], p.ground);
  const symbol = content.visual.symbol;
  const y = symbol === 'rail' ? 79 : 73;
  const x = symbol === 'rail' ? 49 + Math.round(phase * 24) : 47;
  const face = ['..AAAAAAAA..', '.AABBBBBBAA.', 'AABCCCCCCBAA', 'AABCCCCCCBAA', 'AAAABBBBAAAA', '.AAAAAAAAAA.'];
  const vault = ['...AAAAAA...', '..ABBBBBBA..', '.ABCCCCCCBA.', '.ABCCBBCCBA.', '.ABCCCCCCBA.', '..ABBBBBBA..', '...AAAAAA...'];
  pixelCel(g, symbol === 'vault' ? vault : face, { A: p.ink, B: p.accent, C: p.surface }, x, y - 29, 6);
  rect(g, x - 7, y + 10, 85, 9, p.ink);
  const offset = state === 'held' ? 0 : Math.floor(time * 8) % 4;
  for (let i = 0; i < 5; i++) rect(g, 25 + i * 24 + offset, 102, 12, 3, p.surface);
  rect(g, 127, 45, 14, 13, p.ink);
  rect(g, 131, 48, 6, 6, ['held', 'lost', 'draw'].includes(state) ? p.danger : p.success);
  rect(g, 3, 110, 154, 5, p.accent);
}

function actor({ ctx: g, palette: p }, { at, size, facing, role, pose, from, phase, talking }) {
  g.translate(at.x, at.y);
  g.scale(facing * size / 16, size / 16);
  const work = (phase < .5 ? from : pose) !== 'idle';
  pixelCel(g, ['..AAAA..', '.ABBBBA.', 'ABBBBBBA', 'ACCCCCCA', 'ACCDCDCA', '.ACCCCA.',
    '..AAAA..', '.ABBBBA.', 'ABBBBBAA', 'ABBBBBAB', '.ABBBBA.', '.AAAAAA.', '.AA..AA.', '.AA..AA.', 'AAA..AAA'],
  { A: p.ink, B: role === 'caller' ? p.accent : p.mid, C: p.surface, D: p.ink }, -4, -15);
  rect(g, 3, work ? -9 : -7, 2, 2, p.surface);
  if (talking) rect(g, 1, -10, 2, 1, p.ink);
  return { bounds: { x: at.x - size * .28, y: at.y - size, width: size * .56, height: size },
    face: { x: at.x - size * .2, y: at.y - size * .79, width: size * .4, height: size * .17 },
    hand: { x: at.x + facing * size * .26, y: at.y - size * (work ? .53 : .42) } };
}

export const painters = {
  'dispatch-room': room, 'dispatch-machine': machine, caller: actor, clerk: actor,
  'record-backing': ({ ctx: g, palette: p }, { box: b }) => rect(g, b.x - 6, b.y + 4, b.width + 12, b.height + 8, p.mid),
  'pendant-light': ({ ctx: g, palette: p }, { at, anchors, floor, size }) => {
    line(g, [[at.x, anchors.from.y], [at.x, at.y]], p.ink, 3);
    rect(g, at.x - size * .12, at.y, size * .24, 6, p.ink);
    for (let i = 0; i < 5; i++) {
      g.globalAlpha = .12;
      rect(g, at.x - size * (.11 + i * .035), at.y + 6 + i * (floor - at.y) / 5, size * (.22 + i * .07), (floor - at.y) / 5, p.surface);
    }
  },
  'wall-receiver': ({ ctx: g, palette: p }, { at, size: s, state }) => {
    rect(g, at.x - s / 2, at.y, s, s * 1.18, p.ink);
    rect(g, at.x - s / 4, at.y + 4, s / 2, 4, state === 'ringing' ? p.accent : p.surface);
  },
};
