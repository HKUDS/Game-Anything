import { line, oval, shape, rect, rng, paperGrain } from '../../_shared/draw.mjs';

const ink = '#293b38', paper = '#f0dfbd', pale = '#fbead0', reed = '#6d8067', red = '#a64837';
const water = '#7f9d91', deep = '#607e75', wood = '#bd9469';
function shore({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, variant }) {
  rect(g, 0, 0, w, h, paper);
  oval(g, w * .76, y * .47, Math.min(w * .09, 60), Math.min(w * .09, 60), '#dba58c');
  oval(g, w * .76, y * .47, Math.min(w * .103, 70), Math.min(w * .103, 70), null, '#9b66594d', .9);
  for (let j = 0; j < 3; j++) {
    const ridge = Array.from({ length: 32 }, (_, i) => {
      const u = i / 31;
      return [w * u, y + j * 16 - (Math.sin(u * 8 + j) ** 2 + .26) * (h * .135 - j * h * .02)];
    });
    shape(g, [...ridge, [w, y + 42], [0, y + 42]], ['#c5bea1', '#a4af97', '#839987'][j]);
    line(g, ridge, ['#adb295', '#788d7b', '#5f7e70'][j], 1.25);
  }
  rect(g, 0, y + 24, w, h - y, water);
  oval(g, w * .60, y + h * .25, w * .65, h * .21, '#91a89a60', null, 0, -.12);
  oval(g, w * .61, y + h * .51, w * .75, h * .22, '#526f6c65', null, 0, .07);
  g.beginPath();
  g.moveTo(0, y + 6); g.bezierCurveTo(w * .15, y - 12, w * .17, y + 64, w * .38, y + 72);
  g.bezierCurveTo(w * .28, y + 108, w * .10, y + 80, 0, y + 138);
  g.fillStyle = '#a6a184'; g.fill(); g.lineWidth = 2.1; g.strokeStyle = ink; g.stroke();
  const r = rng(91);
  for (let i = 0; i < 67; i++) {
    const x = r() * w * .29, v = x / (w * .29), py = y + 70 + (1 - v) * r() * 40;
    const n = 8 + (1 - v) * r() * 56;
    g.beginPath(); g.moveTo(x, py); g.quadraticCurveTo(x - n * .06, py - n * .67, x + (r() - .38) * n, py - n);
    g.strokeStyle = i % 3 ? ink : reed; g.lineWidth = i % 4 ? 1 : 2.4; g.stroke();
  }
  const right = w * .96;
  for (let i = 0; i < 5; i++) {
    const px = right - i * w * .026, py = y + 33 + i * 6;
    line(g, [[px - 6, py + 5], [px, py], [px + 4, py - 33 - i * 5]], ink, i % 2 ? 1.3 : 3.5);
    line(g, [[px, py - 8], [px - 8, py - 19], [px - 14, py - 23]], ink, 1.25);
  }
  if (variant !== 'willow') {
    line(g, [[w * .63, y + 12], [right, y + 3]], ink, variant === 'dam' ? 11 : 4);
    for (let i = 0; i < 5; i++) line(g, [[w * (.65 + i * .06), y + 10], [w * (.65 + i * .06), y + 47]], ink, 2);
  }
  paperGrain(g, { width: w, height: h }, 106, Math.ceil(w * h / 79));
}
function current({ ctx: g, time }, { bounds: { width: w, height: h }, horizon, weather }) {
  const r = rng(193);
  for (let i = 0; i < 67; i++) {
    const v = r(), x = (r() * w + time * (3 + weather)) % w, y = horizon + 30 + v * h * .43;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + 12 * v, y - 2.2, x + 39 * v + 9, y + 1.9);
    g.strokeStyle = i % 4 ? '#dfdfba78' : '#3d645a84'; g.lineWidth = .72 + v; g.stroke();
  }
}
function deck({ ctx: g }, { bounds: { width: w, height: h } }) {
  const y = h * .77;
  g.beginPath(); g.moveTo(0, y + 99); g.bezierCurveTo(w * .39, y + 23, w * .79, y + 22, w, y);
  g.lineTo(w, h); g.lineTo(0, h); g.closePath();
  g.fillStyle = wood; g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
  g.clip();
  for (let i = 0; i < 8; i++) {
    const x = w * (i + .3) / 8;
    line(g, [[x, y + 39], [x - w * .07, h]], '#6f553d', 1.25);
  }
  const r = rng(313);
  for (let i = 0; i < 190; i++) {
    const x = r() * w, py = y + r() * h * .23;
    line(g, [[x, py], [x - 4 - r() * 11, py + 14]], i % 3 ? '#67483638' : '#f6d5aab0', .73);
  }
}
function habitat({ ctx: g }, { at: { x, y }, state }) {
  for (const [dx, dy] of [[-29, -7], [23, 8], [-14, 19]]) {
    if (state === 'deep') line(g, [[x + dx - 26, y + dy + 8], [x + dx, y + dy], [x + dx + 27, y + dy + 5]], '#38574e9d', 2.7);
    else oval(g, x + dx, y + dy, 18, 4, null, '#dce0beaf', 1.1, -.14);
  }
}
function curve({ ctx: g }, { points: [from, via, to], width, role, state }) {
  g.beginPath(); g.moveTo(...from); g.quadraticCurveTo(...via, ...to);
  g.lineCap = 'round';
  g.strokeStyle = role === 'fishing-rod' ? ink : state === 'danger' ? '#8b3528' : pale;
  g.lineWidth = role === 'fishing-rod' ? width * .83 : width + .45; g.stroke();
  if (role === 'fishing-rod') {
    g.strokeStyle = '#cfa575'; g.lineWidth = 1.25; g.stroke();
  }
}
function fish({ ctx: g }, { at, size, content, angle }) {
  g.translate(at.x, at.y); g.rotate(angle); g.scale(size, size);
  const cat = content.visual.symbol === 'catfish', h = cat ? 11 : 19;
  shape(g, [[-19, 1], [-37, -h], [-32, -1], [-38, h * .81], [-15, 6]], '#bdaf80', ink, 1.5);
  g.beginPath(); g.moveTo(-23, 0);
  g.bezierCurveTo(-9, -h - 7, 20, -h - 8, 34, -2);
  g.bezierCurveTo(34, h * .65, 6, h + 4, -23, 0);
  g.fillStyle = pale; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.7; g.stroke();
  g.save(); g.clip();
  oval(g, 2, -h * .52, 30, h * .65, cat ? '#939581' : '#a2a57b');
  for (let i = -25; i < 24; i += 3) line(g, [[i, -h - 4], [i + 9, -h * .17 + i * .18]], '#4763549b', .75);
  g.restore();
  oval(g, 24, -4, 2.8, 2.8, ink);
  line(g, [[14, -9], [10, -2], [14, 7]], ink, 1.1);
  if (cat) {
    line(g, [[29, 1], [36, 1], [43, -4]], ink, 1);
    line(g, [[29, 3], [36, 6], [43, 10]], ink, 1);
  }
}
function float({ ctx: g }, { at: { x, y }, radius: r }) {
  oval(g, x, y - r * .52, r * .49, r * .93, pale, ink, 2.2, .10);
  oval(g, x + 1, y - r * .62, r * .32, r * .63, red, null, 0, .13);
  line(g, [[x + 1, y - r * 1.26], [x + 3, y - r * 1.68]], ink, 1.4);
  line(g, [[x - r * .45, y - r * .32], [x + r * .39, y - r * .41]], pale, 2.4);
}
function rings({ ctx: g }, { at: { x, y }, radius: r, strength = 1 }) {
  g.globalAlpha = strength;
  for (const [n, color] of [[1, pale], [.82, '#d0d9b8'], [.65, '#31574d']]) {
    g.beginPath(); g.ellipse(x, y, r * n, r * .30 * n, -.065, .14 + n, Math.PI * 1.98 + n * .36);
    g.strokeStyle = color; g.lineWidth = n === 1 ? 2 : 1.15; g.stroke();
  }
}
function gear({ ctx: g }, { role, at: { x, y }, anchors, radius: r, angle, variant }) {
  if (role === 'fishing-lantern') {
    oval(g, x, y, 26, 29, '#eed18b75');
    shape(g, [[x - 7, y - 12], [x + 7, y - 12], [x + 5, y + 11], [x - 5, y + 11]], '#e5b476', ink, 1.7);
    return;
  }
  if (role === 'fishing-reel') {
    const root = anchors.root;
    line(g, [[root.x - 15, root.y], [root.x + 15, root.y + 4]], ink, 6);
    oval(g, x, y, r, r * .87, pale, ink, 2.6);
    oval(g, x, y, r * .63, r * .55, '#a29272', ink, .9);
    line(g, [[x, y], [x + Math.cos(angle) * r * .68, y + Math.sin(angle) * r * .68]], ink, 2.1);
  } else if (role === 'fishing-bait') {
    oval(g, x, anchors.tray.y, r + 7, r * .52, paper, ink, 1.1);
    oval(g, x, y, r * .55, variant ? 6 : 4, variant ? red : reed, ink, 1.2, -.22);
    for (let i = -1; i <= 1; i++) line(g, [[x + i * 5, y], [x + i * 8, y - i * 7]], ink, 1.3);
  } else {
    line(g, [[x - r, anchors.tray.y], [x, y], [x + r, anchors.tray.y]], ink, 1.25);
    oval(g, x, y, 4, 10, red, ink, 1.3);
  }
}
function board({ ctx: g }, { box }) {
  const { width: w, height: h } = box;
  rect(g, 0, 0, w, h, paper);
  shape(g, [[5,6],[w - 5,4],[w - 7,h - 6],[6,h - 4]], null, ink, 1.3);
  paperGrain(g, box, 31, Math.ceil(w * h / 34));
}
function scale({ ctx: g }, { box: { width: w, height: h } }) {
  line(g, [[12, h * .83], [w - 12, h * .83]], ink, 1.1);
  for (let i = 1; i < 16; i++) {
    const x = 12 + i * (w - 24) / 16;
    line(g, [[x, h * .83], [x, h * .83 - (i % 4 ? 4 : 8)]], ink, .9);
  }
}
function splash({ ctx: g }, d) {
  const { x, y } = d.at;
  const r = d.radius ?? 18 + d.phase * 43;
  rings({ ctx: g }, { ...d, radius: r });
  if (d.kind) {
    const color = d.kind === 'rejected-action' || d.state === 'lost' ? red : pale;
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI / 4 + Math.PI, dx = Math.cos(a) * r, dy = Math.sin(a) * r * .56;
      line(g, [[x + dx, y + dy], [x + dx * 1.25, y + dy * 1.27]], color, 2.15);
    }
  }
}
function net({ ctx: g }, { at: { x, y }, size }) {
  oval(g, x, y, 46 * size, 18 * size, '#4053498a', '#96764d', 3, -.13);
  for (let i = -4; i <= 4; i++) line(g, [[x + i * 10 - 14, y - 11], [x + i * 12 + 12, y + 11]], '#e1d8af87', 1.1);
}
const dom = () => {};
export const painters = {
  'fishing-shore': shore, 'fishing-current': current, 'fishing-deck': deck, 'fishing-habitat': habitat,
  'fishing-reel': gear, 'fishing-float': float, 'fishing-fish': fish, 'fishing-bait': gear, 'fishing-depth': gear,
  'fishing-lantern': gear, 'fishing-rod': curve, 'fishing-line': curve, 'fishing-board': board, 'fishing-scale': scale,
  'fishing-rings': rings, 'fishing-ripple': splash, 'fishing-net': net, presentation: splash,
  'fishing-dialog': dom, 'fishing-note': dom, 'fishing-mast': dom, 'fishing-controls': dom, 'fishing-stat': dom,
  'fishing-tension': dom, 'fishing-action': dom, 'fishing-label': dom, 'fishing-delta': dom,
};
