import { drawWorld, kartWitness, layoutFor, noticeSpot } from './world.js';
import presentation from './presentation.js';
import { look } from './art-look.mjs';

const rules = window.GAME_RULES;
const controls = [
  ['brake', '◆'],
  ['drive', '▰'],
  ['boost', 'ϟ'],
];
const actionKeys = Object.fromEntries(Object.entries(presentation.keys).map(([key, id]) => [id, key]));
const crossesClock = (S, cost) => S.elapsed + cost > S.limit;
export const clockThreat = (S, legal) => legal.some(({ id }) =>
  crossesClock(S, rules.predict(S.sector, S.speed, S.charge, id).cost));

export function view({ S, config, layout, status, t, tutorial, button, label, stat, legal }) {
  const V = layoutFor(layout);
  const sectors = config.track.length;
  // The lap counts in the HUD; the current sector is the lit stretch of the map.
  const lap = Math.min(config.laps, Math.floor(S.round / sectors) + 1);
  stat(t('lap', { lap, laps: config.laps }), { style: 'round' });
  // The clock is a meter that fills toward the posted target. It warns while any move on offer
  // would run the time past the target, because that move ends the run.
  const moves = status === 'playing' ? [...legal].map((id) => ({ id, ...rules.predict(S.sector, S.speed, S.charge, id) })) : [];
  const short = moves.some(({ cost }) => crossesClock(S, cost));
  const target = S.limit / 1000;
  const clock = stat('', { style: 'time' });
  const name = document.createElement('span');
  name.textContent = t('clockName');
  name.dataset.gaMeterLabel = '';
  clock.append(name, ' ' + t('timer', S));
  Object.assign(clock.dataset, { gaMeter: 'clock', gaMin: 0, gaMax: target, gaThreshold: target,
    gaFail: 'above', gaLevel: short ? 'danger' : 'ok' });
  clock.style.setProperty('--level', Math.min(1, S.elapsed / S.limit).toFixed(3));
  look.meter({ role: 'readout', element: clock, state: short ? 'warning' : 'normal' });
  if (short) {
    const warn = document.createElement('b');
    warn.textContent = t('timeShort');
    warn.dataset.gaWarning = '';
    clock.append(warn);
  }
  // Boost charge is the row of cells on the cockpit, so the HUD keeps only lap, time and speed.
  stat(t('speed', S), { style: 'revs' });
  if (status !== 'playing') return;
  const split = (id) => {
    const { cost, slide } = moves.find((move) => move.id === id);
    const time = (cost / 1000).toFixed(2);
    return { key: 'clock', value: time, copy: t('split', { time }), slide };
  };

  const bend = S.sector.radius !== 0;
  // The map shows dry road, the lit sector and the dim sector ahead; only wet grip gets a word.
  const y = V.base - (V.phone ? V.compact ? 84 : 97 : 103);
  if (S.sector.wet) label(t('surfaceWet'), { x: V.w * (V.phone ? .25 : .24), y }, { style: 'road-chip wet' });
  if (S.next?.wet) label(t('nextWet'), { x: V.w * .76, y }, { style: 'road-chip forecast' });

  const taught = tutorial ? presentation.tutorial.steps[S.turn].action : '';
  for (const [row, route] of ['inside', 'wide'].entries()) {
    // Each lane row opens with its grip limit for this bend, so the speed choice sits beside the pedals.
    // The limit turns red while the kart is already faster than that lane can hold.
    const chip = label(t(route), { x: V.labelX, y: V.base + V.pitch * row }, { style: 'lane-label ' + route });
    if (bend) {
      const limit = rules.speedLimit(S.sector, row);
      const cap = document.createElement('b');
      cap.textContent = t('laneLimit', { limit: Math.floor(limit) });
      if (S.speed > limit) cap.dataset.over = '';
      chip.append(cap);
    }
    for (const [col, [pedal, symbol]] of controls.entries()) {
      const id = pedal + '-' + route;
      if (!legal.has(id)) continue;
      button(id, t(pedal), V.control(col, row), {
        symbol, style: 'pedal ' + pedal, hot: id === taught, split: split(id),
        label: t('lineAction', { line: t(route), pedal: t(pedal) }), key: actionKeys[id],
      });
    }
  }
  button('coast', t('coast'), V.coast, { symbol: '○', style: 'coast', key: actionKeys.coast, split: split('coast') });
}

// Move feedback hangs beside the waiting kart on open ground, never over the road or other copy.
export function feedbackAt(layout, S, w, h, avoid) {
  return noticeSpot(layoutFor(layout), S, w, h, avoid);
}

let priorLayout, projection;
export function paint(c, frame) {
  if (priorLayout !== frame.layout) {
    projection = layoutFor(frame.layout);
    priorLayout = frame.layout;
  }
  drawWorld(c, projection, frame.S, frame.p, frame);
}

window.__GA_ART_STAGE__ = () => ({ scene: 'circuit', subjects: [kartWitness()].filter(Boolean) });
window.__GA_LIFE__ = () => {
  const kart = kartWitness();
  if (!kart) return { actors: [] };
  const { id, role, state, x, y, height, revision, action } = kart;
  return { actors: [{ id, role, state, x, y, height, revision, action }] };
};
