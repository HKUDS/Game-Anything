import style from './art-settings.js';
import { content, look, presentation } from './art-look.js';

export const clock = true;
export const quotaKey = 'quotaRoom';
export const roundKey = 'roomShift';
export const firstAction = 'station-0';
export const winKey = 'roomWin';
export const lossKey = 'roomMiss';

const spread = [0, 1, 2];
const art = style.slots;
const shortPhone = ({ phone, h }) => phone && h < 680;

// At the end of a shift the receipt sits at the side (desktop) or on top (phone), and the shop slides
// over so the crew's reaction stays in view beside it.
function room(layout, status = 'playing') {
  const { w, h, phone } = layout;
  const narrow = shortPhone(layout);
  const ended = status !== 'playing';
  const fit = Math.min((w - 20) / (narrow ? 818 : phone ? 705 : 840), h / (phone ? 660 : h < 500 ? 790 : 690));
  const scale = ended && !phone ? fit * .9 : fit;
  const cx = ended && !phone ? Math.max(w / 2, w - 16 - 440 * scale) : w / 2;
  const cy = h * (ended && phone ? .79 : narrow ? .67 : phone ? .60 : h < 500 ? .63 : .61);
  const P = (x, y, z = 0) => [cx + (x + y * (phone ? .28 : .42)) * scale, cy + (y * .62 - x * .08 - z) * scale];
  return { scale, P, w, h, phone, cx, cy };
}
const sx = [-221, -24, 171];
const sy = [30, 35, 51];
const compact = ({ w, h }) => w < 680 || h < 500;
const at = ([x, y]) => ({ x, y });
const signed = (delta) => delta < 0 ? `−${-delta}` : `+${delta}`;

function detail(parent, text, attrs = {}) {
  const span = document.createElement('span');
  span.textContent = text;
  for (const [key, value] of Object.entries(attrs)) span.setAttribute(key, value);
  parent.append(span);
  return span;
}

// Give the tutorial the complete target, including a glyph above the phone label.
export function guideTarget(id) {
  const station = [...document.querySelectorAll('#objects [data-ga-action]')].find((element) => element.dataset.gaAction === id);
  if (!station) return null;
  const rect = station.getBoundingClientRect();
  const symbol = station.querySelector('.symbol')?.getBoundingClientRect();
  const top = symbol?.height ? Math.min(rect.top, symbol.top) : rect.top;
  return new DOMRect(rect.left, top, rect.width, rect.bottom - top);
}

export const opening = () => '';
export function readout(element, variant) {
  return look.meter({ role: 'room-readout', element, variant,
    state: element.dataset.gaLevel === 'danger' ? 'warning' : 'normal' });
}
export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal }) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let subtitle = heading.nextElementSibling;
    if (!subtitle.matches('.shop-subtitle')) {
      subtitle = document.createElement('p');
      subtitle.className = 'shop-subtitle';
      subtitle.dataset.gaCopy = 'subtitle';
      heading.after(subtitle);
    }
    look.surface({ role: 'plate', element: subtitle });
    if (subtitle.textContent !== locale.subtitle) subtitle.textContent = locale.subtitle;
  }
  for (const panel of document.querySelectorAll('#ready, #end, #menu')) look.surface({ role: 'panel', element: panel });
  look.surface({ role: 'plate', element: document.querySelector('#mast h1') });
  look.surface({ role: 'plate', element: document.querySelector('#mast .goal') });
  const r = room(layout);
  if (status !== 'playing') { speak = null; return; }
  const guest = S.notice === 'ticketDone' && S.guest > 0 ? S.guest - 1 : S.guest;
  speak = speech(label, t, {
    opening: [
      { speaker: 'guest-0', to: 'guest-1', line: 'roomCall' },
      { speaker: 'guest-1', to: 'guest-0', line: 'roomAnswer' },
    ],
    bark: { speaker: 'guest-' + guest, line: S.ok ? 'roomNext' : 'roomRework' },
  });
  const order = S.queue[S.guest];
  const wanted = order[S.part];
  const width = layout.phone ? Math.min(114, (layout.w - 44) / 3) : 150;
  const ticket = label('', {
    x: layout.h < 500 && !layout.phone ? layout.w - 112 : layout.w / 2,
    y: layout.phone ? layout.h * (shortPhone(layout) ? .436 : .36) : layout.h < 500 ? 114 : Math.max(152, r.P(0, -190, 180)[1]),
  },
    { style: 'order-ticket', attrs: { role: 'group', 'aria-label': t('order', {
      name: content.require('guest-' + S.guest).noun[document.documentElement.lang], first: locale.objects[order[0]], second: locale.objects[order[1]],
    }) } });
  look.surface({ role: 'plate', element: ticket, variant: 'order-ticket' });
  detail(ticket, content.require('guest-' + S.guest).noun[document.documentElement.lang]);
  for (const [part, station] of order.entries()) {
    const done = part < S.part;
    const step = detail(ticket, done ? '✓' : art.symbols[station], { class: `ticket-step ${part === S.part ? 'current' : ''}`,
      role: 'img', 'aria-label': locale.objects[station], ...(part === S.part && { 'aria-current': 'step' }) });
    look.hint({ role: 'room-label', element: step, state: part === S.part ? 'active' : 'idle' });
  }
  const meter = stat(`${t('roomTime')} ${S.time} ⏳︎`, { style: 'clock',
    meter: { max: config.limits[S.tier], threshold: 0, now: S.time, key: 'time', title: t('roomTime'),
      warn: S.time <= Math.max(config.rework, ...config.stationCost) ? '!' : '' } });
  readout(meter, 'clock');
  detail(meter, t('seconds', { time: Math.max(0, S.time * 7) }), { id: 'clock' });
  document.documentElement.dataset.gaTurn = 'turn';
  document.documentElement.dataset.gaTurnBudget = '1';
  for (const index of spread) {
    const [x, y] = r.P(sx[index], sy[index] + 77, -13);
    const id = 'station-' + index;
    if (!legal.has(id)) continue;
    const buttonX = compact(layout) ? layout.w / 2 + (index - 1) * (width + 12) : x;
    const buttonY = compact(layout) ? layout.h * (shortPhone(layout) ? .772 : layout.phone ? .755 : .82) : y + 60;
    const station = button(id, content.require(id).noun[document.documentElement.lang], { x: buttonX, y: buttonY, w: width },
      { symbol: art.symbols[index], hot: tutorial && wanted === index, style: 'station' });
    look.hint({ role: 'room-label', element: station, variant: 'station', state: wanted === index ? 'active' : 'idle' });
    const { refill, timeDelta, orders } = window.GAME_RULES.preview(S, id);
    const info = detail(station, '', { class: 'station-info' });
    const preview = detail(info, '', { 'data-ga-preview': '', class: 'station-preview' });
    detail(preview, `${refill ? '↻ ' : ''}${signed(timeDelta)} ⏳︎`, { 'data-ga-delta': 'time', 'data-ga-value': timeDelta });
    look.hint({ role: 'room-label', element: preview, variant: 'forecast', state: 'idle' });
    if (orders) detail(preview, ' +1 ▤', { 'data-ga-delta': 'good', 'data-ga-value': orders });
    detail(info, '1/1', { class: 'move-limit', 'data-ga-limit': '1/1', 'aria-label': t('roomTurn') });
  }
  const wait = window.GAME_RULES.preview(S, 'wait');
  const idle = button('wait', `${t('waitRoom')} −${wait.cost}`, { x: layout.w - 65, y: layout.h - 45 },
    { object: false, style: 'idle' });
  look.hint({ role: 'room-label', element: idle, variant: 'wait', state: 'idle' });
}

function speech(label, t, { opening, bark }) {
  const bubble = label('', { x: 0, y: 0 }, { style: 'speech', attrs: { 'aria-hidden': 'true' } });
  look.hint({ role: 'room-label', element: bubble, variant: 'speech', state: 'idle' });
  const text = detail(bubble, '', { 'data-ga-life-line': '' });
  return ({ S, time, age, width, actors, status }) => {
    const index = Math.floor(time / 1.45);
    const exchange = !S.turn && index < opening.length;
    const cue = exchange ? opening[index] : S.turn && age < 1550 ? bark : null;
    const actor = actors.find(({ id }) => id === cue?.speaker);
    bubble.hidden = !actor || status !== 'playing';
    if (bubble.hidden) return;
    const id = (exchange ? 'opening-' + index : 'turn-' + S.turn) + '-' + cue.line;
    if (bubble.dataset.gaLifeSpeech !== id) {
      text.textContent = t(cue.line);
      Object.assign(bubble.dataset, { gaLifeSpeech: id, speaker: actor.id, kind: exchange ? 'exchange' : 'bark',
        recipient: cue.to ?? '', exchange: 'first-contact' });
    }
    const half = bubble.offsetWidth / 2;
    const center = Math.min(width - half - 5, Math.max(half + 5, actor.x));
    bubble.style.left = Math.round(center) + 'px';
    bubble.style.top = Math.round(actor.y - 4) + 'px';
    bubble.style.setProperty('--tail', Math.round(actor.x - center) + 'px');
  };
}

const slab = (P, x, y, width, depth, z, height) => {
  const top = [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];
  return { polygon: top.map(([x, y]) => P(x, y, z + height)), base: top.map(([x, y]) => P(x, y, z)) };
};

function fixtures({ P, scale: k, w, h }, status) {
  const bounds = { x: 0, y: 0, width: w, height: h };
  const wall = (x, z) => P(x, -190, z);
  look.background({ role: 'room', bounds, horizon: h * .57 });
  look.tile({ role: 'room-deck', scale: k, ...slab(P, -306, -190, 609, 380, -32, 32), state: status });
  look.background({ role: 'room-wall', scale: k, polygon: [wall(-306, 0), wall(303, 0), wall(303, 203), wall(-306, 203)],
    side: [wall(-306, 0), P(-306, 109), P(-306, 109, 103), wall(-306, 203)],
    windows: [-258, -63, 131].map((x) => [wall(x, 55), wall(x + 147, 55), wall(x + 147, 164), wall(x, 164)]) });
  for (const [index, x] of [-188, 4, 203].entries()) {
    look.background({ role: 'room-stock', at: at(P(x, -184, 77)), lamp: at(P(x, -163, 187)), scale: k, index });
  }
}

function actor(x, y, k, index, time, pose, id) {
  const stepping = pose === 'walk';
  const stride = stepping ? Math.sin(time * 17) : Math.sin(time * 4 + index) * .35;
  const rise = pose === 'celebrate' ? 8 + Math.abs(stride) * 9 : Math.abs(stride) * (stepping ? 5 : 2);
  const hand = pose === 'react' || pose === 'celebrate' ? -63 : pose === 'fail' ? -47 :
    pose === 'work' ? -35 - Math.sin(time * 17) * 9 : -24 - stride * 7;
  const root = { x, y };
  look.entity({ role: 'room-person', kind: 'actor', contentRole: id, at: root, size: k, index, pose, stride, rise, hand });
  const top = y - (82 + rise) * k;
  return { id, x, y: top, height: (82 + rise) * k, state: pose, root,
    role: id === 'crew' ? 'player' : 'npc',
    bounds: { x: x - 28 * k, y: top, width: 56 * k, height: 82 * k },
    face: { x: x - 13 * k, y: y - (65 + rise) * k, width: 28 * k, height: 24 * k },
    contact: rise > 2 ? null : { point: { x, y }, surface: { x, y } },
  };
}

let speak, latest, stage;
let lastEffect, crewX, crewStart;

export function paint(c, { S, layout, p, time, motion, effect, age, renderAge, status }) {
  const r = room(layout, status);
  const { P, scale: k, w, h } = r;
  const reacting = effect && age < 1020;
  const wanted = status === 'playing' ? S.queue[S.guest][S.part] : -1;
  const subjects = [];
  let guests, crew;
  look.frame(c, { viewport: { w, h }, time, reducedMotion: !motion, palette: p },
    status, () => fixtures(r, status), () => {
      look.background({ role: 'ambient', seed: 31,
        bounds: { x: r.cx - 194 * k, y: r.cy - 243 * k, width: 386 * k, height: 163 * k } });
      guests = spread.map((i) => {
        const leaving = reacting && S.notice === 'ticketDone' && !effect.newRound && i === S.guest - 1;
        if (i < S.guest && !leaving && status === 'playing') return null;
        const entering = reacting && effect.newRound && status === 'playing';
        const u = entering ? Math.max(0, Math.min(1, age / 1000 - i * .04)) : 1;
        const exit = leaving ? Math.min(Math.max(0, age / 950), 1) : 0;
        const [x, y] = P(sx[i] - (1 - u) * 28 - exit * 86, -89 - i * 12 + exit * 97);
        const xx = x + (motion ? Math.sin(time * 2 + i) * 5 * k : 0);
        const pose = status === 'won' ? 'react' : status === 'lost' ? 'fail' : leaving ? 'celebrate' : entering ? 'walk'
          : reacting && i === S.guest ? (effect.good ? 'react' : 'fail') : 'idle';
        if (i === S.guest && status === 'playing') look.hint({ role: 'room-marker', at: { x: xx, y }, scale: k, state: 'active' });
        const guest = actor(xx, y, k * 1.36, i, time, pose, 'guest-' + i);
        if (leaving || status === 'won') look.entity({ role: 'room-parcel', at: { x: xx + 24 * k, y: y - 32 * k },
          size: k * .7, state: 'handed-over' });
        return guest;
      }).filter(Boolean);

      const dest = /^station-[0-2]$/.test(effect?.id ?? '') ? Number(effect.id.at(-1)) : -1;
      const idleX = -122 + Math.sin(time * 2) * 16;
      if (effect !== lastEffect) {
        crewStart = effect ? crewX ?? idleX : idleX;
        lastEffect = effect;
      }
      const goal = dest >= 0 ? sx[dest] : crewStart ?? idleX;
      const stride = 160 + Math.abs(goal - (crewStart ?? goal)) * 1.8;
      const walk = Math.min(1, Math.max(0, age / stride));
      const sway = Math.sin(time * 2) * 16 * Math.min(1, Math.max(0, (age - stride - 420) / 800));
      crewX = effect && motion ? crewStart + (goal - crewStart) * walk * walk * (3 - 2 * walk) + sway : idleX;
      const pose = status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : !reacting ? 'idle'
        : age < stride ? 'walk' : !effect.good ? 'fail' : S.notice === 'ticketDone' ? 'celebrate'
          : age < stride + 420 ? 'work' : 'react';
      crew = actor(...P(crewX, 12), k * 1.56, 3, time, pose, 'crew');
      for (const index of spread) {
        const x = sx[index], y = sy[index], id = 'station-' + index;
        const state = wanted === index ? 'active' : 'idle';
        const geometry = slab(P, x - 77, y, 154, 91, 0, 51);
        look.tile({ role: 'room-counter', ...geometry, scale: k, state, index });
        look.link({ role: 'room-counter-edge', points: [P(x - 64, y + 91, 28), P(x + 64, y + 91, 28)], scale: k, state });
        const tool = at(P(x, y + 40, 52));
        look.entity({ role: 'room-tool', kind: 'prop', contentRole: id, at: tool, size: 1.22 * k, index, state });
        const [left, right] = [geometry.polygon[0][0], geometry.polygon[2][0]];
        const bottom = Math.max(...geometry.base.map((point) => point[1]));
        const top = tool.y - 72 * k;
        subjects.push({ id, kind: 'target', layer: c.canvas, bounds: { x: left, y: top, width: right - left, height: bottom - top },
          tool: { x: tool.x - 51 * k, y: top, width: 102 * k, height: 74 * k } });
      }
      const lastStation = /^station-[0-2]$/.test(S.last) ? Number(S.last.at(-1)) : -1;
      if (lastStation >= 0) {
        look.hint({ role: 'room-marker', at: at(P(sx[lastStation] + 57, sy[lastStation] + 10, 99)), scale: k,
          state: S.ok ? 'good' : 'bad' });
      }
      if (effect) {
        const index = dest >= 0 ? dest : Math.max(0, lastStation);
        const target = at(P(sx[index], sy[index] + 33, 109));
        const guest = at(P(sx[effect.guest] ?? sx[index], -89, 62));
        const handed = effect.notice === 'ticketDone';
        const terminal = status !== 'playing';
        if (handed && renderAge < 980) {
          const progress = motion ? Math.max(0, Math.min(1, renderAge / 880)) : 1;
          look.entity({ role: 'room-parcel', at: { x: target.x + (guest.x - target.x) * progress,
            y: target.y + (guest.y - target.y) * progress - Math.sin(Math.PI * progress) * 42 * k }, size: k, state: 'ready' });
        }
        const kind = terminal ? 'terminal-payoff' : handed ? 'transfer' : effect.notice === 'roundLate' ? 'state-change' :
          dest < 0 ? null : effect.good ? 'contact' : 'rejected-action';
        if (kind) {
          const event = presentation.event({ id: effect.id, kind,
            objectRole: handed ? 'guest-' + effect.guest : 'station-' + index,
            sourceRole: 'station-' + index, at: handed ? guest : target,
            anchors: { from: target }, deltas: handed ? { order: effect.orderDelta } : { time: effect.timeDelta },
            state: terminal ? status : effect.good ? 'good' : 'bad' });
          const cue = presentation.sample(event, renderAge, !motion);
          if (cue) look.effect({ ...cue, scale: k });
        }
      }
    });

  latest = {
    depth: Object.fromEntries([['origin', P(0, 0)], ['across', P(22, 0)], ['away', P(0, 22)], ['raised', P(0, 0, 22)]]
      .map(([id, point]) => [id, at(point)])),
    actors: [crew, ...guests].map((person) => ({
      ...person, revision: S.turn, action: reacting && person.state !== 'idle' ? effect.id : null,
    })),
  };
  latest.depth.mode = 'isometric';
  stage = { scene: art.props.join('/'), active: wanted >= 0 ? 'station-' + wanted : null,
    subjects: [...latest.actors.map(({ id, bounds, face, root, height, contact }) =>
      ({ id, kind: 'actor', layer: c.canvas, bounds, face, root, height, contact })), ...subjects] };
  speak?.({ S, time, age, width: w, actors: latest.actors, status });
}
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;
