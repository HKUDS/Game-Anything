import { drawStage, driveContact, floorPlan } from './stage.js';
import { content, look } from './art-look.js';
import { resolve } from './geometry.js';

for (const [role, selector] of [
  ['mast', '#mast h1, #mast .subtitle'], ['plate', '#mast .goal, #news'], ['panel', '#ready, #menu, #end'],
]) {
  for (const element of document.querySelectorAll(selector)) look.surface({ id: element.id, role, kind: 'panel', element });
}
for (const element of document.querySelectorAll('#settings button, #ready button, #menu button, #end button')) {
  look.hint({ id: element.id, role: 'control', state: element.hasAttribute('data-primary') ? 'primary' : 'ready', element });
}

export function skinMeter(element, label, { style, meter } = {}) {
  return look.meter({ id: meter?.key ?? style, role: 'readout', variant: style, kind: 'bar', element,
    value: meter?.now, range: [meter?.min ?? 0, meter?.max ?? 1], label,
    thresholds: meter?.threshold === undefined ? [] : [meter.threshold], state: meter?.warn ? 'warning' : 'normal' });
}

export const roundKey = 'bay';
export const quotaKey = 'quota';
export const winKey = 'allClear';
export const lossKey = 'timeOut';

const keys = {
  ArrowUp: 'move-n', KeyW: 'move-n', ArrowRight: 'move-e', KeyD: 'move-e',
  ArrowDown: 'move-s', KeyS: 'move-s', ArrowLeft: 'move-w', KeyA: 'move-w',
  Space: 'strike', KeyZ: 'cross-strike', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyX: 'dodge',
  KeyC: 'patch', KeyQ: 'wait', KeyV: 'preview-strike', KeyB: 'rewind', Digit1: 'fit-quick', Digit2: 'fit-long',
};
export const keyAction = (code) => keys[code];
export const actionInterval = (state, config) => state.mode === 'fight' && !state.enemy.rest && state.guide > 1 ? config.tickMs : 0;
export const opening = () => '';
const meaningfulNotices = new Set(['glanced', 'outOfReach', 'clipped', 'patched', 'previewed']);
export const showNotice = (S) => S.mode === 'fight' && meaningfulNotices.has(S.notice);

const moves = [
  ['move-w', 'moveW', '←'], ['move-n', 'moveN', '↑'], ['move-s', 'moveS', '↓'], ['move-e', 'moveE', '→'],
];
const readingNumber = (number) => Number(number.toFixed(1));

// Each move costs one beat; a move that also changes stamina, drives or the clock shows its own tag.
const glyphs = { hp: '♥', good: '✓', time: '◷' };
function preview(el, id, S, forecast, host) {
  const next = forecast(id);
  if (!next) return el;
  const changes = [['hp', next.hp - S.hp], ['good', next.good - S.good], ['time', next.time - S.time]];
  const shared = S.mode === 'fight' && next.time - S.time === -1;
  const own = changes.filter(([key, delta]) => delta && !(key === 'time' && shared));
  const refs = [shared && 'beat-cost', own.length && host?.id].filter(Boolean);
  if (refs.length) el.setAttribute('aria-describedby', refs.join(' '));
  if (!own.length) return el;
  const box = document.createElement('span');
  const state = own.some(([, delta]) => delta < 0) ? 'cost' : 'gain';
  box.className = 'preview ' + state;
  look.hint({ id: id + '-delta', role: 'delta', state, element: box, deltas: Object.fromEntries(own), targetId: id });
  (host ?? box).dataset.gaPreview = '';
  for (const [key, delta] of own) {
    const tag = document.createElement('span');
    tag.dataset.gaDelta = key;
    tag.dataset.gaValue = String(delta);
    tag.textContent = glyphs[key] + (delta > 0 ? '+' : '−') + Math.abs(delta);
    box.append(tag);
  }
  (host ?? el).append(box);
  return el;
}

export function view({ S, config, layout, status, t, locale, button: liveButton, label: liveLabel, stat, legal, forecast }) {
  const button = (id, text, at, options) => look.hint({
    id, role: 'control', variant: options.style.split(' ')[0], at, label: text,
    state: options.hot ? 'primary' : 'ready', element: liveButton(id, text, at, options),
  });
  const label = (text, at, options) => {
    const element = liveLabel(text, at, options);
    const [variant, state] = options.style.split(' ');
    const payload = { id: element.id || variant, variant, at, label: text, state: state || 'normal', element };
    return variant === 'bay-name' ? look.surface({ ...payload, role: 'plate', kind: 'panel', title: text })
      : look.hint({ ...payload, role: 'label' });
  };
  const plan = floorPlan(layout);
  const { cx, cy, tight, row, info, name, foot, dock } = plan;
  const tool = config.gear[S.gear];
  const fight = S.mode === 'fight';
  const lethal = fight ? S.hp <= S.enemy.damage : S.hp <= 2;
  stat(t('hp', S), { style: 'stamina', meter: { key: 'hp', title: t('stamina'), min: 0,
    max: S.hpMax, threshold: 0, now: S.hp, warn: lethal && '!' } });
  const limit = fight ? config.rooms[S.bay].limit : 20;
  stat(t('beats', S), { style: 'beats', meter: { key: 'time', title: t('time'), min: 0,
    max: limit, threshold: 0, now: S.time, warn: S.time <= 4 && '!' } });
  if (status !== 'playing') return;

  label(fight ? locale.rooms[S.bay] : t('bench'), name, { style: 'bay-name' });
  if (!fight) {
    for (const [index, gear] of ['quick', 'long'].entries()) {
      const x = cx + (index ? 1 : -1) * (tight ? 79 : 144);
      preview(button('fit-' + gear, t(gear), { x, y: cy + 73, w: tight ? 143 : 208 }, {
        style: 'fitting', hot: gear === 'long', sub: t(gear + 'Stat'),
      }), 'fit-' + gear, S, forecast);
    }
    label(t('benchHint'), { x: cx, y: cy + 140 }, { style: 'bench-hint' });
    button('wait', t('wait'), dock(2), { style: 'command idle', object: false });
    return;
  }

  const e = S.enemy;
  const straight = resolve(config.slots, tool, e, S.x, S.y, 0);
  const cross = resolve(config.slots, tool, e, S.x, S.y, 1);
  const reading = S.ceremony ?? (S.previewed ? S.reading : null);
  const warned = e.stance === 'warn';
  label(warned ? '⚠ ' + e.clock : '◆ ' + e.left, info[0], {
    style: 'drive-label' + (warned ? ' warning' : ''),
    attrs: { 'aria-label': t(warned ? 'warn' : e.rest ? 'practice' : 'open', e) },
  });
  const values = { torque: readingNumber(straight.net), cross: readingNumber(cross.net),
    need: (e.sign < 0 ? '−' : '+') + readingNumber(straight.limit) };
  const comparison = config.slots.K4.comparison;
  const driveName = content.require('drive').noun[document.documentElement.lang];
  const readout = label(reading ? t('netRead', { value: readingNumber(reading.net), limit: readingNumber(reading.limit) })
    : straight.contact ? t(e.aim ? 'force' : 'singleForce', { ...values, comparison: e.sign < 0 ? '<' : comparison })
      : S.turn <= 2 || showNotice(S) ? '—' : t('reach'),
  info[1], { style: 'torque', attrs: { id: 'strike-forecast', 'aria-label': driveName } });
  readout.setAttribute('aria-label', [driveName, readout.textContent].join(' '));

  for (const [i, [id, key, arrow]] of moves.entries()) {
    if (!legal.has(id)) continue;
    preview(button(id, arrow, dock(i), { style: 'direction', label: t(key), object: false }), id, S, forecast);
  }

  if (legal.has('strike')) {
    const target = button('strike', t('strike'), driveContact(plan), { style: 'strike drive-contact', hot: !S.guide });
    target.setAttribute('aria-keyshortcuts', 'Space');
    preview(target,
      'strike', S, forecast, readout);
  }
  if (legal.has('cross-strike')) preview(button('cross-strike', t('crossStrike'), { x: row.xs[1], y: row.y },
    { style: 'command cross' }), 'cross-strike', S, forecast);
  if (legal.has('dodge')) preview(button('dodge', t('dodge'), { x: row.xs[2], y: row.y },
    { style: 'command dodge', hot: S.guide === 1, object: false }), 'dodge', S, forecast);
  button('wait', t('wait'), { x: row.xs[3], y: row.y }, { style: 'command idle', object: false });
  const accessory = ['preview-strike', 'rewind', 'fit-long', 'fit-quick', 'patch'].find((id) => legal.has(id));
  if (accessory) {
    const key = ({ 'preview-strike': 'preview', 'fit-long': 'long', 'fit-quick': 'quick' })[accessory] ?? accessory;
    preview(button(accessory, t(key, S), dock(4), { style: 'command accessory', object: accessory.startsWith('fit-') }),
      accessory, S, forecast);
  }
  if (accessory !== 'patch' && legal.has('patch')) preview(button('patch', t('patch', S), foot.hint, {
    style: 'command patch', object: false,
  }), 'patch', S, forecast);
  const cost = label('◷', foot.cost, { style: 'beat-cost', attrs: {
    id: 'beat-cost', 'data-ga-preview': '', 'aria-label': t('beatCost') + ' −1',
  } });
  const tag = document.createElement('span');
  tag.dataset.gaDelta = 'time';
  tag.dataset.gaValue = '-1';
  tag.textContent = '−1';
  look.hint({ id: 'beat-delta', role: 'delta', state: 'cost', element: tag, deltas: { time: -1 } });
  cost.prepend(tag, ' ');
}

export function paint(ctx, frame) { drawStage(ctx, frame); }
