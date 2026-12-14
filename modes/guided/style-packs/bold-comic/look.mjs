import { halftone, line, oval, rect, rng, shape } from '../_shared/draw.mjs';
import { role } from '../_shared/look/index.mjs';
import { bounds, burst, local, pipPositions, meterTrace, meterDial, clipPolygon, portion, TAU, xy } from '../_shared/look/geometry.mjs';

const C = {
  ink: '#292137', shadow: '#754255', top: '#edb746', pale: '#fff2b9', orange: '#d57a43',
  amber: '#f2cc70', pink: '#e28b69', red: '#b74249', teal: '#4f9084', light: '#9cc4a0',
  purple: '#69617e', night: '#3b2c45',
};
const panel = (g, pts, fill, width = 3.5) => shape(g, pts, fill, C.ink, width);

function room({ ctx: g }, { bounds: b, horizon = b.height * .32, landmarks = [], variant }) {
  const { width: w, height: h } = b;
  rect(g, b.x, b.y, w, h, C.top);
  const swatches = [C.orange, '#de745b', C.amber, '#e1a046'];
  const center = [w * .54, horizon + h * .38];
  const radius = Math.hypot(w, h);
  for (let i = 0; i < 24; i++) {
    const angle = i * TAU / 24;
    const point = (a) => [center[0] + Math.cos(a) * radius, center[1] + Math.sin(a) * radius];
    shape(g, [center, point(angle), point(angle + .12)], swatches[i % 4]);
  }
  halftone(g, b, '#57324364', { step: 8, radius: 1.9,
    mask: (x, y) => y > horizon + 80 || x < w * .22 || x > w * .76 });
  shape(g, [[0, horizon - 3], [w * .53, horizon - 9], [w, horizon - 17], [w, horizon + 5], [0, horizon + 8]], C.ink);
  shape(g, [[0, horizon + 1], [w * .65, horizon - 4], [w, horizon - 9], [w, horizon - 4], [0, horizon + 5]], C.pale);
  const bottom = h - (w < 680 ? 43 : 63);
  shape(g, [[0, bottom], [w * .2, bottom + 5], [w * .63, bottom - 3], [w, bottom - 13], [w, h], [0, h]], C.ink);
  for (const { id, at, size = 1 } of landmarks) {
    g.save();
    local(g, at, size);
    if (id.startsWith('window')) {
      panel(g, [[-50, -1], [-56, -71], [49, -78], [56, -4]], C.purple, 4);
      shape(g, [[-42, -10], [-47, -60], [-5, -56], [41, -70], [47, -54], [-3, -38]], C.light);
      line(g, [[-47, -28], [49, -36]], C.ink, 5);
      line(g, [[0, -71], [5, -2]], C.ink, 5);
      line(g, [[-57, 1], [57, -2]], C.pale, 3.2);
    } else if (id.startsWith('lamp')) {
      line(g, [[-16, -27], [0, -14], [0, -4]], C.ink, 4);
      panel(g, [[-16, -3], [-8, -15], [7, -17], [19, -2]], C.pale);
      shape(g, [[-11, 2], [-32, 20], [-9, 13], [12, 15], [36, 19], [16, 1]], '#fff2b963');
    } else if (variant === 'glass') {
      panel(g, [[-20, -3], [18, -1], [12, 19], [-13, 19]], C.orange);
      panel(g, [[-5, -2], [-26, -36], [-16, -37], [-5, -20], [-9, -53], [8, -45],
        [12, -20], [22, -42], [30, -32], [7, 1]], C.teal, 3);
      line(g, [[3, -5], [1, -39]], C.light, 3);
    } else {
      panel(g, [[-14, -30], [13, -27], [20, 8], [-19, 14]], C.orange);
      line(g, [[-8, -22], [11, -21]], C.pale, 3);
    }
    g.restore();
  }
}

function ambient({ ctx: g, time }, { bounds: b, seed }) {
  const random = rng(seed + 113);
  for (let i = 0; i < 15; i++) {
    const x = b.x + random() * b.width;
    const y = b.y + random() * b.height + 8 * Math.sin(time * 1.5 + i);
    const length = 3 + .5 * (i % 7);
    line(g, [[x - length, y + 2], [x + length, y - 2]], '#fff2b9b8', 1.5);
  }
}

function vista({ ctx: g }, { bounds: { width: w }, horizon: y, at: { x }, polygon, compact }) {
  if (compact) return;
  const span = Math.min(w * .49, (polygon[1][0] - polygon[0][0]) * .65);
  const ridge = y * .13;
  const arch = [[x - span, y], [x - span * .94, ridge + 46], [x - span * .38, ridge + 6],
    [x + span * .66, ridge], [x + span, ridge + 43], [x + span, y]];
  g.save();
  clipPolygon(g, arch);
  rect(g, x - span, ridge, span * 2, y - ridge, '#e8af6b');
  shape(g, [[x + span * .37, ridge], [x + span, ridge], [x + span, y], [x - span * .08, y]], '#f6d381');
  for (const [j, fill] of ['#b27c78', '#80677d', '#51465e'].entries()) {
    const n = 10, unit = 2 * span / n;
    for (let i = 0; i < n; i++) {
      const u = x - span + (i - .25 * j) * unit;
      const z = y - (3 - j) * 14 - (i * 41 + 29 * j) % 37;
      shape(g, [[u, y], [u + unit * .04, z], [u + unit * .69, z - 7], [u + unit * .80, z + 12], [u + unit, z + 12], [u + unit, y]], fill);
    }
  }
  halftone(g, { x: x - span, y: y * .36, width: 2 * span, height: y * .64 }, '#38284263', { step: 6, radius: 1.1 });
  for (const k of [-.63, -.23, .18, .61]) {
    const u = x + span * k;
    line(g, [[u + span * .05, ridge], [u, y]], C.ink, 5.5);
    line(g, [[u + span * .05 + 5, ridge], [u + 5, y]], C.pale, 1.7);
  }
  g.restore();
  line(g, arch, C.ink, 10);
  line(g, arch.map(([u, v]) => [u + 4, v - 5]), C.amber, 3);
  panel(g, polygon, '#896076', 3);
}

function light({ ctx: g }, { polygon, beams }) {
  clipPolygon(g, polygon);
  for (const beam of beams) {
    shape(g, beam, '#ffdd9448');
    line(g, [beam[1], beam[2]], '#fff0b970', 3);
  }
}

function apron({ ctx: g }, { polygon: [[l, y], [r]], compact }) {
  if (compact) return;
  panel(g, [[l, y], [r, y], [r - 24, y + 32], [l + 27, y + 40]], C.shadow, 5);
  line(g, [[l + 13, y + 9], [r - 14, y + 9]], C.pale, 3);
  for (let u = l + 27; u < r - 25; u += 32) shape(g, [[u, y + 23], [u + 8, y + 22], [u + 17, y + 14]], C.orange);
}

function foreground({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, polygon, variant }) {
  const near = Math.min(w * .096, 97);
  for (const s of [1, -1]) {
    g.save();
    local(g, { x: s === 1 ? Math.max(0, polygon[0][0] - near) : Math.min(w, polygon[1][0] + near), y }, 1, s);
    panel(g, [[-110, -72], [near * .38, -61], [near, -8], [near + 29, h - y + 6], [-115, h - y + 9]], C.night, 6);
    panel(g, [[-70, -57], [near * .36, -54], [near - 3, -11], [-41, -22]], '#875a70', 4);
    line(g, [[-56, -49], [near * .30, -48], [near * .66, -26]], C.pale, 2.8);
    if (variant === 'glass') {
      panel(g, [[near * .17, -50], [-14, -83], [-31, -117], [-4, -119], [7, -82], [16, -121],
        [35, -137], [36, -100], [20, -65], [47, -89], [58, -77], [24, -50]], '#457468', 4);
      line(g, [[near * .17, -53], [17, -83], [27, -112]], C.light, 3);
    }
    g.restore();
  }
}

function tile({ ctx: g }, { footprint: b, polygon, variant, seed = 0 }) {
  const { x, y, width: w, height: h } = b;
  if (polygon) clipPolygon(g, polygon);
  const isCenter = variant === 'center';
  panel(g, [[x + 1, y + 1], [x + w - 1, y], [x + w - 1, y + h - 1], [x, y + h - 2]],
    isCenter ? '#df9775' : seed % 2 ? '#c0806b' : '#cb8b72', 1.45);
  halftone(g, { x: x + 7, y: y + h * .55, width: w - 12, height: h * .38 }, '#5b2c4963',
    { step: 7, radius: 1.25, mask: (u, v) => u - x > (v - y) * .25 });
  line(g, [[x + 4, y + h * .46], [x + 5, y + 5], [x + w * .56, y + 4]], '#fff2b97c', 2);
  if (polygon) shape(g, polygon, null, C.ink, 1.9);
}

function link({ ctx: g }, { role: name, points = [], width = 4, state }) {
  if (points.length < 2) return;
  const path = points.map((p) => Array.isArray(p) ? p : xy(p));
  g.lineJoin = 'bevel';
  line(g, path, C.ink, width + 5);
  line(g, path, state === 'warning' ? '#f68458' : C.pale, width);
  if (name === 'drive-axis') {
    for (const [x, y] of [path[0], path.at(-1)]) panel(g, [[x - 6, y], [x, y - 6], [x + 6, y], [x, y + 6]], C.amber, 2.4);
  }
}

function mechanic({ ctx: g }, { at, size = 1, facing = 1, pose, state, phase = 0, variant, anchors = {} }) {
  oval(g, at.x, at.y + 5 * size, 28 * size, 6 * size, '#432c4690');
  local(g, at, size, facing);
  g.lineJoin = 'round';
  const shift = pose === 'walk' ? Math.sin(phase * TAU) * 4 : 0;
  panel(g, [[-14, -25], [-2, -16], [-6, -5 + shift], [-5, 2 + shift], [-21, 3 + shift]], C.purple);
  panel(g, [[5, -20], [17, -23], [17, -6 - shift], [21, 2 - shift], [6, 3 - shift]], C.night);
  const bob = (anchors.face?.y - at.y) / size + 59 || 0;
  const push = ((anchors.hand?.x - at.x) / size * facing - 19 || 0) * .6;
  g.translate(push, bob);
  if (pose === 'work' && state === 'playing') g.rotate(-Math.sin(phase * Math.PI) * .11);
  panel(g, [[-22, -35], [-11, -46], [14, -44], [23, -33], [16, -11], [-11, -9], [-19, -19]], C.teal, 4);
  shape(g, [[-19, -29], [-11, -21], [13, -23], [15, -12], [-10, -10]], '#36536a');
  panel(g, [[-8, -41], [4, -36], [18, -45], [21, -35], [7, -28], [-5, -32]], C.orange, 2.5);
  panel(g, [[-12, -57], [-1, -64], [20, -59], [19, -42], [10, -36], [-5, -40], [-13, -46]], '#eaaa78', 3.7);
  panel(g, [[-17, -56], [-14, -66], [-3, -73], [13, -71], [23, -60], [29, -57], [23, -52], [-15, -51]], C.amber, 3.4);
  shape(g, [[-14, -58], [-12, -66], [-4, -69], [7, -67], [-2, -60]], C.pale);
  line(g, [[1, -51], [13, -50], [19, -54]], C.ink, 3);
  line(g, [[5, -47], [10, -47]], C.ink, 2.4);
  const hy = -24 - Math.sin(phase * Math.PI) * 8;
  const length = variant === 'long' ? 46 : 30;
  panel(g, [[10, -35], [24, hy - 7], [29, hy + 2], [21, hy + 9], [9, -20], [4, -26]], C.light, 3.5);
  line(g, [[17, hy + 16], [25, hy + 2], [20 + length, hy - 24]], C.ink, 9);
  line(g, [[17, hy + 13], [25, hy], [20 + length, hy - 25]], C.pale, 3);
  panel(g, [[16 + length, hy - 28], [23 + length, hy - 26], [24 + length, hy - 22], [19 + length, hy - 17]], C.amber, 2.5);
}

function drive({ ctx: g, time, reducedMotion }, { at, size = 1, state, variant, phase = 0, widthScale = 1 }) {
  local(g, at, size * widthScale, 1, size);
  oval(g, 2, 8, 58, 14, '#3e264782');
  panel(g, [[-49, 4], [-44, -10], [43, -13], [53, 2], [39, 11], [-41, 12]], C.purple);
  const warning = state === 'warning';
  const bounce = reducedMotion ? 0 : Math.sin(time * (warning ? 9 : 3)) * 2 + 8 / size * (1 - phase) ** 3 * Math.sin(phase * 22);
  g.translate(0, bounce);
  panel(g, [[-36, -11], [-46, -39], [-32, -61], [-12, -68], [26, -65], [42, -43], [35, -12], [26, -7], [-22, -5]],
    warning ? C.red : variant === 'kiln' ? C.orange : C.teal, 4.5);
  shape(g, [[-42, -38], [-32, -57], [-11, -64], [20, -62], [0, -53], [-27, -51]], warning ? '#ff9368' : C.light);
  const face = [[-27, -24], [-29, -42], [-15, -54], [14, -54], [29, -41], [28, -23], [12, -13], [-13, -14]];
  panel(g, face, C.ink, 3);
  panel(g, burst(0, -34, 22, 15, 7, time * (warning ? 1.7 : .6)), warning ? C.orange : C.amber, 2.4);
  oval(g, 0, -34, 7, 7, C.pale, C.ink, 3);
  halftone(g, { x: -31, y: -16, width: 63, height: 7 }, '#281b32', { step: 5, radius: 1.2 });
  for (const sign of [-1, 1]) {
    line(g, [[sign * 38, -61], [sign * (43 + (warning ? 6 : 0)), -69]], C.ink, 3.4);
  }
}

function bench({ ctx: g, time }, { at, size, anchors }) {
  local(g, at, 1);
  const w = size.width;
  panel(g, [[-w / 2 + 7, 9], [-w / 2 + 21, 9], [-w / 2 + 13, 54], [-w / 2 + 1, 58]], C.shadow);
  panel(g, [[w / 2 - 22, 8], [w / 2 - 7, 8], [w / 2 + 1, 55], [w / 2 - 20, 52]], C.shadow);
  panel(g, [[-w / 2 + 8, -48], [w / 2 - 11, -52], [w / 2 + 7, 11], [-w / 2 - 6, 18]], C.amber, 4.5);
  halftone(g, { x: -w / 2 + 11, y: -31, width: w - 25, height: 38 }, '#854c4d5d', { step: 6, radius: 1.4 });
  for (const [name, pt] of Object.entries(anchors)) {
    const x = pt.x - at.x, y = pt.y - at.y;
    const n = name === 'long' ? 46 : 29;
    panel(g, [[x - n, y + 15], [x + n - 10, y - 19], [x + n, y - 16], [x + n, y - 6], [x - n + 5, y + 20]],
      C.teal, 3.5);
    shape(g, [[x - n + 6, y + 15], [x + n - 8, y - 16], [x + n - 5, y - 13]], C.pale);
    const shine = .5 + .5 * Math.sin(time * 2 + x);
    shape(g, burst(x + n - 7, y - 13, 6 + shine * 5, 2, 4), C.pale);
  }
}

function surface({ ctx: g }, { box: b, state }) {
  panel(g, bounds(b).map(([x, y]) => [x + 3, y + 4]), C.ink);
  panel(g, bounds(b), state === 'disabled' ? C.pink : C.pale);
  halftone(g, { ...b, y: b.y + b.height - 8, height: 6 }, '#57324388', { step: 6, radius: 1.2 });
}

function meter(host, d) {
  const { ctx: g } = host;
  const b = d.box;
  if (d.kind === 'dial' || d.kind === 'trace') {
    surface(host, d);
    if (d.kind === 'dial') {
      const { scale, needle } = meterDial(d);
      line(g, scale.map(xy), C.ink, 3);
      line(g, needle.map(xy), C.red, 3.5);
    } else {
      line(g, meterTrace(d).map(xy), C.ink, 3);
    }
    return;
  }
  if (d.kind === 'pip') {
    pipPositions(d).forEach((x, i) => {
      panel(g, [[x - 5, b.y], [x + 4, b.y - 1], [x + 5, b.y + 8], [x - 4, b.y + 9]],
        i < d.value ? d.state === 'warning' ? '#fc8b68' : C.pale : C.teal, 2);
    });
  } else {
    surface(host, d);
    rect(g, b.x + 2, b.y + 2, Math.max(0, b.width * portion(d) - 4), b.height - 4, C.teal);
  }
}

function hint({ ctx: g, time }, { role: name, box: b, at, state, direction, polygon }) {
  if (name === 'danger' && b) {
    const { x, y, width: w, height: h } = b;
    if (polygon) clipPolygon(g, polygon);
    g.globalAlpha = state === 'urgent' ? .9 + .09 * Math.cos(time * 7) : .9;
    panel(g, [[x + 2, y + 3], [x + w - 3, y + 2], [x + w - 2, y + h - 2], [x + 3, y + h - 1]], '#b94149b8', 2.8);
    for (let u = 9; u < w - 7; u += 15) {
      shape(g, [[x + u - 6, y + h - 5], [x + u + 1, y + h - 5], [x + u + 7, y + h - 15]], C.pale);
    }
    if (polygon) shape(g, polygon, null, C.red, 3);
    return;
  }
  const { x, y } = at ?? b;
  const w = b?.width ?? 26;
  const h = b?.height ?? 18;
  if (name === 'flank') {
    g.translate(x, y);
    if (direction === 'y') g.rotate(Math.PI / 2);
    for (const s of [-1, 1]) {
      const u = s * w * .5;
      panel(g, [[u, -h * .38], [u - s * 7, 0], [u, h * .38], [u + s * 4, h * .29], [u + s, 0],
        [u + s * 4, -h * .29]], C.pale, 2);
    }
  } else {
    g.setLineDash(name === 'reach' ? [8, 5] : []);
    oval(g, x + 2, y + 2, w / 2, h / 2, null, C.ink, 4.2);
    oval(g, x, y, w / 2, h / 2, null, C.pale, 2.5);
  }
}

function effect({ ctx: g, reducedMotion }, { at, role: name, age = 0, duration = 640, strength = 1, tone, direction = 0 }) {
  const phase = reducedMotion ? .34 : Math.max(0, Math.min(1, age / duration));
  const r = 22 + phase * 78;
  const { x, y } = at;
  const color = tone === 'bad' ? '#fc8b68' : C.pale;
  g.globalAlpha = strength;
  if (name === 'contact') {
    const px = x + Math.cos(direction) * r * .53, py = y + Math.sin(direction) * r * .37;
    panel(g, burst(px, py, r, r * .51, 9, direction), color, 3.8);
    shape(g, burst(px, py, r * .65, r * .34, 7, direction + .4), tone === 'bad' ? C.red : C.top);
    const left = px - r * .35, top = py + r * .08;
    halftone(g, { x: left, y: top, width: r * .7, height: r * .28 }, '#75425588', { step: 5, radius: 1.2 });
  } else {
    for (let i = 0; i < 7; i++) {
      const a = i * TAU / 7 + .21;
      const dx = Math.cos(a) * r * .8, dy = Math.sin(a) * r * .46;
      panel(g, [[x + dx * .66, y + dy * .66], [x + dx, y + dy - 3], [x + dx * 1.26, y + dy * 1.26]], color, 2);
    }
  }
}

function presentationStamp({ ctx: g }, { at: { x, y }, kind, state, easedPhase, reducedMotion }) {
  const rejected = kind === 'rejected-action' || state === 'lost';
  const terminal = kind === 'terminal-payoff';
  const r = (reducedMotion ? 14 : 10 + 7 * easedPhase) * (terminal ? 1.5 : 1);
  g.globalAlpha = reducedMotion ? 1 : 1 - easedPhase * .45;
  if (rejected) {
    panel(g, [[x - r, y], [x, y - r], [x + r, y], [x, y + r]], C.red, 2.8);
    line(g, [[x - 4, y - 4], [x + 4, y + 4]], C.pale, 2);
    line(g, [[x + 4, y - 4], [x - 4, y + 4]], C.pale, 2);
  } else {
    panel(g, burst(x, y, r, r * .46, 7), C.pale, 2.8);
  }
  if (terminal) line(g, [[x - r * .64, y + r * .83], [x + r * .64, y + r * .83]], C.ink, 2.2);
}

export const pack = {
  presentation: { default: { treatment: 'stamp' } },
  background: { fallback: room, roles: { room: role(room), vista: role(vista), apron: role(apron), light: role(light), foreground: role(foreground), ambient: role(ambient) } },
  entity: { fallback: (host, d) => (d.kind === 'actor' ? mechanic : drive)(host, d),
    roles: { mechanic: role(mechanic, ['playing', 'won', 'lost']), drive: role(drive, ['open', 'warning', 'cleared']), bench: role(bench) } },
  tile: { fallback: tile, roles: { floor: role(tile) } },
  link: { fallback: link, roles: { rail: role(link), 'drive-axis': role(link, ['open', 'warning']) } },
  surface: { fallback: surface, roles: { panel: role(surface), plate: role(surface), mast: role(surface) } },
  meter: { fallback: meter, roles: { latches: role(meter, ['open', 'warning', 'cleared']),
    readout: role(meter, ['normal', 'warning']) } },
  hint: { fallback: hint, roles: { danger: role(hint, ['warning', 'urgent']), flank: role(hint), footing: role(hint), reach: role(hint),
    control: role(hint, ['ready', 'primary']), label: role(hint, ['normal', 'warning']), delta: role(hint, ['gain', 'cost']) } },
  effect: { fallback: effect, roles: { contact: role(effect), recovery: role(effect), trail: role(effect),
    presentation: role(presentationStamp) } },
};
