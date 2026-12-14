import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

function room({ ctx: g, palette: p }, { bounds: { width: w, height: h }, horizon: y }) {
  rect(g, 0, 0, w, h, p.sky);
  shape(g, [[0, 0], [w * .36, 0], [w * .71, y], [0, y]], p.surface);
  shape(g, [[w * .62, 0], [w, 0], [w, y], [w * .88, y]], p.ground);
  g.globalAlpha = .28;
  halftone(g, { width: w, height: y }, p.mid, { step: 9, radius: 1.6, mask: (x, row) => row > y * .54 + x * .13 });
  g.globalAlpha = 1;
  shape(g, [[0, y], [w, y], [w, y + 20], [0, h]], p.ground);
  shape(g, [[0, h], [w, y + 20], [w, h]], p.mid);
  line(g, [[0, y], [w, y]], p.ink, 8);
}

function machine({ ctx: g, palette: p }, { box: b, content, state, phase }) {
  g.translate(b.x, b.y);
  g.scale(b.width / 200, b.height / 150);
  shape(g, [[0, 12], [193, 0], [200, 147], [7, 148]], p.night, p.ink, 4);
  shape(g, [[12, 19], [187, 7], [190, 115], [27, 135]], p.mid);
  shape(g, [[22, 123], [91, 52], [185, 18], [191, 102]], p.accent);
  shape(g, [[8, 147], [107, 107], [197, 113], [200, 147]], p.ground, p.ink, 3);
  const symbol = content.visual.symbol;
  if (symbol === 'rail') {
    g.translate(23 * phase, -10 * phase);
    shape(g, [[36, 129], [53, 73], [126, 41], [168, 86], [147, 104]], p.accent, p.ink, 5);
    shape(g, [[59, 77], [123, 53], [148, 72], [51, 101]], p.surface, p.ink, 3);
  } else if (symbol === 'vault') {
    shape(g, [[31, 47], [155, 24], [170, 115], [54, 138]], p.accent, p.ink, 5);
    oval(g, 104, 84, 35, 34, p.surface, p.ink, 5, -.35);
    line(g, [[82, 99], [122, 67], [104, 84], [128, 98]], p.ink, 6);
  } else {
    shape(g, [[25, 127], [43, 54], [105, 32], [169, 74], [191, 119]], p.surface, p.ink, 5);
    shape(g, [[43, 114], [57, 68], [101, 51], [142, 75], [156, 102]], p.accent, p.ink, 3);
    oval(g, 77, 88, 22, 26, p.ground, p.ink, 5, .48);
    shape(g, [[105, 86], [133, 78], [160, 94], [127, 101]], p.ink);
    const dx = phase * (state === 'held' ? -11 : 18);
    shape(g, [[118 + dx, 89], [147 + dx, 83], [183 + dx, 98], [143 + dx, 109]], p.surface, p.ink, 3);
  }
  const bad = ['held', 'lost', 'draw'].includes(state);
  shape(g, [[149, 20], [171, 17], [178, 35], [155, 38]], bad ? p.danger : p.success, p.ink, 2);
  line(g, bad ? [[155, 23], [172, 32]] : [[155, 26], [162, 32], [172, 22]], p['on-accent'], 3);
}

function actor({ ctx: g, palette: p }, { at, size: h, facing, role, pose, from, phase, talking }) {
  g.translate(at.x, at.y);
  g.scale(h * facing, h);
  const work = (phase < .5 ? from : pose) !== 'idle';
  const coat = role === 'caller' ? p.accent : p.mid;
  shape(g, [[-.15, -.42], [.14, -.41], [.19, 0], [.045, 0], [-.02, -.26], [-.07, 0], [-.2, 0]], p.ink);
  shape(g, [[-.19, -.68], [.11, -.75], [.21, -.43], [-.17, -.34]], coat, p.ink, .03);
  shape(g, [[-.13, -.66], [.05, -.72], [.12, -.61], [-.12, -.48]], p.ground);
  const hand = work ? [.31, -.69] : [.24, -.41];
  shape(g, [[.06, -.67], [.2, -.62], hand, [hand[0] + .055, hand[1] + .045], [.18, -.45]], coat, p.ink, .022);
  oval(g, ...hand, .048, .037, p.surface, p.ink, .015);
  shape(g, [[-.113, -.9], [.054, -.958], [.145, -.841], [.08, -.72], [-.087, -.745]], p.surface, p.ink, .025);
  shape(g, [[-.142, -.865], [-.1, -.975], [.094, -.962], [.141, -.886], [.071, -.859]], p.ink);
  line(g, [[.024, -.82], [.076, -.84]], p.ink, .021);
  line(g, [[.06, -.766], [.09, talking ? -.794 : -.772]], p.accent, .012);
  return { bounds: { x: at.x - h * .22, y: at.y - h * .98, width: h * .5, height: h * .98 },
    face: { x: at.x - h * .11, y: at.y - h * .9, width: h * .22, height: h * .16 },
    hand: { x: at.x + facing * h * hand[0], y: at.y + h * hand[1] } };
}

export const painters = {
  'dispatch-room': room, 'dispatch-machine': machine, caller: actor, clerk: actor,
  'record-backing': ({ ctx: g, palette: p }, { box: b }) =>
    shape(g, [[b.x - 6, b.y + 4], [b.right - 1, b.y - 7], [b.right + 8, b.bottom + 8], [b.x + 2, b.bottom + 10]], p.ink),
  'pendant-light': ({ ctx: g, palette: p }, { at: { x, y }, anchors, floor, size }) => {
    g.globalAlpha = .48;
    shape(g, [[x - 10, y], [x + 15, y], [x + size * .55, floor], [x - size * .34, floor]], p.surface);
    g.globalAlpha = 1;
    line(g, [[x - 7, anchors.from.y], [x, y]], p.ink, 3);
    shape(g, [[x - 8, y - 7], [x + 10, y - 8], [x + 19, y + 3], [x - 16, y + 4]], p.accent, p.ink, 2);
  },
  'wall-receiver': ({ ctx: g, palette: p }, { at: { x, y }, size: s, state }) =>
    shape(g, [[x - s * .45, y], [x + s * .47, y - 2], [x + s * .35, y + s], [x - s * .5, y + s]], state === 'ringing' ? p.accent : p.mid, p.ink, 3),
};
