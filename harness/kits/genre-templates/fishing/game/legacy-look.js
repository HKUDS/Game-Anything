import art from './art-settings.js';
import { line, oval, poly, rect } from './draw.js';
import { boat, fish, habitat, paintTerrain, paintCurrent } from './water.js';

export const base = {};
const dom = () => {};
function curve({ ctx: c }, { points: [from, control, to], width, state, role }) {
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo(...control, ...to);
  c.lineCap = 'round';
  c.strokeStyle = role === 'fishing-rod' ? art.trim : state === 'danger' ? art.float : art.sun;
  c.lineWidth = width;
  c.stroke();
  if (role === 'fishing-rod') {
    c.strokeStyle = art.glint;
    c.lineWidth = width * .29;
    c.stroke();
  }
}
function ring({ ctx: c }, { at: { x, y }, radius, strength = 1 }) {
  c.globalAlpha = strength;
  for (const scale of [1, .75, .49]) {
    oval(c, x, y + 2, radius * scale, radius * scale * .33, null, art.glint, 2);
  }
}
export const painters = {
  'fishing-shore': ({ ctx }, { layout }) => paintTerrain(ctx, layout, art),
  'fishing-current': ({ ctx, time }, { layout, weather }) => paintCurrent(ctx, { layout, time, weather }, art),
  'fishing-deck': ({ ctx }, { bounds: { width, height } }) => boat(ctx, width, height, art),
  'fishing-habitat': ({ ctx, time }, { at, state }) => habitat(ctx, at, state, art, time),
  'fishing-rod': curve, 'fishing-line': curve,
  'fishing-reel'({ ctx: c }, { at: { x, y }, radius, angle, anchors: { root } }) {
    rect(c, root.x - 14, root.y - 3, 28, 12, art.trim, 3);
    oval(c, x, y, radius, radius + 1, art.trim);
    oval(c, x, y, radius * .67, radius * .67, art.wood);
    const dx = Math.cos(angle) * radius * .54, dy = Math.sin(angle) * radius * .54;
    line(c, [[x - dx, y - dy], [x + dx, y + dy]], art.glint, 2);
  },
  'fishing-float'({ ctx: c }, { at: { x, y }, radius }) {
    oval(c, x, y - radius * .38, radius * .53, radius * 1.13, art.trim);
    oval(c, x, y - radius * .53, radius * .39, radius * .94, art.float);
    rect(c, x - radius * .37, y - radius * .38, radius * .74, radius * .34, art.sun, 2);
  },
  'fishing-fish'({ ctx }, { at, size, content, angle, state }) {
    if (state === 'fight') ctx.globalAlpha = .84;
    fish(ctx, at.x, at.y, size, Number(content.visual.symbol === 'catfish'), art, angle);
  },
  'fishing-bait'({ ctx: c }, { at: { x, y }, anchors: { tray }, radius, variant }) {
    oval(c, x, tray.y + 2, radius + 12, radius * .48 + 2, art.trim);
    oval(c, x, tray.y - 2, radius + 9, radius * .46, art.glint);
    c.translate(x, y);
    if (variant === 0) {
      oval(c, 1, -1, 11, 5.5, art.shore);
      for (const side of [-1, 1]) line(c, [[-3, 0], [-14, side * 8], [-20, side * 8]], art.shore, 2.2);
      line(c, [[7, -1], [16, -7], [22, -9]], art.trim, 1.6);
      oval(c, 7, -3, 2, 2, art.sun);
    } else {
      poly(c, [[-18, 4], [-10, -8], [12, -7], [21, 1], [10, 7]], art.float, art.trim, 2);
      line(c, [[-8, -5], [-2, 4], [8, 5]], art.sun, 2);
    }
  },
  'fishing-depth'({ ctx: c }, { at: { x, y }, anchors: { tray }, radius }) {
    rect(c, x - radius - 5, tray.y - 7, radius * 2 + 10, 14, art.trim, 4);
    line(c, [[x - radius, tray.y + 1], [x + radius, tray.y + 1]], art.sun, 2);
    line(c, [[x - radius, tray.y - 1], [x, y], [x + radius - 4, tray.y - 3]], art.glint, 2);
    oval(c, x, y, 4, 9, art.float);
  },
  'fishing-lantern'({ ctx: c }, { at: { x, y } }) {
    const halo = c.createRadialGradient(x, y, 2, x, y, 90);
    halo.addColorStop(0, art.lamp + '56');
    halo.addColorStop(1, art.lamp + '00');
    c.fillStyle = halo;
    c.fillRect(x - 90, y - 90, 180, 180);
    rect(c, x - 9, y - 15, 18, 26, art.trim, 2);
    rect(c, x - 6, y - 10, 12, 14, art.lamp, 1);
  },
  'fishing-board'({ ctx: c }, { box: { width, height } }) {
    rect(c, 0, 0, width, height, art.deep);
    rect(c, 8, 8, width - 16, height - 16, art.water, 4);
  },
  'fishing-scale'({ ctx: c }, { box: { width, height } }) {
    const y = height * .83;
    line(c, [[20, y], [width - 20, y]], art.glint, 1.5);
    for (let i = 0; i <= 16; i++) {
      const x = 20 + (width - 40) * i / 16;
      line(c, [[x, y], [x, y - (i % 4 === 0 ? 8 : 4)]], art.glint, 1.3);
    }
  },
  'fishing-rings': ring, 'fishing-ripple': ring,
  'fishing-net'({ ctx: c }, { at: { x, y }, size }) {
    oval(c, x, y - 5, 49 * size, 22 * size, art.deep + 'ae', art.wood, 3, -.12);
    for (let i = -3; i <= 3; i++) line(c, [[x + i * 10 - 10, y - 23], [x + i * 12 + 12, y + 12]], art.glint + '5d', 1.2);
  },
  presentation({ ctx, time }, d) { ring({ ctx, time }, { ...d, radius: 18 + d.phase * 52 }); },
  'fishing-dialog': dom, 'fishing-note': dom, 'fishing-mast': dom, 'fishing-controls': dom, 'fishing-stat': dom,
  'fishing-tension': dom, 'fishing-action': dom, 'fishing-label': dom, 'fishing-delta': dom,
};
