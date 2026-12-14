import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

const ink = '#2c2438', sky = '#f1b982', gold = '#f4ca71', paper = '#fff2bb';
const lilac = '#9e7194', berry = '#aa4467', red = '#bd3852', navy = '#294968';
const blue = '#4b91aa', lime = '#c3d775';
const edge = (g, points, color, weight = 3) => shape(g, points, color, ink, weight);
function star(g, x, y, r, color, teeth = 8) {
  edge(g, Array.from({ length: teeth * 2 }, (_, i) => {
    const a = i * Math.PI / teeth;
    const length = i % 2 ? r * .6 : r * (1 + .17 * Math.sin(i * 8));
    return [x + Math.cos(a) * length, y + Math.sin(a) * length * .68];
  }), color, 2.6);
}
export const painters = {
  valley({ ctx: g }, { bounds: { width: w, height: h } }) {
    rect(g, 0, 0, w, h, sky);
    const x = w * .72, y = h * .22;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      shape(g, [[x, y], [x + Math.cos(a) * w * 2, y + Math.sin(a) * h * 2],
        [x + Math.cos(a + .14) * w * 2, y + Math.sin(a + .14) * h * 2]], '#fff4ba60');
    }
    for (const [base, peak, color] of [[.27, .135, lilac], [.39, .23, '#cd8191'], [.73, .48, '#dd9a64'], [.96, .82, berry]]) {
      edge(g, [[-8, h * base], [w * .12, h * (peak + .05)], [w * .3, h * peak],
        [w * .48, h * (base - .02)], [w * .72, h * (peak + .04)], [w + 10, h * base],
        [w + 10, h + 10], [-8, h + 10]], color, 3);
    }
    halftone(g, { x: 0, y: h * .48, width: w, height: h * .52 }, '#49294a38', {
      step: 9, radius: 1.35, mask: (x, y) => y > h * (.64 + .13 * Math.sin(x / w * 11)),
    });
  },
  current({ ctx: g }, { at, size, marks }) {
    for (const { x, y, width: w } of marks) {
      shape(g, [[x - w * .54, y + 3], [x - w * .17, y - 2], [x + w * .01, y + 5],
        [x + w * .53, y - 4], [x + w * .22, y + 6], [x - w * .14, y + 10]], paper);
    }
    line(g, [[at.x - size * .75, at.y], [at.x, at.y + 5], [at.x + size * .85, at.y - 2]], ink, 2.6);
  },
  waterway({ ctx: g }, { points, width }) {
    const bank = points.filter((_, i) => i % 5 === 0);
    line(g, bank, ink, width + 9);
    line(g, bank, navy, width + 2);
    line(g, bank.map(([x, y]) => [x - 4, y]), blue, width * .76);
  },
  roadway({ ctx: g }, { points, width, state }) {
    const road = state === 'road';
    line(g, points.map(([x, y]) => [x + 4, y + 7]), '#7c3f60', width + 5);
    line(g, points, ink, width + 5);
    line(g, points, road ? '#584456' : '#ebad72', width - 1);
    if (road) {
      g.setLineDash([21, 12]);
      line(g, points, gold, 3.4);
    }
  },
  dispatch({ ctx: g }, { points, variant }) {
    g.setLineDash([12, 7, 3, 7]);
    line(g, points, ink, 5.5);
    line(g, points, variant === 'rig' ? red : gold, 2.7);
  },
  tree({ ctx: g }, { at: { x, y }, size, variant }) {
    g.translate(x, y); g.scale(size, size);
    shape(g, [[-3, 3], [19, -1], [3, -13]], '#60365e70');
    line(g, [[-1, 3], [4, -22]], ink, 4);
    edge(g, variant === 'orchard' ? [[-17, -12], [-13, -31], [4, -36], [20, -26], [18, -12], [1, -9]]
      : [[-19, -6], [-10, -23], [-13, -25], [3, -49], [17, -21], [12, -22], [20, -12]], lilac);
    shape(g, [[3, -31], [-10, -13], [5, -16]], gold);
  },
  station({ ctx: g }, { at: { x, y }, size, variant }) {
    g.translate(x, y); g.scale(size, size);
    shape(g, [[-47, 0], [34, 11], [62, -3], [46, -24]], ink);
    edge(g, [[-43, -51], [24, -44], [23, 1], [-42, -1]], gold, 4);
    edge(g, [[24, -49], [49, -60], [47, -12], [23, 1]], berry, 4);
    edge(g, [[-54, -48], [-26, -76], [34, -81], [58, -57], [20, -38]], red, 4);
    shape(g, [[-22, -73], [12, -45], [20, -44], [-12, -74]], paper);
    edge(g, [[-20, -26], [-4, -25], [-4, 0], [-23, 0]], ink);
    edge(g, [[4, -31], [16, -31], [16, -17], [5, -17]], blue);
    if (variant === 'mill') star(g, -42, -15, 23, paper, 9);
    else edge(g, [[35, -83], [35, -106], [59, -95], [35, -91]], lime);
  },
  crossing({ ctx: g }, { at: { x, y }, size: w, state }) {
    g.translate(x, y);
    const box = [[-w * .51, -22], [w * .46, -25], [w * .53, 19], [-w * .47, 28]];
    shape(g, box.map(([x, y]) => [x + 5, y + 6]), ink);
    edge(g, box, state === 'built' ? lime : state === 'building' ? gold : paper, 4);
    halftone(g, { x: -w * .41, y: 7, width: w * .85, height: 14 }, '#62384b76', { step: 6, radius: 1.2 });
    for (let i = -1; i <= 1; i++) {
      const u = i * w * .25;
      shape(g, [[u - 6, -11], [u + 9, -13], [u + 6, 8], [u - 10, 9]], state === 'built' ? navy : ink);
    }
  },
  stockpile({ ctx: g }, { at: { x, y }, size, count, variant }) {
    g.translate(x, y); g.scale(size, size);
    shape(g, [[-41, 3], [40, 10], [46, 0], [-27, -6]], ink);
    for (let i = 0; i < count; i++) {
      const u = (i % 4) * 20 - 36, v = -Math.floor(i / 4) * 10;
      edge(g, [[u - 6, v], [u - 1, v - 17], [u + 13, v - 15], [u + 12, v - 2]],
        variant === 'near' ? paper : gold, 2.6);
      line(g, [[u + 8, v - 13], [u + 1, v - 5]], ink, 2);
    }
  },
  vehicle({ ctx: g, time }, { at: { x, y }, size, variant, state }) {
    g.translate(x, y); g.scale(size, size);
    shape(g, [[-32, 4], [31, 10], [37, 4], [18, -5]], ink);
    const rig = variant === 'rig';
    edge(g, [[-29, -7], [-22, -25], [-6, -27], [0, -18], [23, -23], [32, -10], [24, 2], [-26, 1]],
      rig ? red : variant === 'scout' ? lime : gold, 3.4);
    edge(g, [[-20, -22], [-8, -23], [-5, -15], [-23, -15]], paper, 2);
    if (rig) edge(g, [[5, -19], [14, -26], [24, -18], [22, -9], [5, -7]], navy, 2.7);
    else line(g, [[6, -12], [17, -18], [28, -15]], ink, 5);
    oval(g, -17, 0, 8, 7, paper, ink, 3); oval(g, 18, 0, 8, 7, paper, ink, 3);
    if (state !== 'idle') star(g, -7, -32, 5 + 2 * Math.sin(time * 6), gold, 5);
  },
  worker({ ctx: g, time }, { at: { x, y }, size, signal, state, variant }) {
    g.translate(x, y); g.scale(size, size);
    const step = state === 'walk' ? Math.sin(time * 11) * 3 : 0;
    shape(g, [[-3, -11], [-3 - step, 0], [-8 - step, 1], [0, -13]], ink);
    shape(g, [[3, -11], [7 + step, -1], [3 + step, 1], [-2, -9]], ink);
    edge(g, [[-6, -18], [6, -16], [4, -6], [-5, -7]], variant === 'scout-tech' ? lime : gold, 2);
    edge(g, [[-5, -24], [4, -24], [7, -19], [0, -17], [-5, -19]], paper, 1.9);
    line(g, [[-7, -24], [-1, -28], [8, -25]], berry, 2.4);
    if (signal) line(g, [[4, -15], [11, -17], [9, -23]], ink, 3.1);
  },
  portrait({ ctx: g }, { box: { width, height } }) { rect(g, 0, 0, width, height, lilac); },
  crest({ ctx: g }, { at: { x, y }, size, state }) {
    if (state === 'flooded') {
      const w = size / 2;
      edge(g, [[x - w, y - 2], [x - w * .62, y - 21], [x - 9, y - 8], [x + w * .45, y - 23],
        [x + w, y - 7], [x + w * 1.12, y + 12], [x + 5, y + 27], [x - w * .7, y + 18]], navy);
      line(g, [[x - w * .7, y + 1], [x - 5, y + 10], [x + w * .62, y]], paper, 3.2);
    }
    line(g, [[x - size * .49, y + 27], [x + size * .51, y + 24]], state === 'dry' ? lime : red, 5);
  },
  'order-response'({ ctx: g }, { at: { x, y }, easedPhase, state }) {
    g.globalAlpha = .87 - easedPhase * .42;
    star(g, x, y, 25 + 22 * easedPhase, state === 'flooded' ? red : gold, 10);
  },
  'crest-report'({ ctx: g }, { box: { width, height }, rows, font }) {
    const w = width / rows.length;
    rows.forEach((row, index) => {
      const x = index * w;
      edge(g, [[x + 3, 3], [x + w - 3, 3], [x + w - 3, height - 3], [x + 3, height - 3]], gold);
      for (const { lane, spill } of row) {
        const u = x + w * (.28 + .44 * lane), y = height * .42;
        line(g, [[u + 5, 5], [u - 1, y], [u + 2, height - 21]], blue, 8);
        star(g, u, y, 13, spill ? berry : lime, 6);
        line(g, spill ? [[u - 4, y - 4], [u + 4, y + 4], [u, y], [u + 4, y - 4], [u - 4, y + 4]]
          : [[u - 4, y], [u - 1, y + 3], [u + 4, y - 4]], ink, 2.3);
      }
      g.fillStyle = ink; g.font = '800 13px ' + font; g.textAlign = 'center';
      g.fillText(index + 1, x + w / 2, height - 9);
    });
  },
};
