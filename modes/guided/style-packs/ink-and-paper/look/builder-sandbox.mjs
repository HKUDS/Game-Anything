import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#3f493f', paper = '#f7e9ca', earth = '#d3bf96', moss = '#657e70', rust = '#8d4438';

export const painters = {
  'site-portrait'({ ctx }) { rect(ctx, 0, 0, 25, 25, '#f1e2bb'); },
  'site-landscape'({ ctx: g }, { bounds: { width: w, height: h }, horizon, polygon, start, end }) {
    const wash = g.createLinearGradient(0, 0, w * .14, h);
    for (const [n, color] of [[0, '#f7eacb'], [.36, '#eee2bf'], [1, '#a8aa85']]) wash.addColorStop(n, color);
    rect(g, 0, 0, w, h, wash);
    for (let i = 0; i < 7; i++) {
      const y = horizon + i * 7 - 33;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(w * .2, y - 76, w * .45, y + 73, w * .65, y);
      g.quadraticCurveTo(w * .86, y - 61 + i * 2, w, y + 8);
      g.strokeStyle = i === 0 ? '#78806d' : '#958c6d85'; g.lineWidth = i === 0 ? 1.7 : .8; g.stroke();
    }
    const xs = [...polygon, start, end].map(([x]) => x), ys = [...polygon, start, end].map(([, y]) => y);
    const x = Math.min(...xs) - 30, y = Math.min(...ys) - 46;
    const a = Math.max(...xs) + 30, b = Math.max(...ys) + 33;
    const corners = [[x - 6, y + 9], [x + 5, y], [a - 5, y - 10], [a + 9, y + 10], [a + 1, b], [x - 7, b - 4]];
    shape(g, corners.map(([x, y]) => [x + 4, y + 9]), '#525c4466');
    shape(g, corners, '#f1e1b7', '#666952', 1.5);
    shape(g, [[x+2,y+11], [a-2,y+2], [a-5,b-5], [x-1,b-10]], null, '#9f9873', .7);
    g.save();
    g.beginPath(); g.rect(x + 6, y + 12, a - x - 12, b - y - 22); g.clip();
    for (let row = y + 20; row < b; row += 17) line(g, [[x, row], [a, row - 4]], '#8a886026', .7);
    for (let col = x + 16; col < a; col += 17) line(g, [[col, y], [col + 6, b]], '#8a886022', .7);
    g.restore();
    const random = rng(42);
    for (let i = 0; i < 74; i++) {
      const px = random() * w, py = horizon + random() * (h - horizon);
      if (px > x && px < a && py > y && py < b) continue;
      for (let n = 0; n < 4; n++) line(g, [[px + n * 3, py], [px + n * 3 + 5, py - 7]], '#526c5158', .8);
    }
    paperGrain(g, { width: w, height: h }, 55, Math.ceil(w * h / 295));
  },
  'site-weather'({ ctx: g, time, reducedMotion }, { bounds: { width: w, height: h } }) {
    if (reducedMotion) return;
    for (let i = 0; i < 9; i++) {
      const x = (19 + time * 7 + i * 145) % w, y = h * (.27 + i * .082);
      line(g, [[x, y], [x + 5, y - 1], [x + 10, y + Math.sin(time + i) * 3]], '#fcf3d3bb', 1.6);
    }
  },
  'site-route'({ ctx: g }, { points, width, state, variant }) {
    const [a, b] = points, dx = b[0] - a[0], dy = b[1] - a[1];
    if (!width) {
      g.setLineDash(state === 'open' ? [4, 4] : [1, 5]);
      line(g, points, state === 'open' ? moss : '#7d856276', state === 'open' ? 2.5 : 1.25);
      return;
    }
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length, ny = dx / length;
    for (const sign of [-1, 1]) {
      line(g, points.map(([x, y]) => [x + nx * width * .42 * sign, y + ny * width * .42 * sign]), ink, 1.7);
    }
    line(g, points, state === 'failed' ? '#b27258' : state === 'live' ? '#7c9f82' : earth, width * .63);
    for (let i = 8; i < length; i += variant === 'beam' ? 9 : 14) {
      const x = a[0] + dx * i / length, y = a[1] + dy * i / length;
      line(g, [[x - nx * width * .4 - 2, y - ny * width * .4], [x + nx * width * .4 + 2, y + ny * width * .4]], ink, .85);
    }
  },
  'site-joint'({ ctx: g, time }, { at: [x, y], size: s, state, marked }) {
    oval(g, x + 2, y + 5, s + 3, s * .74, '#625f4448', null, 1, -.2);
    if (state === 'next') {
      g.setLineDash([3, 3]); oval(g, x, y, s + 6 + Math.sin(time * 4), s + 5, null, moss, 1.8);
      g.setLineDash([]);
    }
    oval(g, x, y, s, s * .86, marked ? '#e4b398' : paper, marked ? rust : ink, 1.6, -.15);
    if (marked) line(g, [[x - s*.55,y + 2], [x - 1,y - s*.5], [x + s*.5,y + 3]], rust, state === 'failed' || state === 'weak' ? 3.4 : 1.7);
    else oval(g, x, y, s * .28, s * .26, state === 'used' ? moss : null, ink, 1);
    for (let i = -1; i <= 1; i++) line(g, [[x + s*.45 + i*2,y + s*.48], [x + s*.61 + i*2,y + s*.24]], ink, .7);
  },
  'site-prop'({ ctx: g }, { at: [x, y], size, kind, state, content }) {
    g.translate(x, y); g.scale(size / 24, size / 24);
    oval(g, 4, kind === 'tree' ? 2 : 10, 26, 6, '#4c544f3f', null, 1, -.12);
    if (kind === 'tree') {
      line(g, [[-3, 1], [0, -28], [-6, -39]], ink, 2.4);
      for (const [x, y, r] of [[-12,-21,15], [8,-31,17], [-4,-39,18]]) {
        oval(g, x, y, r, r * .8, '#a0ab86cf', moss, 1.1, -.26);
        line(g, [[x-r*.7,y+3],[x-3,y-5],[x+3,y-4],[x+r*.54,y-8]], '#5a745d', .85);
      }
      return;
    }
    if (kind === 'bench' || kind === 'stock') {
      shape(g, [[-18, -9], [13, -13], [21,-4], [18,8], [-18,7]], earth, ink, 1.6);
      for (let i = 0; i < 4; i++) line(g, [[-17, -8 + i * 4], [17, -10 + i * 4]], rust, .8);
      line(g, [[-14, 7], [-16, 13]], ink, 2); line(g, [[15, 7], [14, 13]], ink, 2);
      return;
    }
    const live = state === 'live', symbol = content.visual.symbol;
    if (symbol === 'wire-destination') {
      line(g, [[-10,9],[2,8],[2,-30],[13,-36],[20,-29]], ink, 3);
      if (live) oval(g, 16, -26, 23, 17, '#ffdb7c62');
      shape(g, [[4,-25],[11,-36],[22,-34],[29,-24]], live ? '#efba61' : moss, ink, 1.6);
      oval(g, 16, -24, 10, 3, live ? '#fff0a8' : paper, ink, 1);
    } else if (symbol === 'pipe-destination') {
      shape(g, [[-22,7],[-20,-12],[17,-14],[22,7]], live ? moss : earth, ink, 1.5);
      for (const dx of [-13, -4, 5, 14]) {
        line(g, [[dx,2],[dx-1,-11]], ink, 1.2);
        oval(g, dx-2, -11, 4, 6, live ? '#deb56d' : '#a08e67', ink, .9);
      }
    } else if (symbol === 'beam-destination') {
      shape(g, [[-20,-12],[0,-35],[20,-15],[13,-10],[-20,-9]], live ? '#deb56d' : moss, ink, 1.7);
      line(g, [[-15,-10],[-15,7],[14,7],[14,-11]], ink, 2.2);
      line(g, [[-15,6],[14,-7]], ink, 1.2);
    } else {
      shape(g, [[-21,7],[-16,-19],[-1,-26],[19,-19],[22,7]], live ? '#c9cf93' : earth, ink, 1.7);
      oval(g, 0, -13, 12, 9, kind === 'source' ? moss : paper, ink, 1.2);
      if (symbol === 'pipe-source') line(g, [[-8,-12],[8,-12]], paper, 2);
      else line(g, [[-8,-12],[0,-18],[8,-12],[0,-6],[-8,-12]], kind === 'source' ? paper : rust, 1.6);
      line(g, [[-15,3],[17,3]], ink, .9);
    }
  },
  'site-crew'({ ctx: g }, { at: [x,y], size, facing, phase, rise, pose, index }) {
    oval(g, x + 2, y, size * .28, size * .055, '#4c544f45');
    g.translate(x,y-rise); g.scale(size / 100 * facing, size / 100);
    const coat = ['#b78457', '#819977', '#8999a0'][index];
    line(g, [[-10,-36],[-15,-18 + 4*phase],[-19,0]], ink, 9);
    line(g, [[8,-38],[11,-20 - 5*phase],[16,0]], moss, 10);
    shape(g, [[-23,-69],[-11,-78],[10,-76],[25,-61],[18,-30],[-18,-33]], coat, ink, 1.9);
    for (let i = 0; i < 5; i++) line(g, [[-16 + i*5,-46],[-12 + i*5,-39]], ink, .85);
    const hand = pose === 'celebrate' ? -82 : -49 - phase * 7;
    line(g, [[15,-64],[22,-49],[33,hand]], ink, 7);
    oval(g, 34, hand, 5, 5, earth, ink, .9);
    oval(g, 1, -85, 14, 14, '#eac8a1', ink, 1.7, -.13);
    shape(g, [[-22,-91],[-12,-95],[-8,-101],[9,-99],[17,-91],[22,-90]], coat, ink, 1.7);
    oval(g, 8,-85,1.8,1.9,ink);
  },
  'site-flow'({ ctx: g, time }, { path }) {
    g.setLineDash([6, 13]); g.lineDashOffset = -time * 22;
    line(g, path, '#fff1a7', 2.7);
  },
  presentation({ ctx: g }, { at: { x, y }, anchors, state, kind, easedPhase, reducedMotion }) {
    const r = 18 + easedPhase * 15, color = ['lost', 'failed'].includes(state) ? rust : moss;
    if (kind === 'contact' && !reducedMotion) line(g, [[anchors.from.x, anchors.from.y], [x, y]], color + '95', 1.4);
    oval(g, x, y, r, r * .71, null, color, 2.1, -.25);
    for (let i = -1; i <= 1; i++) line(g, [[x - r - 5 + i*4, y + 6], [x - r + i*4, y - 1]], color, 1.15);
  },
};
