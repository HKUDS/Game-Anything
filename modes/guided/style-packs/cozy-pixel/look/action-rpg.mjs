import { role } from '../../_shared/look/index.mjs';

const recipes = {
  'test-bay':       ['#302d4a', '#a69770', 3, 38, 24],
  'line-bay':       ['#2c3748', '#81b5b3', 2, 21, 54],
  'mirror-bay':     ['#473248', '#d39198', 2, 34, 38],
  'load-bay':       ['#473440', '#d29967', 4, 48, 28],
  'shutter-bay':    ['#29394b', '#e7a56d', 5, 63, 56],
  'fit-bay':        ['#364133', '#c5bd7e', 3, 72, 22],
  'span-bay':       ['#2e364c', '#92a795', 3, 72, 32],
  'rotation-bay':   ['#443856', '#bbafd0', 7, 32, 46],
  'reversal-bay':   ['#443647', '#df9c83', 4, 50, 50],
  'relay-bay':      ['#30263f', '#e9be74', 3, 48, 59],
};

const dark = '#282538';
function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drive({ ctx: g, time }, { at, size, widthScale, state, left, latches, variant, content }) {
  const [, metal] = recipes[variant];
  g.translate(at.x, at.y);
  g.scale(size * widthScale, size);
  const shut = state === 'warning' || state === 'locked';
  const settled = state === 'cleared';
  const hit = state === 'impact';
  const bright = shut ? '#ff9e56' : hit ? '#fff2a8' : settled ? '#9fdb98' : '#9fe0cd';
  rect(g, -47, -4, 94, 16, '#271e38aa');
  rect(g, -44, -47, 88, 52, dark);
  rect(g, -38, -44, 76, 41, metal);
  rect(g, -32, -43, 64, 31, '#49384d');
  for (const side of [-1, 1]) {
    const arm = side < 0 ? -46 : 28;
    rect(g, arm, shut ? -65 : -40, 18, shut ? 55 : 29, dark);
    rect(g, arm + 3, shut ? -61 : -36, 12, shut ? 24 : 15, shut ? '#b64d50' : metal);
  }
  if (shut) {
    for (let y = -39; y < -16; y += 7) rect(g, -23, y, 46, 4, '#bf5f55');
  } else if (settled) {
    rect(g, -21, -40, 42, 28, dark);
    rect(g, -15, -23, 30, 8, '#728c83');
    rect(g, -7, -21, 14, 3, bright);
  } else {
    rect(g, -15, -38, 30, 25, bright);
    rect(g, -9, -33, 18, 14, dark);
    if (content?.visual.symbol === 'triangle') {
      for (let i = 0; i < 4; i++) rect(g, -i - 1, -32 + i * 2, 2 * i + 2, 2, bright);
    } else rect(g, -4, -29, 8, 6, bright);
  }
  for (let i = 0; i < latches; i++) {
    const x = (i - (latches - 1) / 2) * (latches > 6 ? 9 : 11);
    rect(g, x - 4, -10, 8, 8, dark);
    rect(g, x - 2, -8, 4, i < left ? 4 : 2, i < left ? '#ffe0a1' : '#69907d');
  }
  rect(g, -5, -56, 10, 7, dark);
  if (!shut || Math.floor(time * 5) % 2 === 0) rect(g, -2, -54, 4, 3, bright);
}

function lane({ ctx: g }, { box: b, polygon, state }) {
  const [x, y] = [b.x, b.y];
  if (state === 'blocked') {
    g.beginPath();
    polygon.forEach(([u, v], i) => i ? g.lineTo(u, v) : g.moveTo(u, v));
    g.closePath();
    g.clip();
    rect(g, x, y, b.width, b.height, '#342639b8');
    for (let i = -b.height; i < b.width; i += 18) {
      for (let j = 1; j < b.height; j += 5) rect(g, x + i + j, y + j, 5, 4, '#a867694f');
    }
  } else {
    const cx = x + b.width / 2, cy = y + b.height / 2;
    rect(g, cx - 10, cy - 7, 20, 14, '#342a40');
    rect(g, cx - 7, cy - 4, 14, 8, '#d4e4b2');
    rect(g, cx - 3, cy - 2, 6, 4, '#526359');
  }
}

const stone = {
  workshop: ['#322b43', '#725067', '#bd836c', '#f1b778'],
  works: ['#1b2f40', '#33536a', '#709293', '#fed587'],
  vault: ['#282039', '#624374', '#ab789a', '#f9d28e'],
};

function polygon(g, points, fill) {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
}

function dressing({ ctx: g }, { polygon: points, act, variant }) {
  const [base, wall, edge, lamp] = stone[act];
  polygon(g, points, { wall, shoulder: base, grate: base, runner: edge + '66', channel: '#182e48' }[variant]);
  g.clip();
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const l = Math.min(...xs), r = Math.max(...xs), y = Math.min(...ys), b = Math.max(...ys);
  for (let v = y; v < b; v += variant === 'wall' ? 16 : 10) {
    if (variant === 'wall') {
      rect(g, l, v, r - l, 2, base);
      for (let x = l + (v % 32); x < r; x += 46) rect(g, x, v, 2, 16, base);
    } else if (variant === 'grate') rect(g, l, v, r - l, 2, edge);
    else if (variant === 'runner') rect(g, l, v, r - l, 1, lamp + '4d');
    else for (let x = l + v % 34; x < r; x += 35) rect(g, x, v, 10, 2, edge + '51');
  }
}

function fixture({ ctx: g }, { at, size, act, variant }) {
  const [base, wall, edge, lamp] = stone[act];
  g.translate(at.x, at.y);
  g.scale(size, size);
  const grand = variant === 'vault-gate';
  const wide = grand ? 78 : variant === 'shutter' ? 74 : variant === 'arch' ? 55 : 30;
  const tall = grand ? 110 : variant === 'arch' ? 69 : 60;
  rect(g, -wide - 6, -15, wide * 2 + 12, 18, base);
  rect(g, -wide, -tall + 16, wide * 2, tall - 16, base);
  rect(g, -wide + 7, -tall + 7, (wide - 7) * 2, 15, edge);
  rect(g, -wide + 20, -tall, (wide - 20) * 2, 9, edge);
  for (const s of [-1, 1]) {
    rect(g, s * (wide - 8) - 6, -tall + 18, 12, tall - 21, edge);
    rect(g, s * (wide - 8) - 3, -tall + 23, 5, 11, lamp);
  }
  if (variant === 'arch' || grand) {
    rect(g, -wide * .63, -tall * .63, wide * 1.26, tall * .63, wall);
    rect(g, -wide * .42, -tall * .48, wide * .84, tall * .48, base);
    rect(g, -10, -tall + 4, 20, 5, lamp);
  } else for (let y = -tall + 25; y < -7; y += 8) rect(g, -wide + 16, y, (wide - 16) * 2, 3, wall);
}

function edge({ ctx: g }, { points, act, variant, state }) {
  const [base, , metal, lamp] = stone[act];
  const paint = (color, width) => {
    g.beginPath();
    points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  };
  paint(base, variant === 'rim' ? 6 : 4);
  paint(state === 'warning' ? '#ff8b55' : state === 'active' ? lamp : metal, variant === 'rim' ? 2 : 1);
}

function light({ ctx: g }, { polygon: points, beams, act }) {
  polygon(g, points); g.clip();
  for (const beam of beams) polygon(g, beam, { workshop: '#ffd89836', works: '#7acbd037', vault: '#ecd9fa33' }[act]);
}

function bank({ ctx: g }, { at, size, state, left, variant }) {
  const hot = state === 'warning' || state === 'locked';
  const color = hot ? '#ff925f' : state === 'active' ? '#fff1a3' : state === 'spent' ? '#9bdbad' : '#86aab2';
  g.translate(at.x, at.y); g.scale(size, size);
  const width = variant === 'shutter' ? 30 : 24;
  rect(g, -width - 4, -5, width * 2 + 8, 10, '#231b33b3');
  rect(g, -width, -26, width * 2, 27, '#252139');
  rect(g, -width + 4, -22, (width - 4) * 2, 17, '#5d5976');
  if (variant === 'shutter') for (let x = -20; x <= 20; x += 8) rect(g, x, -20, 4, 17, color);
  else {
    rect(g, -9, -29, 18, 6, '#252139');
    rect(g, -6, -28, 12, 3, color);
    for (let n = 0; n < left; n++) rect(g, n * 9 - (left - 1) * 4.5 - 2, -16, 5, 7, color);
  }
}

function routeMap({ ctx: g }, { at, width, value, range, current, cuts, state }) {
  const step = width / (range[1] - 1);
  for (let i = 0; i < range[1]; i++) {
    const x = at.x - width / 2 + i * step;
    if (i && !cuts.includes(i)) rect(g, x - step + 3, at.y - 1, step - 5, 2, '#bfada0');
    const active = i === current && state === 'playing';
    rect(g, x - 5, at.y - 5, 10, 10, '#251e34');
    rect(g, x - 3, at.y - 3, 6, 6, i < value ? '#a5d4a1' : active ? '#ffe39b' : '#726479');
  }
}

function kit({ ctx: g }, { at, size, act, facing, state }) {
  g.translate(at.x, at.y); g.scale(size * facing, size);
  rect(g, -14, -11, 20, 25, '#292639');
  rect(g, -11, -8, 14, 17, act === 'vault' ? '#b18bc1' : '#ae764d');
  rect(g, -11, -1, 14, 3, '#f6ce87');
  if (state === 'long') rect(g, -17, -16, 5, 28, '#9bdacf');
}

function encounter({ ctx: g }, { state, at, from, polygon: points, phase, strength, particleCount = 0 }) {
  g.globalAlpha = strength;
  const color = state === 'rejected' ? '#f08164' : '#fff3bd';
  if (points) {
    polygon(g, points, '#fb7755b3');
    rect(g, at.x - 15, at.y - 3, 30, 6, color);
    return;
  }
  g.strokeStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(from.x, from.y - 14); g.lineTo(at.x, at.y); g.stroke();
  for (let i = 0; i < particleCount; i++) {
    const r = 10 + phase * (18 + (i % 3) * 12);
    const a = i * Math.PI * 2 / particleCount;
    rect(g, at.x + Math.cos(a) * r - 3, at.y + Math.sin(a) * r - 3, 7 - phase * 4, 7 - phase * 4, color);
  }
}

function payoff({ ctx: g }, { at, state, width, height, phase }) {
  if (state === 'exit') {
    const lift = height * (.32 + .64 * phase);
    rect(g, at.x - width * .42, at.y - lift, width * .84, lift, '#d2bd7d');
    rect(g, at.x - width * .31, at.y - lift + 7, width * .62, lift - 7, '#fff0ad');
    return;
  }
  const color = state === 'won' ? '#ffe7a2' : state === 'lost' ? '#e77963' : '#bceada';
  if (state === 'won') g.globalAlpha = .18 + (1 - phase) * .08;
  else if (state === 'lost') g.globalAlpha = .34 - phase * .10;
  else g.globalAlpha = (1 - phase) * .72;
  const h = state === 'entry' ? height : height * .2;
  rect(g, at.x - width / 2, at.y - h / 2, width, h, color);
  if (state !== 'entry') for (const s of [-1, 1]) rect(g, at.x + s * width * .36 - 5, at.y - height / 2, 10, height, color);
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
  const back = pack.background.roles.room.paint;
  const room = (host, d) => {
    back(host, { ...d, landmarks: [] });
    const { ctx: g } = host;
    const [plaster, trim, count, wide, high] = recipes[d.variant];
    const { width } = d.bounds;
    rect(g, 0, 0, width, d.horizon, plaster);
    rect(g, 0, d.horizon - 8, width, 8, dark);
    for (const { at, size } of d.landmarks) {
      const w = wide * size, h = high * size, x = at.x - w / 2, y = d.horizon - h - 15;
      rect(g, x - 5, y - 5, w + 10, h + 14, dark);
      rect(g, x, y, w, h, trim);
      for (let n = 0; n < count; n++) {
        const strip = h / count;
        rect(g, x + 4, y + n * strip + 4, w - 8, Math.max(3, strip - 7), plaster);
        rect(g, x + w - 12, y + n * strip + 4, 5, Math.max(2, strip - 9), '#f7cf94');
      }
      rect(g, x - w * .18, d.horizon - 12, w * 1.36, 4, trim);
    }
  };
  return { ...pack, presentation: {
    default: { treatment: 'particles', particleCount: 8 },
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
