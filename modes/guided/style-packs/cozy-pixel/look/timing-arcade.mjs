import { pixelCel, rect, shape, line } from '../../_shared/draw.mjs';

const ink = '#302133', plum = '#50304a', shade = '#714459', copper = '#b86b5c';
const dusk = '#d89171', paper = '#ffe2a8', gold = '#ffc057', rose = '#ed876e';
const tree = ['...22...', '..2222..', '.222212.', '22222111', '.221111.', '..1111..', '...33...', '...33...'];
const keeper = ['..33333...', '.3333333..', '.33333333.', '..2222....', '..2212....', '...222....',
  '..44444...', '.4444444..', '.44444444.', '..444444..', '..44444...', '..55555...', '..55.55...', '.555.555..'];
const celColors = { 1: '#624153', 2: '#ffc68f', 3: '#e2856c', 4: '#654d69', 5: ink };
const lamps = (state) => ['ready', 'hit', 'won'].includes(state) ? gold : state === 'lost' || state === 'miss' ? rose : '#d59b71';
const panel = (c, b, fill) => {
  rect(c, b.x, b.y, b.width, b.height, ink);
  rect(c, b.x + 3, b.y + 3, b.width - 6, b.height - 6, fill);
};

function landscape({ ctx: c }, { bounds: { width: w, height: h }, variant }) {
  rect(c, 0, 0, w, h, plum);
  const sun = w * .79;
  for (let i = 0; i < 10; i++) {
    const radius = Math.round(Math.sin((i + .5) / 10 * Math.PI) * h * .075);
    rect(c, sun - radius, h * .147 + i * h * .012, 2 * radius, Math.ceil(h * .012), dusk);
  }
  for (let i = 0; i < 32; i++) rect(c, (i * 179 + 37) % w, h * .035 + (i * 29 % Math.round(h * .36)), i % 5 ? 2 : 5, 2, '#a66e75');
  for (let row = 0; row < 4; row++) {
    const y = h * (.38 + .12 * row);
    const pitch = 3 + row * 2;
    for (let x = -15; x < w + 32; x += pitch * 9) {
      const top = Math.round((y + Math.sin(x / (82 + row * 16) + row) * (16 + row * 4)) / 4) * 4;
      rect(c, x, top + pitch * 5, pitch * 9, h - top, [shade, '#604358', plum, '#3f2b43'][row]);
      if (variant === 'lantern') pixelCel(c, tree, { 1: plum, 2: row ? '#8f5961' : '#a4696e', 3: ink }, x, top, pitch);
      else {
        rect(c, x, top + 5, pitch * 6, pitch * 5, shade);
        rect(c, x + pitch, top + pitch * 2, pitch * 2, 3, copper);
      }
    }
  }
}

function station({ ctx: c }, { box: b, pivot, variant }) {
  panel(c, { x: b.x + 8, y: b.y + 12, width: b.width, height: b.height }, '#342338');
  panel(c, b, '#593b50');
  panel(c, { x: b.x + 16, y: b.y + 29, width: b.width - 32, height: b.height - 60 }, '#432e44');
  for (let i = 0; i < b.width - 16; i += 18) {
    rect(c, b.x + 8 + i, b.y + 6, 12, 3, copper);
    rect(c, b.x + 8 + i, b.y + b.height - 10, 12, 3, shade);
  }
  rect(c, b.x + 5, b.y + 20, 8, b.height - 34, copper);
  rect(c, b.x + b.width - 13, b.y + 20, 8, b.height - 34, copper);
  if (variant !== 'relay') {
    rect(c, pivot.x - 14, pivot.y - 11, 28, 22, ink);
    rect(c, pivot.x - 8, pivot.y - 6, 16, 12, dusk);
    rect(c, pivot.x - 3, pivot.y - 3, 6, 6, paper);
  }
}

function instrument({ ctx: c }, { at: { x, y }, size: s, state, variant }) {
  const glow = lamps(state);
  rect(c, x - s * .43, y - s * .35, s * .86, s * .70, ink);
  rect(c, x - s * .33, y - s * .46, s * .66, s * .91, ink);
  rect(c, x - s * .36, y - s * .29, s * .72, s * .58, glow);
  rect(c, x - s * .28, y + s * .28, s * .56, s * .11, copper);
  rect(c, x - s * .27, y - s * .36, s * .54, s * .09, copper);
  if (variant === 'lantern') {
    rect(c, x - s * .22, y - s * .26, s * .07, s * .52, '#fff1ca');
    rect(c, x + s * .20, y - s * .27, s * .07, s * .54, copper);
    rect(c, x - s * .06, y - s * .12, s * .13, s * .30, '#fff1ca');
    rect(c, x - s * .11, y + s * .025, s * .24, s * .095, paper);
  } else {
    rect(c, x - s * .23, y - s * .23, s * .46, s * .46, plum);
    rect(c, x - s * .13, y - s * .13, s * .26, s * .26, paper);
    rect(c, x + s * .07, y - s * .16, s * .11, s * .09, copper);
  }
}

export const painters = {
  'timing-landscape': landscape,
  'timing-station': station,
  'timing-foreground': ({ ctx: c }, { bounds: { width: w, height: h }, state }) => {
    shape(c, [[0,h*.79],[w*.22,h*.835],[w*.35,h*.88],[w*.71,h*.88],[w*.87,h*.825],[w,h*.78],[w,h],[0,h]], ink);
    const glow = state === 'won' ? gold : state === 'lost' ? copper : shade;
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = w / 2 + side * (w * .13 + i * w * .079);
      rect(c, x - 6 - i * 2, h * (.882 + i * .018), 12 + i * 4, 4, glow);
    }
  },
  'timing-instrument': instrument,
  'timing-operator': ({ ctx: c }, { at: { x, y }, pose, size }) => {
    const pitch = Math.round(size / keeper.length);
    pixelCel(c, keeper, celColors, x - 5 * pitch, y - pitch * keeper.length + (pose === 'fail' ? 4 : 0), pitch);
    if (pose === 'work' || pose === 'celebrate') rect(c, x + 2 * pitch, y - (pose === 'work' ? 9 : 12) * pitch, pitch * 3, pitch, paper);
  },
  'timing-receipt': ({ ctx: c }, d) => {
    const { x, y } = d.at, s = d.size;
    rect(c, x - s * .44, y - s * .45, s * .88, s * .9, lamps(d.state === 'open' ? 'lost' : d.state));
    rect(c, x - s * .18, y - s * .31, s * .36, s * .61, d.state === 'hit' ? paper : plum);
  },
  'timing-link': ({ ctx: c }, { points, state, width }) => line(c, points, {track: copper, band: dusk, ready: gold, suspension: copper, receipt: shade}[state], width),
  'timing-meter': ({ ctx: c }, { box: b, target, samples, ticks, value, state }) => {
    panel(c, b, plum);
    rect(c, target.x, target.y, target.width, target.height, state === 'ready' ? gold : dusk);
    if (samples) line(c, samples, paper, 3);
    else {
      for (const x of ticks) rect(c, x, b.y + b.height - 8, 2, 4, dusk);
      rect(c, value - 3, b.y + 2, 6, b.height - 7, paper);
    }
  },
  'timing-marker': ({ ctx: c }, { at: { x, y }, state }) => {
    rect(c, x - 6, y - 3, 12, 6, lamps(state));
    rect(c, x - 3, y - 6, 6, 12, lamps(state));
  },
  'timing-tray': ({ ctx: c }, { box }) => panel(c, box, plum),
  'timing-payoff': ({ ctx: c }, { at: { x, y }, state, size, easedPhase, particleCount }) => {
    const reach = size * (.55 + easedPhase * .23);
    for (let i = 0, count = particleCount || 4; i < count; i++) {
      const a = i / count * Math.PI * 2 + Math.PI / 4;
      rect(c, x + Math.cos(a) * reach - 3, y + Math.sin(a) * reach - 3, i % 2 ? 6 : 8, i % 2 ? 6 : 8, lamps(state));
    }
  },
};
