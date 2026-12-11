import { line, pixelCel, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#382c45', shade = '#5a485d', cream = '#ffe4ab', bright = '#ffc977', peach = '#e69468';
const red = '#a94854', brick = '#7c4b64', soil = '#b0ac68', moss = '#777f51', leaf = '#4f694d', water = '#556e91';
const cels = {
  tower: ['.....rr.....','....rrrr....','...rrrrrr...','...iiiiii...','...cwpwci...','...cwpwci...',
    '...ccccci...','...cwpwci...','...cwccci...','...ccwwci...','..iiiiiiii..'],
  row: ['.rrrrrrrrrr.','rrrrrrrrrrri','iiiiiiiiiiii','.cpcpcpcpci.','.cwcwcwcwci.','.iiiiiiiiii.'],
  workshop: ['.rrr..rrr...','rrrrrrrrrrr.','iiiiiiiiiiii','cccccwccwcci','cpppccccccci','ccccccccccci','iiiiiiiiiiii'],
  tree: ['..lld..', '.llggd.', 'llgggdd', 'lggdddg', '.ggddi.', '..iwi..'],
  house: ['.....r......', '....rrr.....', '...rrrrr....', '..rrrrrrri..', '.rrrrrrrrri.',
    'rrrrrrrrrrri', '.iiiiiiiii..', '.cppwpccwi..', '.cppwpccwi..', '.ccwwwwwdi..', '.ccwwwwwdi..', '.iiiiiiiii..'],
  worker: ['..rrrr...', '.rrrrrr..', '..wppp...', '..wppi...', '..wwpp...', '.rcccr...',
    'rrcccrr..', 'irccprpp.', '.rccri...', '..iii....', '..i.i....', '.ii.ii...'],
};

function terrain({ ctx: g }, { bounds: { width: w, height: h }, horizon, variant, storm }) {
  const narrow = variant === 'portrait';
  const random = rng(5701), edge = horizon * .8;
  rect(g, 0, 0, w, h, soil);
  for (let i = 0; i < 4; i++) {
    const colors = storm ? ['#87918a','#756f83','#625e7b','#484566'] : ['#a3a36a','#8c885b','#9a7a69','#68516c'];
    const points = [[0, 0], [w, 0]];
    for (let x = w; x >= -12; x -= 12) points.push([x, 4 * Math.round((edge - i * 22 +
      29 * Math.cos(x / (narrow ? 82 : 210) + i * .6) + random() * 7) / 4)]);
    shape(g, points, colors[i]);
  }
  rect(g, w * .8, edge * .23, 32, 32, storm ? '#adaabc' : '#f7cf83');
  for (let i = 0; i < 360; i++) {
    const x = Math.floor(random() * w / 4) * 4, y = edge + random() * (h - edge);
    rect(g, x, y, i % 5 ? 4 : 12, 2, i % 3 ? '#e2ca8a69' : '#6269458c');
  }
  for (let i = 0; i < 52; i++) {
    const front = i % 3 === 0;
    const y = front ? h * (.89 + random() * .13) : edge + 32 + random() * (h - edge - 30);
    const x = narrow ? (i % 2 ? random() * 22 - 7 : w - random() * 24) : random() * w;
    if (!narrow && !front && y > h * .25 && y < h * .81 && x > w * .045 && x < w * .92) continue;
    const pitch = (2 + random() * 2) * (front ? 2.2 : 1.2);
    pixelCel(g, cels.tree, { l: soil, g: moss, d: leaf, i: shade, w: brick }, x, y, pitch);
  }
}

export const painters = {
  'city-terrain': terrain,
  'city-channel'({ ctx: g, time }, { points, size: s, state }) {
    g.lineJoin = 'bevel';
    if (state === 'bed') {
      for (const [w, c] of [[60, '#79804e'], [49, '#d7c483'], [38, '#76849f'], [25, water]]) line(g, points, c, w * s);
    } else {
      for (let i = 0; i < 18; i++) {
        const [x, y] = points[(i * 4 + Math.floor(time * 7)) % points.length];
        rect(g, x - 6 * s, y + (i % 3 - 1) * 9 * s, (5 + i % 4 * 3) * s, 2 * s, '#b4b3ba');
      }
    }
  },
  'city-road'({ ctx: g }, { points, width, state, variant }) {
    g.lineJoin = 'bevel';
    if (variant === 'street') { line(g, points, '#777250', width + 7); line(g, points, '#cab080', width); return; }
    if (state === 'planned') g.setLineDash(variant === 'low' ? [9, 5] : [2, 5]);
    else line(g, points, state === 'closed' ? shade : '#81704c', width + 5);
    line(g, points, state === 'closed' ? '#9d917c' : variant === 'low' ? cream : bright, width);
    if (state !== 'planned') { g.setLineDash(variant === 'low' ? [8, 6] : [2, 5]); line(g, points, '#695344', 1.7); }
  },
  'city-lot'({ ctx: g }, { at: [x, y], size: s, kind, state, elevation }) {
    g.translate(x, y); g.scale(s, s);
    const cut = [[-50,-16],[-42,-23],[39,-23],[51,-13],[51,15],[42,22],[-41,22],[-50,14]];
    shape(g, cut.map(([a,b]) => [a,b+5]), '#666444');
    shape(g, cut, ['#c9b77a','#b6b87a','#ceb486'][elevation], state === 'active' ? cream : moss, state === 'active' ? 3 : 1.5);
    for (let dx = -39; dx < 37; dx += 12) {
      rect(g, dx, 15, 5, 2, state === 'active' ? cream : '#a39164');
      if (kind !== 'homes') rect(g, dx + 2, -16, 4, 2, '#a39164');
    }
    if (kind === 'basin') {
      rect(g, -29, -11, 58, 23, leaf);
      rect(g, -24, -8, 48, 17, water);
      for (const a of [-18, 2, 15]) rect(g, a, -3 + a % 5, 9, 2, '#b4b3ba');
    }
  },
  'city-building'({ ctx: g, time }, { at: [x,y], size: s, variant, state }) {
    const depot = variant === 'depot';
    g.translate(x,y); g.scale(s,s);
    if (variant === 'tree' || variant === 'orchard') {
      const grove = variant === 'tree' ? [[-14,0,4],[4,5,5]] : [[-43,-5,3],[-16,2,3],[15,-3,4],[41,3,3]];
      for (const [x,y,step] of grove) {
        rect(g, x - step, y - 1, step * 7, 4, '#6065468c');
        pixelCel(g, cels.tree, { l: soil, g: moss, d: leaf, i: shade, w: brick }, x, y - step * 6, step);
      }
      return;
    }
    if (variant === 'fence') {
      rect(g, -31, -6, 62, 2, shade); rect(g, -31, 1, 62, 2, brick);
      for (let x = -30; x < 34; x += 12) rect(g, x, -10, 4, 16, cream);
      return;
    }
    if (variant === 'garden' || variant === 'yard') {
      rect(g, -22, -4, 44, 10, '#68554d');
      rect(g, -20, -8, 40, 10, variant === 'garden' ? leaf : brick);
      for (let x = -16; x < 19; x += 9) {
        rect(g, x, -11, 3, 10, cream);
        if (variant === 'garden') rect(g, x - 3, -17, 8, 5, moss);
      }
      return;
    }
    rect(g, -24, -2, 51, 8, '#58503f80');
    const cel = cels[variant] ?? cels.house;
    for (const dx of depot ? [-28, -2] : [-22]) {
      pixelCel(g, cel, { i: ink, r: variant === 'tower' ? brick : variant === 'workshop' ? leaf : red, w: shade, c: peach,
        p: state === 'lit' ? bright : '#8f716e' }, dx, -cel.length * 3.5, 3.6);
      rect(g, dx + 8, -12, 3, 8, '#ac624f');
      rect(g, dx + 18, -3, 13, 3, soil);
      rect(g, dx + 26, -cel.length * 3.5 + 10, 8, 2, '#ffcb8366');
      rect(g, dx + 29, -cel.length * 3.5 + 16, 9, 2, '#4d354e66');
    }
    if (depot) {
      rect(g, -13, -54, 2, 18, ink);
      rect(g, -11, -54, time % 1 < .5 ? 13 : 10, 6, cream);
    }
  },
  'city-worker'({ ctx: g, time }, { at: [x, y], size, variant, state, facing }) {
    const pitch = size / 11, swing = Math.floor(time * (state === 'idle' ? 4 : 9)) % 2;
    g.translate(x,y); g.scale(facing,1);
    rect(g, -3 * pitch, 0, 7 * pitch, 2, '#52404377');
    pixelCel(g, cels.worker, { r: variant === 'courier' ? brick : leaf, i: ink, p: cream, w: shade, c: peach },
      (-4 + (state === 'fail' ? -1 : 0)) * pitch, (-11 - swing * .4) * pitch, pitch);
  },
  'city-vehicle'({ ctx: g, time }, { at: [x,y], size: s, facing = 0, variant, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    const cart = variant === 'cart', a = cart ? 14 : 12;
    if (state === 'celebrate') g.translate(0, -Math.floor(time * 9) % 3);
    rect(g, -a, -5, 2 * a, 11, ink);
    rect(g, -a + 2, -5, 15, 8, variant === 'freight-two' ? brick : red);
    rect(g, cart ? -4 : 5, -5, 7, 7, bright);
    for (const x of [-7, 7]) rect(g, x - 2, 5, 5, 3, shade);
  },
  'city-crossing'({ ctx: g, time }, { at: [x,y], size: s, facing, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    rect(g, -22, -10, 44, 20, shade);
    for (let x = -20; x < 22; x += 5) rect(g, x, -9, 4, 17, bright);
    if (state === 'flooded') {
      rect(g, -25, -7, 50, 14, water);
      for (let i = 0; i < 3; i++) rect(g, -16 + Math.floor(time * 6) % 5 + i * 8, i * 5 - 6, 8, 2, cream);
    }
  },
  'city-households'({ ctx: g }, { at: [x,y], size: s, value }) {
    for (let i = 0; i < value; i++) rect(g, x + i * 8 * s, y, 5 * s, 5 * s, bright);
  },
  'city-active-lot'({ ctx: g, time }, { at: [x,y], size: s }) {
    const top = y - (47 - Math.floor(time * 6) % 3) * s;
    for (let i = 0; i < 5; i++) rect(g, x - (10 - i * 2) * s, top + i * 3 * s, (20 - i * 4) * s, 3 * s, i % 2 ? cream : bright);
  },
  'city-cutoff'({ ctx: g }, { at: [x,y], size: s }) {
    rect(g, x - 8 * s, y - 7 * s, 16 * s, 14 * s, red);
    rect(g, x - 5 * s, y - s, 10 * s, 2 * s, cream);
  },
  'city-rain'({ ctx: g, time }, { bounds: { width:w, height:h }, storm }) {
    rect(g, 0, 0, w, h, storm ? '#35486536' : '#35486517');
    const random = rng(593);
    for (let i = 0; i < (storm ? 140 : 75); i++) {
      const x = random() * w, y = (random() * h + time * 220) % h;
      shape(g, [[x,y],[x+2,y],[x-4,y+12],[x-6,y+12]], '#d8edf09c');
    }
  },
  'city-watermark'({ ctx: g, time }, { at: [x,y], size:s, state }) {
    g.translate(x,y); g.scale(s,s);
    const f = state === 'flooded' ? 1.45 : .85;
    rect(g,-28*f,-9,56*f,16,water); rect(g,-20*f,-13,40*f,24,water);
    for (let i = 0; i < 3; i++) rect(g,(-20 + i*10 + Math.floor(time*6)%4)*f,-5+i*5,15*f,2,'#bdcfca');
  },
  'city-project-response'({ ctx: g }, { at: [x,y], size: s, age, duration, state }) {
    const phase = age / duration;
    g.globalAlpha = 1 - phase;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      rect(g, x + Math.cos(a) * (26 + 82 * phase) * s, y + Math.sin(a) * (19 + 42 * phase) * s,
        6 * s, 5 * s, state === 'failed' ? red : cream);
    }
  },
};
