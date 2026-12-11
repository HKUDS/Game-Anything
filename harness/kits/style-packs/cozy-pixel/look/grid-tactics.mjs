import { line, pixelCel, rect, rng } from '../../_shared/draw.mjs';

const ink = '#362939', dusk = '#594452', slate = '#776273', sand = '#bc836f';
const clay = '#9c5551', gold = '#ffe1a0', moss = '#396956', cream = '#f9ce9e';
const sprites = {
  rover: ['..iiii..','.iwwwwi.','tiuiuiti','tirrriti','tiryriti','tirrriti','tisssiti','.iiiiii.'],
  marker: ['...ii...','..icci..','.icccci.','icwcwsci','.icssci.','..issi..','...ii...','..tttt..'],
  beacon: ['...ii...','..iyyi..','..issi..','.icccci.','iiccccii','iii..iii','..tttt..'],
  screen: ['iiiiiiii','icicicii','icicicii','isisisii','iiiiiiii','t......t'],
};
const stamp = (g, at, s, cel, color = clay) => {
  const pitch = Math.max(2, Math.round(3*s)*2);
  g.translate(...at.map((v) => Math.round(v/2)*2));
  pixelCel(g, sprites[cel], { i: ink, w: '#fff3d1', u: moss, c: color, r: color, y: gold, t: dusk, s: sand }, -4*pitch, -4*pitch, pitch);
  g.scale(pitch/6,pitch/6);
};
const patch = (g, x, y, w, h, fill, edge = ink) => {
  rect(g, x - 2, y + 2, w + 5, h - 1, edge);
  rect(g, x + 2, y - 2, w - 1, h + 5, edge);
  rect(g, x, y, w, h, fill);
};

export const painters = {
  'site-distance'({ ctx: g }, { bounds: { width: w, height: h }, variant }) {
    rect(g, 0, 0, w, h, dusk);
    rect(g, 0, h * .67, w, h * .33, clay);
    const r = rng(412);
    const length = Math.ceil(w / 46);
    for (let i = 0; i < length; i++) {
      const x = 46 * i, y = h * (.41 + .20 * r()), dark = i % 3 === 0;
      rect(g, x, y, 46, h - y - h * .18, dark ? slate : sand);
      rect(g, x, y, 46, 5, dark ? sand : '#d39a79');
      rect(g, x + 10, y + 26, 14, 4, dark ? dusk : clay);
      if (variant === 'glasshouse') rect(g, x + 7, y - 38, 6, 38, moss);
      if (variant === 'archive') rect(g, x + 3, y + 16, 39, 6, dusk);
    }
    for (let i = 0; i < 55; i++) rect(g, r() * w, h * (.76 + .24 * r()), 4 + r() * 12, 3, sand);
  },
  'site-air'({ ctx: g, time }, { area: b, bounds: { width: w, height: h } }) {
    const tick = Math.floor(time * 5);
    for (let i = 0; i < 13; i++) {
      const x = (i * 107 + tick * 3) % w, y = h * (.37 + i % 7 * .067);
      if (x < b.x - 8 || x > b.x + b.width + 8) rect(g, x, y, 5, 2, '#ffe2aa99');
    }
  },
  'site-board'({ ctx: g }, { box: { x, y, width: w, height: h } }) {
    patch(g, x + 7, y + 10, w, h, ink); patch(g, x, y, w, h, clay);
    rect(g, x + 3, y + 2, w - 6, 3, cream);
  },
  'site-notebook'({ ctx: g }, { box: { x, y, width: w, height: h } }) {
    patch(g, x + 5, y + 7, w, h, ink); patch(g, x, y, w, h, cream);
    for (let i = 10; i < w - 4; i += 24) rect(g, x + i, y - 3, 9, 7, ink);
  },
  'site-tile'({ ctx: g }, { footprint: { x, y, width: s }, state, seed }) {
    rect(g, x + .8, y + .8, s - 1.6, s - 1.6, seed % 3 ? '#f4ba89' : '#eab17d');
    g.translate(x, y); g.scale(s / 80, s / 80);
    if (state === 'floor') {
      rect(g, 11 + 4 * (seed % 13), 56, 7, 3, sand); rect(g, 19 + 4 * (seed % 13), 60, 4, 2, sand);
    } else if (state === 'pad') {
      patch(g, 10, 12, 60, 55, moss);
      for (const n of [23, 38, 53]) rect(g, n, 24, 5, 32, gold);
    } else {
      const high = state === 'high', top = high ? 9 : 21;
      patch(g, 9, top, 62, high ? 61 : 50, high ? dusk : sand);
      rect(g, 9, top, 62, 8, high ? slate : cream);
      for (const n of [14, 33, 52]) rect(g, n, top + 13, 13, high ? 35 : 21, high ? slate : clay);
    }
  },
  'site-track'({ ctx: g }, { points, width }) { line(g, points, ink, 5 * width); },
  'site-bearing'({ ctx: g, time }, { points: [[x, y], [u, v]], width, state }) {
    const clear = state === 'clear', color = clear ? moss : '#9a3548';
    if (!clear) g.setLineDash([6, 5]);
    line(g, [[x, y], [u, v]], color, width);
    if (state === 'blocked') rect(g, u - 4, v - 4, 8, 8, color);
    if (clear) {
      const t = (Math.floor(time * 11) % 11) / 11;
      rect(g, x + (u - x) * t - 3, y + (v - y) * t - 2, 6, 4, gold);
    }
  },
  'site-landing'({ ctx: g }, { at, size, state }) {
    g.translate(...at); g.scale(size, size);
    const r = state === 'guided' ? 25 : 17, color = state === 'blocked' ? '#9a3548' : moss;
    for (const x of [-r, r - 3]) for (const y of [-r, r - 3]) rect(g, x, y, 7, 5, color);
    rect(g, -5, -5, 10, 10, color);
  },
  'site-sweep'({ ctx: g }, { box: { x, y, width: s } }) {
    g.strokeStyle = clay; g.lineWidth = 2; g.setLineDash([4, 4]); g.strokeRect(x, y, s, s);
    for (const i of [.26, .5, .74]) rect(g, x + i*s - 2, y + s*.33, 4, s*.34, clay);
  },
  'site-rover'({ ctx: g }, { at, size, variant, active, state, phase, spent }) {
    const hop = state === 'celebrate' || state === 'walk' ? Math.abs(Math.sin(phase * 12)) * 4 : 0;
    stamp(g, [at[0], at[1] - hop], size, 'rover', variant ? moss : clay);
    if (active) for (const x of [-29, 26]) rect(g, x, -22, 4, 43, moss);
    if (spent !== null) rect(g, 18, 18, 8, 8, spent ? cream : gold);
  },
  'site-marker'({ ctx: g }, { at, size, state, content }) {
    stamp(g, at, size, content.visual.symbol === 'fiducial' ? 'beacon' : 'marker', '#bf5854');
    if (state === 'active') for (const x of [-31, 26]) rect(g, x, -2, 6, 5, ink);
  },
  'site-screen'({ ctx: g }, { at, size }) { stamp(g, at, size, 'screen'); },
  'site-log'({ ctx: g }, { box: { x, y, width: s }, state }) {
    patch(g, x, y, s, s, state === 'recorded' ? moss : cream);
    const r = s * .22;
    if (state === 'current') rect(g, x + s*.36, y + s*.36, s*.28, s*.28, clay);
    if (state === 'missed') line(g, [[x+r, y+r], [x+s-r, y+s-r]], clay, 3);
    if (state === 'recorded') line(g, [[x+r,y+s*.48],[x+s*.42,y+s-r],[x+s-r,y+r]], cream, 3);
  },
  'site-result'({ ctx: g }, { box: { width: w, height: h }, state }) {
    patch(g, 2, 2, w-5, h-5, cream);
    const s = Math.min(1,w/220,h/95); g.translate(0,h*(1-s)/2); g.scale(s,s);
    patch(g, 17, h*.22, 58, 60, state === 'won' ? moss : clay);
    line(g, state === 'won' ? [[28,h*.50],[43,h*.64],[65,h*.36]] : [[28,h*.60],[64,h*.40]], cream, 6);
  },
};
