import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const ink = '#41463c', paper = '#faf0d9', olive = '#6f7b6a', red = '#a15445', shadow = '#704b3c';
function arch(g, x, y, w, h, fill, stroke = ink) {
  g.beginPath();
  g.moveTo(x, y + h); g.lineTo(x, y + w * .28);
  g.bezierCurveTo(x, y - w * .08, x + w, y - w * .08, x + w, y + w * .28);
  g.lineTo(x + w, y + h); g.closePath();
  g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 2; g.stroke();
}

export const painters = {
  'story-room'({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
    rect(g, 0, 0, w, h, '#e8d7b6');
    const bw = w * .38, x = w * .31, y = h * .291;
    arch(g, x - 8, y - 9, bw + 16, h * .25 + 14, '#b9a17e');
    arch(g, x, y, bw, h * .25, '#a3a398');
    for (let i = 0; i < 10; i++) {
      const dx = x + 7 + (bw - 14) * i / 10, rise = h * (.046 + (i * 17 % 7) * .017);
      shape(g, [[dx, h * .539], [dx, h * .539 - rise], [dx + bw * .048, h * .521 - rise],
        [dx + bw * .091, h * .539 - rise], [dx + bw * .091, h * .539]], i % 2 ? '#748174' : '#8b8978');
    }
    for (const fraction of [.33, .67]) line(g, [[x + bw * fraction, y + 2], [x + bw * fraction, h * .543]], '#aca07f', 4);
    line(g, [[0, horizon - h * .083], [w, horizon - h * .083]], '#a19375', 2);
    paperGrain(g, { width: w, height: horizon }, 91, Math.ceil(w * horizon / 150));
  },
  'story-light'({ ctx: g, time }, { bounds: { width: w, height: h } }) {
    const x = w * .63 + Math.sin(time * .9) * 3;
    oval(g, x, h * .374, 10, 9, '#f8e7b4ac');
    line(g, [[x - 11, h * .374], [x + 11, h * .374]], '#8d8a7565', 1);
  },
  'story-person'({ ctx: g, time }, { at: { x, y }, size, kind, state, phase = 0 }) {
    g.translate(x, y); g.scale(size / 100, size / 100);
    if (state === 'absent') { arch(g, -24, -48, 48, 48, '#ab9476'); return; }
    const creator = kind === 'creator', bob = Math.sin(time * 2) * .7;
    g.translate((creator ? 1 : -1) * phase * 4, bob);
    arch(g, -30, -42, 60, 45, creator ? olive : red);
    oval(g, 0, -59, 18, 23, '#ead0ab', ink, 1.25, creator ? -.18 : .12);
    g.beginPath(); g.moveTo(-19, -57); g.quadraticCurveTo(-25, -89, 5, -84);
    g.quadraticCurveTo(24, -81, 17, -66); g.quadraticCurveTo(4, -70, -4, -75);
    g.quadraticCurveTo(-10, -58, -19, -57); g.fillStyle = creator ? shadow : ink; g.fill();
    for (const dx of [-7, 7]) oval(g, dx, -62, 1.6, 1.2, ink);
    g.beginPath(); g.moveTo(-5, -49); g.quadraticCurveTo(1, state === 'celebrate' ? -42 : -47, 6, -50);
    g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke();
    line(g, [[-19, -27], [-10, -5], [27, -12 - phase * 10]], paper, 3);
  },
  'story-desk'({ ctx: g }, { bounds: { y, width: w, height: h }, polygon }) {
    rect(g, 0, y, w, h, '#926b55');
    shape(g, polygon, '#b78e69', ink, 2);
    for (let i = 1; i < 9; i++) line(g, [[0, y + h * (i / 9) ** 1.7], [w * .64, y + h * (i / 9) ** 1.7 + i * 2]], '#68493e58', 1);
    paperGrain(g, { y, width: w, height: h }, 62, Math.ceil(w * h / 320));
  },
  'story-promise'({ ctx: g }, { at: { x, y }, size }) {
    const u = size / 100;
    shape(g, [[x - 7*u, y], [x + 7*u, y], [x + 7*u, y + 17*u], [x, y + 12*u], [x - 7*u, y + 17*u]], paper, ink);
  },
  'story-work'({ ctx: g }, { box: { x, y, width: w, height: h }, content, state }) {
    arch(g, x, y, w, h, '#626551');
    arch(g, x + w * .09, y + h * .12, w * .82, h * .64, '#a7a28a');
    const wheel = content.visual.symbol === 'press' ? .25 : .68;
    oval(g, x + w * wheel, y + h * .39, w * .092, h * .15, paper, ink, 2);
    for (let i = 0; i < 4; i++) line(g, [[x + w * (.40 + i * .057), y + h * .32], [x + w * (.40 + i * .057), y + h * .44]], ink, 2);
    rect(g, x + w * .11, y + h * .60, w * .78, h * .29, ink);
    oval(g, x + w * .85, y + h * .52, 4, 4, state === 'lost' ? red : '#d8b977');
  },
  'story-proof'({ ctx: g }, { box: { x, y, width: w, height: h }, material, credit, permission, strip, state }) {
    shape(g, [[x + 4, y], [x + w - 5, y], [x + w, y + h], [x, y + h]], paper, ink, 1.4);
    if (material !== 'none') shape(g, [[x + w*.12, y + h*.65], [x + w*.25, y + h*.19], [x + w*.47, y + h*.65]], olive, ink);
    if (strip) line(g, [[x + w * .13, y + h * .81], [x + w * (credit ? .62 : .29), y + h * .80]], credit ? ink : red, 2);
    if (permission || state !== 'playing') oval(g, x + w * .77, y + h * .49, w * .12, h * .27, null, state === 'lost' ? red : olive, 2);
  },
  'story-reach'({ ctx: g }, { box: { x, y, width: w, height }, value }) {
    for (let i = 0; i < 12; i++) oval(g, x + i * w / 12, y + height / 2, 2.8, 2.2, i < value ? paper : shadow, ink);
  },
  'story-target'({ ctx: g }, { box: { x, y, width: w, height: h }, kind }) {
    const corners = [[x + w*.04, y], [x + w - 3, y + 3], [x + w*.96, y + h], [x, y + h - 3]];
    shape(g, corners.map(([a, b]) => [a + 2, b + 5]), '#715143');
    shape(g, corners, paper, ink, 1.5);
    if (kind === 'open') {
      line(g, [[x + w*.04, y], [x + w*.5, y + h*.62], [x + w - 3, y + 3]], shadow, 1.6);
      oval(g, x + w*.5, y + h*.62, w * .065, h * .12, red, shadow, 2);
    } else for (let i = 0; i < 4; i++) line(g, [[x + w*.14, y + h * (.27 + i*.16)], [x + w*(.82 - i%3*.09), y + h * (.28 + i*.16)]], olive, 1.3);
  },
  presentation: pack.effect.roles.presentation.paint,
};
