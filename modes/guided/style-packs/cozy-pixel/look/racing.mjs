import { line, pixelCel, rect } from '../../_shared/draw.mjs';

const grove = [
  '....aaa....', '..aabbaa...', '.abbbbcaa..', 'aabbbbbcca.', 'abbbcbbbcca',
  'aabbbbbccaa', '.accccccaa.', '...aacca...', '.....t.....', '....tt.....',
];
const driver = [
  '...www.....www.....', '...www.....www.....', '.oooooorrrrrrrrooo.',
  'oorrrrrgggggrrrrroo', 'orrrrrggsssggrrrmmo', 'orrrrrggsssggrrrmmo',
  'oorrrrrgggggrrrrroo', '.oooooorrrrrrrrooo.', '...www.....www.....', '...www.....www.....',
];
export const painters = {
  mark(ctx, x, y, w, h, fill, _ink) {
    rect(ctx, Math.round(x), Math.round(y), w, h, fill);
  },
  grounds({ ctx, palette: p }, { projection: { w, h, left, top, mapWidth: width, mapHeight: height, sx, sy }, variant }) {
    rect(ctx, 0, 0, w, h, p.sky);
    const grass = variant === 'kiln' ? '#b88460' : variant === 'night' ? '#48585b' : '#a5b880';
    for (let band = 0; band < 12; band++) {
      const y = top + band * height / 12;
      const inset = Math.abs(band - 5) * sx * 6;
      rect(ctx, left + inset, y + 9, width - inset * 2, height / 12 + 8, '#3c483653');
      rect(ctx, left + inset, y, width - inset * 2, height / 12 + 2, band % 2 ? grass : p.ground);
    }
    for (let i = 0; i < 34; i++) {
      const upper = i < 17;
      const x = left + (32 + (i % 17) * 58) * sx;
      const y = top + (upper ? 24 + i % 3 * 9 : 387 + i % 3 * 9) * sy;
      const pitch = Math.max(1.3, sx * (upper ? 2.7 : 3.35));
      rect(ctx, x + 4, y + pitch * 8, pitch * 11, pitch * 2, '#364d3b60');
      pixelCel(ctx, grove, { a: '#3c5845', b: '#6e8b52', c: '#9daa66', t: '#724d34' }, x, y, pitch);
    }
  },
  circuit({ ctx, palette: p }, { projection: V, path, width }) {
    ctx.translate(V.left, V.top + 3);
    ctx.scale(V.sx, V.sy);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = width + 15;
    ctx.stroke(path);
    ctx.setLineDash([]);
    for (const [color, thickness] of [[p.surface, width + 5], [p.night, width], ['#d6ccaa70', 2]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      if (thickness === 2) ctx.setLineDash([11, 16]);
      ctx.stroke(path);
    }
  },
  kart({ ctx, palette: p, art }, { x, y, angle, scale }) {
    ctx.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    rect(ctx, -19, 5, 42, 9, '#20170d75');
    pixelCel(ctx, driver, { w: '#1c191e', o: '#352a27', r: art.car, g: '#68604f', s: '#ffedc4', m: art.mark }, -21, -11, 2.2);
  },
  cockpit({ ctx, palette: p }, { box: { x, y, width, height }, rows }) {
    rect(ctx, x, y + 6, width, height, '#382a3260');
    rect(ctx, x, y, width, height, p.ink);
    rect(ctx, x + 4, y + 4, width - 8, height - 9, '#665344');
    for (const row of rows) line(ctx, [[x + 11, row], [x + width - 11, row]], '#ccab7466', 2);
    for (const side of [x + 8, x + width - 14]) {
      rect(ctx, side, y + 8, 6, 6, p.surface);
      rect(ctx, side, y + height - 15, 6, 6, p.surface);
    }
  },
  reaction({ ctx, art }, { x, y, angle, progress, state }) {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = 1 - progress * .85;
    for (let i = 0; i < 9; i++) {
      const direction = state === 'win' && i % 2 ? 1 : -1;
      const accent = state === 'loss' || state === 'slide' ? '#ff8168' : art.mark;
      rect(ctx, direction * (24 + i * 2 + progress * 20), (i % 3 - 1) * (7 + progress * 14), 4 + i % 2 * 2, 4, i % 2 ? accent : '#fff0bd');
    }
  },
};
