import { line, oval, rect, shape } from './look-packs/_shared/draw.mjs';
import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';

export const overlays = {
  surface: ['mast', 'panel'],
  hint: ['label', 'control', 'delta'],
  meter: ['readout'],
};

export const canvasRoles = {
  background: { grounds: [] },
  link: { circuit: [] },
  tile: { kerbs: [] },
  entity: { kart: ['idle', 'walk', 'fail', 'celebrate'], gates: [], pennants: [], flag: ['active', 'finish'] },
  hint: { 'line-choice': ['active', 'next'], nose: [] },
  surface: { cockpit: [] },
  meter: { charge: [], speed: [] },
  effect: { reaction: ['slide', 'loss', 'win', 'boost'] },
};

export function createRacingLook(base, painters, locales, motion) {
  const pack = { ...base };
  for (const [method, items] of Object.entries(canvasRoles)) {
    const roles = { ...base[method].roles };
    for (const [id, states] of Object.entries(items)) {
      const shared = commonPainters[id];
      const paint = painters[id] ?? (shared && ((host, descriptor) => shared(host, descriptor, painters.mark)));
      if (!paint) throw new Error('Missing racing painter: ' + id);
      roles[id] = role(paint, states);
    }
    pack[method] = { ...base[method], roles };
  }
  const text = (key) => Object.fromEntries(Object.entries(locales).map(([lang, table]) => [lang, table[key]]));
  const content = createContentBindings({}, { required: ['kart'], fallbacks: {
    kart: {
      noun: { en: 'Kart', 'zh-CN': '卡丁车' }, visual: { symbol: 'kart' },
      cues: Object.fromEntries(['charged', 'surged', 'slid', 'clean', 'win', 'loss'].map((id) => [id, { text: text(id) }])),
    },
  } });
  return { look: createLook(pack, { content }), presentation: createPresentation(content, { motion }, {
    ...pack.presentation, default: { ...pack.presentation?.default, durationMs: 1250 },
  }) };
}

export function circuitSpace(ctx, { left, top, sx, sy }) {
  ctx.translate(left, top);
  ctx.scale(sx, sy);
}

export function trace(ctx, path, color, width, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke(path);
  ctx.setLineDash([]);
}

function flag(ctx, x, y, width, rise, color, ink, fold, finish, mark) {
  line(ctx, [[x, y + 4], [x, y - rise]], ink, 3);
  shape(ctx, [[x, y - rise], [x + width, y - rise + fold], [x + width * .6, y - rise + fold + 11],
    [x, y - rise + 13]], color, ink);
  if (finish) for (let i = 0; i < 3; i++) mark(ctx, x + 4 + i * 5, y - rise + 3 + i % 2 * 4, 4, 4, ink, ink);
}

export const commonPainters = {
  kerbs({ ctx, palette, art }, { projection, kerbs }) {
    circuitSpace(ctx, projection);
    for (const { points, alternate } of kerbs) line(ctx, points, alternate ? art.car : palette.surface, 5);
  },
  gates({ ctx, palette: p, art }, { projection, gates }, mark) {
    circuitSpace(ctx, projection);
    for (const { x, y, angle, finish } of gates) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + Math.PI / 2);
      if (finish) {
        for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) {
          rect(ctx, -28 + i * 7, -6 + j * 6, 7, 6, (i + j) % 2 ? p.ink : p.surface);
        }
      } else line(ctx, [[-25, 0], [25, 0]], p.surface + '70', 2);
      for (const side of [-1, 1]) mark(ctx, side * 31 - 3, -4, 6, 8, finish ? art.mark : p.surface, p.ink);
      ctx.restore();
    }
  },
  pennants({ ctx, palette: p, time }, { projection, points }) {
    circuitSpace(ctx, projection);
    for (const [i, [x, y]] of points.entries()) {
      flag(ctx, x, y, 38, 29, i % 2 ? p.surface : p.accent, p.ink, Math.sin(time * 6 + i) * 7, false);
    }
  },
  flag({ ctx, palette: p, art, time }, { projection, point: [x, y], state }, mark) {
    circuitSpace(ctx, projection);
    const finish = state === 'finish';
    flag(ctx, x, y, 25, 30, finish ? p.surface : art.mark, p.ink, Math.sin(time * 5) * 6, finish, mark);
  },
  'line-choice'({ ctx, palette: p, art }, { projection, lanes, wet, wetPath, rakes, state, arrow }) {
    circuitSpace(ctx, projection);
    ctx.lineCap = 'round';
    if (wet) {
      trace(ctx, wetPath, p.mid, 48);
      for (const points of rakes) line(ctx, points, p.sky + '90', 2);
    }
    ctx.globalAlpha = state === 'next' ? .49 : 1;
    lanes.forEach((path, i) => {
      const dash = i ? [7, 6] : [];
      trace(ctx, path, p.ink, 7, dash);
      trace(ctx, path, i ? p.surface : art.mark, 3.1, dash);
    });
    if (state === 'active') {
      ctx.translate(arrow.x, arrow.y);
      ctx.rotate(arrow.angle);
      shape(ctx, [[-6, -6], [7, 0], [-6, 6], [-3, 0]], art.mark, p.ink);
    }
  },
  nose({ ctx, palette: p, art }, { x, y, angle, scale }) {
    ctx.beginPath();
    ctx.arc(x, y, 25 * scale, angle - .58, angle + .58);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = art.mark;
    ctx.lineWidth = 2;
    ctx.stroke();
  },
  speed({ ctx, palette: p, art }, { x, y, value }) {
    oval(ctx, x, y, 30, 30, p.ink, p.surface, 1);
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (.78 + .144 * i);
      line(ctx, [[x + Math.cos(a) * 23, y + Math.sin(a) * 23], [x + Math.cos(a) * 26, y + Math.sin(a) * 26]], p.surface);
    }
    const a = Math.PI * (.78 + 1.44 * value / 38);
    line(ctx, [[x, y], [x + Math.cos(a) * 22, y + Math.sin(a) * 22]], art.mark, 3);
    oval(ctx, x, y, 3, 3, p.surface);
  },
  charge({ ctx, palette: p, art }, { x, y, value }, mark) {
    shape(ctx, [[x - 6, y], [x - 15, y + 8], [x - 11, y + 8], [x - 14, y + 15], [x - 4, y + 6], [x - 9, y + 6]],
      value ? art.mark : p.surface, p.ink);
    for (let i = 0; i < 3; i++) {
      rect(ctx, x + i * 23, y, 20, 14, p.ink);
      mark(ctx, x + i * 23 + 2, y + 2, 16, 10, i < value ? art.mark : p.mid, p.ink);
    }
  },
};
