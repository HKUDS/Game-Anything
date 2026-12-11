const ink = '#34253e', cream = '#fff0c0', sun = '#ffc267', jade = '#507972', plum = '#654158';
function tile(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h);
}
function block(g, x, y, w, h, fill) {
  tile(g, x + 4, y, w - 8, h, ink);
  tile(g, x, y + 4, w, h - 8, ink);
  tile(g, x + 4, y + 4, w - 8, h - 8, fill);
}
function house({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
  tile(g, 0, 0, w, h, '#4a344e');
  const width = Math.min(w * .57, 504), left = (w - width) / 2, top = horizon * .29, tall = horizon * .57;
  block(g, left - 14, top - 14, width + 28, tall + 34, plum);
  tile(g, left, top, width, tall, '#786485');
  for (let row = 0; row < tall; row += 12) {
    tile(g, left, top + row, width, 12, ['#695f83', '#7f789c', '#9892a8', '#b1a5ba'][Math.min(3, Math.floor(row / tall * 4))]);
  }
  const moon = left + width * .73;
  tile(g, moon + 6, top + 14, 18, 26, cream);
  tile(g, moon, top + 20, 30, 14, cream);
  for (let x = 4; x < width; x += 14) {
    const rise = 26 + 19 * Math.sin(x * .027) + 11 * Math.cos(x * .064);
    tile(g, left + x, top + tall - rise, 16, rise, '#535371');
  }
  for (const x of [left, w / 2, left + width]) tile(g, x - 4, top - 6, 8, tall + 14, ink);
  tile(g, left - 22, top + tall, width + 44, 10, '#bd7768');
  tile(g, 0, horizon - 8, w, 16, '#d89b72');
  tile(g, 0, horizon + 8, w, h - horizon, '#795163');
  for (let y = horizon + 26; y < h; y += 22) {
    tile(g, 0, y, w, 2, '#684658');
    for (let x = (y % 44) * 3; x < w; x += 80) tile(g, x, y, 2, 21, '#684658');
  }
}
function air({ ctx: g, time }, { bounds: { width: w }, horizon }) {
  for (let i = 0; i < 16; i++) {
    const x = (i * 91 + time * (3 + i % 4)) % w;
    const y = horizon - 36 - (i * 31 % (horizon * .6)) + Math.sin(time * 1.5 + i) * 4;
    tile(g, x, y, i % 3 ? 2 : 4, 2, i % 3 ? '#d3977b' : cream);
  }
}
function rail({ ctx: g }, { box: { y, width: w }, points }) {
  const left = points[1][0], right = points[2][0];
  block(g, left - 32, y + 13, 18, 102, plum);
  block(g, right + 14, y + 13, 18, 102, plum);
  tile(g, 0, y - 8, w, 13, '#d69771');
  tile(g, 0, y + 5, w, 13, ink);
  tile(g, 0, y + 5, w, 9, '#aa645d');
  for (let x = 8; x < w; x += 34) tile(g, x, y + 8, 4, 2, '#e29a71');
}
function cradle({ ctx: g }, { at: { x, y }, size, state }) {
  const r = Math.max(13, size * 32);
  if (state === 'selected') {
    tile(g, x - r, y - 68 * size, 4, 52 * size, sun);
    tile(g, x + r - 4, y - 68 * size, 4, 52 * size, sun);
  }
  block(g, x - r, y - 2, r * 2, 13, state === 'empty' ? plum : jade);
  tile(g, x - r + 4, y, r * 2 - 8, 3, state === 'selected' ? cream : '#b58879');
}
function specimen({ ctx: g, time }, { at, size, form, content, colours, alpha = 1, variant = 0 }) {
  const { colour, edge, short } = form, cap = short ? -64 : -87;
  const symbol = content.visual.symbol;
  g.translate(Math.round(at.x / 2) * 2, Math.round(at.y / 2) * 2);
  g.scale(size, size);
  g.globalAlpha = alpha;
  if (symbol === 'clockwork') {
    block(g, -22, -61, 44, 59, colours[colour]);
    for (const x of [-28, 20]) block(g, x, -45, 8, edge ? 28 : 16, jade);
    tile(g, -4, cap, 8, -61 - cap, ink);
  } else if (symbol === 'kite') {
    for (let j = 0; j < 9; j++) {
      const w = 8 + 12 * (4 - Math.abs(4 - j));
      block(g, -w / 2, cap + j * 6, w, 12, colours[colour]);
    }
    for (let j = 0; j < (edge ? 5 : 3); j++) tile(g, j % 2 * 6 - 3, cap + 57 + j * 5, 6, 4, jade);
  } else {
    tile(g, -6, cap, 12, -47 - cap, ink);
    tile(g, -2, cap + 4, 6, -50 - cap, sun);
    block(g, -23, -58, 46, 58, colours[colour]);
    block(g, -31, -48, 62, 36, colours[colour]);
    tile(g, -17, -48, 6, 30, cream);
    tile(g, 13, -43, 4, 33, '#9e4f50');
    if (edge) for (let x = -20; x <= 20; x += 10) tile(g, x, -5, 5, 12, sun);
  }
  const blink = Math.sin(time * 1.4 + variant) < -.985;
  for (const x of [-10, 4]) tile(g, x, -33, 6, blink ? 2 : 8, ink);
  tile(g, -3, -18, 6, 3, ink);
}
function patron({ ctx: g, time }, { at, size, state, phase, variant }) {
  const cloth = [jade, '#82638b', '#b0575e', '#4b637e'][variant] ?? jade;
  g.translate(at.x, at.y);
  g.scale(size, size);
  tile(g, -46, -8, 92, 10, '#644556');
  block(g, -25, -54, 50, 54, cloth);
  tile(g, -20, -8, 14, 12, ink);
  tile(g, 8, -8, 14, 12, ink);
  for (const side of [-1, 1]) {
    block(g, side * 31 - 8, -45 - phase * 31, 16, 34, cloth);
    tile(g, side * 31 - 4, -45 - phase * 31, 8, 8, '#f2ba8a');
  }
  block(g, -23, -107 + Math.sin(time * 3), 46, 54, '#f2ba8a');
  block(g, -28, -126, 56, 23, cloth);
  tile(g, -32, -108, 64, 6, ink);
  for (const x of [-12, 5]) tile(g, x, -88, 7, 9, ink);
  tile(g, -7, state === 'fail' ? -67 : -64, 14, state === 'celebrate' ? 8 : 3, ink);
  tile(g, -10, -46, 20, 28, cream);
}
function order({ ctx: g }, { box: b, anchors: { tip }, state }) {
  block(g, b.x + 4, b.y + 6, b.width, b.height, plum);
  block(g, b.x, b.y, b.width, b.height, state === 'warning' ? '#f9b1a2' : cream);
  for (let k = 0; k < 4; k++) tile(g, tip.x - 9 + k * 2, tip.y - 9 + k * 2, 12 - 2 * k, 4, cream);
}
function pair({ ctx: g }, { points: [a, b], phase }) {
  for (let i = 0; i <= 14; i++) {
    const d = i / 14;
    tile(g, a.x + (b.x - a.x) * d, a.y + (b.y - a.y) * d - Math.sin(d * Math.PI) * 47,
      4, 4, (i + Math.floor(phase * 7)) % 3 ? sun : cream);
  }
}
function hatch({ ctx: g }, { at: { x, y }, phase, state }) {
  const r = 10 + 22 * phase;
  for (const [u, v] of [[-1, -.6], [-.6, .8], [.4, -.9], [1, .4]]) {
    tile(g, x + u * r, y + v * r, 4, 4, state === 'matching' ? sun : cream);
  }
}
export const painters = { 'breeding-house': house, 'breeding-air': air, 'breeding-rail': rail,
  'breeding-cradle': cradle, 'breeding-specimen': specimen, 'breeding-patron': patron,
  'breeding-order': order, 'breeding-pair': pair, 'breeding-hatch': hatch };
