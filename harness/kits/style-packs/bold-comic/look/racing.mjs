import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

export const painters = {
  mark(ctx, x, y, w, h, fill, ink) {
    shape(ctx, [[x + 2, y], [x + w, y], [x + w - 2, y + h], [x, y + h]], fill, ink, 1.35);
  },
  grounds({ ctx, palette: p }, { projection: { w, h, left, top, mapWidth: width, mapHeight: height, sx, sy }, variant }) {
    rect(ctx, 0, 0, w, h, p.sky);
    const ridge = variant === 'night' ? '#5c6292' : variant === 'kiln' ? '#dc7452' : '#79b596';
    shape(ctx, [[0, top + height * .21], [w * .23, top + height * .04], [w * .56, top + height * .21],
      [w, top - 8], [w, top + height], [0, top + height * .89]], ridge, p.ink, 3);
    shape(ctx, [[0, top + height * .91], [w * .39, top + height * .85], [w * .59, top + height * .97],
      [w, top + height * .72], [w, h], [0, h]], '#e4ab57', p.ink, 3);
    halftone(ctx, { y: top, width: w, height: height * .95 }, '#382d4254', {
      step: 8, radius: 1.45, mask: (x, y) => y > top + height * (.51 + x / w * .36),
    });
    for (let i = 0; i < 11; i++) {
      const x = left + width * (.043 + i * .091);
      const y = top + (i % 2 ? 390 : 36) * sy;
      const r = Math.max(9, sx * (13 + i % 3 * 4));
      shape(ctx, [[x - r, y + 8], [x - r * .7, y - r * .9], [x + r * .28, y - r * 1.4],
        [x + r * 1.24, y - r * .48], [x + r * .74, y + 7]], i % 2 ? '#2d7564' : '#f3d678', p.ink, 2.5);
      line(ctx, [[x - r * .69, y + 2], [x + r * .16, y - r * 1.09]], '#fcf0ae', 1.6);
    }
  },
  circuit({ ctx, palette: p }, { projection: V, path, width }) {
    ctx.translate(V.left + 2, V.top + 5);
    ctx.scale(V.sx, V.sy);
    ctx.lineWidth = width + 17;
    ctx.strokeStyle = '#2f204872';
    ctx.stroke(path);
    ctx.translate(-2 / V.sx, -5 / V.sy);
    for (const [color, thickness] of [[p.ink, width + 12], ['#fff1b0', width + 6], ['#3b3754', width], ['#caacd4', 2]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      if (thickness === 2) ctx.setLineDash([12, 10, 3, 10]);
      ctx.stroke(path);
    }
  },
  kart({ ctx, palette: p }, { x, y, angle, scale, state }) {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    shape(ctx, [[-21, 1], [22, 2], [21, 10], [-16, 13]], '#1f19399a');
    for (const a of [-13, 11]) for (const b of [-8, 7]) {
      shape(ctx, [[a - 5, b - 4], [a + 5, b - 4], [a + 5, b + 4], [a - 5, b + 5]], p.ink, '#1a1430', 1);
    }
    shape(ctx, [[-20, -7], [-6, -10], [19, -6], [22, 0], [19, 6], [-6, 10], [-20, 7]],
      state === 'fail' ? '#e77837' : '#ec4f5c', '#1e1531', 2.5);
    shape(ctx, [[5, -6], [18, -4], [21, 0], [17, 3], [8, 2]], '#ffdb63', '#27183a', 1.5);
    oval(ctx, -3, 0, 6, 5.5, '#fff1b3', '#27183a', 1.8);
    line(ctx, [[-2, -4], [1, 0], [-1, 3]], '#391b49', 2.8);
  },
  cockpit({ ctx, palette: p }, { box: { x, y, width, height }, rows }) {
    const rim = [[x + 1, y + 8], [x + width - 12, y], [x + width, y + height - 6],
      [x + 16, y + height]];
    shape(ctx, rim.map(([a, b]) => [a + 4, b + 5]), '#31264470');
    shape(ctx, rim, '#e6ad62', p.ink, 3);
    halftone(ctx, { x: x + 17, y: y + 12, width: width - 34, height: height - 26 }, '#653c6b62', { step: 7, radius: 1.15 });
    for (const row of rows) line(ctx, [[x + 14, row + 3], [x + width - 10, row - 3]], p.ink, 2);
  },
  reaction({ ctx, palette: p, art }, { x, y, angle, progress, state }) {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = 1 - progress;
    if (state === 'slide' || state === 'loss') {
      shape(ctx, [[-21, 0], [-33, -4], [-36, -13], [-42, -5], [-55, -4], [-45, 1],
        [-54, 11], [-39, 6], [-27, 10], [-31, 2]], state === 'loss' ? '#ff8168' : art.mark, p.ink, 2.5);
    } else for (const [dy, length] of [[-9, 30], [0, 48], [9, 36]]) {
      shape(ctx, [[-21, dy], [-21 - length * (.3 + progress), dy * 2], [-26, dy + 4]], art.mark, p.ink, 1.3);
    }
  },
};
