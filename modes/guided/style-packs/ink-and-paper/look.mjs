import { line, oval, paperGrain, rect, rng, shape } from '../_shared/draw.mjs';
import { role } from '../_shared/look/index.mjs';
import { bounds, burst, local, pipPositions, meterTrace, meterDial, clipPolygon, portion, TAU, xy } from '../_shared/look/geometry.mjs';

const C = {
  ink: '#343c33', dark: '#2c362e', moss: '#596958', fern: '#7c8a73', wash: '#a0a28b',
  cream: '#f4e8c6', paper: '#ead6aa', floor: '#d7c59d', timber: '#b39a65', red: '#9c3c2c',
  rust: '#ab5740', brush: '#68573d', face: '#e4b98c',
};

function room({ ctx: g }, { bounds: b, horizon = b.height * .32, seed = 1, landmarks = [], variant }) {
  const { width: w, height: h } = b;
  const wash = g.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, C.cream);
  wash.addColorStop(.56, '#e1cea0');
  wash.addColorStop(1, '#b5a077');
  rect(g, b.x, b.y, w, h, wash);
  oval(g, w * .78, horizon * .6, horizon * .22, horizon * .22, '#b95d3d52');
  for (const { id, at: { x, y }, size = 1 } of landmarks) {
    if (id.startsWith('window')) {
      const a = 66 * size, t = 89 * size;
      const frame = [[x - a, y], [x - a * .96, y - t], [x + a, y - t * .97], [x + a, y + 2]];
      shape(g, frame, '#c3c0a0', C.brush, 1.3);
      const r = rng(seed + Math.floor(x));
      for (let n = 0; n < 9; n++) {
        const dx = (r() - .5) * a * 1.8;
        const dy = r() * (t - 13) + 4;
        line(g, [[x + dx - 5 * size, y - dy], [x + dx + 5 * size, y - dy - 1]], '#6679635d', 2 * size);
      }
      line(g, [[x, y - t], [x + 1.4, y]], C.brush, 1.4);
    } else if (id.startsWith('lamp')) {
      line(g, [[x, y - 26 * size], [x - 4 * size, y - 14 * size], [x, y - 9 * size]], C.ink, 1.3);
      shape(g, [[x - 12 * size, y], [x - 5 * size, y - 12 * size], [x + 6 * size, y - 11 * size], [x + 12 * size, y]], '#c88d558e', C.brush, 1.2);
      oval(g, x, y + 3, 15 * size, 3 * size, '#fff2bc90');
    } else if (variant === 'glass') {
      oval(g, x, y + 11 * size, 27 * size, 6 * size, '#68573d52');
      shape(g, [[x - 15 * size, y + 3 * size], [x + 16 * size, y + 3 * size], [x + 10 * size, y + 14 * size],
        [x - 9 * size, y + 14 * size]], '#b5956a', C.brush, 1.2);
      const r = rng(seed + Math.floor(y));
      for (let n = -3; n <= 3; n++) {
        const tip = x + n * size * 9, top = y - (19 + r() * 37) * size;
        line(g, [[x, y + 5], [x + n * size * 3, y - 17 * size], [tip, top]], C.moss, 1.4 * size);
        oval(g, tip, top, 3.2 * size, (6 + r() * 8) * size, n % 2 ? '#53675c95' : '#79886aa8', null, 1, n * .19);
      }
    } else {
      shape(g, [[x - 12, y - 20], [x + 17, y - 17], [x + 15, y + 9], [x - 13, y + 11]], C.timber, C.brush);
    }
  }
  // Broken ruled bands catch the pigment where the floor meets the wall.
  shape(g, [[0, horizon - 4], [w * .33, horizon - 6], [w * .73, horizon - 4], [w, horizon - 7],
    [w, horizon + 4], [w * .44, horizon + 6], [0, horizon + 3]], '#8b775880');
  paperGrain(g, b, seed + 196, Math.ceil(w * h / 63));
}

function current({ ctx: g, time }, { bounds: b, seed }) {
  const r = rng(seed + 196);
  for (let i = 0; i < 20; i++) {
    const x = b.x + (r() * b.width + time * (3 + i % 4)) % b.width;
    const y = b.y + r() * b.height;
    line(g, [[x - 4, y + 1], [x + 3, y], [x + 11, y]], '#fbefc98e', 1);
  }
}

function vista({ ctx: g }, { bounds: { width: w }, horizon: y, at: { x }, polygon, seed, compact }) {
  if (compact) return;
  const span = Math.min(w * .49, (polygon[1][0] - polygon[0][0]) * .64);
  const ridge = y * .14;
  const r = rng(seed + 835);
  const arch = [[x - span, y], [x - span + 3, ridge + 61], [x - span * .70, ridge + 26],
    [x - span * .43, ridge + 8], [x, ridge], [x + span * .47, ridge + 10],
    [x + span * .81, ridge + 31], [x + span, ridge + 55], [x + span, y]];
  g.save();
  clipPolygon(g, arch);
  rect(g, x - span, ridge, 2 * span, y - ridge, '#ead7ae');
  oval(g, x + .50 * span, y * .55, 24, 23, '#c272534d');
  for (const [i, fill] of ['#b4b29775', '#7f917985', '#6276699a'].entries()) {
    const bank = Array.from({ length: 20 }, (_, j) => [
      x - span + 2 * span * j / 19, y - 23 - (2 - i) * 22 - Math.sin(j * .4 + i) * (17 - i * 4) - r() * 19,
    ]);
    shape(g, [...bank, [x + span, y], [x - span, y]], fill);
  }
  for (let u = x - span; u < x + span; u += 9 + r() * 15) {
    const top = y - 6 - r() * 29;
    line(g, [[u - 2, y], [u, top], [u + 6, top - 8]], '#51655360', 1 + r() * 2);
  }
  for (const k of [-.74, -.36, 0, .36, .74]) {
    const u = x + span * k;
    shape(g, [[u - 4, ridge], [u + 2, ridge], [u + 5, y], [u - 1, y]], '#66573ca9');
    line(g, [[u, ridge], [u + 3, y]], '#fdf0c099', 2);
  }
  paperGrain(g, { x: x - span, y: ridge, width: span * 2, height: y - ridge }, seed + 151, Math.floor(span * y / 38));
  g.restore();
  line(g, arch, C.brush, 6);
  line(g, arch.map(([u, v]) => [u + 1, v - 4]), '#bca278', 2);
  shape(g, polygon, '#9d825e', C.brush, 2);
}

function light({ ctx: g }, { polygon, beams }) {
  clipPolygon(g, polygon);
  const [first, second] = beams;
  const wash = g.createLinearGradient(0, first[0][1], 0, first[2][1]);
  wash.addColorStop(0, '#faf1c690');
  wash.addColorStop(1, '#fff0ba21');
  shape(g, first, wash);
  shape(g, second, '#fff3c33d');
  line(g, [first[0], first[3]], '#fbebbc46', 4);
  line(g, [second[1], second[2]], '#fff5d24d', 3);
}

function apron({ ctx: g }, { polygon: [[l, y], [r]], compact }) {
  if (compact) return;
  shape(g, [[l, y], [r, y], [r - 27, y + 29], [l + 31, y + 36]], '#9d8967', C.brush, 2.5);
  for (let i = 1; i <= 4; i++) {
    line(g, [[l + 11 + i * 3, y + i * 6], [l + (r - l) * .45, y + 3 + i * 5], [r - 12 - i * 3, y + i * 6]], '#60513b51', i % 2 ? 2 : 1);
  }
}

function foreground({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, polygon, variant }) {
  const near = Math.min(w * .08, 88);
  const random = rng(634);
  for (const s of [1, -1]) {
    g.save();
    local(g, { x: s === 1 ? Math.max(0, polygon[0][0] - near) : Math.min(w, polygon[1][0] + near), y }, 1, s);
    shape(g, [[-105, -51], [-17, -72], [near * .34, -65], [near + 16, -13], [near + 34, h - y], [-115, h - y]], '#474a38', C.dark, 3);
    shape(g, [[-70, -48], [near * .31, -60], [near - 2, -23], [near * .24, -19], [-64, -23]], '#957a54', C.dark, 2);
    if (variant === 'glass') for (let i = 0; i < 7; i++) {
      const x = -25 + i * near / 6, z = -45 - random() * 94;
      line(g, [[near * .19, -46], [(near * .19 + x) / 2 + 9, z * .64], [x, z]], C.dark, 2);
      oval(g, x, z, 3 + random() * 4, 10 + random() * 12, i % 2 ? '#596952' : '#78836a', C.dark, 1.3, (i - 3) * .23);
    }
    g.restore();
  }
}

function tile({ ctx: g }, { footprint: b, polygon, variant, seed = 1 }) {
  const { x, y, width: w, height: h } = b;
  if (polygon) clipPolygon(g, polygon);
  const r = rng(seed);
  const pad = 1 + r() * 1.2;
  shape(g, [[x + pad, y + 1], [x + w - 1, y + pad], [x + w - pad, y + h - 1], [x + 1, y + h - pad]],
    variant === 'center' ? '#bdad85' : seed % 2 ? '#cab78f' : '#d5c198', '#856e4f8e', 1);
  for (let i = 0; i < 13; i++) {
    const u = x + 4 + r() * (w - 14), v = y + 4 + r() * (h - 8);
    line(g, [[u, v], [u + 4 + r() * 6, v - .7]], i % 4 ? '#735c4228' : '#f8e8bd96', .6 + r() * .9);
  }
  if (polygon) shape(g, polygon, null, '#856e4f8e', 1.6);
}

function link({ ctx: g }, { points = [], width = 3, role: name, state }) {
  if (points.length < 2) return;
  const path = points.map((p) => Array.isArray(p) ? p : xy(p));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  line(g, path, name === 'drive-axis' && state === 'warning' ? C.red : C.dark, width + 1);
  line(g, path.map(([x, y]) => [x, y - 1]), '#d6ba84', Math.max(1, width * .25));
  if (name === 'drive-axis') for (const [x, y] of [path[0], path.at(-1)]) {
    oval(g, x, y, 5, 3.5, C.paper, C.brush, 1.4);
  }
}

function mechanic({ ctx: g, time }, { at, size = 1, facing = 1, pose, phase = 0, variant, anchors = {}, state }) {
  oval(g, at.x, at.y + size * 5, size * 26, size * 6, '#715a4059');
  local(g, at, size, facing);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const stride = pose === 'walk' ? Math.sin(phase * TAU) * 7 : 0;
  for (const [x, step] of [[-11, -stride], [8, stride]]) {
    line(g, [[x, -15], [x + step * .45, -4], [x + step, 1]], C.ink, 8);
    line(g, [[x + step - 3, 1], [x + step + 6, 1]], C.dark, 4);
  }
  const rise = (anchors.face?.y - at.y) / size + 59 || 0;
  const reach = (anchors.hand?.x - at.x) / size * facing - 16 || 0;
  g.translate(reach * .58, rise * .58);
  const hem = (state === 'lost' ? 6 : 0) + Math.sin(time * 2.6) * 2;
  shape(g, [[-15, -42], [-25, -20], [-29, -9 + hem], [-10, -4], [18, -10], [22, -23], [9, -43]], C.moss, C.ink, 1.6);
  shape(g, [[-14, -40], [-24, -13 + hem], [-9, -17], [4, -36]], '#adb19869');
  shape(g, [[-9, -40], [6, -35], [10, -28], [-9, -28]], C.rust, C.ink, 1);
  line(g, [[-19, -16], [-3, -12], [13, -16]], '#c4a87d', 1.5);
  oval(g, 2, -48, 10, 12, C.face, C.ink, 1.5);
  shape(g, [[-25, -53], [-10, -62], [0, -66], [16, -60], [29, -51], [12, -49], [-19, -50]], '#66644b', C.ink, 1.8);
  line(g, [[-13, -54], [0, -57], [16, -54]], '#cdb887', 1.8);
  line(g, [[7, -48], [12, -46], [9, -44]], C.ink, 1.4);
  const hand = [20 + reach * .28, -26 - Math.sin(phase * Math.PI) * 5];
  line(g, [[9, -35], [17, -28], hand], C.ink, 7);
  line(g, [[9, -35], [17, -28], hand], C.fern, 4);
  const [hx, hy] = hand;
  const length = variant === 'long' ? 42 : 28;
  line(g, [[hx - 12, hy + 16], [hx, hy], [hx + length, hy - 23]], C.ink, 4.7);
  line(g, [[hx - 9, hy + 12], [hx + length, hy - 23]], '#c0a67b', 1.6);
  oval(g, hx, hy, 4.8, 4.2, C.face, C.ink, 1.4);
}

function prop({ ctx: g, time, reducedMotion }, { at, size = 1, role: name, state, variant, phase = 0, widthScale = 1 }) {
  local(g, at, size * widthScale, 1, size);
  oval(g, 0, 7, 57, 15, '#66513959');
  const warning = state === 'warning';
  const offset = reducedMotion ? 0 : Math.sin(time * (warning ? 7 : 2.8)) * 2 + 8 / size * (1 - phase) ** 3 * Math.sin(phase * 22);
  g.translate(0, offset);
  shape(g, [[-45, 3], [-41, -9], [37, -10], [49, 0], [35, 9], [-29, 10]], C.timber, C.ink, 1.7);
  g.beginPath();
  g.moveTo(-34, -11);
  g.bezierCurveTo(-29, -28, -28, -61, -7, -68);
  g.quadraticCurveTo(15, -76, 29, -53);
  g.lineTo(35, -12);
  g.quadraticCurveTo(1, -2, -34, -11);
  g.fillStyle = warning ? C.rust : variant === 'clock' ? C.timber : '#839280';
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.stroke();
  oval(g, 0, -35, 22, 22, '#d1bc91', C.ink, 2);
  oval(g, 0, -35, 17, 17, warning ? '#ad6245' : '#afaf8c', C.ink, 1);
  const angle = state === 'cleared' ? 0 : time * (warning ? 1.8 : .75);
  for (let i = 0; i < 5; i++) {
    const a = angle + i * TAU / 5;
    const x = Math.cos(a), y = Math.sin(a);
    line(g, [[x * 6, -35 + y * 6], [x * 13, -35 + y * 13], [x * 15 - 1, -35 + y * 15 + 2]], C.dark, 2.3);
  }
  oval(g, 0, -35, 4, 4, C.brush);
  if (name === 'drive') {
    for (let i = 0; i < 7; i++) {
      const y = -14 - i * 6;
      line(g, [[25 + i % 2, y], [31 - i * .6, y - 3]], '#343c3355', 1);
    }
  }
}

function bench({ ctx: g, time }, { at, size, anchors }) {
  local(g, at, 1);
  const w = size.width;
  for (const x of [-w / 2 + 14, w / 2 - 20]) {
    line(g, [[x + 2, -10], [x, 47], [x - 3, 58]], C.brush, 10);
    line(g, [[x + 2, 6], [x + 1, 44]], C.timber, 2);
  }
  shape(g, [[-w / 2, -49], [w / 2 - 12, -46], [w / 2 + 6, 17], [-w / 2 - 6, 13]], C.paper, C.ink, 1.8);
  line(g, [[-w / 2 + 6, -38], [w / 2 - 16, -37]], C.brush, .9);
  line(g, [[-w / 2 - 1, 6], [w / 2 - 2, 10]], C.brush, .9);
  for (const [name, pt] of Object.entries(anchors)) {
    const x = pt.x - at.x, y = pt.y - at.y;
    const length = name === 'long' ? 46 : 27;
    line(g, [[x - length, y + 9], [x, y], [x + length, y - 13]], C.ink, 6.2);
    line(g, [[x - length + 4, y + 6], [x + length - 4, y - 13]], '#b0a786', 2.2);
    const u = Math.sin(time * 2 + x) * length * .7;
    oval(g, x + u, y - 2 - .23 * u, 3.8, 1.1, C.cream);
  }
}

function surface({ ctx: g }, { box: b, state }) {
  shape(g, bounds(b), state === 'disabled' ? C.floor : C.paper, C.brush, 1.2);
  paperGrain(g, b, 196, Math.ceil(b.width * b.height / 35));
}

function meter(host, d) {
  const { ctx: g } = host;
  const { x, y, width, height } = d.box;
  if (d.kind === 'dial' || d.kind === 'trace') {
    surface(host, d);
    if (d.kind === 'dial') {
      const { scale, needle } = meterDial(d);
      line(g, scale.map(xy), C.brush, 1);
      line(g, needle.map(xy), C.red, 2);
    } else {
      line(g, meterTrace(d).map(xy), C.moss, 1.6);
    }
    return;
  }
  if (d.kind === 'pip') {
    pipPositions(d).forEach((px, i) => {
      const square = { x: px - 4, y, width: 8, height: 8 };
      shape(g, bounds(square), i < d.value ? d.state === 'warning' ? C.red : C.paper : C.moss, C.ink, 1.3);
      if (i >= d.value) line(g, [[px - 2, y + 4], [px, y + 6], [px + 3, y + 2]], C.cream, 1);
    });
  } else {
    surface(host, d);
    rect(g, x + 2, y + 2, Math.max(0, width * portion(d) - 4), height - 4, C.moss);
  }
}

function hint({ ctx: g, time }, { role: name, box: b, at, state, direction, polygon }) {
  if (name === 'danger' && b) {
    const { x, y, width: w, height: h } = b;
    if (polygon) clipPolygon(g, polygon);
    g.globalAlpha = state === 'urgent' ? .86 + .13 * Math.cos(time * 7) : .88;
    shape(g, [[x + 2, y + 5], [x + w - 3, y + 1], [x + w - 1, y + h - 5], [x + 1, y + h - 1]], '#aa5145aa', C.red, 2);
    for (let u = 8; u < w - 7; u += 9) {
      line(g, [[x + u - 4, y + h - 6], [x + u + 1, y + h - 16]], '#fae3b9bf', 1.2);
    }
    if (polygon) shape(g, polygon, null, C.red, 3);
    return;
  }
  const { x, y } = at ?? b;
  const w = b?.width ?? 24, h = b?.height ?? 15;
  if (name === 'flank') {
    g.translate(x, y);
    if (direction === 'y') g.rotate(Math.PI / 2);
    for (const s of [-1, 1]) {
      const u = s * w * .42;
      line(g, [[u, -h / 2], [u + s * 2, -h * .07], [u - s * 3, h / 2]], C.brush, 4);
      line(g, [[u, -h / 2], [u + s * 2, -h * .07], [u - s * 3, h / 2]], C.cream, 1.7);
    }
  } else {
    g.setLineDash(name === 'reach' ? [7, 4, 2, 3] : []);
    oval(g, x, y, w / 2, h / 2, '#e8daa126', C.brush, 2.3);
    oval(g, x, y, Math.max(1, w / 2 - 2), Math.max(1, h / 2 - 2), null, '#f4e8c6a9', .8);
  }
}

function effect({ ctx: g, reducedMotion }, { role: name, at, age = 0, duration = 640, direction = 0, strength = 1, tone, seed = 7 }) {
  const phase = reducedMotion ? .34 : Math.max(0, Math.min(1, age / duration));
  const ink = tone === 'bad' ? C.red : name === 'contact' ? C.brush : C.moss;
  const r = 17 + phase * 90;
  g.globalAlpha = strength;
  g.lineCap = 'round';
  if (name === 'contact') {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.ellipse(at.x, at.y, r + i * 3, r * .58 + i * 2, 0, direction - 1.1 - i * .09, direction + 1.06 - i * .13);
      g.lineWidth = 3 - i * .65;
      g.strokeStyle = i === 1 ? C.cream : ink;
      g.stroke();
    }
  } else {
    oval(g, at.x, at.y, r * .72, r * .39, null, ink, 1.5);
  }
  const random = rng(seed);
  for (const [x, y] of burst(at.x, at.y, r * 1.4, r * .75, 9, .22)) {
    oval(g, x + random() * 13, y, .9 + random() * 2.6, 1.3, ink);
  }
}

function presentationHold({ ctx: g }, { at: { x, y }, kind, state }) {
  const rejected = kind === 'rejected-action' || state === 'lost';
  const terminal = kind === 'terminal-payoff';
  const ink = rejected ? C.red : C.brush;
  for (const side of [-1, 1]) {
    const xSide = x + side * (terminal ? 21 : 14);
    const tip = x + side * (rejected ? 6 : 10);
    const pose = [[tip, y - 10], [xSide, y - 5], [xSide, y + 5], [tip, y + 10]];
    line(g, pose, C.cream, 5);
    line(g, pose, ink, 2.5);
  }
  if (terminal) line(g, [[x - 8, y + 9], [x, y + 12], [x + 8, y + 9]], ink, 2.5);
}

export const pack = {
  presentation: { default: { treatment: 'held-pose' } },
  background: { fallback: room, roles: { room: role(room), vista: role(vista), apron: role(apron), light: role(light), foreground: role(foreground), ambient: role(current) } },
  entity: { fallback: (host, d) => (d.kind === 'actor' ? mechanic : prop)(host, d),
    roles: { mechanic: role(mechanic, ['playing', 'won', 'lost']), drive: role(prop, ['open', 'warning', 'cleared']), bench: role(bench) } },
  tile: { fallback: tile, roles: { floor: role(tile) } },
  link: { fallback: link, roles: { rail: role(link), 'drive-axis': role(link, ['open', 'warning']) } },
  surface: { fallback: surface, roles: { panel: role(surface), plate: role(surface), mast: role(surface) } },
  meter: { fallback: meter, roles: { latches: role(meter, ['open', 'warning', 'cleared']),
    readout: role(meter, ['normal', 'warning']) } },
  hint: { fallback: hint, roles: { danger: role(hint, ['warning', 'urgent']), flank: role(hint), footing: role(hint), reach: role(hint),
    control: role(hint, ['ready', 'primary']), label: role(hint, ['normal', 'warning']), delta: role(hint, ['gain', 'cost']) } },
  effect: { fallback: effect, roles: { contact: role(effect), recovery: role(effect), trail: role(effect),
    presentation: role(presentationHold) } },
};
