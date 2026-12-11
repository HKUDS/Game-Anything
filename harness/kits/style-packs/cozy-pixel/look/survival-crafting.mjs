import { line, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#263449', cliff = '#587c91', snow = '#edf3d8', shade = '#a4c9cc';
const spruce = '#315e61', moss = '#568477', timber = '#9d5c41', cut = '#f3bb71', fire = '#ffd475';

const sprite = [
  '....iii....', '...irrii...', '..irrrrri..', '..irffiri..', '...ifffi...',
  '..iiiiii...', '.ibbbbiib..', '.ibbbbiib..', '..ibbbbi...', '..iiiiii...',
  '..ii..ii...', '..ii..ii...',
];
const colors = { i: ink, r: '#d76d55', f: '#f7d2a9', b: '#52918d' };
const prop = (draw) => ({ ctx }, { at, size, ...d }) => {
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  draw(ctx, { ...d, at, size });
};
const box = (g, x, y, w, h, color) => {
  rect(g, x, y, w, h, ink);
  rect(g, x + 4, y + 4, w - 8, h - 8, color);
};
const shadow = (g, w, y = 0) => {
  rect(g, -w / 2, y, w, 9, '#436e784d');
  rect(g, -w / 2 + 8, y - 5, w - 16, 18, '#436e784d');
};
function pine(g, x, y, h) {
  rect(g, x - h * .06, y - h * .22, h * .12, h * .22, ink);
  for (let n = 0; n < 9; n++) {
    const half = h * (.07 + (n % 3) * .067 + n * .025);
    rect(g, x - half, y - h + n * h / 10, half * 2, h / 10 + 1, n < 5 ? moss : spruce);
    if (n % 3 === 1) rect(g, x - half, y - h + n * h / 10, half * 1.25, h * .045, snow);
  }
}
function landscape({ ctx: g }, { bounds: { width: w, height: h }, variant }) {
  rect(g, 0, 0, w, h, '#86b8bf');
  const r = rng(708);
  const sun = w * .69, y = h * .195, d = Math.min(w, h) * .078;
  rect(g, sun - d, y - d * .64, d * 1.8, d * 1.4, '#ffe7a1');
  rect(g, sun - d * .75, y - d, d * 1.3, d * 2, '#ffe7a1');
  for (let i = 0; i < 14; i++) {
    const x = r() * w, mid = h * (.19 + r() * .26), width = w * (.09 + r() * .19);
    for (let j = 0; j < 16; j++) {
      const span = width * (j + 1) / 16;
      rect(g, x - span, mid + j * h * .013, span * 2, h * .013 + 2, j < 4 ? '#bad6d0' : cliff);
    }
  }
  const bank = [[0, h * .44], [w * .22, h * .48], [w * .52, h * .39], [w * .79, h * .44],
    [w, h * .37], [w, h], [0, h]];
  shape(g, bank, '#90bcbf');
  shape(g, [[0, h * .61], [w * .36, h * .53], [w * .65, h * .565], [w, h * .51], [w, h], [0, h]], snow);
  for (let i = 0; i < 140; i++) {
    const x = r() * w, y = h * (.52 + r() * .48);
    rect(g, x, y, (2 + r() * 22) * (.35 + y / h), 2 + i % 3, i % 7 ? '#b1cbc3' : '#fffbed');
  }
  for (let i = 0; i < 30; i++) {
    const x = r() * w, y = h * (.465 + r() * .08);
    if (variant === 'pine') pine(g, x, y, h * (.027 + r() * .06));
    else rect(g, x, y, 10 + i % 28, 6 + i % 9, variant === 'salt' ? snow : cliff);
  }
  for (const [x, y, s] of [[.04, .85, .12], [.94, .82, .1], [.015, .94, .19], [.99, .96, .16]]) {
    if (variant === 'pine') pine(g, x * w, y * h, s * h);
    else box(g, x * w - s * h / 2, y * h - s * h / 3, s * h, s * h / 3, shade);
  }
}

export const painters = {
  'camp-terrain': landscape,
  'camp-weather': ({ ctx: g, time, viewport: { w, h } }, d) => {
    const random = rng(102);
    for (let i = 0; i < 36; i++) {
      const x = ((random() * w + time * (31 + i % 4 * 12) * d.direction) % w + w) % w;
      const y = h * (.32 + random() * .52);
      if (d.state === 'sheltered' && Math.abs(x - w / 2) < 100 * d.size) continue;
      rect(g, x, y, (8 + i % 5 * 3) * d.size, 2 * d.size, i % 4 ? '#ffffff87' : '#668f9b83');
    }
  },
  'camp-shelter': prop((g, { state }) => {
    shadow(g, 244, -2);
    shape(g, [[-113, -11], [-71, -100], [-33, -100], [-33, -119], [36, -119], [112, -28], [112, 3], [1, 20], [-113, 8]], ink);
    shape(g, [[-104, -10], [-59, -98], [-7, -14], [0, 12], [-104, 1]], '#ce7952');
    shape(g, [[-53, -101], [34, -111], [103, -27], [-6, -14]], '#f2bf74');
    shape(g, [[-5, -10], [103, -23], [103, -2], [4, 12]], '#a9604d');
    for (let i = 0; i < 8; i++) rect(g, -46 + 8 * i, -95 + i * 10, 62, 5, i % 3 ? '#ffd48d' : '#e6a063');
    box(g, -62, -52, 30, 53, state === 'lost' ? cliff : '#43374c');
    rect(g, 51, -48, 23, 20, ink);
    rect(g, 55, -45, 15, 13, state === 'lost' ? '#7399a3' : fire);
    rect(g, 62, -45, 3, 13, ink);
  }),
  'camp-stock': prop((g, { rules: S }) => {
    for (let i = 0; i < S.wood; i++) box(g, -109 + 5 * i, 24 - 9 * i, 38, 13, cut);
    for (let i = 0; i < S.fiber; i++) box(g, -62 + 12 * i, 18 - i % 2 * 7, 11, 20, moss);
  }),
  'camp-source': prop((g, { id, count, content }) => {
    shadow(g, 105);
    if (id === 'haul') {
      box(g, -45, -45, 90, 49, count ? '#906044' : cliff);
      rect(g, -48, -44, 96, 7, shade);
      rect(g, -39, -51, 78, 7, snow);
      box(g, -14, -31, 29, 33, count ? cut : ink);
    } else if (id === 'wood') {
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = (i % 3) * 24 - 42, y = -7 - Math.floor(i / 3) * 17;
        box(g, x, y - 24, 46, 24, timber);
        box(g, x + 27, y - 24, 21, 24, cut);
        rect(g, x + 33, y - 17, 7, 7, timber);
      }
    } else {
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = -36 + i * 15;
        rect(g, x, -42 + i % 2 * 9, 6, 42 - i % 2 * 9, spruce);
        rect(g, x - 7, -40, 9, 11, moss);
        rect(g, x + 4, -31, 11, 9, shade);
        rect(g, x - 3, -15, 12, 6, cut);
      }
    }
    if (content.visual.symbol === 'mineral-fiber' && id === 'fiber' && count) rect(g, -41, -14, 82, 5, snow);
  }),
  'camp-screen': prop((g, { state, rules }) => {
    shadow(g, 117);
    for (let i = 0; i < 6; i++) {
      const y = (rules.screen === 1 ? i : 5 - i) * -4;
      const x = -56 + 19 * i;
      if (state === 'unbuilt') rect(g, x, y - 25, 5, 27, timber);
      else {
        box(g, x, y - 63, 21, 64, timber);
        rect(g, x + 6, y - 60, 9, 6, snow);
        rect(g, x + 6, y - 48, 3, 41, cut);
      }
    }
    rect(g, -59, -24, 115, 5, ink);
  }),
  'camp-mat': prop((g, { state }) => {
    shape(g, [[-61, 1], [33, -13], [61, 8], [-33, 23]], state === 'built' ? '#c38262' : shade, ink, 2);
    if (state === 'built') for (let i = -40; i < 39; i += 10) rect(g, i, 4 - i * .11, 11, 8, i % 20 ? cut : snow);
  }),
  'camp-hearth': prop((g, { state, time }) => {
    shadow(g, 86);
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9;
      box(g, Math.cos(angle) * 31 - 6, Math.sin(angle) * 10 - 5, 14, 11, shade);
    }
    rect(g, -17, -8, 34, 8, timber);
    if (state === 'unlit') return;
    const rise = state === 'warm' ? 16 : 0;
    rect(g, -15, -23, 30, 22, '#e67850');
    rect(g, -8, -36 - rise, 16, 33 + rise, cut);
    rect(g, Math.floor(time * 12) % 2 * 5 - 5, -30, 9, 22, fire);
  }),
  'camp-flag': prop((g, { direction }) => {
    rect(g, -29, 12, 5, 48, ink);
    g.translate(-27, 13);
    g.scale(direction, 1);
    rect(g, 0, 0, 43, 7, '#c45a57');
    rect(g, 0, 7, 34, 7, '#c45a57');
  }),
  'camp-worker': prop((g, { stride, pose }) => {
    shadow(g, 43);
    pixelCel(g, sprite, colors, -27, pose === 'fail' ? -68 : -84, 6);
    if (pose !== 'fail') rect(g, 11, -31 - Math.abs(stride), 15, 7, pose === 'celebrate' ? fire : '#52918d');
  }),
  'camp-rest': prop((g) => {
    box(g, -43, -36, 31, 19, timber);
    rect(g, -38, -30, 22, 4, cut);
  }),
  'camp-night': prop((g, { state, strength }) => {
    g.globalAlpha = strength;
    rect(g, -54, -22, 108, 32, state === 'warm' ? '#ffcc6860' : '#567d9560');
  }),
  'camp-outcome': ({ ctx: g, viewport: { w, h } }, { state }) => {
    if (state === 'lost') rect(g, 0, 0, w, h, '#253a5d59');
  },
  presentation: prop((g, { state, easedPhase, anchors, at, size, kind }) => {
    const color = state === 'lost' || state === 'failed' ? '#96c5eb' : fire;
    if (kind === 'transfer') {
      const x = (anchors.from.x - at.x) * (1 - easedPhase) / size;
      const y = (anchors.from.y - at.y) * (1 - easedPhase) / size - Math.sin(easedPhase * Math.PI) * 20;
      box(g, x - 9, y - 8, 19, 15, color);
    } else for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const radius = 18 + 28 * easedPhase;
      rect(g, Math.cos(angle) * radius, Math.sin(angle) * radius * .6, 7, 6, color);
    }
  }),
};
