import { rect, line, shape, rng, pixelCel, pixelRunningStep } from '../_shared/draw.mjs';
import { role } from '../_shared/look/index.mjs';
import { local, clipPolygon, portion, pipPositions, meterTrace, meterDial, TAU, xy } from '../_shared/look/geometry.mjs';

const C = {
  ink: '#41273a', shadow: '#52334a', wall: '#694555', brick: '#80515d', mortar: '#9b6263',
  plank: '#a96a5e', high: '#dc9d6d', cream: '#fff0bf', lamp: '#f6c580', glass: '#775c73',
  green: '#83976a', leaf: '#576f59', danger: '#c3424f', steel: '#8d7881', pale: '#efd4aa',
};
const cap = [
  '....iiii.....', '..iiccccii...', '.icccccccci..', '.icchhcccci..', 'iccccccccccii',
  'iiiiiiiiiiiii', '..ihhhhhii...', '..ihhhihhi...', '..ihhhhhhi...', '...iiihii....',
];
const tunic = [
  '...iiii...', '..iggggi..', '.iggggggi.', 'igggcgggii', 'igggcggggi', '.iggcgggi.',
  '..igcggi..', '..iiicii..',
];
const leaves = [
  '..g....g...', '..gg..gg..g', 'g..g.ggg.gg', 'gg..g.g.gg.', '.gg.g.ggg..',
  '..ggg.gg...', '....ggg....', '..iiiiiii..', '...ppppi...', '...pppii...', '....iii....',
];
const colors = { i: C.ink, c: C.cream, h: C.high, g: C.green, p: C.plank };
const box = (g, x, y, w, h, face, edge = C.ink, border = 2) => {
  rect(g, x, y, w, h, edge);
  if (w > 2 * border && h > 2 * border) rect(g, x + border, y + border, w - 2 * border, h - 2 * border, face);
};

function room({ ctx: g }, { bounds: b, horizon = b.height * .32, landmarks = [], seed = 1, variant }) {
  const { width: w, height: h } = b;
  rect(g, b.x, b.y, w, h, C.wall);
  for (let y = 0; y < horizon; y += 18) {
    for (let x = y % 36 ? 0 : -31; x < w; x += 62) {
      const height = Math.min(16, horizon - y);
      rect(g, x, y, 60, height, (y + x) % 4 ? C.brick : '#754b5b');
      rect(g, x, y, 58, 2, C.mortar);
    }
  }
  rect(g, 0, 0, w, Math.max(35, horizon * .45), '#482f48b0');
  rect(g, 0, horizon - 9, w, 9, C.ink);
  rect(g, 0, horizon - 10, w, 3, C.high);
  rect(g, 0, horizon, w, h - horizon, '#5b3b4d');
  for (const { id, at, size = 1 } of landmarks) {
    const { x, y } = at;
    if (id.startsWith('window')) {
      const width = 108 * size, height = 79 * size;
      box(g, x - width / 2, y - height, width, height, C.glass, C.ink, 5);
      rect(g, x - width / 2 + 7, y - height + 8, width - 14, height * .54, '#a07983');
      rect(g, x - width / 2 + 8, y - height + 11, width - 16, 8, '#d69889');
      rect(g, x - 3, y - height + 4, 6, height - 4, C.ink);
      rect(g, x - width / 2, y - height * .37, width, 5, C.ink);
      rect(g, x - width / 2 - 5, y, width + 10, 6, C.high);
    } else if (id.startsWith('lamp')) {
      rect(g, x - 2, y - 25 * size, 4, 23 * size, C.ink);
      rect(g, x - 16 * size, y, 32 * size, 4, '#e4a05d33');
      box(g, x - 11 * size, y - 14 * size, 22 * size, 16 * size, C.lamp, C.ink, 3);
      rect(g, x - 5 * size, y - 10 * size, 10 * size, 5 * size, C.cream);
    } else if (variant === 'glass') {
      pixelCel(g, leaves, colors, x - 21 * size, y - 22 * size, 4 * size);
    } else {
      box(g, x - 16 * size, y - 16 * size, 32 * size, 30 * size, C.plank);
      rect(g, x - 10 * size, y - 8 * size, 20 * size, 3 * size, C.high);
    }
  }
  const random = rng(seed);
  for (let n = 0; n < w * h / 2100; n++) {
    const x = random() * w, y = horizon + random() * (h - horizon);
    rect(g, x, y, 4 + n % 10, 2, n % 4 ? '#724957' : '#9a655e');
  }
}

function ambient({ ctx: g, time }, { bounds: b, seed = 0 }) {
  const r = rng(seed + 19);
  for (let i = 0; i < 22; i++) {
    const x = b.x + r() * b.width + Math.floor(Math.sin(time * .8 + i) * 4) * 2;
    const y = b.y + r() * b.height + Math.floor(Math.cos(time + i) * 4) * 2;
    rect(g, x, y, i % 5 ? 2 : 4, 2, '#ffd99e58');
  }
}

function vista({ ctx: g }, { bounds: { width: w }, horizon: y, at: { x }, polygon, seed, compact }) {
  if (compact) return;
  const r = rng(seed + 31);
  const span = Math.min(w * .48, (polygon[1][0] - polygon[0][0]) * .65);
  const ridge = Math.max(25, y * .21);
  const arch = [[x - span, y], [x - span, ridge + 45], [x - span * .8, ridge + 45],
    [x - span * .8, ridge + 25], [x - span * .55, ridge + 25], [x - span * .55, ridge],
    [x + span * .55, ridge], [x + span * .55, ridge + 25], [x + span * .8, ridge + 25],
    [x + span * .8, ridge + 45], [x + span, ridge + 45], [x + span, y]];
  g.save();
  clipPolygon(g, arch);
  rect(g, x - span, ridge, span * 2, y - ridge, '#9b8090');
  rect(g, x - span, y - 66, span * 2, 66, '#d29185');
  for (const [wide, deep, fill] of [[24, 78, '#937083'], [19, 48, '#735f77'], [14, 28, '#65566f']]) {
    for (let u = x - span; u < x + span; u += wide) {
      const high = 9 + Math.floor(r() * deep / 5) * 5;
      rect(g, u, y - high, wide + 1, high, fill);
      if (high > 28 && r() > .44) rect(g, u + 4, y - high + 8, 4, 8, '#e2aa91');
    }
  }
  for (const k of [-.76, -.38, 0, .38, .76]) {
    rect(g, x + span * k - 4, ridge, 8, y - ridge, C.shadow);
    rect(g, x + span * k + 3, ridge, 2, y - ridge, '#b67d73');
  }
  for (const v of [y - 38, y - 80]) rect(g, x - span, v, span * 2, 5, C.ink);
  g.restore();
  line(g, arch, C.ink, 10);
  line(g, arch.map(([u, v]) => [u, v - 3]), '#b87e73', 3);
  shape(g, polygon, '#8b615e', C.ink, 3);
}

function light({ ctx: g }, { polygon, beams }) {
  clipPolygon(g, polygon);
  for (const beam of beams) {
    g.save();
    clipPolygon(g, beam);
    const xs = beam.map(([x]) => x);
    const top = beam[0][1], bottom = Math.max(...beam.map(([, y]) => y));
    rect(g, Math.min(...xs), top, Math.max(...xs) - Math.min(...xs), bottom - top, '#f9b67f2d');
    for (let y = Math.round(top / 6) * 6; y < bottom; y += 6) {
      rect(g, Math.min(...xs), y, Math.max(...xs) - Math.min(...xs), 2, '#f9b67f15');
    }
    g.restore();
  }
}

function apron({ ctx: g }, { polygon: [[l, y], [r]], compact }) {
  if (compact) return;
  shape(g, [[l, y], [r, y], [r - 22, y + 38], [l + 24, y + 38]], C.shadow, C.ink, 6);
  line(g, [[l + 5, y + 13], [r - 5, y + 13]], '#80545c', 4);
  for (let x = l + 20; x < r - 17; x += 42) rect(g, x, y + 24, 8, 4, C.high);
}

function foreground({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, polygon, variant }) {
  const near = Math.min(w * .075, 78);
  for (const s of [1, -1]) {
    g.save();
    local(g, { x: s === 1 ? Math.max(0, polygon[0][0] - near * 1.1) : Math.min(w, polygon[1][0] + near * 1.1), y }, 1, s);
    shape(g, [[-110, -77], [8, -77], [8, -61], [near, -61], [near, -8], [near + 20, -8], [near + 20, h - y], [-110, h - y]], C.ink);
    box(g, -45, -61, near + 42, 49, C.wall, C.shadow, 5);
    rect(g, -36, -53, near + 24, 4, C.high);
    rect(g, -31, 9, near + 40, 5, '#ad6c66');
    if (variant === 'glass') pixelCel(g, leaves, colors, -32, -140, w < 600 ? 4 : 7);
    g.restore();
  }
}

function tile({ ctx: g }, { footprint: b, polygon, role: name, seed = 0, variant }) {
  const { x, y, width: w, height: h } = b;
  if (polygon) clipPolygon(g, polygon);
  const fill = name === 'floor' && variant === 'center' ? '#b37860' : seed % 2 ? '#865960' : '#936259';
  box(g, x, y, w + 1, h + 1, fill, C.shadow, 1);
  const r = rng(seed);
  for (const row of [0, .35, .69]) {
    const py = y + row * h + 2;
    rect(g, x + 2, py, w - 3, 2, '#e1a27480');
    rect(g, x + r() * (w - 10), py + 7, 3 + r() * 7, 2, '#603e4b99');
  }
  if (polygon) shape(g, polygon, null, C.shadow, 2.6);
}

function link({ ctx: g }, { points = [], width = 4, role: name }) {
  if (points.length < 2) return;
  const path = points.map((p) => Array.isArray(p) ? p : xy(p));
  line(g, path, C.ink, width + 3);
  line(g, path, C.high, width);
  if (name === 'drive-axis') {
    for (const [x, y] of [path[0], path.at(-1)]) box(g, x - 4, y - 4, 8, 8, C.cream);
  }
}

function mechanic({ ctx: g, time }, { at, size = 1, facing = 1, pose, phase = 0, state, anchors = {}, variant }) {
  rect(g, at.x - 20 * size, at.y - 1, 40 * size, 8 * size, '#483044a9');
  local(g, at, size, facing);
  const step = pose === 'walk' ? pixelRunningStep(time) * 2 : 0;
  for (const [x, y] of [[-13, -13 + step], [4, -11 - step]]) {
    box(g, x, y, 13, 13, C.steel);
    rect(g, x - 2, y + 10, 16, 4, C.ink);
  }
  const bob = Math.round((anchors.face?.y - at.y) / size) + 52 || 0;
  const forward = Math.round((anchors.hand?.x - at.x) / size * facing) - 18 || 0;
  g.translate(forward, bob);
  pixelCel(g, tunic, colors, -17, -37, 3.5);
  pixelCel(g, cap, colors, -16, -64, 3);
  const lift = pose === 'work' ? Math.round(Math.sin(phase * Math.PI) * 8) : state === 'won' ? 9 : 0;
  box(g, 10, -29 - lift, 16, 10, C.high);
  const length = variant === 'long' ? 41 : 28;
  for (let i = 0; i <= length; i += 4) {
    const y = -18 - lift - (i / 4) * 3;
    rect(g, 19 + i, y, 6, 7, C.ink);
    rect(g, 20 + i, y, 5, 3, C.cream);
  }
}

function prop({ ctx: g }, { at, size = 1, variant, state, widthScale = 1 }) {
  local(g, at, size * widthScale, 1, size);
  const hot = state === 'warning';
  rect(g, -51, -2, 102, 19, '#493147bd');
  box(g, -45, -15, 90, 21, C.plank);
  box(g, -34, -62, 68, 49, variant === 'kiln' ? '#a05751' : C.steel, C.ink, 5);
  rect(g, -34, -62, 68, 6, C.high);
  box(g, -24, -51, 48, 30, hot ? C.danger : C.shadow);
  rect(g, -12, -50, 24, 27, C.ink);
  for (let x = -21; x < 22; x += 8) {
    rect(g, x, -47, 4, 22, hot ? C.lamp : '#ad8791');
  }
  rect(g, -42, -18, 84, 4, C.high);
  rect(g, -8, -73, 16, 12, C.ink);
  rect(g, -4, -70, 8, 5, hot ? C.lamp : C.green);
}

function drive(host, d) {
  const { at, size = 1, phase = 0, state } = d;
  const running = !host.reducedMotion && state !== 'cleared';
  const y = running ? Math.round(Math.sin(host.time * (state === 'warning' ? 8 : 3.3)) * 2) * size : 0;
  prop(host, { ...d, at: { x: at.x, y: at.y + y + 8 * (1 - phase) ** 3 * Math.sin(phase * 22) } });
}

function bench({ ctx: g, time }, { at, size, anchors }) {
  const w = size.width;
  for (const x of [at.x - w / 2 + 9, at.x + w / 2 - 23]) box(g, x, at.y, 14, 55, C.plank);
  box(g, at.x - w / 2, at.y - 46, w, 64, C.plank, C.ink, 4);
  for (let y = at.y - 39; y < at.y + 13; y += 12) {
    rect(g, at.x - w / 2 + 4, y, w - 8, 3, C.high);
  }
  for (const [name, pt] of Object.entries(anchors)) {
    const length = name === 'long' ? 43 : 27;
    for (let x = -length; x <= length; x += 4) {
      const y = pt.y - Math.floor(x * .28 / 2) * 2;
      rect(g, pt.x + x, y, 5, 8, C.ink);
      rect(g, pt.x + x + 1, y + 2, 4, 3, C.pale);
    }
    const shine = Math.floor(((Math.abs(time + pt.x) * 9) % length) / 4) * 4;
    if (time) rect(g, pt.x + shine, pt.y - Math.floor(shine * .28 / 2) * 2 + 2, 5, 3, C.cream);
  }
}

function surface({ ctx: g }, { box: b, state }) {
  const { x, y, width, height } = b;
  box(g, x, y, width, height, state === 'disabled' ? C.steel : C.cream);
  rect(g, x + 3, y + height - 5, width - 6, 3, C.plank);
}

function meter(host, d) {
  const b = d.box;
  if (d.kind === 'dial' || d.kind === 'trace') {
    surface(host, d);
    if (d.kind === 'dial') {
      const { scale, needle } = meterDial(d);
      for (const { x, y } of scale) rect(host.ctx, Math.round(x) - 1, Math.round(y) - 1, 2, 2, C.leaf);
      link(host, { points: needle, width: 2 });
    } else {
      for (const { x, y } of meterTrace(d)) rect(host.ctx, Math.round(x) - 1, Math.round(y) - 1, 3, 3, C.ink);
    }
    return;
  }
  if (d.kind === 'pip') {
    surface(host, { ...d, state: 'disabled' });
    pipPositions(d).forEach((x, i) => box(host.ctx, x - 4, b.y, 8, 8, i < d.value ? C.cream : C.leaf, C.ink, 1));
  } else {
    surface(host, { ...d, state: 'disabled' });
    rect(host.ctx, b.x + 2, b.y + 2, Math.max(0, b.width * portion(d) - 4), b.height - 4, C.green);
  }
}

function hint({ ctx: g, time }, { role: name, box: b, at, state, direction, polygon }) {
  if (name === 'danger' && b) {
    const { x, y, width: w, height: h } = b;
    if (polygon) clipPolygon(g, polygon);
    rect(g, x + 1, y + 1, w - 2, h - 2, '#c64a58aa');
    g.globalAlpha = state === 'urgent' ? .82 + .16 * Math.cos(time * 7) : .82;
    for (let u = 5; u < w - 6; u += 12) for (let i = 0; i < 3; i++) {
      rect(g, x + u + i * 2, y + h - 6 - i * 2, 3, 2, C.cream);
    }
    return;
  }
  const { x, y } = at ?? b;
  const w = b?.width ?? 26, h = b?.height ?? 18;
  const nudge = name === 'flank' && time ? Math.round(Math.sin(time * 4.4) * 2) * 2 : 0;
  if (name === 'flank' && direction === 'y') {
    g.translate(x, y);
    g.rotate(Math.PI / 2);
    g.translate(-x, -y);
  }
  const horizontal = name === 'flank';
  for (const side of [-1, 1]) {
    const xx = x + side * (w / 2 - 4) + (horizontal ? nudge : 0);
    const yy = y - h / 2 + (horizontal ? 0 : nudge);
    rect(g, xx, yy, 3, h, C.cream);
    if (!horizontal || name !== 'flank') {
      rect(g, xx - (side === 1 ? 7 : 0), yy, 10, 3, C.cream);
      rect(g, xx - (side === 1 ? 7 : 0), yy + h - 3, 10, 3, C.cream);
    }
  }
}

function effect({ ctx: g, reducedMotion }, { at, direction = 0, role: name, age = 0, duration = 640, strength = 1, tone, seed = 7 }) {
  const p = reducedMotion ? .34 : Math.max(0, Math.min(1, age / duration));
  const random = rng(seed);
  g.globalAlpha = strength;
  const count = name === 'contact' ? 16 : 10;
  for (let i = 0; i < count; i++) {
    const a = name === 'contact' ? direction - 1.3 + 2.6 * i / count : i * Math.PI * 2 / count;
    const r = 12 + p * 65 + random() * (name === 'contact' ? 48 : 16);
    const x = Math.round((at.x + Math.cos(a) * r) / 2) * 2;
    const y = Math.round((at.y + Math.sin(a) * r * .62) / 2) * 2;
    rect(g, x, y, i % 3 ? 4 : 8, 4, tone === 'bad' ? '#ff7975' : C.lamp);
    rect(g, x + 2, y, 2, 2, C.cream);
  }
}

function presentationPixels({ ctx: g }, { at: { x, y }, kind, state, easedPhase, particleCount, treatment }) {
  const rejected = kind === 'rejected-action' || state === 'lost';
  const terminal = kind === 'terminal-payoff';
  const ink = rejected ? C.danger : C.green;
  const px = Math.round(x / 2) * 2, py = Math.round(y / 2) * 2;
  if (terminal) {
    const span = rejected ? 12 : 20;
    for (const side of [-1, 1]) {
      rect(g, px - span / 2, py + side * 9 - 1, span, 2, C.ink);
      rect(g, px + side * 9 - 1, py - 8, 2, 16, C.ink);
    }
  }
  if (treatment === 'stamp') {
    rect(g, px - 7, py - 7, 14, 14, ink);
    rect(g, px - 5, py - 1, 10, 2, C.cream);
    if (!rejected) rect(g, px - 1, py - 5, 2, 10, C.cream);
    return;
  }
  g.globalAlpha = 1 - easedPhase * .65;
  const radius = (terminal ? 13 : 8) + 15 * easedPhase;
  for (let i = 0; i < particleCount; i++) {
    const angle = i * TAU / particleCount;
    const dx = Math.round(Math.cos(angle) * radius / 2) * 2;
    const dy = Math.round(Math.sin(angle) * radius * .68 / 2) * 2;
    rect(g, px + dx, py + dy, 4, 4, i % 2 ? C.cream : ink);
  }
}

export const pack = {
  presentation: { default: { treatment: 'particles', particleCount: 10 }, 'rejected-action': { treatment: 'stamp' } },
  resolution: .5,
  background: { fallback: room, roles: { room: role(room), vista: role(vista), apron: role(apron), light: role(light), foreground: role(foreground), ambient: role(ambient) } },
  entity: { fallback: (host, d) => (d.kind === 'actor' ? mechanic : prop)(host, d),
    roles: { mechanic: role(mechanic, ['playing', 'won', 'lost']), drive: role(drive, ['open', 'warning', 'cleared']), bench: role(bench) } },
  tile: { fallback: tile, roles: { floor: role(tile) } },
  link: { fallback: link, roles: { rail: role(link), 'drive-axis': role(link, ['open', 'warning']) } },
  surface: { fallback: surface, roles: { panel: role(surface), plate: role(surface), mast: role(surface) } },
  meter: { fallback: meter, roles: { latches: role(meter, ['open', 'warning', 'cleared']),
    readout: role(meter, ['normal', 'warning']) } },
  hint: { fallback: hint, roles: { danger: role(hint, ['warning', 'urgent']), flank: role(hint), footing: role(hint), reach: role(hint),
    control: role(hint, ['ready', 'primary']), label: role(hint, ['normal', 'warning']), delta: role(hint, ['gain', 'cost']) } },
  effect: { fallback: effect, roles: { contact: role(effect), recovery: role(effect), trail: role(effect),
    presentation: role(presentationPixels) } },
};
