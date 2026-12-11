import art from './art-settings.js';
import { look, receiptLook, presentation } from './art-look.js';
import { workerLift } from './floor.js';

export const clock = false;
export const roundKey = 'shift', quotaKey = 'quota', winKey = 'winReason', lossKey = 'lossReason';
export const opening = () => '';

function board({ w, h, phone }) {
  const xy = (x, y) => ({ x: w * x, y: h * y });
  const compact = phone && h < 700;
  // A short landscape screen keeps the header in a left column and the line on the right.
  if (!phone && h < 560) {
    return { short: true, source: xy(.36,.53), raw: xy(.452,.53), press: [xy(.57,.33), xy(.57,.74)],
      rack: xy(.715,.535), dock: [xy(.88,.33), xy(.88,.74)], clock: xy(.135,.79),
      apron: { left: w * .285, top: h * .17 }, size: Math.min(1.55, w / 850, h / 548) };
  }
  const source = phone ? xy(.49, compact ? .34 : .294) : xy(.166, .535);
  const raw = phone ? xy(.49, compact ? .435 : .392) : xy(.292, .535);
  const press = phone ? [xy(.25,compact ? .518 : .482), xy(.75,compact ? .518 : .482)] : [xy(.443,.398), xy(.443,.69)];
  const rack = phone ? xy(.50,compact ? .666 : .612) : xy(.636,.544);
  const dock = phone ? [xy(.25,compact ? .775 : .743), xy(.75,compact ? .775 : .743)] : [xy(.828,.398), xy(.828,.69)];
  return { source, raw, press, rack, dock,
    clock: phone ? xy(.50,compact ? .915 : .866) : xy(.56,.897),
    size: phone ? Math.min(.93, w / 410, h / 870) : Math.min(1.55,w / 850,h / 548) };
}

// Words stay on the controls, the open orders and the pickup clock. Queue fill, stock,
// screen speed and truck size are drawn on the machines themselves.
export function view({ S, config, layout, status, t, tutorial, button, label, legal }) {
  document.body.classList.toggle('line-started', S.turn > 0);
  if (status !== 'playing') return;
  const b = board(layout);
  const { round, pressure } = S;
  const { phone } = layout;
  const short = Boolean(b.short);
  const firstWave = round < config.shifts[0];
  const portW = phone ? Math.min(137, layout.w / 2 - 16) : short ? 164 : 185;
  const at = (origin, dy = 0, dx = 0, w) => ({ x: origin.x + dx, y: origin.y + dy, w });
  const next = !S.primed ? 'feed' : S.press < 0 ? 'process-0' : S.dock < 0 ? 'ship-0' : '';
  // Each order carries the profit change of the tick it runs, costs and fees included.
  const plate = (element, variant, state = '', label = false) =>
    look[label ? 'hint' : 'surface']({ role: label ? 'label' : 'control', element, variant, state });
  const control = (id, caption, where, style = '') => {
    if (!legal.has(id)) return null;
    const el = button(id, caption, where, { hot: id === next && tutorial, style: 'port ' + style });
    const delta = window.GAME_RULES.forecast(S, id);
    const preview = document.createElement('span');
    preview.className = 'action-sub net';
    preview.dataset.gaPreview = '';
    const value = document.createElement('span');
    value.dataset.gaDelta = 'good';
    value.dataset.gaValue = String(delta);
    value.textContent = delta > 0 ? '+' + delta : delta < 0 ? '−' + -delta : '±0';
    preview.dataset.sign = Math.sign(delta);
    preview.append(value);
    el.append(preview);
    look.meter({ role: 'tick-net', element: preview, state: delta < 0 ? 'cost' : 'gain' });
    return plate(el, style, id === next && tutorial ? 'focus' : 'ready');
  };
  // On a phone the loader's order is a one-row strip under the hopper, as wide as its words.
  control('feed', t(S.feedOn ? 'feedStop' : 'feedStart'), at(b.source, phone ? 42 : short ? 50 : 61, 0, phone ? undefined : portW));

  for (const [i, p] of b.press.entries()) {
    if (firstWave && i === 1) continue;
    const where = at(p, phone ? 49 : short ? 36 : 56, 0, portW);
    if (S.press === i && legal.has('press-boost')) {
      control('press-boost', t('pressBoost'), where, 'overtime');
    } else if (!control('process-' + i, t('process' + i), where, 'grade-' + i)) {
      plate(label(t('machine' + i), where, { style: 'machine-label' }), 'station', 'off', true);
    }
  }

  for (const [i, d] of b.dock.entries()) {
    if (firstWave && i === 1) continue;
    const where = at(d, phone ? 50 : short ? 36 : 56, 0, portW);
    if (S.dock === i && legal.has('dock-boost')) {
      control('dock-boost', t('dockBoost'), where, 'overtime');
    } else if (!control('ship-' + i, t('ship' + i), where, 'grade-' + i)) {
      plate(label(t('dock' + i), where, { style: 'machine-label' }), 'station', 'off', true);
    }
    plate(label(t('orderSummary', { n: S.remaining[i], price: S.prices[i] }), at(d, phone ? -44 : short ? -38 : -61),
      { style: 'order-label', attrs: { 'data-order-grade': i } }), 'order', S.remaining[i] ? 'open' : 'filled', true);
  }
  plate(button('wait', t('wait'), at(b.clock, 0, 0, phone ? 130 : short ? 120 : 153), { style: 'clock-button' }), 'clock', 'ready');
  plate(label(t('pickup', { time: S.deadline - round, fee: S.missFee }),
    phone ? at(b.clock, 35) : short ? at(b.clock, -52) : at(b.clock, 1, 245), {
      style: 'pickup ' + (pressure > .8 ? 'last-pickup' : ''),
    }), 'pickup', pressure > .8 ? 'warning' : 'open', true);
}

function points(...vertices) { return vertices.map(({ x, y }) => [x, y]); }

function track(points, palette, active, size, color, phase) {
  look.link({ role: 'belt', points, palette, state: active ? 'run' : 'off', size, color, phase });
}

function piece(role, at, size, palette, extra = {}) {
  look.entity({ role, at, size, palette, ...extra });
}

function atPath(path, u) {
  const lengths = path.slice(1).map(([x,y], i) => Math.hypot(x-path[i][0], y-path[i][1]));
  let distance = u * lengths.reduce((a,b) => a + b, 0);
  for (const [i, len] of lengths.entries()) {
    if (distance <= len || i === lengths.length - 1) {
      const [x,y] = path[i], [nx,ny] = path[i+1];
      return [x + (nx-x)*distance/len, y + (ny-y)*distance/len];
    }
    distance -= len;
  }
  return path.at(-1);
}

function stream(path,count,grade,p,s,time,site) {
  if (time < 0 || time > 670) return;
  for (let i=0;i<Math.min(count,5);i++) {
    const u = (time - i*72) / 420;
    if (u < 0 || u > 1) continue;
    const [x,y] = atPath(path,u);
    piece('lot', { x, y }, 17*s, p, { grade, variant: site });
  }
}

function platform(at, contents, capacity, palette, site, size, raw) {
  const deck = raw ? 59 : 77;
  const h = raw ? 15 : 29;
  const columns = raw ? capacity : Math.ceil(capacity / 2);
  const slotWidth = (deck - (raw ? 10 : 12)) / columns;
  const slots = Array.from({ length: capacity }, (_, i) => ({
    x: at.x + ((i % columns + .5 - columns / 2) * slotWidth) * size,
    y: at.y + (raw ? 0 : i < columns ? -7 : 7) * size,
  }));
  look.tile({ role: 'buffer', at, size, palette, slots, slotWidth, deck, h,
    state: contents.length === capacity ? 'full' : contents.length ? 'stocked' : 'empty',
    variant: raw ? 'raw' : 'finished' });
  contents.forEach((grade, i) => piece('lot', slots[i], Math.min(11, slotWidth * .7) * size, palette, { grade, variant: site }));
}

function leadAt(b, { phone, h }) {
  // On a short screen the lead stands on the loader's far side, inside the yard.
  if (b.short) return { x: b.source.x - 22*b.size, y: b.source.y - 62*b.size, size: b.size*.93 };
  return { x: b.source.x - (phone ? 88 : 87*b.size), y: b.source.y + (phone ? (h < 700 ? 26 : -3) : 48*b.size),
    size: b.size*.93 };
}

let visibleLead;
window.__GA_LIFE__ = () => ({
  actors: visibleLead ? [visibleLead.life] : [],
  projection: 'yard-floor',
});
window.__GA_ART_STAGE__ = () => ({
  scene: 'production-floor',
  subjects: visibleLead ? [visibleLead.body, ...visibleLead.machines] : [],
});

// The lead cheers a load away, clutches the helmet at a jam or a missed pickup, and works the
// controls after any other order.
function leadPose(S, reacting) {
  if (!reacting) return 'idle';
  if (['firstDelivery', 'shipped', 'nextClean'].includes(S.notice)) return 'celebrate';
  return ['stockFull', 'pressEmpty', 'nextMissed'].includes(S.notice) ? 'fail' : 'work';
}

function paintLead(canvas, layout, b, S, p, t, reacting) {
  const { x,y,size } = leadAt(b,layout);
  const pose = leadPose(S, reacting);
  piece('worker', { x, y }, size, p, { time: t, color: p.accent, pose, state: pose });
  const root = { x, y: y + 10*size };
  const bob = Math.sin(t*2.4)*.9 + workerLift(pose, t);
  const face = { x: x - 8*size, y: y + (-38+bob)*size, width: 18*size, height: 18*size };
  const machine = (id, anchor, width, height) => ({
    id, kind: 'target', layer: canvas,
    bounds: { x: anchor.x-width*b.size/2, y: anchor.y-height*b.size*.56,
      width: width*b.size, height: height*b.size },
  });
  visibleLead = {
    life: { id: 'shift-lead', role: 'player', x, y: face.y, height: 49*size,
      state: pose, revision: S.turn, action: S.last },
    body: { id: 'shift-lead', kind: 'actor', layer: canvas, root, height: 49*size, face,
      bounds: { x: x-12*size, y: face.y, width: 29*size, height: root.y-face.y },
      contact: { point: { x: x-9*size, y: root.y }, surface: { x: x-9*size, y: root.y } } },
    machines: [
      machine('loader-body', b.source, 104, 56),
      ...b.press.map((at,i) => machine('line-body-'+i, at, 92, 55)),
      ...b.dock.map((at,i) => machine('van-body-'+i, at, 108, 48)),
    ],
  };
}

function playfield(options, b, canvas) {
  const { S, config, p, time, motion, status, age, effect, layout } = options;
  const {phone} = layout;
  const {size:s,source,raw,press,rack,dock} = b;
  const {site} = art;
  const d = motion ? -time*14*s : 0;
  const colors = [p.accent,p.mid];
  const activeAge = effect ? age : -1;
  const sparks = motion && activeAge >= 0 && activeAge < 560;
  const kick = sparks ? Math.sin(activeAge/43)*Math.exp(-activeAge/160) : 0;
  const crossed = S.round >= config.shifts[0];
  const activeNow = status === 'playing';
  const rawPath = points(source,raw);
  const inputPaths = press.map((m) => phone ? points(raw,{x:m.x,y:raw.y+22},m) :
    points(raw,{x:m.x-65*s,y:raw.y},{x:m.x-39*s,y:m.y},m));
  const outputPaths = press.map((m) => phone ? points(m,{x:m.x,y:rack.y-15},rack) :
    points(m,{x:rack.x-40*s,y:m.y},{x:rack.x-14*s,y:rack.y},rack));
  const dockPaths = dock.map((m) => phone ? points(rack,{x:m.x,y:rack.y+44},m) :
    points(rack,{x:rack.x+35*s,y:rack.y},{x:m.x-75*s,y:m.y},m));
  track(rawPath,p,S.feedOn,s,p.accent,d);
  for (let i=0;i<2;i++) {
    const palette = { ...p, opacity: !crossed && i === 1 ? .42 : 1 };
    track(inputPaths[i],palette,S.press===i,s,colors[i],d);
    track(outputPaths[i],palette,S.press===i,s,colors[i],d);
    track(dockPaths[i],palette,S.dock===i,s,colors[i],d);
  }

  look.surface({ role: 'control-pad', at: b.clock, size: s, palette: p, time, state: activeNow ? 'run' : 'off' });
  const reacting = Boolean(effect && activeAge >= 0 && activeAge < 620);
  paintLead(canvas,layout,b,S,p,time,reacting);
  piece('flag', { x: source.x + (phone ? 86 : 61*s), y: source.y - 19*s }, s, p, { time, state: S.feedOn ? 'run' : 'off' });
  piece('loader', source, s, p, { time, variant: site, state: activeNow ? S.flow.feed : 'off', kick: effect?.id === 'feed' ? kick : 0 });

  for (let i=0;i<2;i++) {
    const palette = { ...p, opacity: !crossed && i === 1 ? .67 : 1 };
    const m = press[i], d0 = dock[i];
    const making = S.press===i && activeNow ? S.flow.press : 'off';
    piece('screen', m, s, palette, { time, variant: site, grade: i, state: making, rate: S.rates[i],
      kick: effect?.id === 'process-'+i || (S.press === i && effect?.id === 'press-boost') ? kick : 0 });
    const shipped = S.dock === i ? S.flow.send : 0;
    piece('truck', d0, s, palette, { variant: site, grade: i, state: S.dock === i && activeNow ? S.flow.dock : 'off',
      shipped, capacity: S.trucks[i],
      kick: effect?.id === 'ship-'+i || S.dock === i && (effect?.id === 'dock-boost' || shipped) ? kick : 0 });
    piece('flag', { x: d0.x+(phone ? 67 : 68*s), y: d0.y-7*s }, s*.80, palette, { time: time+.4*i,
      state: S.dock === i ? 'run' : 'off' });
  }
  if (!phone) {
    const work = S.flow.make && sparks ? 'work' : 'idle';
    const arrival = S.flow.send && sparks ? 'celebrate' : 'idle';
    piece('worker', { x: rack.x-78*s, y: rack.y+30*s }, s*.88, p, { time: time+.5, color: p.mid, pose: work, state: work });
    piece('worker', { x: dock[0].x+80*s, y: dock[0].y+22*s }, s*.84, p,
      { time: time+1, color: p.success, pose: arrival, state: arrival });
  }
  platform(raw, Array(S.raw).fill(-1), config.rawCapacity, p, site, s, true);
  platform(rack, S.stock.flatMap((n,i) => Array(n).fill(i)), config.stockCapacity, p, site, s, false);

  // A paid overtime tick leaves a brass marker by the relevant motor.
  const overtime = S.last === 'press-boost' ? press[S.press] : S.last === 'dock-boost' ? dock[S.dock] : null;
  if (overtime) look.hint({ role: 'overtime', at: { x: overtime.x+42*s, y: overtime.y-20*s }, size: s, palette: p, state: 'paid' });

  if (sparks) {
    const { draw,make,send } = S.flow;
    stream(rawPath,draw,-1,p,s,age,site);
    if (S.press>=0) {
      stream(inputPaths[S.press],make,-1,p,s,age,site);
      stream(outputPaths[S.press],make,S.press,p,s,age-100,site);
    }
    if (S.dock>=0) stream(dockPaths[S.dock],send,S.dock,p,s,age,site);
  }
  if (effect && age >= 0) {
    const id = effect.id;
    const at = id === 'feed' ? source : id.startsWith('process-') || id === 'press-boost' ? press[S.press] :
      id.startsWith('ship-') || id === 'dock-boost' || S.flow.send ? dock[S.dock] : b.clock;
    const arrival = Boolean(S.flow.send && S.dock >= 0);
    const terminal = status === 'won' || status === 'lost';
    const target = terminal ? dock[S.dock] ?? rack : arrival ? dock[S.dock] : at;
    const kind = terminal ? 'terminal-payoff' : !effect.good ? 'rejected-action' : arrival ? 'transfer' :
      id === 'feed' || id.startsWith('process-') || id.startsWith('ship-') ? 'contact' : 'state-change';
    if (target) {
      const objectRole = target === source ? 'loader' : press.includes(target) ? 'screen' :
        dock.includes(target) ? 'truck' : target === rack ? 'buffer' : 'clock';
      const event = presentation.event({ id: String(S.turn), kind, at: target, objectRole,
        state: terminal ? status : effect.good ? 'accepted' : 'failed',
        ...(arrival && { anchors: { from: rack }, sourceRole: 'lot', cueId: 'dispatch', deltas: { dispatch: S.flow.send } }) });
      const cue = presentation.sample(event, age, !motion);
      if (cue) look.effect({ ...cue, palette: p, size: s });
    }
    if (arrival && age < 900) look.effect({ role: 'credit', at: dock[S.dock], size: s, palette: p,
      phase: motion ? age / 900 : .5, label: '+' + S.flow.send * S.prices[S.dock], state: 'paid' });
  }
  if (!activeNow) look.hint({ role: 'verdict', at: dock[S.dock] ?? rack, size: s, palette: p, state: status });
}

export function receipt(canvas, S, palette) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(width*dpr);
  canvas.height = Math.round(height*dpr);
  const c = canvas.getContext('2d');
  c.setTransform(dpr,0,0,dpr,0,0);
  receiptLook.frame(c, { viewport: { w: width, h: height }, time: 0, reducedMotion: true },
    [width,height], () => receiptLook.background({ role: 'receipt-back', bounds: { x: 0, y: 0, width, height }, palette }),
    () => receiptLook.meter({ role: 'receipt', box: { x: 0, y: 0, width, height }, palette, ledger: S }));
}

export function paint(ctx, args) {
  const { layout, p, time, motion, age, locale } = args;
  const b = board(layout);
  const { w, h } = layout;
  look.frame(ctx, { viewport: layout, time, reducedMotion: !motion, locale }, [art.site, p.ink],
    () => look.background({ role: 'yard', variant: art.site, bounds: { x: 0, y: 0, width: w, height: h },
      palette: p, layout, board: b }),
    () => playfield({ ...args, age }, b, ctx.canvas));
}
