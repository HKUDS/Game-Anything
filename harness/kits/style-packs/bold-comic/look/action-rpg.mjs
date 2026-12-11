import { role } from '../../_shared/look/index.mjs';

const scenes = {
  'test-bay':       ['#453455', '#ebb269', 2, 44],
  'line-bay':       ['#3e425e', '#82c2be', 3, 54],
  'mirror-bay':     ['#592f50', '#f3a8a7', 2, 37],
  'load-bay':       ['#55383f', '#f39b54', 4, 37],
  'shutter-bay':    ['#2f455a', '#e3a064', 2, 62],
  'fit-bay':        ['#34463b', '#d4c682', 5, 25],
  'span-bay':       ['#333958', '#8fb7b8', 2, 60],
  'rotation-bay':   ['#4e426a', '#c7a4df', 4, 52],
  'reversal-bay':   ['#56394d', '#f68e77', 3, 52],
  'relay-bay':      ['#3c2d48', '#ffc46c', 5, 63],
};
const ink = '#231e36';
const polygon = (g, points, fill, line = ink) => {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) { g.strokeStyle = line; g.stroke(); }
};
function room(host, { bounds, horizon, landmarks, variant }) {
  const { ctx: g } = host;
  const [base, hit, beams, high] = scenes[variant];
  const w = bounds.width;
  g.fillStyle = base;
  g.fillRect(0, 0, w, bounds.height);
  for (let i = 0; i < beams; i++) {
    const x = (i + .5) * w / beams;
    polygon(g, [[x - 43, horizon], [x + 27, 0], [x + 74, 0], [x + 48, horizon]], '#ffe6b925', null);
  }
  g.lineWidth = 5;
  for (const { at, size } of landmarks) {
    g.save();
    g.translate(at.x, horizon);
    g.scale(size, size);
    const width = variant === 'shutter-bay' ? 55 : 38;
    polygon(g, [[-width, 0], [-width + 10, -high], [width - 6, -high * 1.13], [width, 0]], hit);
    polygon(g, [[-width + 12, -12], [-width + 18, -high + 8], [width - 15, -high + 5], [width - 9, -13]], base);
    for (let y = -high + 11; y < -12; y += 7) polygon(g, [[-width + 15, y], [width - 11, y - 6],
      [width - 12, y - 2], [-width + 15, y + 5]], '#ffefc77f', null);
    g.restore();
  }
}
function drive({ ctx: g }, { at, size, widthScale, variant, left, latches, state, sign, content }) {
  const [base, light] = scenes[variant];
  const hot = state === 'warning' || state === 'locked', hit = state === 'impact', clear = state === 'cleared';
  g.translate(at.x, at.y);
  g.scale(size * widthScale, size);
  g.lineWidth = 3;
  polygon(g, [[-53, 5], [-47, -12], [40, -15], [56, 1], [40, 13], [-46, 13]], '#241d35a0', null);
  polygon(g, [[-44, 1], [-46, -41], [-29, -56], [33, -57], [48, -37], [44, 4]], light);
  polygon(g, [[-30, -10], [-36, -39], [-21, -46], [26, -49], [34, -16]], base);
  if (hot) {
    polygon(g, [[-47, -18], [-40, -65], [-11, -54], [0, -39], [11, -54], [42, -65], [46, -18]], '#e67053');
    polygon(g, [[-28, -34], [-12, -49], [16, -35], [24, -25]], '#fbd285', null);
  } else if (clear) {
    polygon(g, [[-24,-30],[-9,-42],[18,-41],[25,-26],[8,-21],[-18,-23]], ink);
    polygon(g, [[-15,-31],[-5,-24],[13,-37],[16,-32],[-3,-20],[-9,-22]], '#b3e0a1', null);
  } else {
    const r = hit ? 23 : 14;
    polygon(g, [[-r, -32], [-7, -39], [0, -32 - r], [8, -38], [r, -30], [7, -25], [0, -29 + r], [-8, -26]],
      clear ? '#b3e0a1' : '#fff0a3');
    if (content?.visual.symbol === 'triangle') polygon(g, [[-8,-25],[0,-43],[9,-25]], '#d8efe4');
    if (sign < 0) polygon(g, [[-33, -32], [-23, -38], [-22, -33], [-22, -26]], '#d3d9fa', null);
  }
  for (let i = 0; i < latches; i++) {
    const x = (i - (latches - 1) / 2) * (latches > 6 ? 9 : 11);
    polygon(g, [[x - 3, -9], [x + 4, -9], [x + 2, -3], [x - 5, -3]], i < left ? '#fff0ba' : '#687c73');
  }
}
function lane({ ctx: g }, { box: b, polygon: points, state }) {
  if (state === 'blocked') {
    g.lineWidth = 2;
    polygon(g, points, '#392840ad', '#512f47');
    g.clip();
    for (let x = b.x - b.height; x < b.x + b.width; x += 19) {
      polygon(g, [[x, b.y + b.height], [x + 7, b.y + b.height], [x + 7 + b.height, b.y], [x + b.height, b.y]], '#f2916662', null);
    }
  } else {
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    g.lineWidth = 2;
    polygon(g, [[x - 13, y], [x, y - 8], [x + 13, y], [x, y + 8]], '#fce8a6');
  }
}
const interiors = {
  workshop: ['#2d213e', '#785068', '#f09b74', '#ffe9a3'],
  works: ['#172b44', '#315579', '#72aad3', '#ffcc84'],
  vault: ['#241b42', '#6c3e79', '#c378bc', '#ffdc88'],
};

function dressing({ ctx: g }, { polygon: points, act, variant }) {
  const [ink, wall, edge, gold] = interiors[act];
  g.lineWidth = 2;
  polygon(g, points, { wall, shoulder: wall, grate: ink, runner: edge + '70', channel: '#141e3d' }[variant], ink);
  g.clip();
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  for (let x = l - 160; x < r; x += variant === 'grate' ? 12 : 32) {
    const h = b - t;
    polygon(g, [[x,b],[x+7,b],[x+h*.66+5,t],[x+h*.66,t]], variant === 'wall' ? ink + '68' : edge + '89', null);
  }
  if (variant === 'wall') polygon(g, [[l,t],[r,t],[r,t+6],[l,t+15]], gold + 'b1', null);
}

function fixture({ ctx: g }, { at, size, act, variant }) {
  const [ink, wall, edge, gold] = interiors[act];
  g.translate(at.x, at.y); g.scale(size, size);
  g.lineWidth = 4;
  const grand = variant === 'vault-gate', open = grand || variant === 'arch' || variant === 'iris';
  const w = grand ? 78 : variant === 'shutter' ? 61 : open ? 50 : 29;
  const h = grand ? 108 : open ? 72 : 62;
  polygon(g, [[-w-9,3],[-w-3,-h*.56],[-w*.7,-h],[w*.66,-h*1.09],[w+3,-h*.7],[w+8,3]], edge, ink);
  polygon(g, [[-w+7,0],[-w+10,-h*.48],[-w*.56,-h*.83],[w*.45,-h*.91],[w-10,-h*.54],[w-5,0]], wall, ink);
  if (open) {
    polygon(g, [[-w*.60,0],[-w*.55,-h*.44],[-w*.29,-h*.68],[w*.34,-h*.76],[w*.56,-h*.47],[w*.54,0]], ink, null);
    if (grand || variant === 'iris') polygon(g, [[-22,-h*.44],[0,-h*.70],[22,-h*.51],[0,-h*.30]], gold, ink);
  } else for (let y = -h * .63; y < -6; y += 9) polygon(g, [[-w+12,y],[w-9,y-5],[w-11,y-2],[-w+10,y+4]], gold, null);
  for (const s of [-1, 1]) polygon(g, [[s*(w-4),-16],[s*(w-12),-14],[s*(w-10),-31]], gold, null);
}

function edge({ ctx: g }, { points, act, variant, state }) {
  const [ink, , edge, gold] = interiors[act];
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.lineJoin = 'bevel';
  g.strokeStyle = ink; g.lineWidth = variant === 'rim' ? 7 : 5; g.stroke();
  g.strokeStyle = state === 'warning' ? '#ff744e' : state === 'active' ? gold : edge;
  g.lineWidth = variant === 'rim' ? 3 : 1.8; g.stroke();
}

function light({ ctx: g }, { polygon: bounds, beams, act }) {
  polygon(g, bounds, '#0000', null); g.clip();
  for (const beam of beams) polygon(g, beam, { workshop: '#ffd9914e', works: '#8ed5fa4b', vault: '#efb2fe51' }[act], null);
}

function bank({ ctx: g }, { at, size, state, left, variant }) {
  const color = state === 'warning' || state === 'locked' ? '#fb7753'
    : state === 'active' ? '#ffed9b' : state === 'spent' ? '#aad9a1' : '#a09fc8';
  g.translate(at.x, at.y); g.scale(size, size);
  g.lineWidth = 2.5;
  polygon(g, [[-28,1],[-22,-22],[-13,-31],[18,-31],[29,-13],[25,2]], '#443755');
  if (variant === 'shutter') {
    for (let x = -22; x < 21; x += 9) polygon(g, [[x,-1],[x+2,-18],[x+8,-26],[x+5,-5]], color, null);
  } else {
    polygon(g, [[-14,-19],[-3,-28],[13,-24],[18,-16],[5,-12]], color);
    for (let n = 0; n < left; n++) {
      const x = n * 9 - (left - 1) * 4.5;
      polygon(g, [[x-4,-9],[x+4,-9],[x+3,-3],[x-5,-3]], color, null);
    }
  }
}

function routeMap({ ctx: g }, { at, width, value, range, current, cuts, state }) {
  const step = width / (range[1] - 1);
  g.lineWidth = 1.8;
  for (let i = 0; i < range[1]; i++) {
    const x = at.x - width / 2 + i * step, y = at.y;
    if (i && !cuts.includes(i)) polygon(g, [[x-step,y-1],[x,y-1],[x,y+1],[x-step,y+1]], '#d1a099', null);
    const active = i === current && state === 'playing';
    polygon(g, [[x - 6,y],[x,y-(active ? 8 : 5)],[x+6,y],[x,y+5]],
      i < value ? '#b4e0a2' : active ? '#ffda83' : '#796782');
  }
}

function kit({ ctx: g }, { at, size, act, facing, state }) {
  g.translate(at.x, at.y); g.scale(size * facing, size);
  g.lineWidth = 2;
  polygon(g, [[-17,9],[-20,-8],[-9,-13],[6,-9],[4,8]], act === 'vault' ? '#bb82c6' : '#c68467');
  polygon(g, [[-16,-7],[-7,-5],[1,-8],[-6,-2]], '#ffda8d', null);
  if (state === 'long') polygon(g, [[-21,10],[-24,-15],[-19,-17],[-17,8]], '#98d0da');
}

function encounter({ ctx: g }, { state, at, from, polygon: points, phase, strength, particleCount = 0 }) {
  g.globalAlpha = strength; g.lineWidth = 2;
  const color = state === 'rejected' ? '#f38370' : '#fff1a4';
  if (points) {
    polygon(g, points, '#fa704b9c');
    polygon(g, [[at.x-23,at.y+4],[at.x-4,at.y-7],[at.x-2,at.y],[at.x+23,at.y-6],[at.x+4,at.y+8]], color, null);
    return;
  }
  polygon(g, [[from.x,from.y-18],[at.x-5,at.y-5],[at.x+7,at.y],[from.x+13,from.y-9]], color);
  const r = 13 + phase * 34;
  polygon(g, Array.from({ length: particleCount || 8 }, (_, i) => {
    const a = i * Math.PI * 2 / (particleCount || 8), s = i % 2 ? r * .25 : r * (i % 3 ? 1 : 1.37);
    return [at.x + Math.cos(a) * s, at.y + Math.sin(a) * s];
  }), color);
}

function payoff({ ctx: g }, { at, state, width, height, phase }) {
  if (state === 'exit') {
    const lift = height * (.27 + .70 * phase), w = width * .43;
    const { x, y } = at;
    polygon(g, [[x-w,y],[x-w*.93,y-lift*.65],[x-w*.39,y-lift],[x+w*.48,y-lift*1.06],
      [x+w*.93,y-lift*.62],[x+w,y]], '#ffefa2');
    polygon(g, [[x-w*.38,y],[x,y-lift*.95],[x+w*.66,y]], '#fff7cf', null);
    return;
  }
  const color = state === 'won' ? '#ffeccc' : state === 'lost' ? '#f2686b' : '#9ee7ee';
  g.globalAlpha = state === 'entry' ? .72 * (1 - phase) : .20 + .14 * (1 - phase);
  const count = state === 'entry' ? 3 : 10;
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI * 2 / count, r = i % 2 ? .48 : .39;
    polygon(g, [[at.x,at.y],[at.x+Math.cos(a)*width*r,at.y+Math.sin(a)*height*r],
      [at.x+Math.cos(a+.17)*width*r,at.y+Math.sin(a+.17)*height*r]], color, null);
  }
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
    default: { treatment: 'particles', particleCount: 12 },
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
