import { role } from '../../_shared/look/index.mjs';

const tones = {
  'test-bay':       ['#f1dfbb', '#9d6e5b', 3, 13],
  'line-bay':       ['#f1e3c5', '#56707a', 2, 29],
  'mirror-bay':     ['#e6d8cb', '#927187', 2, 23],
  'load-bay':       ['#dfc699', '#a37158', 4, 13],
  'shutter-bay':    ['#e2cfad', '#8e5346', 6, 31],
  'fit-bay':        ['#e3dec7', '#657459', 3, 15],
  'span-bay':       ['#d4ddd7', '#697d85', 2, 35],
  'rotation-bay':   ['#e2d8d0', '#8d6f8c', 6, 28],
  'reversal-bay':   ['#e6cfc9', '#a3625c', 4, 19],
  'relay-bay':      ['#d7c5a9', '#6a5a6f', 5, 35],
};
const ink = '#493b42';

function ellipse(g, x, y, rx, ry, fill, stroke = ink) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}
function path(g, points, fill, stroke = ink) {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}
function drive({ ctx: g, time }, { at, size, widthScale, left, latches, variant, state, content }) {
  const [paper, wash] = tones[variant];
  const closed = state === 'warning' || state === 'locked', hit = state === 'impact';
  g.translate(at.x, at.y);
  g.scale(size * widthScale, size);
  g.lineWidth = 1.5;
  ellipse(g, 0, 2, 45, 9, '#5642484d', null);
  path(g, [[-39, 1], [-34, -22], [35, -22], [42, -1]], wash);
  ellipse(g, 0, -32, 33, 29, wash);
  ellipse(g, 0, -33, 25, 23, paper);
  if (closed) {
    path(g, [[-32, -60], [29, -61], [37, -32], [31, -16], [-34, -18], [-39, -35]], '#984b48');
    for (let i = -24; i <= 24; i += 8) path(g, [[i - 6, -21], [i + 8, -54]], null, '#e0ad89');
  } else if (state === 'cleared') {
    ellipse(g, 0, -31, 19, 17, '#66585e');
    path(g, [[-14,-31],[-3,-23],[14,-38]], null, '#b5d4a6');
  } else {
    ellipse(g, 0, -31, hit ? 16 : 11, hit ? 13 : 10, state === 'cleared' ? '#95ad83' : '#f0cc83');
    if (content?.visual.symbol === 'triangle') path(g, [[-6,-27],[0,-38],[7,-27]], null);
    const a = Math.sin(time * 1.9) * .22;
    for (const s of [-1, 1]) path(g, [[s * 7, -33], [s * 20, -24 + a * 8]], null, wash);
  }
  for (let i = 0; i < latches; i++) {
    const x = (i - (latches - 1) / 2) * (latches > 6 ? 9 : 11);
    if (i < left) ellipse(g, x, -7, 3.2, 3.4, '#f4e1a4');
    else path(g, [[x - 2.7, -8], [x, -5], [x + 2.7, -8]], null, '#bdd5ab');
  }
}
function room({ ctx: g }, { horizon, bounds, landmarks, variant }) {
  const [paper, wash, count, high] = tones[variant];
  g.fillStyle = '#c4a886';
  g.fillRect(0, 0, bounds.width, bounds.height);
  g.fillStyle = paper;
  g.fillRect(0, 0, bounds.width, horizon);
  g.lineWidth = .65;
  path(g, [[0, horizon - 4], [bounds.width, horizon - 4]], null, wash);
  for (const { at, size } of landmarks) {
    g.save();
    g.translate(at.x, horizon - 9);
    g.scale(size, size);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 14;
      path(g, [[x - 6, 0], [x - 6, -high], [x + 6, -high - 5], [x + 7, 0]], '#ead6b6', wash);
      ellipse(g, x, -high + 7, 4, 5, wash, null);
      for (let j = 11; j < high; j += 5) path(g, [[x - 4, -j + 1], [x + 3, -j + 4]], null, '#947a7277');
    }
    path(g, [[-count * 9, 3], [count * 9 + 5, 3]], null, ink);
    g.restore();
  }
}
function lane({ ctx: g }, { box: b, polygon, state }) {
  if (state === 'blocked') {
    path(g, polygon, '#734e555c', '#754f57');
    g.clip();
    for (let x = b.x - b.height; x < b.x + b.width; x += 8) {
      path(g, [[x, b.y + b.height], [x + b.height, b.y]], null, '#67434c85');
    }
  } else {
    ellipse(g, b.x + b.width / 2, b.y + b.height / 2, 10, 5, '#fff0b0', '#61443f');
    ellipse(g, b.x + b.width / 2, b.y + b.height / 2, 5, 2, null, '#b16745');
  }
}
const interiors = {
  workshop: ['#5c524f', '#d1b592', '#9f705c', '#f9e6b8'],
  works: ['#445963', '#acbbc0', '#5b8386', '#e8eed9'],
  vault: ['#584861', '#c5aabf', '#926987', '#f9e2b4'],
};

function dressing({ ctx: g }, { polygon, act, variant }) {
  const [ink, wash, edge, light] = interiors[act];
  g.lineWidth = 1.3;
  path(g, polygon, { wall: wash, shoulder: wash, grate: edge, runner: '#d9b57968', channel: ink }[variant], ink);
  g.clip();
  const xs = polygon.map(([x]) => x), ys = polygon.map(([, y]) => y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  g.lineWidth = .6;
  if (variant === 'wall') {
    for (let y = t; y < b; y += 19) {
      path(g, [[l,y],[r,y+2]], null, ink + '9a');
      for (let x = l + y % 30; x < r; x += 54) path(g, [[x,y],[x+1,y+19]], null, ink + '7b');
    }
  } else for (let x = l - (b - t); x < r; x += variant === 'grate' ? 7 : 15) {
    path(g, [[x,b],[x + (b - t) * .78,t]], null, variant === 'channel' ? light + '7b' : ink + '66');
  }
}

function fixture({ ctx: g }, { at, size, act, variant }) {
  const [ink, wash, edge, light] = interiors[act];
  g.translate(at.x, at.y); g.scale(size, size);
  g.lineWidth = 1.7;
  const grand = variant === 'vault-gate';
  const open = grand || variant === 'arch' || variant === 'iris';
  const w = grand ? 72 : variant === 'shutter' ? 62 : open ? 48 : 24;
  const h = grand ? 111 : open ? 73 : 60;
  const arch = (width, height, fill) => {
    g.beginPath();
    g.moveTo(-width, 0); g.lineTo(-width, -height + width * .64);
    g.quadraticCurveTo(-width, -height, 0, -height);
    g.quadraticCurveTo(width, -height, width, -height + width * .64);
    g.lineTo(width, 0); g.closePath();
    g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.stroke();
  };
  ellipse(g, 0, -1, w + 9, 5, '#4e3c4033', null);
  arch(w, h, wash);
  arch(w - 8, h - 8, edge);
  if (open) {
    arch(w * .67, h * .77, ink);
    if (grand || variant === 'iris') ellipse(g, 0, -h * .49, w * .32, w * .32, light, ink);
  } else for (let n = 16; n < h - 10; n += 8) path(g, [[-w + 7,-n],[w-8,-n-3]], null, light);
  for (const s of [-1, 1]) ellipse(g, s * (w - 8), -25, 3, 8, light, ink);
}

function edge({ ctx: g }, { points, act, state, variant }) {
  const [ink, , metal, warm] = interiors[act];
  g.lineWidth = variant === 'rim' ? 4 : 2;
  path(g, points, null, state === 'warning' ? '#aa433c' : ink);
  g.lineWidth = .85;
  path(g, points.map(([x, y]) => [x, y - 1]), null, state === 'active' ? warm : metal);
}

function light({ ctx: g }, { polygon, beams, act }) {
  path(g, polygon, null, null); g.closePath(); g.clip();
  for (const beam of beams) path(g, beam, { workshop: '#fff0bc65', works: '#e1f3e551', vault: '#fff4f05b' }[act], null);
}

function bank({ ctx: g }, { at, size, state, left, variant }) {
  const color = state === 'warning' || state === 'locked' ? '#bd5848'
    : state === 'active' ? '#f7d582' : state === 'spent' ? '#a5bb94' : '#b1b9b6';
  g.translate(at.x, at.y); g.scale(size, size);
  g.lineWidth = 1.3;
  ellipse(g, 0, 1, 27, 7, '#5c4b4a4c', null);
  if (variant === 'shutter') {
    path(g, [[-30,-3],[-30,-29],[29,-29],[29,-3]], '#ae8a76');
    for (let x = -23; x < 26; x += 7) path(g, [[x,-7],[x,-26]], null, color);
    return;
  }
  path(g, [[-24,-2],[-20,-16],[18,-18],[25,-2]], '#aa8f7e');
  ellipse(g, 0, -16, 18, 15, '#8f7875');
  ellipse(g, 0, -17, 11, 10, color);
  for (let n = 0; n < left; n++) ellipse(g, n * 9 - (left - 1) * 4.5, -4, 2, 2, '#f9ebc3', null);
}

function routeMap({ ctx: g }, { at, width, value, range, current, cuts, state }) {
  const step = width / (range[1] - 1);
  for (let i = 0; i < range[1]; i++) {
    const x = at.x - width / 2 + i * step;
    if (i && !cuts.includes(i)) path(g, [[x - step + 4,at.y],[x-4,at.y]], null, '#69555d');
    const active = i === current && state === 'playing';
    ellipse(g, x, at.y, active ? 5 : 3.8, active ? 5 : 3.8, i < value ? '#92a789' : active ? '#fbc87d' : '#e5cfad');
  }
}

function kit({ ctx: g }, { at, size, act, facing, state }) {
  g.translate(at.x, at.y); g.scale(size * facing, size);
  g.lineWidth = 1.35;
  path(g, [[-15,11],[-18,-8],[-9,-13],[6,-9],[5,11]], act === 'vault' ? '#927687' : '#b69267');
  path(g, [[-17,-5],[-9,0],[4,-5]], null);
  if (state === 'long') path(g, [[-15,9],[-20,-16]], null, '#618481');
}

function encounter({ ctx: g }, { state, at, from, polygon, phase, strength }) {
  g.globalAlpha = strength;
  const color = state === 'rejected' ? '#ae4b43' : '#fff0b1';
  if (polygon) {
    path(g, polygon, '#c44b547d', '#a03a47');
    path(g, [[at.x - 13,at.y+3],[at.x,at.y-5],[at.x+13,at.y]], null, '#f8e09d');
    return;
  }
  g.lineWidth = 2.5;
  path(g, [[from.x,from.y-14],[at.x-8,at.y+8],[at.x,at.y]], null, color);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7, r = 8 + phase * 31;
    path(g, [[at.x+Math.cos(a)*r, at.y+Math.sin(a)*r],
      [at.x+Math.cos(a)*(r+10), at.y+Math.sin(a)*(r+10)]], null, color);
  }
}

function payoff({ ctx: g }, { at, state, width, height, phase }) {
  if (state === 'exit') {
    g.translate(at.x, at.y);
    const lift = height * (.28 + .64 * phase), w = width * .39;
    g.beginPath();
    g.moveTo(-w, 0); g.lineTo(-w, -lift * .65);
    g.quadraticCurveTo(-w, -lift, 0, -lift);
    g.quadraticCurveTo(w, -lift, w, -lift * .65);
    g.lineTo(w, 0); g.closePath();
    g.fillStyle = '#faf0ba'; g.fill();
    return;
  }
  const color = state === 'won' ? '#fff4c4' : state === 'lost' ? '#a23746' : '#fcf5d4';
  g.globalAlpha = state === 'entry' ? .8 * (1 - phase) : state === 'won' ? .24 + .1 * (1 - phase) : .20 + .12 * (1 - phase);
  ellipse(g, at.x, at.y, width * .48, height * (state === 'entry' ? .45 : .42), color, null);
  if (state !== 'entry') ellipse(g, at.x, at.y, width * .5, height * .47, null, color);
}

function present(host, frame) {
  const { kind, anchors, reducedMotion, phase } = frame;
  if (kind === 'terminal-payoff' || kind === 'transfer') return payoff(host, {
    ...frame, phase: kind === 'transfer' && reducedMotion ? 0 : phase,
  });
  const strength = reducedMotion ? .66 : 1 - phase;
  encounter(host, { ...frame, strength, from: anchors.from });
}

export function actionRpgLook(pack) {
  return { ...pack, presentation: {
    default: { treatment: 'stamp', particleCount: 7 },
    'rejected-action': { treatment: 'stamp' }, 'state-change': { treatment: 'stamp' },
    transfer: { treatment: 'stamp', durationMs: 460 },
    'terminal-payoff': { treatment: 'held-pose', durationMs: 500 },
  }, background: { ...pack.background, roles: { ...pack.background.roles, room: role(room), 'room-light': role(light) } },
    entity: { ...pack.entity, roles: { ...pack.entity.roles, drive: role(drive, ['open', 'warning', 'impact', 'cleared', 'locked']),
      'room-fixture': role(fixture), 'latch-bank': role(bank, ['active', 'standby', 'warning', 'spent', 'locked']),
      kit: role(kit, ['quick', 'long']) } },
    tile: { ...pack.tile, roles: { ...pack.tile.roles, 'room-dressing': role(dressing) } },
    link: { ...pack.link, roles: { ...pack.link.roles, 'room-edge': role(edge) } },
    meter: { ...pack.meter, roles: { ...pack.meter.roles, route: role(routeMap) } },
    effect: { ...pack.effect, roles: { ...pack.effect.roles, presentation: role(present, ['released', 'rejected', 'sweep', 'entry', 'won', 'lost']),
      payoff: role(payoff, ['entry', 'exit', 'won', 'lost']) } },
    hint: { ...pack.hint, roles: { ...pack.hint.roles, lane: role(lane, ['contact', 'blocked']) } } };
}
