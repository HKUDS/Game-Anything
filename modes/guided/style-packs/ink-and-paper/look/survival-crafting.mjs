import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const paper = '#f3e9cf', black = '#2b342b', wash = '#bdc1a7', forest = '#596455';
const moss = '#92976d', rust = '#9e472f', ochre = '#d7a867';
const prop = (draw) => ({ ctx }, d) => {
  ctx.translate(d.at.x, d.at.y);
  ctx.scale(d.size, d.size);
  ctx.lineCap = 'round';
  draw(ctx, d);
};
const hatch = (g, x, y, n, spacing, length, color = '#34473670') => {
  for (let i = 0; i < n; i++) line(g, [[x + i * spacing, y], [x + i * spacing - length * .65, y + length]], color, .9);
};
function pine(g, x, y, s, ink) {
  line(g, [[x - s * .045, y], [x, y - s]], ink, Math.max(1, s * .024));
  for (let i = 1; i < 9; i++) {
    const spread = i * s * .05;
    const rise = y - s + i * s * .097;
    line(g, [[x - spread, rise + spread * .43], [x - spread * .27, rise], [x, rise - spread * .49],
      [x + spread * .37, rise + spread * .18], [x + spread, rise + spread * .4]], ink, Math.max(1, s * .026));
  }
}

export const painters = {
  'camp-terrain': ({ ctx: g }, { bounds, variant }) => {
    const { width: w, height: h } = bounds;
    rect(g, 0, 0, w, h, paper);
    oval(g, w * .7, h * .20, h * .057, h * .057, '#d08b694c', '#a24f366a');
    const rand = rng(201);
    for (let i = 0; i < 3; i++) {
      const ridge = Array.from({ length: 21 }, (_, n) => [
        w * n / 20, h * (.34 + .048 * i - .075 * Math.sin(n * .4 + i * 3) - rand() * .033),
      ]);
      shape(g, [...ridge, [w, h], [0, h]], ['#c8c8b2', '#dad3b1', '#d9dfc2'][i]);
      line(g, ridge, ['#a8b39c', '#b7ab88', '#a3b096'][i], 1.3);
    }
    const bank = [[0, h * .58], [w * .21, h * .49], [w * .41, h * .533], [w * .73, h * .46], [w, h * .51]];
    shape(g, [...bank, [w, h], [0, h]], '#efe5c9');
    line(g, bank, '#9b9775', .9);
    for (let i = 0; i < 95; i++) {
      const x = rand() * w, y = (.52 + rand() * .48) * h;
      hatch(g, x, y, i % 5 + 1, 4, 1 + rand() * 4, '#857c523e');
    }
    for (let i = 0; i < 55; i++) {
      const x = rand() * w, y = h * (.39 + rand() * .10);
      if (variant === 'pine') pine(g, x, y, h * (.025 + rand() * .068), '#4553477d');
      else line(g, [[x - 8, y], [x - 3, y - 8], [x + 8, y - 5], [x + 14, y]], '#5866558f');
    }
    for (const [x, y, s] of [[.045, .92, .19], [.015, .81, .11], [.97, .99, .20], [.95, .84, .10]]) {
      if (variant === 'pine') pine(g, x * w, y * h, h * s, forest);
      else shape(g, [[x * w - 37, y * h], [x * w - 12, y * h - h * s / 3],
        [x * w + 12, y * h - h * s / 4], [x * w + 40, y * h]], wash, forest, 2);
    }
    paperGrain(g, bounds, 95, Math.min(14000, Math.ceil(w * h / 70)));
  },
  'camp-weather': ({ ctx: g, viewport: { w, h }, time }, d) => {
    const rand = rng(38);
    for (let i = 0; i < 22; i++) {
      const x = ((rand() * w + time * 23 * d.direction) % w + w) % w;
      const y = (.27 + rand() * .51) * h;
      if (d.state === 'sheltered' && Math.abs(x - w / 2) < 105 * d.size) continue;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 20 * d.direction, y - 3, x + (i % 4 * 8 + 22) * d.direction, y + 2);
      g.lineWidth = .8;
      g.strokeStyle = '#58685a64';
      g.stroke();
    }
  },
  'camp-shelter': prop((g, { state }) => {
    oval(g, 0, 9, 120, 18, '#8e856c30');
    shape(g, [[-106, 3], [-61, -108], [27, -123], [112, -24], [107, -4], [3, 18]], '#c89768', black, 2.4);
    shape(g, [[-61, -108], [27, -123], [112, -24], [4, -9]], '#d6b37e', black, 2);
    shape(g, [[-61, -106], [-91, 1], [-22, 12], [4, -9]], '#e2c38d', black, 2);
    shape(g, [[-60, -88], [-79, -4], [-21, 4]], state === 'lost' ? forest : black, black, 1);
    shape(g, [[-60, -88], [-36, -27], [-20, 3], [-46, -7]], '#dcaf79', black, 1);
    for (let i = 0; i < 12; i++) line(g, [[-50 + i * 7, -104 - i], [1 + i * 8, -19 - i * 1.1]], '#644b385e', .9);
    line(g, [[-61, -108], [-111, 14], [-115, 16]], black, 1);
    line(g, [[27, -123], [121, 8], [126, 10]], black, 1);
    oval(g, 61, -32, 10, 7, state === 'lost' ? wash : '#f2da90', black, 1.5, -.17);
  }),
  'camp-stock': prop((g, { rules: S }) => {
    for (let i = 0; i < S.wood; i++) {
      const y = 24 - 8 * i;
      line(g, [[-108 + i * 4, y], [-71 + i * 4, y]], black, 10);
      line(g, [[-108 + i * 4, y], [-71 + i * 4, y + 1]], ochre, 7);
      oval(g, -71 + i * 4, y, 4, 4, paper, black);
    }
    for (let i = 0; i < S.fiber; i++) hatch(g, -57 + i * 13, 9, 4, 3, 23, forest);
  }),
  'camp-source': prop((g, { id, count, content }) => {
    oval(g, 0, 4, 55, 9, '#8e856c25');
    if (id === 'haul') {
      shape(g, [[-44, 1], [-41, -34], [-6, -51], [37, -39], [44, 0]], wash, black, 2);
      shape(g, [[-51, -35], [-9, -57], [44, -42], [36, -33], [-12, -49]], '#cac2a1', black, 2);
      oval(g, 14, -11, 10, 13, count ? rust : black, black, 1.5);
      hatch(g, -30, -25, 8, 5, 19);
    } else if (id === 'wood') {
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = -39 + i * 16, y = i % 2 * -9;
        line(g, [[x, y - 3], [x + 24, y - 25]], black, 16);
        line(g, [[x, y - 3], [x + 24, y - 24]], moss, 12);
        oval(g, x, y - 3, 9, 7, ochre, black, 1.2, -.5);
        oval(g, x, y - 3, 4, 3, null, rust, .8);
      }
    } else {
      for (let i = 0; i < Math.min(count, 5); i++) {
        const x = -34 + i * 15;
        for (let j = 0; j < 5; j++) {
          const tip = x - 12 + j * 6;
          line(g, [[x, 0], [x + 1, -15], [tip, -36 - (i + j) % 4 * 4]], forest, 1.6);
          oval(g, tip, -38 - (i + j) % 4 * 4, 2, 5, content.visual.symbol === 'mineral-fiber' ? wash : moss);
        }
        line(g, [[x - 4, -12], [x + 5, -13]], rust, 2.5);
      }
    }
  }),
  'camp-screen': prop((g, { state, rules }) => {
    const tilt = rules.screen === 1 ? 1 : -1;
    if (state !== 'unbuilt') {
      shape(g, [[-58, -58], [53, -58 + 14 * tilt], [54, 9 + 14 * tilt], [-57, 9]], '#c4ac83', black, 2);
      for (let i = 0; i < 13; i++) line(g, [[-54, i * 4 - 49], [51, i * 4 - 53 + tilt * 14]], '#725944', 1);
      hatch(g, -46, -15, 12, 8, 19);
    }
    for (let i = 0; i < 4; i++) {
      const y = i * 4 * tilt, x = -57 + i * 36;
      line(g, [[x, y + 10], [x + 3, y - (state === 'unbuilt' ? 30 : 71)]], black, 3);
    }
  }),
  'camp-mat': prop((g, { state }) => {
    shape(g, [[-58, 4], [33, -13], [59, 7], [-34, 24]], state === 'built' ? ochre : '#d0c6a5', black, 1.5);
    if (state === 'built') for (let i = 0; i < 12; i++) line(g, [[-53 + i * 8, 4 - i * 1.45], [-31 + i * 8, 21 - i * 1.45]], rust, 1.2);
  }),
  'camp-hearth': prop((g, { state, time }) => {
    for (let i = 0; i < 11; i++) {
      const a = i * 6.283 / 11;
      oval(g, Math.cos(a) * 30, Math.sin(a) * 10, 6, 3.5, wash, forest, 1.1, a);
    }
    line(g, [[-14, -6], [15, -9]], black, 6);
    if (state === 'unlit') return;
    g.beginPath();
    g.moveTo(-18, -4);
    g.bezierCurveTo(-16, -23, 4, -18, 1, -37 - Math.sin(time * 3) * 5);
    g.bezierCurveTo(25, -25, 20, -9, 13, -4);
    g.fillStyle = ochre;
    g.fill();
    g.strokeStyle = rust;
    g.stroke();
  }),
  'camp-flag': prop((g, { direction }) => {
    line(g, [[-29, 59], [-30, 11]], black, 2);
    shape(g, [[-30, 12], [-30 + 47 * direction, 19], [-30 + 26 * direction, 29], [-30, 24]], rust, black, 1.1);
  }),
  'camp-worker': prop((g, { pose, stride }) => {
    const lean = pose === 'fail' ? 7 : 0;
    oval(g, 0, 2, 24, 4, '#514c3a47');
    line(g, [[-9, -31], [-6 + stride, -3], [-17 + stride, -1]], black, 6);
    line(g, [[6, -32], [11 - stride, -3], [19 - stride, -2]], black, 6);
    shape(g, [[-14, -62 + lean], [11, -68 + lean], [20, -36], [13, -25], [-19, -29]], moss, black, 2);
    hatch(g, -12, -45, 6, 4, 13);
    oval(g, 3 + lean, -73 + lean, 12, 13, ochre, black, 2, -.4);
    line(g, [[-10 + lean, -77 + lean], [16 + lean, -78 + lean]], rust, 4);
    line(g, [[-4, -61], [20, -65], [28, -57]], rust, 4);
    line(g, [[12, -56], [24, -46], [32, pose === 'celebrate' ? -72 : -43]], black, 3);
  }),
  'camp-rest': prop((g) => {
    oval(g, -23, -26, 17, 10, ochre, black, 1.5);
    hatch(g, -36, -29, 8, 3.5, 9);
  }),
  'camp-night': prop((g, { state, strength }) => {
    g.globalAlpha = strength;
    oval(g, 0, -12, 54, 27, state === 'warm' ? '#dbb35f64' : '#77948775');
  }),
  'camp-outcome': ({ ctx: g, viewport: { w, h } }, { state }) => {
    if (state === 'lost') rect(g, 0, 0, w, h, '#374b453a');
  },
  presentation: prop((g, { kind, phase, easedPhase, state, anchors, at, size }) => {
    const mark = state === 'lost' || state === 'failed' ? forest : rust;
    if (kind === 'transfer') {
      const x = (anchors.from.x - at.x) * (1 - easedPhase) / size;
      const y = (anchors.from.y - at.y) * (1 - easedPhase) / size;
      oval(g, x, y - 6, 11, 6, ochre, black, 1.4, -.5);
      hatch(g, x - 7, y - 10, 4, 4, 7);
    } else {
      g.globalAlpha = .62 + phase * .21;
      oval(g, 0, 0, 27 + easedPhase * 14, 15 + easedPhase * 8, null, mark, 2, -.14);
      hatch(g, -15, 18, 7, 4, 9, mark);
    }
  }),
};
