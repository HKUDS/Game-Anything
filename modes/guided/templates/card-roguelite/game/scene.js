import { createCast, depth } from './cast.js';
import { content, look, newLook, presentation } from './art-look.js';

import style from './art-settings.js';

export const quotaKey = 'quotaCard';
export const roundKey = 'cardShift';
export const firstAction = 'card-0';
export const winKey = 'cardWin';
export const lossKey = 'cardMiss';

const art = style.slots;
let speak;
let paletteForIcons;
let latest;
let stage;
window.__GA_LIFE__ = () => latest;
window.__GA_ART_STAGE__ = () => stage;
const trailCast = {
  opening: [
    { speaker: 'scout', to: 'rope-handler', line: 'pathTaken' },
    { speaker: 'rope-handler', to: 'scout', line: 'readyCrew' },
  ],
  bark: { speaker: 'lookout', line: 'readyCrew' },
  reply: (S) => S.turn === 1,
};
const energyCost = (id) => id % 2 === 0 ? 2 : 1;
// The largest single hit the crew can take this beat (see rules/domain.js).
const heaviestHit = (S) => 2 + S.path * S.encounter.hazard + Number(Boolean(S.path));

function geometry({ w, h, phone }) {
  const field = Math.min(w * .69, 950);
  const ground = h * (phone ? .56 : .62);
  return { w, h, phone, field, ground, threatSize: Math.min(w / (phone ? 530 : 860), h / 740), left: w * (phone ? .24 : .30), right: w * (phone ? .73 : .70),
    scale: Math.min(w / (phone ? 495 : 1240), h / 800),
    handY: h * (phone ? .765 : .83) };
}
const pilesAt = (g) => g.phone ? [[g.w - 146, g.h - 40], [g.w - 96, g.h - 40]] : [[g.w * .17, g.handY], [g.w * .83, g.handY]];

// The trail map: one node per stop, with the two branches that leave the current stop.
function trailMap(g, config, S) {
  const { w, h, phone } = g;
  const x0 = w / 2 - g.field / 2, mapY = h * (phone ? .45 : .46);
  const nodes = Array.from({ length: config.rounds }, (_, i) =>
    [x0 + i * g.field / (config.rounds - 1), mapY + Math.sin(i * 1.15) * (phone ? 22 : 44)]);
  const here = nodes[Math.min(S.round, nodes.length - 1)];
  // On wide screens the right margin leaves room for the skip button beside the lower sign.
  const reach = phone ? 78 : 120, spread = phone ? 26 : 0, edge = phone ? 80 : 140, right = phone ? 80 : 210;
  const signX = Math.min(w - right, Math.max(edge, here[0] + (phone ? 40 : 70)));
  const signs = [[signX - spread, mapY + reach], [signX + spread, mapY - reach]];
  return { x0, mapY, nodes, here, signs };
}

// The top edge of the walkable floor: a ledge under the crew that falls away on the right.
const floorEdge = ({ w, h, ground }) => [[-50, ground - 24], [w * .26, ground - 30], [w * .72, ground - 44], [w + 40, ground + h * .11]];
// Where the painted floor meets the backdrop at x.
function groundEdge(g, x) {
  const edge = floorEdge(g);
  for (let i = 1; i < edge.length; i++) {
    const [ax, ay] = edge[i - 1], [bx, by] = edge[i];
    if (x <= bx) return ay + (by - ay) * Math.max(0, (x - ax) / (bx - ax));
  }
  return edge.at(-1)[1];
}

function picture(face, variant, cost = 0) {
  const icon = document.createElement('canvas');
  icon.width = 112;
  icon.height = 50;
  icon.className = 'card-figure';
  icon.setAttribute('aria-hidden', 'true');
  face.prepend(icon);
  const iconLook = newLook();
  const frame = { viewport: { w: icon.width, h: icon.height }, reducedMotion: true, palette: paletteForIcons };
  iconLook.frame(icon.getContext('2d'), frame, variant, () => {
    iconLook.surface({ role: 'card-art', variant, cost, box: { x: 0, y: 0, width: 112, height: 50 },
      ...(typeof variant === 'number' && { contentRole: 'tool-' + variant }) });
  }, () => {});
  return icon;
}

// What a move does, read from the same rules the step runs, so the preview always matches.
function outcome(S, id) {
  const next = JSON.parse(JSON.stringify(S));
  window.GAME_RULES.apply(next, { id });
  return next;
}
const signed = (n) => n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : '\u00b10';
function span(parent, text, attrs = {}) {
  const el = document.createElement('span');
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.textContent = text;
  parent.append(el);
  return el;
}
// Each action carries a preview of its effect.
function preview(face, parts) {
  const line = hint(span(face, '', { class: 'move-preview', 'data-ga-preview': '' }), 'delta');
  parts.forEach(([text, key, value], i) => {
    if (i) line.append(' ');
    span(line, text, key ? { 'data-ga-delta': key, 'data-ga-value': value } : {});
  });
}

function subtitle(locale) {
  for (const heading of document.querySelectorAll('#mast h1, #ready h2')) {
    let line = heading.nextElementSibling;
    if (!line.matches('.run-subtitle')) {
      line = document.createElement('p');
      line.className = 'run-subtitle';
      line.dataset.gaCopy = 'subtitle';
      heading.after(line);
    }
    if (line.textContent !== locale.subtitle) line.textContent = locale.subtitle;
  }
}

export const opening = () => '';
export const underPressure = (S) => S.mode === 'fight' && S.hp <= heaviestHit(S);
export function view({ S, config, layout, status, t, locale, tutorial, button, label, stat, legal, cues, palette }) {
  paletteForIcons = palette;
  subtitle(locale);
  decorateShell();
  const g = geometry(layout);
  // The stop counter carries the final stop, so it describes the cleared-goal deadline.
  const round = document.querySelector('#stats .measure.round');
  if (round) {
    round.id = 'stop-count';
    document.querySelector('#stats [data-ga-meter="good"]')?.setAttribute('aria-describedby', 'stop-count');
  }
  if (status !== 'playing') { speak = null; return; }
  speak = createCast((value, where, options) => hint(label(value, where, options), 'speech'), cues, t, trailCast);
  if (S.mode === 'fight') {
    meter(stat(t('condition', S), { style: 'health', meter: { max: config.health[S.tier] + S.relic[1],
      threshold: 0, now: S.hp, key: 'hp', title: t('condition', { hp: '' }).trim(), warn: underPressure(S) ? '!' : '' } }), 'health');
  }
  if (S.relic.some(Boolean)) meter(stat(t('relics', { n: S.relic[0] + S.relic[1] })), 'relics');
  if (S.banked) meter(stat(t('trophies', { n: S.banked })), 'trophies');
  if (S.mode === 'fight') fight({ S, config, g, t, tutorial, button, label, legal });
  else if (S.mode === 'route') routes({ S, config, g, t, button, label, legal });
  else rewards({ S, g, t, locale, button, label, legal });
}

function fight({ S, config, g, t, tutorial, button, label, legal }) {
  const intent = S.encounter.intents[(S.beat + S.path) % 4];
  const cards = Array.from(legal).filter((id) => id.startsWith('card-'));
  const threat = content.require('hazard-' + intent).noun[document.documentElement.lang];
  hint(label(t('intent', { name: threat }), { x: g.right, y: g.ground - g.threatSize * 138 - 39 },
    { style: 'intent' }), 'intent');
  const piles = pilesAt(g);
  hint(label(String(Math.max(0, S.draw - cards.length)), { x: piles[0][0], y: piles[0][1] + (g.phone ? 4 : 34) },
    { style: 'stack', attrs: { 'aria-label': t('drawPile', { n: Math.max(0, S.draw - cards.length) }) } }), 'stack');
  hint(label(String(S.discard), { x: piles[1][0], y: piles[1][1] + (g.phone ? 4 : 34) },
    { style: 'stack', attrs: { 'aria-label': t('discardPile', { n: S.discard }) } }), 'stack');
  const correct = config.counters[intent];
  const step = g.phone ? Math.min(104, (g.w - 34) / cards.length) : Math.min(160, g.w * .125);
  cards.forEach((id, slot) => {
    const card = (Number(id.at(-1)) + S.encounter.hand + S.beat) % 4;
    const target = content.require('hazard-' + config.counters.indexOf(card)).noun[document.documentElement.lang];
    const noun = content.require('tool-' + card).noun[document.documentElement.lang];
    const face = button(id, noun, { x: g.w / 2 + (slot - (cards.length - 1) / 2) * step, y: g.handY, w: step - 9 },
      { style: 'playing-card', hot: tutorial && card === correct, sub: target,
        label: [noun, t('cardStrong', { name: target }), t('cardCost', { n: energyCost(card) })].join(', ') });
    surface(face, 'card', 'card', tutorial && card === correct ? 'coached' : 'available');
    picture(face, card, energyCost(card));
    const next = outcome(S, id);
    const parts = [];
    if (next.enemy !== S.enemy) parts.push(['\u26a0 ' + signed(next.enemy - S.enemy)]);
    if (next.hp !== S.hp) parts.push([t('condition', { hp: signed(next.hp - S.hp) }), 'hp', next.hp - S.hp]);
    if (next.good !== S.good) parts.push([t(quotaKey) + ' ' + signed(next.good - S.good), 'good', next.good - S.good]);
    preview(face, parts);
  });
  control(button('wait', t('waitCard'), { x: g.w - (g.phone ? 40 : 71), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' }));
}

function routes({ S, config, g, t, button, label, legal }) {
  const map = trailMap(g, config, S);
  hint(label(t('routeTitle'), { x: g.w / 2, y: g.handY }, { style: 'map-title' }), 'map-title');
  ['route-0', 'route-1'].filter((id) => legal.has(id)).forEach((id, i) => {
    const [x, y] = map.signs[i];
    const sign = button(id, t(i ? 'riskyRoute' : 'safeRoute'), { x, y, w: g.phone ? 86 : 150 }, { style: 'trail-sign' });
    surface(sign, 'card', 'route', 'available');
    picture(sign, i ? 'risky' : 'safe');
    preview(sign, [['\u26a0 ' + outcome(S, id).enemyMax]]);
  });
  control(button('wait', t('waitCard'), { x: g.w - (g.phone ? 40 : 70), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' }));
}

function rewards({ S, g, t, locale, button, label, legal }) {
  hint(label(t(S.lastResult ? 'rewardTitle' : 'lostReward'), { x: g.w * .5, y: g.handY - (g.phone ? 104 : 118) }, { style: 'intent' }), 'intent');
  const step = g.phone ? 120 : 170;
  ['draft-0', 'draft-1'].filter((id) => legal.has(id)).forEach((id, i) => {
    const upgrade = (S.round + S.path + i) % 4;
    const relic = S.round % 2 === 0;
    const copy = relic ? t(i ? 'toolGuard' : 'toolAttack') : t('cardBoost', { name: locale.objects[upgrade] });
    const face = button(id, copy, { x: g.w / 2 + (i - .5) * step, y: g.handY, w: step - 12 }, { style: 'playing-card reward' });
    surface(face, 'card', 'reward', 'available');
    picture(face, relic ? (i ? 'guard' : 'attack') : upgrade);
    const next = outcome(S, id), gain = (S) => S.relic[0] + S.relic[1] + S.deck.reduce((a, b) => a + b, 0);
    preview(face, [[signed(gain(next) - gain(S))]]);
  });
  control(button('wait', t('skipReward'), { x: g.w - (g.phone ? 40 : 70), y: g.h - (g.phone ? 36 : 66) },
    { object: false, style: 'idle' }));
}

const surface = (element, role, variant = role, state) => look.surface({ element, role, variant, state });
const hint = (element, variant) => look.hint({ element, role: 'intent', variant });
const meter = (element, variant) => look.meter({ element, role: 'condition', variant });
const control = (element) => surface(element, 'control');
const point = (x, y) => ({ x, y });

function decorateShell() {
  for (const element of document.querySelectorAll('#stage :is(#ready, #menu, #end)')) surface(element, 'panel');
  for (const element of document.querySelectorAll('#mast h1, #mast :is(.goal, .run-subtitle), #news')) surface(element, 'plate');
  for (const element of document.querySelectorAll('#stage button:not(.target)')) control(element);
  for (const element of document.querySelectorAll('#stage .measure')) meter(element, element.classList.contains('round') ? 'round' : 'readout');
}

function drawMap(g, config, S, time, motion) {
  const { x0, mapY, nodes, here, signs } = trailMap(g, config, S);
  look.surface({ role: 'route-map', polygon: [[x0 - 27, mapY - 95], [g.w - x0 + 28, mapY - 106],
    [g.w - x0 + 35, mapY + 104], [x0 - 42, mapY + 96]] });
  look.link({ role: 'route-line', points: nodes, state: 'trail' });
  look.link({ role: 'route-line', points: nodes.slice(0, S.round + 1), state: 'cleared' });
  for (const [i, [x, y]] of signs.entries()) {
    const bend = [(here[0] + x) / 2 + (i ? -18 : 18), (here[1] + y) / 2];
    look.link({ role: 'route-line', points: [here, bend, [x, y]], state: i ? 'risky' : 'safe' });
  }
  const phase = motion ? (Math.sin(time * 4) + 1) / 2 : 0;
  for (const [i, [x, y]] of nodes.entries()) {
    look.hint({ role: 'route-stop', at: point(x, y), state: i === S.round ? 'current' : i < S.round ? 'passed' : 'ahead', phase });
  }
}

const intents = ['wind', 'stone', 'dark', 'ledge'];
export function paint(c, { S, config, layout, p, time, motion, age, elapsed, effect, status, locale }) {
  const g = geometry(layout);
  const { w, h, ground, scale: k } = g;
  const map = S.mode === 'route' && status === 'playing';
  const cardY = g.handY;
  const frame = { viewport: { w, h }, time, reducedMotion: !motion, locale, palette: p };
  const backdrop = { role: 'expedition', bounds: { x: 0, y: 0, width: w, height: h }, layout: g, round: S.round, variant: art.scenery };
  look.frame(c, frame, [S.round > 12, status], () => {
    look.background({ ...backdrop, phase: 'fixed' });
    look.tile({ role: 'terrain', polygon: [...floorEdge(g), [w + 40, h], [-50, h]], layout: g, state: status });
    look.surface({ role: 'table', polygon: [[0, cardY - 66], [w, cardY - 84], [w, h], [0, h]], layout: g });
  }, () => {
    look.background({ ...backdrop, phase: 'ambient' });
    if (map) drawMap(g, config, S, time, motion);
    if (S.mode === 'fight' && status === 'playing') {
      for (const [index, [x, y]] of pilesAt(g).entries()) {
        look.surface({ role: 'card-stack', at: point(x, y), count: index ? S.discard : Math.max(0, S.draw - 4),
          size: g.phone ? .6 : 1.1 });
      }
    }

    const impact = motion && age > 25 && age < 620 ? Math.sin(Math.PI * Math.min(1, age / 620)) * 21 : 0;
    const animated = effect && age < 780;
    const pose = animated ? (effect.good ? S.mode === 'reward' ? 'celebrate' : 'work' : 'fail')
      : map && motion ? 'walk' : motion && Math.sin(time * 3) > .8 ? 'walk' : 'idle';
    const cast = [];
    const subjects = [];
    const drawCrew = (index, id, x, feet, height) => {
      const at = point(x, feet);
      const projected = look.entity({ role: 'crew', at, id, index, pose, size: height });
      const top = projected?.y ?? feet - height;
      const scale = height / 100;
      cast.push({ id, role: 'npc', x, y: top, height, state: pose, revision: S.turn, action: effect?.id });
      subjects.push({ id, kind: 'actor', layer: c.canvas, height,
        bounds: { x: x - 26 * scale, y: top - 4 * scale, width: 66 * scale, height: feet - top + 6 * scale },
        face: { x: x - 13 * scale, y: top, width: 30 * scale, height: 26 * scale },
        root: at, contact: { point: at, surface: point(x, Math.max(feet, groundEdge(g, x))) } });
    };
    if (!map) {
      drawCrew(0, 'scout', g.left - k * (g.phone ? 66 : 96), ground - k * 18, 100 * k);
      drawCrew(2, 'rope-handler', g.left + k * 9, ground - k * 12, 103 * k);
      drawCrew(1, 'lookout', g.left - k * 30, ground + k * 14, 128 * k);
      look.entity({ role: 'lead', at: point(g.left + k * (g.phone ? 47 : 105), ground + 22), size: k * .90,
        variant: art.actor, pose, offset: effect?.good ? impact : -impact * .4 });
    } else {
      drawCrew(0, 'lookout', w * (g.phone ? .16 : .14), cardY - (g.phone ? 70 : 72), 90 * k);
    }
    latest = { depth: depth(w * .4, ground), actors: cast };
    const intent = S.encounter.intents[(S.beat + S.path) % 4];
    const hazardAt = point(g.right, ground - 14);
    const threat = { x: hazardAt.x - g.threatSize * 102, y: hazardAt.y - g.threatSize * 123,
      width: g.threatSize * 204, height: g.threatSize * 123 };
    stage = { scene: (map ? 'map-' : 'trail-') + S.round + '-' + Math.round(w) + 'x' + Math.round(h), subjects,
      threat: !map && (S.mode === 'fight' || status !== 'playing') ? threat : null };
    const ceiling = Math.min(...cast.map(({ y }) => y)) - 8;
    speak?.({ S, time, age, width: w, actors: cast.map((actor) => ({ ...actor, y: Math.max(ceiling, actor.y - 18) })), palette: p, status });
    if (stage.threat) {
      look.entity({ role: 'hazard', at: hazardAt, box: threat, size: g.threatSize,
        variant: intent, state: intents[intent], kind: art.obstacle, contentRole: 'hazard-' + intent });
    }
    if (S.mode === 'fight' && status === 'playing') {
      const width = k * 132;
      for (const [x, value, maximum, state] of [[g.left, S.hp, config.health[S.tier] + S.relic[1], 'crew'],
        [g.right, S.enemy, S.enemyMax, 'hazard']]) {
        look.meter({ role: 'condition', box: { x: x - width / 2, y: ground + 23, width, height: 10 },
          value, range: [0, maximum], state });
      }
    }

    if (effect && elapsed >= 0) {
      const { id, good, from, mode, intent: previousIntent, tool } = effect;
      const target = mode === 'fight' && !good ? g.left : g.right;
      const terminal = status !== 'playing';
      const kind = terminal ? 'terminal-payoff' : mode !== 'fight' ? 'state-change' : from ? 'transfer' : 'contact';
      const at = point(target, ground - 70 * k);
      const event = presentation.event({ id: S.turn + '-' + id, kind, at,
        objectRole: 'hazard-' + previousIntent, ...(tool !== undefined && { sourceRole: 'tool-' + tool }),
        anchors: from ? { from } : {}, state: terminal ? status : good ? 'success' : 'mistake' });
      const cue = presentation.sample(event, elapsed, !motion);
      if (cue) look.effect(cue);
    }
  });
}
