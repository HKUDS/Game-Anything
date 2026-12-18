import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

function room({ ctx: g, palette: p }, { bounds, horizon, seed }) {
  const { width: w, height: h } = bounds;
  rect(g, 0, 0, w, h, p.sky);
  rect(g, 0, horizon, w, h - horizon, p.ground);
  paperGrain(g, bounds, seed, Math.round(w * h / 94));
  for (let y = horizon - 20; y >= 53; y -= 38) line(g, [[0, y], [w, y + 1]], p.ground);
  for (let x = -20; x < w; x += 15) line(g, [[x, horizon + 22], [x + 10, horizon + 9]], p.mid, .6);
  line(g, [[0, horizon], [w, horizon]], p.ink, 3);
}

function machine({ ctx: g, palette: p, time }, { box: b, content, state, phase }) {
  g.translate(b.x, b.y);
  g.scale(b.width / 200, b.height / 154);
  rect(g, 0, 0, 200, 154, p.surface);
  shape(g, [[0, 0], [198, 0], [186, 81], [16, 81]], p.ground, p.ink);
  for (let x = 18; x < 185; x += 12) line(g, [[x, 11], [x - 4, 76]], p.mid, .7);
  shape(g, [[0, 151], [46, 82], [156, 82], [200, 151]], p.mid, p.ink);
  if (content.visual.symbol === 'vault') {
    oval(g, 100, 89, 50, 49, p.ink, p.surface, 3);
    oval(g, 100, 89, 40, 40, p.ground, p.ink, 2);
    oval(g, 100, 89, 29, 29, p.surface, p.ink, 2);
    line(g, [[76, 89], [124, 89], [100, 113], [100, 65]], p.ink, 4);
  } else if (content.visual.symbol === 'rail') {
    line(g, [[6, 146], [191, 67]], p.ink, 7);
    g.translate(17 * phase, -8 * phase);
    shape(g, [[43, 120], [54, 74], [124, 55], [150, 97], [61, 134]], p.accent, p.ink, 2);
    shape(g, [[64, 79], [117, 65], [131, 83], [57, 103]], p.surface, p.ink);
  } else {
    shape(g, [[40, 122], [50, 56], [68, 45], [119, 45], [144, 105], [139, 133]], p.ink, p.ink, 2);
    shape(g, [[64, 116], [68, 65], [115, 65], [130, 116]], p.accent, p.ink, 2);
    oval(g, 79, 94, 26, 26, p.ground, p.surface, 2);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + (state === 'held' ? 0 : time);
      line(g, [[79, 94], [79 + Math.cos(a) * 24, 94 + Math.sin(a) * 24]], p.ink, 2);
    }
    const dx = (state === 'held' ? -8 : 16) * phase;
    shape(g, [[110 + dx, 103], [151 + dx, 103], [180 + dx, 123], [123 + dx, 123]], p.surface, p.ink);
  }
  const bad = ['held', 'lost', 'draw'].includes(state);
  oval(g, 168, 42, 9, 9, bad ? p.danger : p.success, p.ink, 2);
  line(g, bad ? [[164, 38], [172, 46]] : [[164, 43], [167, 46], [173, 38]], p.surface, 2);
  g.strokeStyle = p.ink;
  g.strokeRect(1, 1, 198, 152);
}

function actor({ ctx: g, palette: p }, { at, size: h, facing, role, pose, from, phase, talking }) {
  g.translate(at.x, at.y);
  g.scale(h * facing, h);
  const work = (phase < .5 ? from : pose) !== 'idle';
  const coat = role === 'caller' ? p.mid : p.ground;
  line(g, [[-.12, -.43], [-.14, -.015], [-.035, -.015]], p.ink, .055);
  line(g, [[.08, -.46], [.12, -.015], [.21, -.015]], p.ink, .047);
  shape(g, [[-.13, -.72], [.13, -.73], [.21, -.38], [-.19, -.36]], coat, p.ink, .017);
  for (let i = 0; i < 4; i++) line(g, [[-.155 + i * .037, -.47], [-.13 + i * .037, -.38]], p.ink, .006);
  const hand = work ? [.27, -.63] : [.22, -.43];
  line(g, [[.12, -.64], [.2, -.52], hand], p.ink, .057);
  oval(g, ...hand, .029, .031, p.surface, p.ink, .01);
  oval(g, 0, -.81, .104, .118, p.surface, p.ink, .014, -.16);
  shape(g, [[-.112, -.8], [-.105, -.946], [.061, -.95], [.113, -.87]], p.ink);
  line(g, [[.042, -.812], [.074, -.817]], p.ink, .012);
  line(g, [[.053, -.762], [talking ? .095 : .074, -.754]], p.ink, .009);
  return { bounds: { x: at.x - h * .23, y: at.y - h * .96, width: h * .5, height: h * .96 },
    face: { x: at.x - h * .107, y: at.y - h * .9, width: h * .216, height: h * .175 },
    hand: { x: at.x + facing * h * hand[0], y: at.y + h * hand[1] } };
}

export const painters = {
  'dispatch-room': room, 'dispatch-machine': machine, caller: actor, clerk: actor,
  'record-backing': ({ ctx: g, palette: p }, { box: b }) => {
    shape(g, [[b.x - 7, b.y + 2], [b.right + 4, b.y - 4], [b.right + 8, b.bottom + 7], [b.x - 4, b.bottom + 3]], p.ground, p.ink);
  },
  'pendant-light': ({ ctx: g, palette: p }, { at, anchors, floor, size }) => {
    g.globalAlpha = .48;
    shape(g, [[at.x - 11, at.y], [at.x + 11, at.y], [at.x + size * .47, floor], [at.x - size * .47, floor]], p.surface);
    g.globalAlpha = 1;
    line(g, [[at.x, anchors.from.y], [at.x, at.y]], p.ink);
    oval(g, at.x, at.y, Math.max(11, size * .09), 5, p.surface, p.ink, 2);
  },
  'wall-receiver': ({ ctx: g, palette: p }, { at: { x, y }, size: s, state }) => {
    oval(g, x, y + s / 2, s * .43, s * .58, p.ink);
    oval(g, x, y + s / 4, s * .23, s * .15, state === 'ringing' ? p.accent : p.surface);
  },
};
