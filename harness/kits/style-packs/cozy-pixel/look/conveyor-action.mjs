import { line, oval, pixelCel, rect, shape } from '../../_shared/draw.mjs';
import { backdrop, dial, lamp, miss, parcel, prop, tally, worker } from '../../_shared/conveyor-art.mjs';

const ink = '#292b36', chalk = '#fff1ce', timber = '#966447', dark = '#48384a', brass = '#e8b461';
const bands = ['#85aa87', '#e5ad58', '#d88077'];
const apple = ['   LL  ', '  oLL  ', ' OOOOO ', 'OoOORRO', 'OOORRRO', ' OORRO ', '  OOO  '];

export const painters = {
  'conveyor-floor'({ ctx: g }, d) {
    const { width: w, height: h } = d.bounds, y = d.horizon;
    if (backdrop(g, d, '#775a58')) return;
    rect(g, 0, 0, w, y, '#775a58');
    for (let x = 0; x < w; x += 124) {
      rect(g, x + 12, y - 108, 96, 76, dark);
      rect(g, x + 19, y - 101, 82, 57, '#bfac86');
      rect(g, x + 58, y - 101, 5, 57, timber);
      rect(g, x + 19, y - 75, 82, 5, timber);
      rect(g, x + 110, 0, 9, y, '#5e4850');
    }
    rect(g, 0, y, w, h - y, '#ac8063');
    for (let a = 0; a < 7; a++) {
      const row = y + (h - y) * (a / 7) ** 1.36;
      rect(g, 0, row, w, 3, '#795744');
      for (let x = (a % 2) * 44; x < w; x += 107) rect(g, x, row, 3, (h - y) / 7, '#93684e');
    }
    rect(g, 0, h - 13, w, 13, dark);
  },
  'conveyor-belt'({ ctx: g }, { box: { x, y, width: w, height: h }, phase }) {
    rect(g, x + 6, y + h, w, h * .69, '#533c4d60');
    rect(g, x, y - 4, w + 5, h + 7, ink);
    rect(g, x, y, w, h * .53, '#6a5f76');
    for (let t = phase % 16; t < w - 3; t += 16) rect(g, x + t, y, 3, h * .55, '#9d8892');
    rect(g, x, y + h * .53, w, h * .47, timber);
    rect(g, x, y + h * .56, w, 4, brass);
    for (let t = 9; t < w; t += 28) rect(g, x + t, y + h * .77, 4, 4, ink);
  },
  'conveyor-cutoff'({ ctx: g }, { box: { x, y, width, height }, state }) {
    rect(g, x, y, width, height, state === 'warning' ? '#fa8e7c' : '#f8cc73');
    for (let row = 0; row < height; row += 6) rect(g, x + (row % 12 ? width / 2 : 0), y + row, width / 2, 4, ink);
  },
  'conveyor-chute'({ ctx: g }, { points, width, state }) {
    line(g, points, ink, width + 8);
    line(g, points, state === 'active' ? bands[0] : state === 'queued' ? brass : '#6a5f76', width);
    const [[x, y], [u, v]] = points;
    for (let p = .1; p < .96; p += .15) {
      rect(g, x + (u - x) * p - 4, y + (v - y) * p, 8, 3, chalk);
    }
  },
  'conveyor-bin'({ ctx: g }, { box, variant, state, value }) {
    const { x, y, width: w, height: h } = box;
    if (state === 'back') {
      rect(g, x + 5, y - h * .18, w - 10, h * .34, ink);
      rect(g, x + 12, y - h * .14, w - 24, h * .2, dark);
      rect(g, x - 3, y + h - 7, w + 12, 13, '#48384a66');
      return;
    }
    rect(g, x, y, w, h, ink);
    rect(g, x + 4, y + 4, w - 8, h - 9, timber);
    for (let t = .23; t < .95; t += .21) {
      rect(g, x + 4, y + t * h, w - 8, 4, dark);
      rect(g, x + 4, y + t * h + 4, w - 8, 2, brass);
    }
    for (const dx of [7, w - 14]) rect(g, x + dx, y + 4, 7, h - 9, '#6b4a46');
    rect(g, x - 3, y - 3, w + 6, 8, bands[variant]);
    tally(g, box, value, ink, chalk);
  },
  'conveyor-hopper'({ ctx: g }, d) {
    prop(g, d);
    shape(g, [[-1.45,-1.2],[.64,-1.2],[.25,.15],[-1.45,.15]], timber, ink, .06);
    for (const y of [-.94, -.58, -.23]) rect(g, -1.45, y, 1.68, .055, dark);
    rect(g, -1.45, -1.23, 2.14, .12, brass);
  },
  'conveyor-gate'({ ctx: g }, d) {
    prop(g, d);
    rect(g, -.46, -.78, .92, 1.36, ink);
    rect(g, -.39, -.71, .78, 1.18, dark);
    rect(g, -.23, -.59, .46, .26, lamp(d.state, ['#a49ba0', bands[0], brass, bands[2]]));
    g.translate(0, .3);
    g.rotate(d.angle);
    rect(g, -.16, -.06, .32, .76, ink);
    rect(g, -.09, 0, .18, .65, brass);
  },
  'conveyor-dial'({ ctx: g }, d) {
    dial(g, { ...d, at: { ...d.at, r: d.at.r * .91 } }, [ink, chalk, timber, ...bands], 5);
  },
  'conveyor-payload'({ ctx: g }, d) {
    prop(g, d);
    const symbol = d.content.visual.symbol;
    if (symbol === 'apple') {
      pixelCel(g, apple, { L: '#9cb77d', O: '#d2534b', o: '#ffad77', R: '#a13642' }, -.5, -.59, 1 / 7);
      rect(g, -.07, -.61, .12, .23, ink);
    } else parcel(g, symbol, [ink, '#e6a25f', chalk], true);
    miss(g, d.state, chalk);
  },
  'conveyor-worker'({ ctx: g }, d) {
    worker(g, d);
    const handY = d.pose === 'celebrate' ? -.76 : d.pose === 'react' ? -.55 : -.28;
    const coat = ['#677f78', '#a76665', '#797da0'][d.variant];
    oval(g, 0, -.02, .28, .044, '#3e304c60');
    rect(g, -.2, -.39, .38, .31, dark);
    for (const x of [-.21, .05]) rect(g, x, -.1, .17, .1, ink);
    rect(g, -.22, -.65, .45, .35, coat);
    rect(g, -.13, -.55, .28, .25, '#ce9858');
    rect(g, .17, -.53, .14, .17, coat);
    rect(g, .26, handY, .13, -.38 - handY || .05, '#ebae7b');
    rect(g, -.14, -.88, .32, .26, '#e9a971');
    rect(g, -.19, -.96, .36, .14, coat);
    rect(g, -.24, -.85, .52, .06, ink);
    rect(g, .09, -.78, .045, .045, ink);
  },
  'conveyor-feedback'({ ctx: g }, { at, state, size, particleCount, easedPhase }) {
    const good = ['sorted', 'won'].includes(state);
    const color = good ? '#ffce79' : '#f89283';
    const { x, y } = at;
    for (let i = 0; i < particleCount; i++) {
      const a = i * Math.PI * 2 / particleCount, r = size * (.55 + easedPhase);
      rect(g, x + r * Math.cos(a), y + r * Math.sin(a), 5, 5, color);
    }
    rect(g, x - 14, y - 14, 28, 28, ink);
    line(g, good ? [[x-7,y],[x-2,y+5],[x+8,y-6]] : [[x-7,y-5],[x+7,y+5],[x,y],[x-7,y+5],[x+7,y-5]], color, 4);
  },
};
