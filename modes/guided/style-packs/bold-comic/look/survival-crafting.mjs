import { halftone, line, oval, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#19263d', sky = '#9bcbd2', snow = '#eefbdf', ice = '#62a5b8', navy = '#2d647e';
const gold = '#ffce54', coral = '#df6750', red = '#af423d', teal = '#438879';
const prop = (draw) => ({ ctx }, d) => {
  ctx.translate(d.at.x, d.at.y);
  ctx.scale(d.size, d.size);
  ctx.lineJoin = 'round';
  draw(ctx, d);
};
const outlined = (g, points, fill, weight = 4) => shape(g, points, fill, ink, weight);
function peaks(g, points, color, w, h) {
  outlined(g, [...points, [w, h], [0, h]], color, 3);
}
function slashTree(g, x, y, h, color) {
  const w = h * .3;
  shape(g, [[x, y - h], [x + w * .4, y - h * .52], [x + w * .15, y - h * .55],
    [x + w, y - h * .12], [x + w * .14, y - h * .24], [x + w * .08, y], [x - w * .1, y],
    [x - w * .16, y - h * .17], [x - w, y - h * .07], [x - w * .4, y - h * .53], [x - w * .6, y - h * .43]], color);
}
function burst(g, x, y, radius, color) {
  outlined(g, Array.from({ length: 24 }, (_, i) => {
    const angle = i * Math.PI / 12;
    const size = (i % 2 ? .65 : 1 + i % 5 * .07) * radius;
    return [x + Math.cos(angle) * size, y + Math.sin(angle) * size * .72];
  }), color, 2);
}

export const painters = {
  'camp-terrain': ({ ctx: g }, { bounds, variant }) => {
    const { width: w, height: h } = bounds;
    rect(g, 0, 0, w, h, sky);
    oval(g, w * .68, h * .205, h * .079, h * .079, '#f9d97c', ink, 2);
    halftone(g, { x: 0, y: h * .08, width: w, height: h * .42 }, '#417ca074',
      { step: 9, radius: 1.4, mask: (x, y) => y < h * (.20 + .12 * Math.sin(x / w * 5)) });
    const ridge = [[0, h * .40], [w * .16, h * .22], [w * .25, h * .32], [w * .34, h * .28],
      [w * .44, h * .39], [w * .55, h * .32], [w * .71, h * .39], [w * .87, h * .22], [w, h * .34]];
    peaks(g, ridge, navy, w, h);
    for (const i of [1, 3, 5, 7]) {
      const [x, y] = ridge[i];
      shape(g, [[x, y], [x + w * .052, y + h * .064], [x + w * .012, y + h * .048],
        [x - w * .008, y + h * .071], [x - w * .036, y + h * .055]], snow);
    }
    peaks(g, [[0, h * .46], [w * .24, h * .41], [w * .51, h * .52], [w * .74, h * .39], [w, h * .48]], ice, w, h);
    const bank = [[0, h * .58], [w * .27, h * .535], [w * .51, h * .568], [w * .8, h * .50], [w, h * .46]];
    peaks(g, bank, snow, w, h);
    const rand = rng(122);
    for (let i = 0; i < 112; i++) {
      const x = rand() * w, y = h * (.55 + rand() * .43), span = 5 + rand() * 33;
      if (Math.abs(x - w / 2) < w * .19 && y < h * .71) continue;
      shape(g, [[x, y], [x + span, y - 4], [x + span * .84, y], [x - 3, y + 2]], i % 7 ? '#82babc62' : navy);
    }
    for (let i = 0; i < 25; i++) {
      const x = rand() * w, y = h * (.43 + rand() * .09);
      if (variant === 'pine') slashTree(g, x, y, h * (.022 + rand() * .074), '#306277');
      else shape(g, [[x - 12, y], [x - 5, y - 14], [x + 4, y - 12], [x + 14, y]], variant === 'salt' ? snow : navy);
    }
    for (const [x, y, s] of [[.015, .96, .24], [.075, .86, .145], [.975, .96, .21], [.922, .83, .13]]) {
      if (variant === 'pine') slashTree(g, x * w, y * h, h * s, ink);
      else shape(g, [[x * w - 34, y * h], [x * w - 8, y * h - h * s / 3],
        [x * w + 11, y * h - h * s / 2], [x * w + 31, y * h]], ink);
    }
  },
  'camp-weather': ({ ctx: g, viewport: { w, h }, time }, d) => {
    const rand = rng(68);
    for (let i = 0; i < 33; i++) {
      const x = ((rand() * w + time * (24 + i % 5 * 9) * d.direction) % w + w) % w;
      const y = (.29 + rand() * .67) * h;
      if (d.state === 'sheltered' && Math.abs(x - w / 2) < 109 * d.size) continue;
      const length = (19 + i % 6 * 10) * d.size * d.direction;
      shape(g, [[x, y - 1], [x + length, y - 5], [x + length * .86, y]], i % 6 ? '#f9fff5a1' : '#204b755e');
    }
  },
  'camp-shelter': prop((g, { state }) => {
    shape(g, [[-124, 13], [-74, 35], [119, 5], [128, -12], [32, -10]], '#45789b72');
    outlined(g, [[-116, 6], [-53, -113], [26, -129], [112, -30], [106, -5], [4, 23]], coral, 5);
    outlined(g, [[-53, -113], [26, -129], [112, -30], [2, -15]], '#ee9253', 5);
    outlined(g, [[2, -15], [112, -30], [106, -5], [4, 23]], red, 4);
    outlined(g, [[-55, -94], [-93, 5], [-28, 13], [3, -10]], state === 'lost' ? navy : ink, 3);
    outlined(g, [[-55, -94], [-44, -34], [-27, 11], [-3, -11]], gold, 3);
    for (let i = 0; i < 6; i++) line(g, [[-21 + i * 7, -104 - i], [17 + i * 10, -29 - i]], '#ffca6bab', 2);
    outlined(g, [[51, -51], [75, -54], [91, -41], [65, -37]], state === 'lost' ? ice : gold, 4);
    line(g, [[-53, -113], [-128, 16]], ink, 2);
    line(g, [[26, -129], [129, -2]], ink, 2);
  }),
  'camp-stock': prop((g, { rules: S }) => {
    for (let i = 0; i < S.wood; i++) {
      const x = -101 + i * 5, y = 23 - i * 9;
      outlined(g, [[x - 4, y], [x - 2, y - 10], [x + 36, y - 11], [x + 40, y]], '#b47749', 2.5);
      oval(g, x + 38, y - 5, 6, 6, gold, ink, 2);
    }
    for (let i = 0; i < S.fiber; i++) {
      const x = -62 + i * 12;
      outlined(g, [[x, 25], [x - 9, 2], [x + 3, 8], [x + 9, -1], [x + 6, 25]], teal, 2);
    }
  }),
  'camp-source': prop((g, { id, count, content }) => {
    shape(g, [[-52, 6], [-24, 16], [53, 9], [65, 2], [3, -7]], '#477c9d61');
    if (id === 'haul') {
      outlined(g, [[-45, 3], [-47, -42], [14, -53], [44, -40], [44, -4]], count ? '#e2ac69' : ice);
      outlined(g, [[-49, -42], [10, -63], [48, -41], [-7, -26]], count ? coral : navy);
      outlined(g, [[11, -24], [30, -28], [33, -5], [12, -1]], count ? gold : ink, 3);
    } else if (id === 'wood') {
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = -43 + i * 16, y = i % 3 * -5;
        outlined(g, [[x - 7, y - 2], [x - 6, y - 21], [x + 29, y - 37], [x + 36, y - 31],
          [x + 33, y - 20], [x + 4, y + 2]], '#a86a46', 3);
        oval(g, x, y - 9, 9, 11, gold, ink, 3, .25);
        line(g, [[x + 1, y - 13], [x - 2, y - 5]], red, 2);
      }
    } else {
      const leaf = content.visual.symbol === 'mineral-fiber' ? ice : teal;
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = -41 + i * 15, y = i % 3 * -6;
        outlined(g, [[x - 3, y], [x - 11, y - 27], [x - 5, y - 20], [x - 3, y - 45],
          [x + 6, y - 27], [x + 15, y - 38], [x + 13, y - 15], [x + 5, y]], leaf, 3);
        line(g, [[x - 4, y - 11], [x + 8, y - 15]], gold, 3);
      }
    }
  }),
  'camp-screen': prop((g, { state, rules }) => {
    const tilt = rules.screen === 1 ? 1 : -1;
    for (let i = 0; i < 6; i++) {
      const x = -58 + i * 20, y = tilt * i * 3;
      if (state === 'unbuilt') line(g, [[x, y], [x + 3, y - 34]], ink, 4);
      else outlined(g, [[x, y + 4], [x + 3, y - 65], [x + 19, y - 71], [x + 18, y - 2]],
        i % 2 ? '#bd7a53' : '#e6ad66', 3);
    }
    line(g, [[-58, -26], [58, -26 + tilt * 16]], ink, 5);
  }),
  'camp-mat': prop((g, { state }) => {
    outlined(g, [[-61, 2], [31, -13], [61, 9], [-34, 23]], state === 'built' ? gold : ice, 3);
    if (state === 'built') for (let i = 0; i < 8; i++) line(g, [[-53 + i * 12, 4 - i * 2], [-30 + i * 12, 18 - i * 1.6]], red, 2.8);
  }),
  'camp-hearth': prop((g, { state }) => {
    outlined(g, [[-44, 3], [-25, -12], [23, -13], [45, 1], [25, 13], [-26, 15]], navy);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      oval(g, Math.cos(a) * 32, Math.sin(a) * 10, 8, 5, ice, ink, 2);
    }
    line(g, [[-14, -5], [17, -7]], coral, 7);
    if (state !== 'unlit') outlined(g, [[-22, -5], [-16, -24], [-6, -18], [1, state === 'warm' ? -51 : -38], [18, -22], [23, -6], [7, 0]], gold, 3);
  }),
  'camp-flag': prop((g, { direction }) => {
    line(g, [[-29, 58], [-30, 11]], ink, 4);
    g.translate(-29, 10);
    g.scale(direction, 1);
    outlined(g, [[0, 1], [49, 8], [37, 14], [42, 22], [0, 15]], coral, 3);
  }),
  'camp-worker': prop((g, { pose, stride, reach }) => {
    const lean = pose === 'fail' ? 8 : 0;
    oval(g, 1, 2, 26, 5, '#193b5570');
    line(g, [[-8, -35], [-10 + stride, -4], [-19 + stride, -2]], ink, 8);
    line(g, [[7, -37], [10 - stride, -3], [21 - stride, -2]], ink, 8);
    outlined(g, [[-12, -64 + lean], [12, -68 + lean], [23, -42], [11, -24], [-25, -28], [-23, -49]], teal);
    outlined(g, [[-13 + lean, -74 + lean], [-2 + lean, -90 + lean], [10 + lean, -85 + lean],
      [21 + lean, -71 + lean], [13 + lean, -59 + lean], [0 + lean, -62 + lean]], coral, 4);
    outlined(g, [[1 + lean, -76 + lean], [16 + lean, -73 + lean], [14 + lean, -63 + lean], [4 + lean, -66 + lean]], '#f9d2a4', 2);
    line(g, [[-4, -61], [18, -56], [31, -61]], gold, 5);
    line(g, [[13, -55], [23, -45], [31 + reach * .4, pose === 'celebrate' ? -77 : -43 - reach]], ink, 6);
  }),
  'camp-rest': prop((g) => outlined(g, [[-42, -33], [-18, -39], [-9, -28], [-13, -16], [-37, -18]], '#b88351', 3)),
  'camp-night': prop((g, { state, strength }) => {
    g.globalAlpha = strength;
    burst(g, 0, -20, 65, state === 'warm' ? '#ffdc764d' : '#73acdb4d');
  }),
  'camp-outcome': ({ ctx: g, viewport: { w, h } }, { state }) => {
    if (state === 'lost') rect(g, 0, 0, w, h, '#26396751');
  },
  presentation: prop((g, { kind, easedPhase, state, anchors, at, size }) => {
    if (kind === 'transfer') {
      const x = (anchors.from.x - at.x) * (1 - easedPhase) / size;
      const y = (anchors.from.y - at.y) * (1 - easedPhase) / size - Math.sin(easedPhase * Math.PI) * 24;
      outlined(g, [[x - 12, y - 2], [x + 2, y - 13], [x + 15, y - 5], [x, y + 5]], gold, 2.5);
      line(g, [[x - 22, y + 2], [x - 11, y + 1]], ink, 2);
    } else burst(g, 0, 0, 16 + easedPhase * 10, state === 'lost' || state === 'failed' ? ice : gold);
  }),
};
