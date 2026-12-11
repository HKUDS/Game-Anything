export const requirements = {
  background: { 'wire-room': [], 'wire-window': ['playing', 'won', 'lost'] },
  tile: { 'wire-board': [], 'wire-bay': ['active', 'open', 'installed'] },
  link: { 'wire-route': [] },
  entity: { 'wire-probe': ['pending', 'pass', 'fail'], 'wire-tester': ['idle', 'work', 'celebrate', 'fail'] },
  surface: { 'wire-connector': ['open', 'installed'], 'wire-panel': [], 'wire-mast': [] },
  meter: { 'wire-receipts': [], 'wire-budget': ['normal', 'warning'] },
  hint: { 'wire-label': [], 'wire-focus': [], 'wire-preview': [], 'wire-notice': [] },
  effect: { 'wire-ambient': [], presentation: ['contact', 'transfer', 'rejected-action', 'state-change', 'terminal-payoff'] },
};

// The notation is part of the puzzle. The selected look defines the line and material.
// Each connector uses the same tracks on the board and its matching input.
export const tracks = [
  ['M2 5H32', 'M2 12H32', 'M2 19H32'],
  ['M2 5H8L26 12H32', 'M2 12H8L26 5H32', 'M2 19H32'],
  ['M2 5H32', 'M2 12H8L26 19H32', 'M2 19H8L26 12H32'],
  ['M2 5H10L15 10', 'M2 12H15', 'M2 19H10L15 14', 'M27 12A6 6 0 1 1 15 12A6 6 0 1 1 27 12', 'M21 2V4', 'M30 4L28.5 5.5', 'M32 12H30'],
];

export function connectorIcon(index, variant) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 34 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.dataset.glyph = variant;
  for (const line of tracks[index]) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', line);
    svg.append(path);
  }
  return svg;
}

const overlay = () => {};
export function wireRoles(style) {
  const { colors: c, stroke, plate, symbol, glyph, font } = style;
  const connector = ({ ctx }, { box: b, piece, state }) => {
    plate(ctx, b, state === 'installed' ? c.spark : c.light, c.edge, 'chip');
    const scale = Math.min((b.width - 3) / 34, (b.height - 2) / 24);
    ctx.translate(b.x + b.width / 2 - 17 * scale, b.y + b.height / 2 - 12 * scale);
    ctx.scale(scale, scale);
    glyph(ctx, tracks[piece]);
  };
  return {
    'wire-room': style.room,
    'wire-window': style.window,
    'wire-board': ({ ctx }, { footprint: b }) => {
      plate(ctx, { ...b, x: b.x + 4, y: b.y + 10 }, c.shadow, c.shadow, 'case');
      plate(ctx, b, c.frame, c.ink, 'case');
      plate(ctx, { x: b.x + 7, y: b.y + 33, width: b.width - 14, height: b.height - 42 }, c.deck, c.ink, 'bed');
      for (const x of [b.x + 14, b.x + b.width - 14]) {
        for (const y of [b.y + 17, b.y + b.height - 15]) symbol(ctx, x, y, 3.5, 1, c.ink, c.frame);
      }
    },
    'wire-bay': ({ ctx }, { footprint: b, at, rows, state }) => {
      plate(ctx, b, state === 'active' ? c.light : state === 'installed' ? c.deck : c.recess,
        state === 'active' ? c.ink : c.edge, state);
      if (state !== 'installed') {
        for (const y of rows) symbol(ctx, at.x, y, 2.5, 1, c.edge, c.edge);
      }
    },
    'wire-route': ({ ctx }, { points, width, signal, variant }) => {
      stroke(ctx, points, width + (variant === 'guide' ? 3 : 3.5), variant === 'guide' ? c.ink : c.deck, variant);
      stroke(ctx, points, width, variant === 'guide' ? c.spark : c.wires[signal], variant);
    },
    'wire-probe': ({ ctx }, { at: { x, y }, signal, size, state }) => {
      symbol(ctx, x, y, size, signal, state === 'pass' ? c.spark : c.light, c.wires[signal]);
      if (state === 'pending') return;
      const px = x + size + 4, py = y + size + 4;
      symbol(ctx, px, py, 5, 0, state === 'pass' ? c.ink : c.fault, c.light);
      const mark = state === 'pass' ? [[-3,0],[-1,2],[3,-2]] : [[-2,-2],[2,2]];
      stroke(ctx, mark.map(([a,b]) => [px+a,py+b]), 1.35, c.light, 'mark');
      if (state === 'fail') stroke(ctx, [[px-2,py+2],[px+2,py-2]], 1.35, c.light, 'mark');
    },
    'wire-connector': connector,
    'wire-receipts': ({ ctx }, { at: { x, y }, samples }) => samples.forEach((value, i) =>
      symbol(ctx, x - (samples.length - i - 1) * 15, y, 4, 0,
        value === null ? c.ink : value ? c.spark : c.fault, c.header)),
    'wire-label': ({ ctx, locale }, { at, label, size, variant }) => {
      ctx.fillStyle = variant === 'header' ? c.header : c.ink;
      ctx.font = '700 ' + size + 'px ' + (locale === 'zh-CN' ? 'sans-serif' : font);
      ctx.textAlign = variant === 'header' ? 'left' : 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, at.x, at.y);
    },
    'wire-focus': ({ ctx }, { at, size }) => symbol(ctx, at.x, at.y, size, 0, c.spark, c.ink),
    'wire-ambient': style.ambient,
    'wire-tester': style.tester,
    presentation(host, cue) {
      if (cue.piece === undefined || cue.reducedMotion || cue.phase >= .25) {
        style.effect(host, cue);
        return;
      }
      const { at, anchors: { from }, phase } = cue;
      const travel = 1 - (1 - phase * 4) ** 2;
      const x = from.x + (at.x - from.x) * travel;
      const y = from.y + (at.y - from.y) * travel;
      connector(host, { piece: cue.piece, box: { x: x - 15, y: y - 10, width: 30, height: 20 }, state: 'installed' });
    },
    'wire-panel': overlay, 'wire-mast': overlay, 'wire-budget': overlay, 'wire-preview': overlay, 'wire-notice': overlay,
  };
}

// Legacy Flat Vector material uses flat slabs and the same plug notation.
export function vectorStyle(style) {
  return { ...style,
    colors: { ...style.colors, frame: '#406c5b', shadow: '#8c8060', deck: '#fff0cf', recess: '#e8dab6' },
    font: 'system-ui, sans-serif',
    room({ ctx }, { bounds: { width, height }, horizon }) {
      ctx.fillStyle = '#eaddc3';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#d7c5a9';
      ctx.fillRect(0, horizon - 10, width, height - horizon + 10);
      for (let y = horizon - 5; y < height; y += 34) {
        ctx.fillStyle = '#c6b395';
        ctx.fillRect(0, y, width, 1);
      }
    },
    plate(ctx, { x, y, width, height }, fill, edge, variant) {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, variant === 'case' ? 14 : variant === 'chip' ? 2 : 5);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = variant === 'case' ? 2 : 1;
      ctx.stroke();
    },
  };
}
