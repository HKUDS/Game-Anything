import { look, content, feedback } from './art-look.js';
import art from './art-settings.js';

export const quotaKey = 'quota';
export const roundKey = 'day';
export const firstAction = 'wood';
export const winKey = 'winReason';
export const lossKey = 'lostToWind';
export const opening = () => '';

const symbols = { wood: '╱', fiber: '≋', haul: '◇', screen: '◀', mat: '▧', stoke: '✦', wait: '☾' };
const workDuration = 650;
// Lowest painted edge of each object below its anchor, in scene units.
const footing = { wood: 0, fiber: 0, haul: 6, screen: 4, mat: 22, stoke: 20 };

function landmarks({ w, h, phone }) {
  // Three framings: portrait phone, short landscape (a phone on its side) and desktop.
  const short = !phone && h < 560;
  const scale = short ? Math.min(w / 1180, h / 600) : Math.min(phone ? w / 450 : w / 1060, h / 760);
  const compact = phone && h < 650;
  const positions = phone ? {
    camp: [.44, .525], flag: [.35, .366], screen: [.195, .473], stoke: [.825, .545], mat: [.49, .573],
    wood: [.20, .71], fiber: [.79, .71], haul: [.825, .264], wait: [.56, .87],
  } : short ? {
    camp: [.60, .56], flag: [.52, .33], screen: [.44, .58], stoke: [.76, .58], mat: [.53, .76],
    wood: [.13, .64], fiber: [.88, .80], haul: [.88, .32], wait: [.70, .87],
  } : {
    camp: [.50, .545], flag: [.36, .378], screen: [.295, .544], stoke: [.66, .54], mat: [.52, .68],
    wood: [.215, .74], fiber: [.826, .715], haul: [.797, .405], wait: [.495, .83],
  };
  return {
    scale,
    points: Object.fromEntries(Object.entries(positions).map(([key, [x, y]]) =>
      [key, [x * w, h * (compact ? .16 + .85 * y : y)]])),
  };
}

const lightCost = (id) => id === 'haul' ? 2 : 1;

// What a move changes, shown on its control before use: the stock it brings, the loss it blocks,
// the heat it adds and, on the day's last light, whether tonight will count as a warm night.
function preview(S, config, t, id) {
  const now = window.GAME_RULES.env.observe(S);
  const next = window.GAME_RULES.env.observe({ ...S, fuel: S.fuel + Number(id === 'stoke'),
    screen: id === 'screen' ? S.weather.side : S.screen, mat: S.mat || id === 'mat' });
  // A full bag (capacity) caps what a source can add.
  const add = (source, item) => Math.min(config.yield[source][item], config.capacity - S[item ? 'fiber' : 'wood']);
  const parts = {
    wood: [t('woodGain', { n: add(0, 0) })],
    fiber: [t('fiberGain', { n: add(1, 1) })],
    haul: [add(2, 0) > 0 && t('woodGain', { n: add(2, 0) }), add(2, 1) > 0 && t('fiberGain', { n: add(2, 1) }),
      t('lightCost', { cost: lightCost(id) })],
    screen: [S.screen < 0 && t('woodCost', { cost: config.screenCost }), t('windCut', { n: now.draft - next.draft })],
    mat: [t('fiberCost', { cost: config.matCost }), t('groundCut', { n: now.floor - next.floor })],
    stoke: [t('woodCost', { cost: 1 }), t('heatGain', { n: next.heat - now.heat })],
  }[id].filter(Boolean);
  const night = S.time - lightCost(id) <= 0 ? Number(next.margin >= 0) : null;
  return { parts, night };
}

// Per-day limits, shown apart from the preview: what is left at a source, or how often a move fits.
function limit(S, config, t, id) {
  switch (id) {
    case 'wood': return t('left', { n: S.supply[0] });
    case 'fiber': return t('left', { n: S.supply[1] });
    case 'haul': return t('left', { n: S.supply[2] });
    case 'screen': return t('perDay', { n: 1 });
    case 'mat': return t('once');
    case 'stoke': return t('left', { n: config.maxFuel - S.fuel });
    default: return '';
  }
}

function span(parent, text, attrs = {}) {
  const el = document.createElement('span');
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.textContent = text;
  parent.append(el);
  return el;
}

export function view({ S, config, layout, status, t, tutorial, button, stat, legal, label }) {
  document.querySelector('.subtitle').textContent = t('subtitle');
  for (const panel of document.querySelectorAll('#ready, #menu, #end')) {
    look.surface({ role: 'camp-panel', element: panel });
  }
  for (const meter of document.querySelectorAll('#stats .measure')) {
    look.meter({ role: 'camp-meter', state: meter.dataset.gaLevel === 'danger' ? 'danger' : 'normal', element: meter });
  }
  // Turn limits reset each day: the kernel's round counter is the turn.
  document.documentElement.dataset.gaTurn = 'round';
  document.documentElement.classList.toggle('camp-started', S.turn > 0);
  if (status !== 'playing') return;
  const stage = landmarks(layout);
  const { points, scale } = stage;
  const forecast = window.GAME_RULES.env.observe(S);
  look.meter({ role: 'camp-meter', state: S.time === 1 ? 'danger' : 'normal', element:
    stat(t('light', S), { style: S.time === 1 ? 'light last-light' : 'light' }) });
  // The night's whole sum in one line: heat minus the two losses. Stocks are drawn at the tent.
  const margin = forecast.margin >= 0 ? '+' + forecast.margin : forecast.margin;
  look.meter({ role: 'camp-meter', state: forecast.margin < 0 ? 'danger' : 'normal', element:
    stat(t('ledger', { ...forecast, margin }), { style: forecast.margin < 0 ? 'ledger cold' : 'ledger warm' }) });
  look.hint({ role: 'camp-guide', element: label(t(S.weather.side ? 'windRight' : 'windLeft'), { x: points.flag[0], y: points.flag[1] - 6 * scale },
    { style: 'wind-label' }) });
  const controls = [];
  for (const id of legal) {
    const [x, y] = points[id];
    // Each control hangs from its top edge just under the lowest edge of its object, so a longer
    // preview grows downward and the object stays in view. Rest stays centred on its basket.
    const edge = layout.phone && id === 'screen' ? 77 : footing[id];
    const drop = id === 'wait' ? 3 * scale : edge * scale + 4;
    const el = button(id, t(id === 'screen' && S.screen >= 0 ? 'turn' : id),
      { x, y: y + drop },
      { style: id === 'wait' ? 'idle camp-control' : 'camp-control', symbol: symbols[id],
        hot: tutorial && (S.turn === 0 ? id === 'wood' : id === 'screen'),
        label: id === 'wait' ? t('wait') + '. ' + t('wake') : undefined });
    look.surface({ role: 'camp-control', state: el.hasAttribute('data-primary') ? 'guided' : 'normal', element: el });
    if (id !== 'wait') el.dataset.gaContent = content.require(id).visual.symbol ?? content.require(id).visual.asset;
    controls.push(el);
    if (id === 'wait') continue;
    // Short parts stay whole; the line may break between them on a narrow control.
    const line = span(el, '', { class: 'action-sub' });
    const { parts, night } = preview(S, config, t, id);
    const shown = span(line, '', { 'data-ga-preview': '' });
    parts.forEach((part, i) => { if (i) shown.append(' · '); span(shown, part, { class: 'part' }); });
    if (night !== null) {
      shown.append(' · ');
      span(shown, t('nightGain', { n: '+' + night }), { 'data-ga-delta': 'good', 'data-ga-value': String(night),
        class: 'part ' + (night ? 'night-warm' : 'night-cold') });
    }
    // The day's limit is a small tally chip after the control's name, like a stack count.
    const chip = span(el, limit(S, config, t, id), { class: 'action-limit' });
    el.insertBefore(chip, line);
    el.insertBefore(document.createTextNode(' '), chip);
  }
  separate(controls, keepClear(stage));
}

// Keep each control as close to its anchor as possible while clearing earlier controls.
function separate(els, world, gap = 12) {
  const margin = 4;
  const boxes = els.map(el => ({ el, rect: el.getBoundingClientRect() }))
    .sort((a, b) => a.rect.top - b.rect.top);
  const placed = [...world];
  for (const { el, rect } of boxes) {
    const { left, top, width, height } = rect;
    const maxX = innerWidth - margin - width;
    const maxY = innerHeight - margin - height;
    const clamp = (n, max) => Math.min(Math.max(margin, n), Math.max(margin, max));
    const x = clamp(left, maxX);
    const y = clamp(top, maxY);
    const clearance = box => box.world ? 2 : gap;
    const xs = [x, ...placed.flatMap(box => [box.right + clearance(box), box.left - width - clearance(box)])];
    const ys = [y, ...placed.flatMap(box => [box.bottom + clearance(box), box.top - height - clearance(box)])];
    let best = { x, y, distance: Infinity };
    for (const candidateX of xs) for (const candidateY of ys) {
      if (candidateX < margin || candidateX > maxX || candidateY < margin || candidateY > maxY ||
          placed.some(box => {
            const pad = clearance(box);
            return candidateX + width + pad > box.left + .01 && candidateX < box.right + pad - .01 &&
              candidateY + height + pad > box.top + .01 && candidateY < box.bottom + pad - .01;
          })) continue;
      const distance = Math.hypot(candidateX - left, candidateY - top);
      if (distance < best.distance) best = { x: candidateX, y: candidateY, distance };
    }
    if (best.x !== left) el.style.left = (parseFloat(el.style.left) + best.x - left) + 'px';
    if (best.y !== top) el.style.top = (parseFloat(el.style.top) + best.y - top) + 'px';
    placed.push({ left: best.x, top: best.y, right: best.x + width, bottom: best.y + height });
  }
}

const woodAt = ({ points, scale }) => [points.wood[0] + 36 * scale, points.wood[1] - 63 * scale];

function keepClear(stage, extra = []) {
  const { points, scale } = stage;
  const areas = [
    [points.camp, -112, -129, 112, 23],
    [woodAt(stage), -52, -53, 58, 4],
    ...extra,
  ];
  return areas.map(([[x, y], left, top, right, bottom]) => ({
    left: x + left * scale, top: y + top * scale,
    right: x + right * scale, bottom: y + bottom * scale, world: true,
  }));
}

let paintedStage;
let paintedLife;
window.__GA_ART_STAGE__ = () => paintedStage;
window.__GA_LIFE__ = () => paintedLife;

function publishStage(layer, S, walker, stride, reach, scale, moving, id, target, pose) {
  const [x, y] = walker;
  const box = ([left, top], a, b, w, h) => ({
    x: left + a * scale, y: top + b * scale, width: w * scale, height: h * scale,
  });
  const face = box(walker, 2, -80, 17, 17);
  const height = 91 * scale;
  const contact = { x: x + (-7 + stride) * scale, y };
  const actor = {
    id: 'ranger', kind: 'actor', layer, height,
    bounds: box(walker, -24, -89, 56 + reach * .45, 90), face,
    root: { x, y }, contact: { point: contact, surface: { x: contact.x, y } },
  };
  const shape = {
    wood: [-52, -53, 110, 57], fiber: [-42, -57, 83, 56], haul: [-49, -59, 96, 63],
    screen: [-58, S.screen < 0 ? -49 : -88, 116, S.screen < 0 ? 52 : 91],
    mat: [-54, -10, 109, 33], stoke: [-43, -29, 86, 42], wait: [-61, -13, 122, 37],
  }[id];
  paintedStage = {
    scene: pose ? 'result' : 'camp',
    subjects: [actor, { id, kind: 'target', layer, bounds: box(target, ...shape) }],
  };
  paintedLife = { actors: [{
    id: 'ranger', role: 'player', x: face.x + face.width / 2, y: face.y, height,
    state: pose ?? (moving ? (id === 'wait' ? 'react' : 'work') : 'idle'), revision: S.turn,
    action: moving || pose ? id : null,
  }] };
}

// On a portrait phone the result card takes the top of the screen, so the camera drops to keep
// the ranger and the camp below it.
function resultLift({ phone, h }, { points, scale }, status) {
  const card = document.querySelector('#end');
  if (!phone || status === 'playing' || !card || card.hidden) return 0;
  const face = points.camp[1] - 96 * scale;
  const room = h - points.mat[1] - 36 * scale;
  return Math.max(0, Math.min(room, card.getBoundingClientRect().bottom + 12 - face));
}

const xy = ([x, y]) => ({ x, y });

export function paint(c, { S, layout, time, p, motion, effect, age, status }) {
  const { w, h } = layout;
  const stage = landmarks(layout);
  const { points, scale } = stage;
  const lift = resultLift(layout, stage, status);
  const shift = ([x, y]) => [x, y + lift];
  const screen = [points.screen[0], points.screen[1] - (layout.phone ? 0 : 42 * scale)];
  window.__GA_CAMP_CLEAR__ = keepClear(stage, [[screen, -63, -96, 63, 14]]);
  const direction = S.weather.side ? -1 : 1;
  const moving = Boolean(motion && effect && age >= 0 && age < workDuration);
  const nightFlash = effect?.newRound && age >= 0 && age < workDuration;
  const pulse = moving ? Math.sin(Math.PI * age / workDuration) ** 2 : 0;
  const focus = effect?.id ?? 'wood';
  // Leave room for the tutorial callout between the pile and its control.
  const wood = woodAt(stage);
  const fiber = [points.fiber[0] - 28 * scale, points.fiber[1]];
  const target = { ...points, wood, fiber, screen, wait: points.mat }[focus];
  const idle = [points.camp[0] + 41 * scale, points.camp[1] - 4 * scale];
  const route = [target[0] - idle[0], target[1] - idle[1]];
  const stepOut = (layout.phone && h < 650 ? 55 : 125) * scale;
  const walk = moving && focus !== 'wait' ? pulse * Math.min(1, stepOut / Math.hypot(...route)) : 0;
  const walker = idle.map((value, i) => value + route[i] * walk);
  const stride = Math.sin(time * 13) * (walk ? 8 : 1.5);
  const reach = moving ? 7 + 11 * pulse : 0;
  const pose = status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : moving ? 'work' : 'idle';
  const descriptors = { layout, stage, size: scale, palette: p, rules: S, time, direction };
  const object = (role, point, fields = {}) => look.entity({ ...descriptors, role, at: xy(shift(point)), ...fields });
  const locale = document.documentElement.lang;
  const sheltered = S.screen === S.weather.side;
  look.frame(c, { viewport: { w, h }, locale, reducedMotion: !motion, time }, [art.slots.terrain, lift], () => {
    look.background({ ...descriptors, role: 'camp-terrain', bounds: { x: 0, y: 0, width: w, height: h },
      variant: art.slots.terrain, lift });
  }, () => {
    look.background({ ...descriptors, role: 'camp-weather', state: sheltered ? 'sheltered' : 'exposed' });
    for (const [id, point, index] of [['haul', points.haul, 2], ['wood', wood, 0], ['fiber', fiber, 1]]) {
      object('camp-source', point, { id, contentRole: id, state: S.supply[index] ? 'stocked' : 'empty',
        count: S.supply[index] });
    }
    object('camp-shelter', points.camp, { state: status });
    object('camp-stock', points.camp);
    look.link({ ...descriptors, role: 'camp-screen', at: xy(shift(screen)),
      state: S.screen < 0 ? 'unbuilt' : sheltered ? 'sheltered' : 'exposed', contentRole: 'screen' });
    look.tile({ ...descriptors, role: 'camp-mat', at: xy(shift(points.mat)),
      state: S.mat ? 'built' : 'unbuilt', contentRole: 'mat' });
    const warm = nightFlash && effect.good;
    object('camp-hearth', points.stoke, { state: warm ? 'warm' : S.fuel ? 'lit' : 'unlit', contentRole: 'stoke' });
    look.link({ ...descriptors, role: 'camp-flag', at: xy(shift(points.flag)), state: direction === 1 ? 'east' : 'west' });
    object('camp-worker', walker, { state: pose, pose, stride, reach });
    object('camp-rest', points.wait);
    if (nightFlash) look.effect({ ...descriptors, role: 'camp-night', at: xy(shift(points.stoke)),
      state: effect.good ? 'warm' : 'cold', strength: motion ? pulse : .75 });
    if (effect && age >= 0 && age < workDuration) {
      const transfer = ['wood', 'fiber', 'haul'].includes(focus);
      const terminal = status !== 'playing';
      const event = feedback.event({ id: S.turn + '/' + focus,
        kind: terminal ? 'terminal-payoff' : nightFlash && focus === 'wait' ? 'state-change' :
          transfer ? 'transfer' : effect.good ? 'contact' : 'rejected-action',
        objectRole: terminal || focus === 'wait' ? 'camp-shelter' : focus,
        state: terminal ? status : effect.good ? 'accepted' : 'failed',
        ...(transfer && !terminal && { sourceRole: focus }),
        at: xy(shift(terminal || (nightFlash && focus === 'wait') ? points.stoke :
          transfer ? [points.camp[0] - 48 * scale, points.camp[1]] : [target[0], target[1] - 25 * scale])),
        anchors: { from: xy(shift(transfer ? [target[0], target[1] - 22 * scale] : walker)) } });
      const cue = feedback.sample(event, age, !motion);
      if (cue) look.effect({ ...descriptors, ...cue, age });
    }
    if (status !== 'playing') look.effect({ ...descriptors, role: 'camp-outcome', at: xy(shift(points.stoke)), state: status });
  });
  publishStage(c.canvas, S, shift(walker), stride, reach, scale, moving, focus, shift(target),
    status === 'playing' ? null : pose);
}
