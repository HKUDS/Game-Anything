import { look, presentation } from './art-look.js';

const wires = 'ABC';

export function geometry(w, h, n, count) {
  const phone = w < 680;
  const short = phone && h < 690;
  const x = phone ? 12 : Math.max(42, Math.min(108, w * .077));
  const y = phone ? (short ? Math.max(166, h * .315) : Math.max(230, h * .307)) : Math.max(225, h * .374);
  const bh = phone ? (short ? 174 : 226) : Math.min(259, h * .34);
  const bw = w - 2 * x;
  const left = x + (phone ? 42 : 83);
  const right = w - x - (phone ? 30 : 66);
  const span = (right - left) / n;
  const rowGap = phone ? (short ? 31 : 43) : 52;
  const rows = [0, 1, 2].map((row) => y + (phone ? (short ? 63 : 77) : 78) + row * rowGap);
  const currentX = left + (Math.min(count, n - 1) + .5) * span;
  const trayMargin = phone ? w / 2 : 260;
  const controlX = Math.min(w - trayMargin, Math.max(trayMargin, currentX));
  const view = short ? [w * .53, 65, w * .42, 59] :
    phone ? [x + 3, y - 94, bw - 6, 75] : [w * .515, 75, w * .406, y - 113];
  return { w, h, phone, short, x, y, bw, bh, left, right, span, rows, currentX, controlX,
    view: rect(...view), controlsY: y + bh + (short ? 13 : phone ? 27 : 33),
    buttonWidth: phone ? Math.min(110, (w - 44) / 3) : 152, gap: phone ? 10 : 12 };
}

const rect = (x, y, width, height) => ({ x, y, width, height });
const at = (x, y) => ({ x, y });
const label = (text, x, y, size, variant = 'board') =>
  look.hint({ role: 'wire-label', label: text, at: at(x, y), size, variant });
const cord = (points, width, signal, variant = 'line') =>
  look.link({ role: 'wire-route', points, width, signal, variant });
const pin = (signal, x, y, radius, state, variant) => {
  look.entity({ role: 'wire-probe', size: radius, at: at(x, y), signal, state, variant });
  label(wires[signal], x, y, radius + 2);
};

function bench(g, { status, board, orders, probes, hint, state, labels, receipts, variant }) {
  const { x, y, bw, bh, left, span, rows, phone } = g;
  const bounds = rect(0, 0, g.w, g.h);
  look.background({ role: 'wire-room', bounds, horizon: y, variant });
  look.background({ role: 'wire-window', bounds: g.view, state: status, variant });
  look.tile({ role: 'wire-board', footprint: rect(x, y, bw, bh) });
  label(labels.bays, x + 25, y + 18, 15, 'header');
  look.meter({ role: 'wire-receipts', at: at(x + bw - (phone ? 138 : 155), y + 17), samples: receipts });
  label(labels.source, left - (phone ? 16 : 32), rows[0] - 32, 12);
  const current = state.pieces.length;
  for (const [index, mask] of board.slots.entries()) {
    const cx = left + (index + .5) * span;
    look.tile({ role: 'wire-bay', footprint: rect(left + index * span + 1, rows[0] - 24, span - 2, rows[2] - rows[0] + 47),
      at: at(cx, rows[0]), rows, state: index < current ? 'installed' : index === current && status === 'playing' ? 'active' : 'open' });
    label(String(index + 1).padStart(2, '0'), cx, rows[0] - 32, phone ? 12 : 14);
    const options = [0, 1, 2].filter((piece) => mask & (1 << piece));
    const across = Math.min(phone ? 17 : 26, (span - 6) / options.length - 3);
    const stack = across < 11;
    const chipW = stack ? Math.min(20, span - 10) : across;
    const chipH = stack ? (g.short ? 7 : 10) : chipW * .72;
    for (const [i, piece] of options.entries()) {
      const px = stack ? cx : cx + (i - (options.length - 1) / 2) * (chipW + 3);
      const py = rows[2] + (stack ? (g.short ? 14 : 16) + i * (chipH + 2) + chipH / 2 : phone ? 21 : 26);
      look.surface({ role: 'wire-connector', box: rect(px - chipW / 2, py - chipH / 2, chipW, chipH), piece,
        state: state.pieces[index] === piece ? 'installed' : 'open' });
    }
  }
  const from = left - (phone ? 16 : 32);
  const width = phone ? 4.5 : 7;
  for (const [lane, signal] of board.source.entries()) {
    cord([[from, rows[lane]], [left, rows[lane]]], width, signal);
    pin(signal, from, rows[lane], 10, 'pending', 'source');
  }
  for (let i = 0; i < current; i++) {
    for (const [lane, signal] of orders[i].entries()) {
      const exit = orders[i + 1].indexOf(signal);
      cord([[left + i * span, rows[lane]], [left + (i + 1) * span, rows[exit]]], width, signal);
    }
  }
  for (const [socket, lane, want] of board.checks) {
    const px = left + socket * span;
    const py = rows[lane];
    const probe = probes.find((row) => row.socket === socket && row.lane === lane);
    if (hint?.socket === socket && hint.lane === lane) {
      look.hint({ role: 'wire-focus', at: at(px, py), size: 18 });
    }
    pin(want, px, py, phone ? 9.5 : 12, probe ? probe.ok ? 'pass' : 'fail' : 'pending', 'probe');
  }
  if (status === 'playing') {
    const px = current === board.slots.length ? g.right : g.currentX;
    cord([[px, y+bh-12], [px, y+bh+10], [g.controlX, y+bh+10], [g.controlX, g.controlsY+3]], 3, null, 'guide');
  }
}

function actor(g, frame, effect, age, status) {
  const size = g.short ? 34 : g.phone ? 46 : 72;
  const x = g.view.x + g.view.width - size * .77;
  const feet = g.view.y + g.view.height - 2;
  const acting = !!effect && age < 1020;
  const pose = status === 'lost' || acting && !effect.ok ? 'fail' :
    status === 'won' || acting && effect.id === 'test' ? 'celebrate' : acting ? 'work' : 'idle';
  const swing = frame.reducedMotion ? 0 : Math.sin(Math.min(1, age / 360) * Math.PI);
  const root = at(x, feet - (acting ? swing * size * .13 : 0));
  look.entity({ role: 'wire-tester', at: root, size, pose, swing });
  return { id: 'tester', kind: 'actor', height: size,
    face: rect(x - size * .24, root.y - size * .82, size * .48, size * .36),
    bounds: rect(x - size * .66, root.y - size, size * 1.32, size + 3),
    root, contact: { point: at(x, feet), surface: at(x, feet + 2) }, pose };
}

export function paintScene(ctx, g, board, frame, key, effect, age) {
  let tester;
  look.frame(ctx, frame, key, () => bench(g, board), () => {
    if (!frame.reducedMotion) {
      look.effect({ role: 'wire-ambient', bounds: g.view, at: at(g.left, g.rows[0]), rows: g.rows });
    }
    if (effect) {
      const hit = at(g.left + effect.fraction * (g.right - g.left), g.rows[effect.lane]);
      const event = presentation.event({ id: effect.occurrence, kind: effect.kind, at: hit, state: effect.state,
        objectRole: 'wire-probe', sourceRole: 'wire-connector', cueId: effect.cue,
        anchors: { from: at(g.controlX, g.controlsY) } });
      const cue = presentation.sample(event, age, frame.reducedMotion);
      if (cue) look.effect({ ...cue, piece: effect.piece });
    }
    tester = actor(g, frame, effect, age, board.status);
  });
  return tester;
}
