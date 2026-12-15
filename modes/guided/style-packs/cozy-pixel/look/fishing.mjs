import { line, shape, rect, rng, pixelCel, pointsOnCurve } from '../../_shared/draw.mjs';

const dark = '#34273e', wood = '#895463', gold = '#f3b97d', cream = '#fff2c6';
const red = '#eb795c', aqua = '#97c5af', deep = '#475278';
const stepped = (g, points, color, width) => {
  for (const [x, y] of points) rect(g, Math.round(x / 4) * 4 - width / 2, Math.round(y / 4) * 4 - width / 2, width, width, color);
};
function shore({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, variant }) {
  rect(g, 0, 0, w, h, '#594763');
  for (let i = 0; i < 5; i++) rect(g, 0, y * (.35 + i * .129), w, y * .68, ['#785474', '#a1667e', '#bf7b87', '#d78b88', '#df9a8c'][i]);
  const sun = Math.min(w * .085, 62);
  const sx = w * .77, sy = y * .54;
  for (let dy = -sun; dy < sun; dy += 4) {
    const width = Math.round(Math.sqrt(sun * sun - dy * dy) / 4) * 4;
    rect(g, sx - width, sy + dy, width * 2, 4, dy > sun * .55 ? gold : cream);
  }
  for (let j = 0; j < 3; j++) {
    for (let x = -4; x < w; x += 12) {
      const footing = y + j * 13;
      const up = Math.ceil((Math.sin(x / w * 9 + j * 3) + 1.3) * (23 - j * 4) / 6) * 6;
      rect(g, x, footing - up, 13, up, ['#875f7c', '#655573', '#51445e'][j]);
    }
  }
  rect(g, 0, y + 26, w, h, '#62688b');
  rect(g, 0, h * .54, w, h * .46, deep);
  const r = rng(64);
  for (let i = 0; i < 200; i++) {
    const x = r() * w, v = r(), py = y + 26 + v * h * .48;
    rect(g, Math.round(x / 4) * 4, Math.round(py / 4) * 4, (2 + Math.floor(v * 8)) * 4, 3, i % 7 ? '#837997' : '#d29a987f');
  }
  const edge = [[0, y + 19], [w * .24, y + 19], [w * .24, y + 40], [w * .32, y + 40], [w * .32, y + 65],
    [w * .19, y + 65], [w * .19, y + 93], [w * .09, y + 93], [w * .09, y + 118], [0, y + 118]];
  shape(g, edge, '#554859');
  const tree = ['....g....','...ggg...','..gaggg..','..ggggg..','.gaggggg.','ggggagggg','....i....','....i....'];
  for (let i = 0; i < 10; i++) {
    const pitch = Math.min(6.5, w * .008) * (.62 + r() * .52);
    const px = i * w * .029 - 12;
    pixelCel(g, tree, { g: '#646658', a: '#9c936b', i: dark }, px, y + 30 - pitch * 8 + r() * 22, pitch);
  }
  const pier = variant === 'dam' ? '#a29797' : wood;
  const left = w * .62, right = w * .99;
  rect(g, left, y + 15, right - left, 10, dark);
  rect(g, left, y + 11, right - left, 5, pier);
  for (let i = 0; i < 6; i++) {
    const x = left + i * (right - left) / 6 + 8;
    rect(g, x, y + 20, 7, 32 + i * 3, dark);
    rect(g, x, y + 52 + i * 3, 17, 3, '#c186887f');
  }
}

function current({ ctx: g, time }, { bounds: { width: w, height: h }, horizon, weather }) {
  const r = rng(407), t = Math.floor(time * 7);
  for (let i = 0; i < 35; i++) {
    const u = r(), x = (r() * w + t * (.8 + weather * .4) * (1 + u)) % w, y = horizon + 26 + u * h * .47;
    rect(g, Math.floor(x / 4) * 4, Math.floor(y / 4) * 4, 8 + 28 * u, 3, i % 5 ? '#a4a0b282' : '#f8bd928e');
  }
}
function deck({ ctx: g }, { bounds: { width: w, height: h } }) {
  const y = h * .79, edge = [[0, y + 68], [w * .22, y + 32], [w * .65, y + 4], [w, y - 21]];
  shape(g, [...edge, [w, h], [0, h]], dark);
  shape(g, [...edge.map(([x, z]) => [x, z + 15]), [w, h], [0, h]], wood);
  line(g, edge.map(([x, z]) => [x, z + 7]), gold, 5);
  for (let i = 0; i < 9; i++) {
    const x = w * i / 8;
    line(g, [[x, y + 47 - i * 6.4], [x - w * .11, h]], dark, 3);
    rect(g, x + 5, y + 58 - i * 6, 6, 5, gold);
  }
}
function habitat({ ctx: g }, { at: { x, y }, state }) {
  if (state === 'shallow') {
    for (const [dx, dy] of [[-40,-25],[-27,7],[35,-13]]) {
      rect(g, x + dx, y + dy, 23, 6, '#879b7b');
      rect(g, x + dx + 7, y + dy - 3, 9, 3, aqua);
    }
  } else {
    for (const dy of [-8, 5, 19]) {
      rect(g, x - 34 + dy, y + dy, 59, 6, '#333951a6');
      rect(g, x - 26 + dy, y + dy, 38, 2, '#79809c');
    }
  }
}
function curve({ ctx: g }, { points, width, role, state }) {
  const path = pointsOnCurve(...points, 165);
  if (role === 'fishing-rod') stepped(g, path, dark, width + 1);
  stepped(g, path, role === 'fishing-rod' ? gold : state === 'danger' ? red : cream, Math.max(2, width / 2));
}
const palette = { i: dark, g: aqua, c: cream, a: '#6d9686', r: red };
const bluegill = ['......iii.......','.....iaaai......','i...igggggiii...','ii.igagaggggii..','iaigggaggggici..',
  'iaggggggggggggii','iaigggccccgggii.','ii.igccccccgii..','i...iicccciii...','.....iiiiii.....'];
const catfish = ['i.....iiii.........','ii...iggggiiii.....','iaiiigggggggggi....','iaggggggggggcgiii..',
  'iaggggccccccccggiii','iaiiiccccccciiii.c.','ii...iiiiiii..cc..c','i..............c...'];
function fish({ ctx: g }, { at, size, content, angle }) {
  g.translate(Math.round(at.x / 3) * 3, Math.round(at.y / 3) * 3);
  g.rotate(Math.round(angle * 5) / 5);
  const sprite = content.visual.symbol === 'catfish' ? catfish : bluegill;
  const pitch = 4 * size;
  pixelCel(g, sprite, palette, -sprite[0].length * pitch / 2, -sprite.length * pitch / 2, pitch);
}
function float({ ctx: g }, { at: { x, y }, radius: r }) {
  pixelCel(g, ['...i...','..iri..','..iri..','.irrri.','.iccci.','iccccci','irrrrri','.irri..','..ii...'], palette,
    x - r * .63, y - r * 1.52, r * .18);
}
function rings({ ctx: g }, { at: { x, y }, radius: r, strength = 1 }) {
  g.globalAlpha = strength;
  const pts = [[-1,0],[-.82,-.21],[-.43,-.33],[.43,-.33],[.82,-.21],[1,0],[.82,.21],[.43,.33],[-.43,.33],[-.82,.21],[-1,0]];
  line(g, pts.map(([u,v]) => [Math.round((x + u * r) / 4) * 4, Math.round((y + v * r) / 4) * 4]), cream, 3);
}
function gear({ ctx: g }, { role, at: { x, y }, anchors, radius: r, variant, angle }) {
  if (role === 'fishing-lantern') {
    rect(g, x - 18, y - 24, 36, 43, '#f9ab6450');
    rect(g, x - 8, y - 11, 16, 23, dark);
    rect(g, x - 5, y - 7, 10, 14, gold);
    return;
  }
  const tray = anchors.tray?.y ?? y;
  rect(g, x - r - 5, tray - r * .52, (r + 5) * 2, r + 4, dark);
  rect(g, x - r, tray - r * .41, r * 2, r * .82, wood);
  if (role === 'fishing-reel') {
    rect(g, anchors.root.x - 14, anchors.root.y - 4, 28, 10, dark);
    stepped(g, [[x, y], [x + Math.cos(angle) * r * .55, y + Math.sin(angle) * r * .55]], gold, 7);
  } else if (role === 'fishing-depth') {
    line(g, [[x - r, tray], [x, y], [x + r, tray]], cream, 3);
    rect(g, x - 4, y - 6, 8, 12, red);
  } else {
    pixelCel(g, variant ? ['iii....','.irrii.','..irrii','...iii.'] : ['.i...i.','.igggii','iagggai','.i...i.'], palette, x - 14, y - 8, 4);
  }
}
function board({ ctx: g }, { box: { width: w, height: h } }) {
  rect(g, 0, 0, w, h, dark);
  rect(g, 5, 5, w - 10, h - 10, '#5f6686');
  for (const x of [8, w - 12]) for (const y of [8, h - 12]) rect(g, x, y, 4, 4, gold);
}
function scale({ ctx: g }, { box: { width: w, height: h } }) {
  rect(g, 12, h * .83, w - 24, 2, cream);
  for (let i = 1; i < 16; i++) rect(g, 12 + i * (w - 24) / 16, h * .83 - (i % 4 ? 4 : 8), 2, i % 4 ? 4 : 8, cream);
}
function splash({ ctx: g }, d) {
  const { x, y } = d.at;
  const r = d.radius ?? 14 + 38 * d.phase;
  rings({ ctx: g }, { ...d, radius: r, strength: d.reducedMotion ? .86 : .73 });
  for (let i = 0; i < (d.particleCount ?? 0); i++) {
    const dx = Math.cos(i * 2.4) * r, dy = Math.sin(i * 2.4) * r * .45 - r * .13;
    rect(g, Math.round((x + dx) / 4) * 4, Math.round((y + dy) / 4) * 4, 4, 4, d.kind === 'rejected-action' ? red : gold);
  }
}
const dom = () => {};
export const painters = {
  'fishing-shore': shore, 'fishing-current': current, 'fishing-deck': deck, 'fishing-habitat': habitat,
  'fishing-reel': gear, 'fishing-float': float, 'fishing-fish': fish, 'fishing-bait': gear, 'fishing-depth': gear,
  'fishing-lantern': gear, 'fishing-rod': curve, 'fishing-line': curve, 'fishing-board': board, 'fishing-scale': scale,
  'fishing-rings': rings, 'fishing-ripple': splash,
  'fishing-net': (host, d) => rings(host, { ...d, radius: 50 * d.size }), presentation: splash,
  'fishing-dialog': dom, 'fishing-note': dom, 'fishing-mast': dom, 'fishing-controls': dom, 'fishing-stat': dom,
  'fishing-tension': dom, 'fishing-action': dom, 'fishing-label': dom, 'fishing-delta': dom,
};
