import { line, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#233f3e', moss = '#719871', turf = '#95b184', cream = '#f5e6b0', amber = '#e1a557';
const red = '#983e38', green = '#347569', stone = '#466c55';

function steps(g, x, y, w, h, fill) {
  const corner = Math.min(8, Math.floor(w / 5), Math.floor(h / 5));
  rect(g, x + corner, y, w - corner * 2, h, fill);
  rect(g, x, y + corner, w, h - corner * 2, fill);
}

export const painters = {
  'site-portrait'({ ctx }) { rect(ctx, 0, 0, 25, 25, '#9abb91'); },
  'site-landscape'({ ctx: g }, { bounds: { width: w, height: h }, polygon, horizon, start, end, vertical }) {
    rect(g, 0, 0, w, h, '#e0e7bd');
    for (const [tier, color] of ['#abc9a2', '#90b799', '#76a189'].entries()) {
      for (let x = 0; x < w; x += 16) {
        const y = horizon - 47 + tier * 22 + Math.round((Math.sin(x / 112 + tier) + Math.cos(x / 51)) * (4 - tier)) * 4;
        rect(g, x, y, 16, h - y, color);
      }
    }
    const xs = polygon.map(([x]) => x), ys = polygon.map(([, y]) => y);
    const left = Math.min(...xs, start[0], end[0]) - (vertical ? 44 : 70);
    const right = Math.max(...xs, start[0], end[0]) + (vertical ? 44 : 70);
    const top = Math.min(...ys, start[1], end[1]) - 34;
    const bottom = Math.max(...ys, start[1], end[1]) + 36;
    steps(g, left, top + 10, right - left, bottom - top, stone);
    steps(g, left, top, right - left, bottom - top, '#c8c799');
    steps(g, left + 5, top + 5, right - left - 10, bottom - top - 10, turf);
    const random = rng(122);
    for (let i = 0; i < 430; i++) {
      const x = Math.floor(random() * w / 4) * 4;
      const y = Math.floor((top + random() * (h - top)) / 4) * 4;
      rect(g, x, y, i % 5 ? 8 : 4, 2, i % 5 ? '#496e552b' : cream + 'a0');
      if (i % 5 === 0) rect(g, x + 4, y - 3, 2, 3, cream + 'a0');
    }
  },
  'site-weather'({ ctx: g, time, reducedMotion }, { bounds: { width: w, height: h } }) {
    if (reducedMotion) return;
    for (let i = 0; i < 18; i++) {
      const x = (i * 83 + time * (8 + i % 3)) % w;
      const y = h * (.31 + i % 6 * .126) + Math.sin(time + i) * 6;
      rect(g, x, y, 4, 4, '#fff8c5b0');
    }
  },
  'site-route'({ ctx: g }, { points, width, state, variant }) {
    if (!width) {
      g.setLineDash(state === 'open' ? [9, 4] : [2, 8]);
      line(g, points, state === 'open' ? stone : '#54725576', state === 'open' ? 3 : 2);
      return;
    }
    line(g, points.map(([x, y]) => [x + 3, y + 6]), '#405a4d80', width + 4);
    line(g, points, ink, width + 5);
    line(g, points, state === 'failed' ? red : state === 'live' ? green : amber, width);
    g.setLineDash(variant === 'beam' ? [3, 7] : [8, 4]);
    line(g, points, cream, variant === 'pipe' ? 3 : 2);
  },
  'site-joint'({ ctx: g, time }, { at: [x, y], size: s, state, marked }) {
    if (state === 'next') steps(g, x - s - 8, y - s - 8, 2 * s + 16, 2 * s + 16, Math.sin(time * 4) > 0 ? cream : '#e7d9a0');
    steps(g, x - s - 2, y - s + 2, 2 * s + 4, 2 * s + 4, '#455e51');
    steps(g, x - s - 2, y - s - 2, 2 * s + 4, 2 * s + 4, marked ? red : ink);
    steps(g, x - s + 1, y - s + 1, 2 * s - 2, 2 * s - 2, marked ? '#edb68f' : cream);
    const active = ['weak', 'failed'].includes(state);
    if (marked) line(g, [[x - 5, y + 3], [x, y - 4], [x + 5, y + 3]], red, active ? 4 : 2);
    else rect(g, x - 3, y - 3, 6, 6, state === 'used' ? green : stone);
  },
  'site-prop'({ ctx: g }, { at: [x, y], size, kind, state, content }) {
    g.translate(x, y); g.scale(size / 24, size / 24);
    if (kind === 'tree') {
      steps(g, -15, -3, 39, 10, '#466a5880');
      rect(g, -4, -34, 9, 34, '#78563f');
      for (const [dx, dy, w, h, color] of [[-21, -40, 44, 33, ink], [-16, -49, 35, 33, stone],
        [-18, -44, 28, 24, moss], [-13, -44, 14, 7, '#b3c983'], [5, -29, 14, 11, '#65966a']]) steps(g, dx, dy, w, h, color);
      return;
    }
    steps(g, -28, 10, 60, 11, '#385e4b80');
    if (kind === 'bench' || kind === 'stock') {
      rect(g, -17, -8, 34, 19, kind === 'bench' ? '#92613e' : ink);
      for (let y = -6; y < 10; y += 6) rect(g, -15, y, 30, 3, cream);
      rect(g, -16, 9, 5, 7, ink); rect(g, 11, 9, 5, 7, ink);
      return;
    }
    const live = state === 'live', symbol = content.visual.symbol;
    steps(g, -24, 4, 48, 13, stone);
    const top = symbol === 'wire-destination' ? -37 : -25;
    steps(g, -19, top, 38, 9 - top, ink);
    steps(g, -15, top + 4, 30, 1 - top, live ? '#ffe088' : '#668461');
    rect(g, -15, top + 4, 30, 5, live ? '#fff5b8' : '#a9bb84');
    if (symbol === 'pipe-source') {
      steps(g, -11, -22, 22, 16, '#8bc1bd');
      rect(g, -3, -25, 6, 4, cream);
    } else if (symbol === 'beam-source') shape(g, [[-12,-4],[0,-20],[12,-4]], cream);
    else if (kind === 'source') shape(g, [[4,-22],[-8,-8],[-1,-8],[-4,2],[9,-13],[3,-13]], cream);
    else if (symbol === 'pipe-destination') {
      for (let i = -10; i <= 10; i += 10) steps(g, i - 3, -14, 6, 12, live ? green : ink);
    } else if (symbol === 'beam-destination') shape(g, [[-13, -3], [0, -20], [13, -3]], cream);
    else {
      rect(g, -11, -22, 22, 9, live ? '#fff9d3' : ink);
      rect(g, -3, -13, 6, 12, live ? amber : ink);
    }
    if (live) for (const [dx, dy] of [[-26, -29], [25, -24], [0, top - 11]]) rect(g, dx - 2, dy, 5, 5, cream);
  },
  'site-crew'({ ctx: g }, { at: [x, y], size, facing, phase, rise, pose, index }) {
    steps(g, x - size * .24, y - 2, size * .52, 5, '#304a4180');
    g.translate(x, y - rise); g.scale(size / 100 * facing, size / 100);
    const coat = [amber, green, '#657e99'][index];
    rect(g, -18, -36, 12, 32 + phase * 5, ink); rect(g, 5, -36, 12, 32 - phase * 5, ink);
    steps(g, -25, -72, 49, 43, ink); rect(g, -19, -68, 38, 33, coat);
    rect(g, -15, -60, 31, 7, cream);
    const hand = pose === 'celebrate' ? -84 : -48 - phase * 7;
    line(g, [[12, -61], [31, hand]], coat, 11); steps(g, 26, hand - 5, 10, 10, cream);
    steps(g, -17, -95, 35, 29, '#d8a77b');
    rect(g, -18, -100, 32, 8, coat); rect(g, -23, -94, 46, 5, ink);
    rect(g, 7, -86, 5, 5, ink);
  },
  'site-flow'({ ctx: g, time }, { path }) {
    g.setLineDash([3, 17]); g.lineDashOffset = -time * 30;
    line(g, path, '#fff7ba', 3);
  },
  presentation({ ctx: g }, { at, anchors, kind, state, easedPhase, reducedMotion, particleCount }) {
    const { x, y } = at, color = ['failed', 'lost'].includes(state) ? red : cream;
    if (kind === 'contact' && !reducedMotion) {
      const from = anchors.from;
      steps(g, from.x + (x - from.x) * easedPhase - 6, from.y + (y - from.y) * easedPhase - 4, 12, 8, amber);
    }
    for (let i = 0; i < Math.min(particleCount || 4, 8); i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const radius = 12 + easedPhase * (14 + i % 2 * 7);
      rect(g, x + Math.cos(a) * radius - 3, y + Math.sin(a) * radius - 3, 6, 6, color);
    }
  },
};
