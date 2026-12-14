import { line, pixelCel, rect, rng } from '../../_shared/draw.mjs';

const ink = '#402c3d', sky = '#f6cb9d', bark = '#8f5b55', cream = '#fff0bd';
const leaf = '#4e6a56', grass = '#829663', moss = '#a8aa69', deep = '#286477', water = '#539ba0';
const plank = '#da975c', ember = '#be4e51', lime = '#d3db86';
const snap = (n) => Math.round(n / 4) * 4;
const shelf = (g, w, h, y, rise, color) => {
  for (let x = 0; x < w; x += 8) {
    const top = snap(y + rise * (Math.sin(x / w * 9) + .38 * Math.cos(x / w * 24)));
    rect(g, x, top, 8, h - top, color);
  }
};
const cell = (g, rows, color, pitch, x, y) =>
  pixelCel(g, rows, { i: ink, c: color, l: cream, p: plank, w: water, b: bark }, x, y, pitch);
const wheel = (g, x, y) => {
  rect(g, x - 3, y - 5, 12, 11, ink);
  rect(g, x, y - 3, 6, 6, bark);
};

export const painters = {
  valley({ ctx: g }, { bounds: { width: w, height: h } }) {
    rect(g, 0, 0, w, h, sky);
    for (const [x, y, a] of [[.19, .10, 58], [.69, .119, 101], [.84, .175, 55]]) {
      rect(g, w * x, h * y, a, 8, '#ffe6ba');
      rect(g, w * x + 12, h * y - 8, a - 22, 8, '#ffe6ba');
    }
    shelf(g, w, h, h * .249, h * .044, '#baa28a');
    shelf(g, w, h, h * .344, h * .034, moss);
    shelf(g, w, h, h * .57, h * .068, grass);
    shelf(g, w, h, h * .886, h * .024, leaf);
    const r = rng(917);
    for (let i = 0; i < w * h / 1500; i++) {
      const x = snap(r() * w), y = snap((.36 + r() * .64) * h);
      rect(g, x, y, 4 + 4 * (i % 3), 2, i % 3 ? '#654b4b32' : '#ffdda969');
    }
  },
  current({ ctx: g }, { at, size, marks }) {
    rect(g, snap(at.x - size / 2), snap(at.y), snap(size), 6, deep);
    for (const { x, y, width } of marks) {
      rect(g, snap(x - width / 2), snap(y), snap(width * .75), 4, '#b4dbbb');
      rect(g, snap(x), snap(y) + 4, snap(width * .33), 4, water);
    }
  },
  waterway({ ctx: g }, { points, width }) {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1], [, nextY] = points[i];
      const left = snap(x - width / 2), top = snap(y);
      rect(g, left - 8, top, snap(width + 16), snap(nextY) - top + 4, leaf);
      rect(g, left, top, snap(width), snap(nextY) - top + 4, deep);
      rect(g, left + 5, top, snap(width * .70), snap(nextY) - top + 4, water);
    }
  },
  roadway({ ctx: g }, { points, width, state }) {
    const road = state === 'road';
    line(g, points.map(([x, y]) => [x, y + 5]), leaf, width + 4);
    line(g, points, road ? ink : bark, width);
    line(g, points, road ? '#77616a' : '#c09a66', width - 8);
    if (road) {
      g.setLineDash([13, 12]);
      line(g, points, '#efc88c', 3);
    }
  },
  dispatch({ ctx: g }, { points, variant }) {
    g.setLineDash([8, 8]);
    line(g, points, variant === 'rig' ? ember : cream, 4);
  },
  tree({ ctx: g }, { at: { x, y }, size, variant }) {
    cell(g, variant === 'orchard' ?
      ['..ccc..', '.ccpcc.', 'ccccccp', 'iccccc.', '..bbb..', '...b...'] :
      ['...c...', '..ccc..', '..lcc..', '.ccccc.', '..ccc..', '.ccccci', 'cccccci', '...b...'],
    leaf, size * 5, x - size * 17, y - size * 37);
  },
  station({ ctx: g }, { at: { x, y }, size, variant }) {
    g.translate(snap(x), snap(y)); g.scale(size, size);
    rect(g, -51, -8, 111, 15, '#402c3d60');
    rect(g, -48, -43, 96, 42, ink);
    rect(g, -44, -40, 69, 34, plank);
    rect(g, 25, -40, 19, 34, bark);
    for (let u = -54; u < 38; u += 8) rect(g, u, -48 - Math.min(20, (u + 54) * .5), 8, 23, ember);
    rect(g, -45, -49, 94, 5, ink);
    rect(g, -14, -28, 23, 24, ink);
    rect(g, -36, -33, 14, 12, cream);
    if (variant === 'mill') cell(g, ['.iii.', 'ilili', 'iiiii', 'ilili', '.iii.'], bark, 6, -57, -30);
    else cell(g, ['ccc..', 'cccc.', 'c....', 'c....', 'c....'], lime, 4, 25, -84);
  },
  crossing({ ctx: g }, { at: { x, y }, size: w, state }) {
    g.translate(snap(x), snap(y));
    const finished = state === 'built', building = state === 'building';
    rect(g, -w / 2, -25, w, 52, ink);
    rect(g, 4 - w / 2, -20, w - 8, 40, building ? bark : '#77616a');
    rect(g, -w / 2, 19, w, 8, finished ? lime : plank);
    rect(g, -w / 2, -25, w, 6, finished ? lime : plank);
    for (let i = -1; i <= 1; i++) {
      rect(g, i * w / 4 - 4, -8, 9, 16, finished ? deep : building ? plank : cream);
      if (finished) rect(g, i * w / 4 - 2, -4, 5, 9, '#a8d4b0');
    }
  },
  stockpile({ ctx: g }, { at: { x, y }, size, count, variant }) {
    g.translate(snap(x), snap(y)); g.scale(size, size);
    rect(g, -42, 1, 84, 9, '#402c3d59');
    for (let i = 0; i < count; i++) {
      const u = (i % 4) * 18 - 36, v = -2 - Math.floor(i / 4) * 12;
      cell(g, ['..iii.', '.lppci', 'ilccbi', 'iiiiii'], variant === 'near' ? lime : plank, 3, u, v - 12);
    }
  },
  vehicle({ ctx: g, time }, { at: { x, y }, size, variant, state }) {
    g.translate(snap(x), snap(y)); g.scale(size, size);
    rect(g, -29, 1, 60, 8, '#402c3d68');
    cell(g, variant === 'rig' ? ['....pppp.....', '.lllllllllll.', 'icccwwwwwwcci', 'icccwwwwwwcci', 'iiiiiiiiiiiii'] :
      ['..iii........', '.illii.cccc..', '.illii.ccpcc.', 'icccii.ccccci', 'iiiiiiiiiiiii'],
    variant === 'rig' ? ember : variant === 'scout' ? grass : plank, 4, -26, -24);
    for (const u of [-20, 10]) wheel(g, u, -3);
    if (state !== 'idle') rect(g, -4, -28, 10, 3, Math.floor(time * 5) % 2 ? cream : ember);
  },
  worker({ ctx: g, time }, { at: { x, y }, size, state, signal, variant }) {
    const stride = state === 'walk' && Math.floor(time * 7) % 2 ? 2 : 0;
    cell(g, ['..iii..', '.lcccl.', 'ilclcli', '..lil..', '.ccccc.', 'iccccci', '.i.i.i.', '.i...i.'],
      variant === 'scout-tech' ? grass : plank, size * 3.1, snap(x) - 10 * size, snap(y) - 25 * size - stride);
    if (signal) rect(g, x + 9 * size, y - 20 * size, 4 * size, 8 * size, cream);
  },
  portrait({ ctx: g }, { box: { width, height } }) { rect(g, 0, 0, width, height, deep); },
  crest({ ctx: g }, { at: { x, y }, size, state }) {
    if (state === 'flooded') {
      rect(g, x - size * .54, y - 13, size * 1.08, 28, deep);
      for (let i = 0; i < 6; i++) rect(g, x - size * .47 + i * size * .17, y + (i % 2) * 9, 12, 4, '#8ec6b5');
    }
    rect(g, x - size / 2, y + 24, size, 4, state === 'dry' ? lime : ember);
  },
  'order-response'({ ctx: g }, { at: { x, y }, easedPhase, state, particleCount }) {
    const r = 17 + easedPhase * 31;
    const color = state === 'flooded' ? ember : cream;
    for (let i = 0; i < (particleCount || 4); i++) {
      const a = i * Math.PI * 2 / (particleCount || 4);
      rect(g, snap(x + Math.cos(a) * r), snap(y + Math.sin(a) * r * .65), 5, 5, color);
    }
  },
  'crest-report'({ ctx: g }, { box: { width, height }, rows, font }) {
    const w = width / rows.length;
    rows.forEach((row, index) => {
      const x = index * w;
      rect(g, x + 2, 2, w - 4, height - 4, leaf);
      for (const { lane, spill } of row) {
        const u = x + w * (.28 + .44 * lane);
        rect(g, u - 4, 5, 8, height - 8, water);
        rect(g, u - 9, height * .38, 18, 18, spill ? ember : ink);
        cell(g, spill ? ['l.l', '.l.', 'l.l'] : ['..l', 'l.l', '.l.'], cream, 3, u - 4, height * .38 + 4);
      }
      g.fillStyle = cream; g.font = '700 13px ' + font; g.textAlign = 'center';
      g.fillText(index + 1, x + w / 2, height - 9);
    });
  },
};
