import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

export const painters = {
  mark(ctx, x, y, w, h, fill, ink) {
    shape(ctx, [[x, y + 1], [x + w - 1, y], [x + w, y + h - 1], [x + 1, y + h]], fill, ink, .55);
  },
  grounds({ ctx, palette: p }, { projection: { w, h, left, top, mapWidth: width, mapHeight: height, sx, sy }, variant }) {
    rect(ctx, 0, 0, w, h, p.sky);
    const wash = variant === 'night' ? '#53677d45' : variant === 'kiln' ? '#bd74534c' : '#858c6542';
    for (let i = 0; i < 12; i++) {
      const y = top + height * (.14 + i * .062);
      const edge = left + width * (.025 + i % 3 * .015);
      ctx.beginPath();
      ctx.moveTo(edge, y + 16);
      ctx.bezierCurveTo(w * .28, y - 38 * sy, w * .72, y + 35 * sy, w - edge, y - 2);
      ctx.strokeStyle = wash;
      ctx.lineWidth = 12 + i % 3 * 3;
      ctx.stroke();
    }
    for (let i = 0; i < 22; i++) {
      const x = left + (34 + i % 11 * 92) * sx, y = top + ((i < 11 ? 38 : 392) + i % 3 * 8) * sy;
      const r = (9 + i % 4 * 2) * Math.max(.62, sx);
      oval(ctx, x + r * .7, y + r * .74, r * 1.4, r * .46, '#4c493437');
      oval(ctx, x, y - r * .25, r, r * .8, '#7b83546b', '#656646b0', .7, -.25);
      oval(ctx, x - r * .37, y - r * .65, r * .64, r * .59, '#a6a26c75');
      line(ctx, [[x - r * .13, y + r * .8], [x + r * .13, y - r * .8]], '#3e463d', .9);
    }
    paperGrain(ctx, { width: w, height: h }, 201, 6900);
  },
  circuit({ ctx, palette: p }, { projection: V, path, width }) {
    ctx.translate(V.left, V.top);
    ctx.scale(V.sx, V.sy);
    for (const [color, thickness] of [['#4a3b2950', width + 15], [p.ink, width + 6],
      ['#f1d5a6', width + 2], ['#524f54', width - 5], ['#ceb99d90', 1.4]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      if (thickness < 2) ctx.setLineDash([5, 11]);
      ctx.stroke(path);
    }
  },
  kart({ ctx, palette: p }, { x, y, angle, scale }) {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    oval(ctx, -1, 5, 22, 9, '#29223065');
    for (const x of [-12, 12]) for (const y of [-9, 8]) oval(ctx, x, y, 5.2, 3.7, p.ink);
    ctx.beginPath();
    ctx.moveTo(-18, -6);
    ctx.bezierCurveTo(-8, -13, 14, -10, 21, -4);
    ctx.quadraticCurveTo(26, 0, 21, 4);
    ctx.bezierCurveTo(14, 10, -11, 12, -18, 6);
    ctx.closePath();
    ctx.fillStyle = '#b65b46';
    ctx.strokeStyle = '#352a30';
    ctx.lineWidth = 1.7;
    ctx.fill();
    ctx.stroke();
    oval(ctx, -2, 0, 6.1, 5.1, '#eed8a0', p.ink, 1);
    line(ctx, [[-2, -4], [2, -1], [0, 3]], p.ink, 1.5);
    for (let i = 0; i < 6; i++) line(ctx, [[7 + i * 1.8, 4], [11 + i * 1.5, -3]], '#f1cf8f', .75);
  },
  cockpit({ ctx }, { box: { x, y, width, height }, rows }) {
    shape(ctx, [[x + 3, y + 1], [x + width - 1, y], [x + width - 4, y + height], [x, y + height - 3]],
      '#69574e62');
    shape(ctx, [[x + 4, y - 2], [x + width - 4, y + 2], [x + width - 6, y + height - 6], [x + 2, y + height - 8]],
      '#e7d1a8', '#393237', 1.8);
    for (const row of rows) line(ctx, [[x + 11, row - 1], [x + width - 11, row + 1]], '#68584e88', 1);
    paperGrain(ctx, { x: x + 8, y: y + 6, width: width - 16, height: height - 17 }, 14, 260);
  },
  reaction({ ctx }, { x, y, angle, progress, state }) {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = (1 - progress) * .84;
    for (let i = 0; i < 7; i++) {
      oval(ctx, -25 - i * 2 - progress * 13, (i % 3 - 1) * (8 + progress * 15),
        3 + i % 3 * 1.1, 1.3 + progress * 2, state === 'slide' || state === 'loss' ? '#b54e3b' : '#e7c46f', undefined, 0, i * .25);
    }
  },
};
