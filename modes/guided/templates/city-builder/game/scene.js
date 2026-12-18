import { depth } from './cast.js';
import { content, look, presentation, settings } from './art-look.js';
import { actOf, districtFailed, focusDistrict, routeLabel, townLayout } from './camera.mjs';

export const winKey = 'townWin';
export const lossKey = 'townLoss';
export const quotaKey = 'familyLabel';
export const roundKey = 'season';
export const opening = ({ t }) => t('watchWater');

const fast = new URLSearchParams(location.search).has('fast');
const model = window.GAME_RULES;
const offset = ([x, y], dx, dy) => [x + dx, y + dy];
const mark = ([x, y], w) => ({ x, y, w });
const dispatchPoint = (g, lot, height) => offset(lot.center,
  (g.phone ? 0 : height < 600 ? -148 : -59) * g.size, (g.phone ? 62 : 44) * g.size);

const surface = (element, role) => look.surface({ element, role });
const hint = (element, role, state = 'normal', variant = '') => look.hint({ element, role, state, variant });
const readout = (element) => look.meter({ element, role: 'readout',
  state: element.dataset.gaLevel === 'danger' ? 'warning' : 'normal' });

function facts(parent, copy, rate, delta) {
  const preview = document.createElement('span');
  preview.className = 'facts';
  preview.dataset.gaPreview = '';
  const value = document.createElement('span');
  value.textContent = copy;
  preview.append(value);
  const impact = document.createElement('span');
  impact.className = 'impact';
  impact.dataset.gaDelta = 'selectedPeak';
  impact.dataset.gaValue = String(delta);
  impact.textContent = (delta >= 0 ? '+' : '') + delta;
  impact.title = rate;
  preview.append(impact);
  parent.append(preview);
  const limit = document.createElement('span');
  limit.className = 'slot';
  limit.dataset.gaLimit = '1/1';
  limit.textContent = '1/1';
  parent.append(limit);
}

function drawOverview(S, status, t, active, districts) {
  const map = document.querySelector('#town-map');
  const plan = map.querySelector('.town-plan');
  if (!plan.childElementCount) {
    for (const i of districts.keys()) {
      const node = document.createElement('span');
      node.style.gridColumn = String(Math.floor(i / 2) + 1);
      node.style.gridRow = i % 2 ? '1' : '2';
      plan.append(node);
    }
  }
  const live = S.current || S.lastRun;
  map.dataset.lowClosed = String(live?.low === false);
  map.dataset.ridgeClosed = String(live?.ridge === false);
  const act = t('townAct' + (actOf(Math.min(S.round, 9)) + 1));
  map.querySelector('figcaption').textContent = act;
  map.setAttribute('aria-label', t('overview', { act, good: S.good, total: S.target, district: active + 1 }));
  for (const [i, node] of [...plan.children].entries()) {
    const served = S.lots[i].filter((lot) => lot.served).length;
    node.dataset.state = status === 'lost' && districtFailed(districts, S.lots, i, S.lastFailure) ? 'missed' :
      served ? 'settled' : 'open';
    node.toggleAttribute('data-active', i === active);
  }
}

export function view({ S, config, layout, status, t, locale, button, label, stat, legal }) {
  const { w, h, phone } = layout;
  const active = focusDistrict(S, status, config.districts);
  const g = townLayout(layout, active);
  drawOverview(S, status, t, active, config.districts);
  document.querySelector('.subtitle').textContent = t('subtitle');
  document.querySelector('#ready #rules').hidden = true;
  const details = document.querySelector('#desk');
  details.querySelector('summary').textContent = t('details');
  details.hidden = status !== 'playing';
  const history = document.querySelector('#history');
  history.querySelector('summary').textContent = t('history');
  if (status === 'playing') history.open = false;
  if (document.documentElement.dataset.gaState === 'ready') details.open = false;
  for (const element of document.querySelectorAll('#mast :is(h1,.subtitle,.goal)')) surface(element, 'mast');
  for (const element of document.querySelectorAll('#ready,#end,#menu')) surface(element, 'panel');
  const menu = document.querySelector('#menu');
  menu.onkeydown = (event) => {
    if (event.key === 'Tab') {
      const buttons = [...menu.querySelectorAll('button')];
      if (document.activeElement !== buttons[Number(!event.shiftKey)]) return;
      event.preventDefault();
      buttons[Number(event.shiftKey)].focus();
    }
  };
  for (const element of document.querySelectorAll('#settings button,.ga-menu button')) hint(element, 'control', 'ready');
  surface(document.querySelector('#news'), 'plate');
  readout(document.querySelector('#stats .round'));
  const score = readout(document.querySelector('#stats [data-ga-meter="good"]'));
  const clock = document.querySelector('#stats .round');
  clock.id = 'district-clock';
  score.setAttribute('aria-describedby', clock.id);
  const allowance = config.tiers[S.tier].misses;
  hint(stat(t('missed', { bad: S.bad, max: allowance }), { style: 'misses' }), 'label');

  if (status !== 'playing') return;

  const permit = config.districts[S.round];
  const P = config.permits[permit.permits[S.window]];
  const peakMax = model.round(config.slots.K4.parameters.rateLimit * P.limit * config.tiers[S.tier].headroom);
  const peak = S.selectedPeak;
  readout(stat(S.stage ? t('routeStatus', { rate: t('rate'), peak, limit: peakMax }) : t('limitStatus', { limit: peakMax }),
    { style: 'rate', meter: { max: 40, threshold: peakMax, now: peak, key: 'selectedPeak', title: t('rateLabel'), fail: 'above',
      warn: S.current && !S.current.served ? t('risk') : '' } }));
  const isReady = document.documentElement.dataset.gaState === 'ready';
  if (isReady) return;

  const panel = document.querySelector('#brief');
  const heading = t('phase', { title: locale.districtNames[S.round], address: S.window + 1, total: permit.permits.length });
  let note = t('act' + (actOf(S.round) + 1));
  const current = S.current;
  const last = S.lastRun;
  if (permit.rest && S.window === 0 && !S.forecastUsed) {
    note = t('rest' + permit.rest[0].toUpperCase() + permit.rest.slice(1));
  }
  if (P.plan === 'site' && S.stage === 1) {
    const site = model.route(S) === model.names.firstSite ? 'left' : 'right';
    note = t('path', { upstream: t('upstream'), site: t(site) });
  }
  if (S.round === 4 && S.window === 0 && !current) note = t('crossingLesson');
  if (S.notice === 'alternateReport' && last?.beforeLow === false && last.beforeRidge) {
    note = t('firstDetour');
  } else if (S.notice === 'expansionReport' && last) {
    note = t('tally', last) + ' · ' + t(last.low ? 'crossingOpen' : 'crossingClosed') + ' / ' + t(last.ridge ? 'ridgeOpen' : 'ridgeClosed');
  } else if (S.rehearsal && P.plan === 'site') {
    const burst = S.rehearsal.bursts[0];
    note = P.diversion ? t('junctionReplay', { held: model.round(burst.captured), diverted: model.round(burst.diverted) })
      : t('routingReplay', { held: model.round(burst.captured), excess: model.round(burst.excess) });
  } else if (P.deadline) {
    const deadline = model.round(model.predict(S).deadline);
    note = current?.onTime ? t('bothPulses', { first: model.round(current.bursts[0].rate), second: model.round(current.bursts[1].rate) })
      : t('pulseDeadline', { deadline });
  } else if (current?.capacity) {
    note = t('ledger', { stored: model.round(current.stored), capacity: current.capacity, release: model.round(current.release) });
    if (P.diversion) note += ' · ' + t('excessRoute', { excess: t('excess') });
  }
  panel.firstElementChild.textContent = heading;
  panel.lastElementChild.textContent = note;

  const picks = [...legal].filter((id) => id !== 'wait');
  const compact = !phone && w < 1010;
  const width = phone ? Math.min(163, (w - 46) * .5) : compact ? Math.min(185, w * .55 - 185) : 235;
  const center = compact ? w * .45 : w * .5;
  const y = h - (phone ? 92 : compact ? 42 : 48);
  const objects = document.querySelector('#objects');
  delete objects.dataset.routeFocus;
  const mapWidth = Math.min(phone ? 112 : 196, 84 * g.size - 14);
  const stop = ([x, y]) => [Math.max(mapWidth / 2 + 4, Math.min(w - mapWidth / 2 - 4, x)), y];
  const lot = g.lots[active];
  const signs = [];
  for (const [i, id] of picks.entries()) {
    const route = S.stage === 0;
    const planning = S.stage === 1;
    const forecast = model.predict(S, route ? id : S.road, planning ? id : id === 'preview' ? S.plan : undefined);
    const after = model.round(forecast.peak);
    const { coefficient, exposed, input } = model.survey(S, id);
    let summary = route ? t('routeFact', { coef: Math.round(coefficient * 100) / 100, area: model.round(exposed), input })
      : t('actionForecastLimit', { peak: after, limit: model.round(forecast.limit), served: forecast.served });
    if (planning && P.plan === 'clock') summary = forecast.deadline
      ? t('timedDuration', { duration: model.round(forecast.bursts[0].duration), deadline: model.round(forecast.deadline), peak: after })
      : t('duration', { duration: model.round(forecast.bursts[0].duration), peak: after });
    if (id === 'preview' || id === 'undo') summary = t('actionForecast', { peak: after, limit: peakMax });
    const title = t(id === 'zone-basin' && P.plan === 'release' ? 'store-hold' : id, { store: t('store') });
    const at = route ? roadTap(g, lot, id === 'road-low' ? 1 : -1)
      : planning ? plansAt(g, lot)[i] : offset(lot.center, 0, -51 * g.size);
    const el = hint(button(id, title, mark(stop(at), mapWidth), { hot: i === 0 && S.stage < 2,
      style: 'project map-project', label: title + '. ' + summary }), 'control', i === 0 && S.stage < 2 ? 'primary' : 'ready', id);
    if (route) {
      const focus = () => { objects.dataset.routeFocus = id.slice(5); };
      const blur = () => { if (document.activeElement !== el && !el.matches(':hover')) delete objects.dataset.routeFocus; };
      el.addEventListener('focus', focus);
      el.addEventListener('pointerenter', focus);
      el.addEventListener('blur', blur);
      el.addEventListener('pointerleave', blur);
    }
    const activeAfter = id === 'preview' ? peak : after;
    facts(el, summary, t('rateLabel'), model.round(activeAfter - peak));
    const x = center + (picks.length === 1 ? 0 : (i ? 1 : -1) * (width / 2 + 8));
    signs.push([id, title, { x, y, w: width }, title + '. ' + summary]);
  }
  const done = S.stage === 2;
  const dispatch = t(done ? 'deliver' : 'pass');
  const departure = dispatchPoint(g, lot, h);
  hint(button('wait', dispatch, mark(stop(departure), mapWidth),
    { hot: done, style: 'dispatch map-dispatch' }), 'control', done ? 'primary' : 'ready');
  signs.push(['wait', dispatch, { x: phone ? w * .5 : w - (compact ? 105 : 128), y: phone ? h - 26 : y, w: compact ? 150 : 169 }]);
  for (const [id, title, at, name] of signs) {
    const mirror = button(id, title, at, { style: 'map-mirror', label: name, object: false });
    mirror.dataset.cityMirror = id;
    delete mirror.dataset.gaAction;
  }
  const live = S.current || S.lastRun;
  if (S.stage > 0) {
    for (const [name, key, point] of [['crossing', 'low', g.low], ['ridge', 'ridge', g.ridge]]) {
      const closed = live && !live[key];
      const text = t(name + (closed ? 'Closed' : 'Open'));
      hint(label(text, routeLabel(point, w, h, phone, key),
        { style: 'route-sign', attrs: { 'aria-label': content.require('city-crossing').noun[document.documentElement.lang] +
          ' · ' + text } }), 'label', closed ? 'warning' : 'normal', name);
    }
  }
  if (S.notice === 'expansionReport' && S.lastRun?.round === active) {
    const { round, before, after } = S.lastRun;
    const at = offset(g.lots[round].center, 0, 49 * g.size);
    readout(label(before + ' → ' + after, mark(at, 70), { style: 'site-tally', attrs: { 'aria-label': t('tally', S.lastRun) } }));
  }
}

function channel(g) {
  const knots = [[-.43,.64],[.04,.71],[.11,.80],[.159,.97],[.26,1.14],[.44,1.22],
    [.61,1.18],[.78,1.06],[.93,1.09],[1.11,1.23],[1.25,1.32]].map(([u,v]) => g.p(u,v));
  return knots.slice(1).flatMap(([x,y], i) => Array.from({ length: 8 }, (_, j) => {
    const [a,b] = knots[i], f = (j + 1) / 8;
    return [a + (x - a) * f, b + (y - b) * f];
  }));
}

const routeOptions = [[1, 'low'], [-1, 'ridge']];
const route = (g, side, end) => [g.hall, g.p(.12, side * .45), g.p(.159, side * .97),
  g.p(.42, side * .97), g.p(end, side * .96)];
const roadTap = (g, lot, side) => g.phone
  ? offset(lot.center, side * 55 * g.size, -30 * g.size)
  : offset(lot.center, 30 * g.size, side * 50 * g.size);
const branch = (g, lot, side) => [g.p(lot.u + .042, side * .96), roadTap(g, lot, side),
  offset(lot.center, 0, 12 * g.size)];
const plansAt = (g, lot) => [-1, 1].map((side) => offset(lot.center, side * (g.phone ? 42 : 57) * g.size, -5 * g.size));
const road = (points, width, state, variant) => look.link({ role: 'city-road', points, width, state, variant });
const prop = (at, size, variant, lit = true) => look.entity({ role: 'city-building', at, size, variant, state: lit ? 'lit' : 'unlit' });
const tile = ([x, y], s, kind, active, elevation) => look.tile({ role: 'city-lot', at: [x, y], size: s,
  footprint: [[x-51*s,y-20*s],[x+40*s,y-23*s],[x+51*s,y+20*s],[x-42*s,y+23*s]],
  state: active ? 'active' : 'resting', kind, elevation });

function district(g, S, i, active, focus, add) {
  const lot = g.lots[i], s = g.size;
  const rows = S.lots[i].filter(({ households }) => households);
  const served = rows.filter(({ served }) => served);
  if (!rows.length && !active) {
    const field = offset(lot.center, 0, 2 * s);
    add(field, () => prop(field, s * 1.3, i % 3 ? 'orchard' : 'garden'));
    return;
  }
  const links = new Set(rows.map(({ road }) => road));
  if (active && S.road) links.add(S.road);
  for (const [side, name] of routeOptions) {
    const connected = links.has('road-' + name);
    if (connected || active) road(branch(g, lot, side), (connected ? 9 : focus === name ? 6 : 2.6) * s,
      connected ? 'open' : 'planned', name);
  }
  tile(lot.center, s * 1.12, rows.length ? 'homes' : 'empty', active, i % 3);
  const plan = active && model.config.permits[model.config.districts[i].permits[S.window]].plan;
  if (plan && S.stage === 1) {
    const choices = plansAt(g, lot), side = S.road === 'road-low' ? 1 : -1;
    const upstream = Number(model.route(S) !== model.names.firstSite);
    if (plan === 'site') road([roadTap(g, lot, side), choices[upstream], lot.center], 3.5 * s, 'planned', side === 1 ? 'low' : 'ridge');
    choices.forEach((point, n) => tile(point, .49 * s, plan === 'site' ? 'basin' : 'empty', plan !== 'site' || n === upstream, n));
  }
  const variants = ['front', 'row', 'tower', 'workshop'];
  const building = (dx, dy, scale, variant, lit) => {
    const at = offset(lot.center, dx * s, dy * s);
    add(at, () => prop(at, scale * s, variant, lit));
  };
  if (rows.length) {
    const primary = served[0] ?? rows[0];
    const variant = primary.plan === 'zone-compact' ? 'row' : primary.plan === 'zone-basin' ? 'workshop' : variants[i % 4];
    building(0, 7, 2.12, variant, Boolean(primary.served));
    for (let j = 1; j < rows.length; j++) {
      building(j % 2 ? 35 : -35, j < 3 ? -24 : 19, j < 3 ? .96 : .76,
        variants[(i + j + 1) % variants.length], Boolean(rows[j].served));
    }
    if (rows.some(({ plan }) => /basin|store|site/.test(plan))) tile(offset(lot.center, 44 * s, 21 * s), s * .43, 'basin', false, i % 3);
  } else if (active) building(2, 1, 1.2, 'fence');
  if (active && S.current) {
    const controls = model.actions({ ...S, stage: 1 }).filter(({ id }) => id !== 'wait');
    const chosen = Math.max(0, controls.findIndex(({ id }) => id === S.plan));
    const point = plansAt(g, lot)[chosen];
    const holdsWater = S.current.capacity > 0;
    tile(point, .62 * s, holdsWater ? 'basin' : 'homes', true, chosen);
    add(point, () => prop(point, holdsWater ? .9 * s : 1.16 * s,
      holdsWater ? 'workshop' : S.plan === 'zone-compact' ? 'row' : 'front', Boolean(S.current.served)));
  }
  building(-46, 20, .8, i % 2 ? 'tree' : 'fence');
  if (active) {
    building(46, 31, .88, 'yard');
    if (i > 2) building(-36, -25, .98, i > 6 ? 'workshop' : 'row');
  }
}

function streets(g, built, add) {
  const s = g.size;
  const end = Math.min(1.10, .29 + Math.floor(built / 2) * .162);
  const walk = [g.p(-.08,-.23), g.hall, g.p(.26,.05), g.p(.46,.03), g.p(.68,-.07), g.p(.90,.03), g.p(1.13,0)]
    .filter((_, i) => i < Math.min(7, 3 + Math.ceil(built / 2)));
  road(walk, 15 * s, 'open', 'street');
  for (let i = 0; i < 9; i++) {
    const u = .25 + i * .101;
    if (u <= end) road([g.p(u,-.94), g.p(u + .045,-.11), g.p(u + .075,.03)], 7 * s, 'open', 'street');
  }
  for (const [u,v,kind,scale] of [
    [.019,-.41,'front',1.64],[.112,.43,'workshop',1.45],[.11,-.52,'row',1.35],
    [.31,-1.13,'tree',1.8],[.42,-1.2,'orchard',1.5],[.66,-1.26,'orchard',1.8],
    [.39,1.28,'tree',2.1],[.62,1.36,'tree',1.65],[.90,1.31,'tree',2.05],
    [.18,1.25,'yard',1.45],[.53,1.38,'fence',1.63],[.98,-1.15,'tree',1.75],
  ]) {
    const at = g.p(u,v);
    add(at, () => prop(at, scale * s, kind));
  }
  const hall = g.hall;
  add(hall, () => prop(hall, 1.84 * s, 'depot'));
  for (let i = 0; i < built; i++) {
    const lot = g.lots[i];
    if (i % 2 || built >= 6) {
      const at = g.p(lot.u + .066, i % 2 ? -.92 : .81);
      add(at, () => prop(at, (i > 5 ? 1.20 : .93) * s, i > 5 ? 'tower' : 'yard'));
    }
  }
  return walk;
}

function along(points, phase) {
  const sections = points.slice(1).map(([x,y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let remaining = phase * sections.reduce((a,b) => a + b, 0);
  for (let i = 0; i < sections.length; i++) {
    const len = sections[i];
    if (remaining <= len || i === sections.length - 1) {
      const [x,y] = points[i], [nx,ny] = points[i+1], f = len ? remaining / len : 0;
      return { at: [x + (nx - x) * f, y + (ny - y) * f], angle: Math.atan2(ny - y, nx - x) };
    }
    remaining -= len;
  }
}

function traffic(g, points, phase, add, vehicle, variant, state) {
  const { at, angle } = along(points, phase);
  add(at, () => look.entity({ role: vehicle ? 'city-vehicle' : 'city-worker', at, size: g.size * (vehicle ? 1.21 : 22),
    variant, facing: vehicle ? angle : Math.cos(angle) < 0 ? -1 : 1, state }));
}

let crew = [];
let yard;
window.__GA_ART_STAGE__ = () => ({ scene: 'district', subjects: crew.map(({ subject }) => subject) });
window.__GA_LIFE__ = () => ({ actors: crew.map(({ life }) => life), ...(yard && { depth: yard }) });

function surveyCrew(layer, g, lot, effect, age, S) {
  const [hx, hy] = lot.center;
  const size = 31 * g.size;
  const feet = hy + 43 * g.size;
  const recent = effect && age >= 0 && age < 720;
  crew = ['surveyor', 'courier'].map((id, i) => {
    const x = hx + (i ? 1 : -1) * 45 * g.size;
    const y = feet - size;
    const state = recent ? (!effect.good ? 'fail' : effect.id === 'wait' ? 'celebrate' : 'work') : 'idle';
    look.entity({ role: 'city-worker', at: [x, feet], size, variant: id, state, facing: i ? -1 : 1 });
    return {
      subject: { id, kind: 'actor', layer, height: size,
        bounds: { x: x - size * .3, y, width: size * .63, height: size + 1 },
        face: { x: x - size * .11, y: y + size * .03, width: size * .31, height: size * .26 },
        root: { x, y: feet }, contact: { point: { x, y: feet }, surface: { x, y: feet } } },
      life: { id, role: 'npc', x, y, height: size, state, revision: S.turn, action: effect?.id ?? '' },
    };
  });
  yard = depth(hx, feet);
}

let still, camera, lastEffect;
const anchor = ([x, y]) => ({ x, y });

function decisionPresentation(g, S, status, effect, age, moving, districtIndex) {
  if (!effect) return null;
  let kind, at, cueId, deltas, anchors;
  let state = effect.good ? 'accepted' : 'failed';
  let objectRole = 'city-building';
  const wait = effect.id === 'wait';
  const lot = g.lots[wait ? S.lastRun?.round ?? districtIndex : districtIndex];
  at = lot.center;
  if (status !== 'playing') {
    kind = 'terminal-payoff';
    state = status;
    at = g.lots[districtIndex].center;
    cueId = 'verdict';
  } else if (wait && S.lastRun?.served) {
    kind = 'transfer';
    at = offset(lot.center, 0, 29 * g.size);
    cueId = 'served';
    deltas = { served: S.lastRun.served };
    anchors = { from: anchor(g.hall) };
    if (moving) age -= 336; // The real cart finishes at phase 1 before the payoff mark.
  } else if (!effect.good) {
    kind = 'rejected-action';
    if ((wait ? S.lastRun : S.current)?.low === false) {
      objectRole = 'city-crossing';
      cueId = 'limit';
      at = g.p(lot.u + .045, 1.06);
    }
  } else if (effect.id !== 'preview' && effect.id !== 'undo') {
    kind = 'state-change';
  }
  if (!kind) return null;
  const event = presentation.event({ id: 'city-project-response-' + S.turn, kind, state, objectRole, cueId, deltas,
    anchors, at: anchor(at) });
  // The static mark follows the settled decision until the next action or reset.
  return presentation.sample(event, moving ? age : 0, !moving);
}

export function paint(c, { S, p, layout, time, motion, status, effect, age, revealAge }) {
  const { w, h, dpr } = layout;
  const stage = document.querySelector('#stage');
  const focus = document.querySelector('#objects').dataset.routeFocus;
  const moving = motion && !fast;
  const playing = status === 'playing';
  const districtIndex = focusDistrict(S, status, model.config.districts);
  const elapsed = effect?.id === 'wait' ? age : Infinity;
  const cue = elapsed >= 0 && elapsed < 820 && moving;
  if (effect !== lastEffect) {
    lastEffect = effect;
    const from = effect?.id === 'wait' ? S.lastRun?.round ?? Math.max(0, S.round - Number(effect.newRound)) : districtIndex;
    camera = { from, to: districtIndex };
  }
  const pan = moving && camera?.from !== camera?.to ? (elapsed - 820) / 590 : 1;
  const g = townLayout(layout, camera?.from ?? districtIndex, districtIndex, pan);
  const response = decisionPresentation(g, S, status, effect, revealAge, moving, districtIndex);
  stage.toggleAttribute('data-arriving', cue);
  stage.toggleAttribute('data-panning', pan < 1);
  if (!moving && still?.focus === focus && still?.state === S && still.turn === S.turn &&
      still.w === w && still.h === h && still.dpr === dpr && still.response === response?.id) return;
  still = moving ? null : { state: S, turn: S.turn, w, h, dpr, focus, response: response?.id };
  const t = moving ? time : 0;
  const size = g.size, points = channel(g);
  const weatherDistrict = Math.min(S.round, g.lots.length - 1);
  const permit = model.config.permits[model.config.districts[weatherDistrict].permits[S.window]];
  const forecast = playing && !cue && S.road ? S.current || model.predict(S) : null;
  const live = forecast || S.lastRun;
  const opened = S.lots.filter((rows) => rows.some(({ served }) => served)).length;
  const storm = settings.weather && weatherDistrict === 4;
  const wet = settings.weather && (storm || permit.ambient > 0 || S.stage === 2);
  const shown = cue ? camera?.from ?? districtIndex : districtIndex;
  const lot = g.lots[shown];
  look.frame(c, { viewport: { w, h }, time: t, reducedMotion: !moving, palette: p, ...settings },
    [g.phone, storm], () => {
    look.background({ role: 'city-terrain', bounds: { x: 0, y: 0, width: w, height: h }, horizon: g.top,
      size, variant: g.phone ? 'portrait' : 'wide', storm });
  }, () => {
    const queue = [], add = (at, draw) => queue.push({ y: at[1], draw });
    look.link({ role: 'city-channel', points, size, state: 'bed' });
    look.link({ role: 'city-channel', points, size, state: 'current' });
    const end = Math.min(1.22, lot.u + .22);
    for (const [side, name] of routeOptions) {
      const open = !live || live[name], path = route(g, side, end);
      road(path, 16 * size, 'open', name);
      const junction = g.p(lot.u + .045, side * .96);
      if (!open) {
        road([g.p(lot.u - .005, side * .96), g.p(lot.u + .10, side * .96)], 16 * size, 'closed', name);
        look.hint({ role: 'city-cutoff', at: junction, size });
      } else {
        const shifted = motion ? t * .085 : 0;
        for (let i = 0; i < (opened > 3 ? 2 : 1); i++) {
          const phase = .22 + .76 * ((shifted + i * .47 + (side > 0 ? .35 : .03)) % 1);
          traffic(g, path, phase, add, true, i ? 'freight-two' : 'freight', 'rolling');
        }
      }
    }
    const walk = streets(g, opened, add);
    for (let i = 0; i < Math.min(7, 2 + opened); i++) {
      const phase = (t * .108 + .13 + i * .217) % 2;
      const path = phase < 1 ? walk : walk.slice().reverse();
      traffic(g, path, phase % 1, add, i % 4 === 3, i % 2 ? 'courier' : 'surveyor', 'work');
    }
    const localRoad = [dispatchPoint(g, lot, h), offset(lot.center, -14 * size, 47 * size),
      offset(lot.center, 35 * size, 42 * size), offset(lot.center, 72 * size, 35 * size)];
    road(localRoad, 11 * size, 'open', 'street');
    if (!live || live.ridge || live.low) traffic(g, localRoad, .40 + Math.sin(t * 1.28) * .30, add, true, 'cart', 'rolling');
    for (let i = 0; i < g.lots.length; i++) district(g, S, i, playing && !cue && S.round === i, focus, add);
    const crossing = g.p(lot.u + .045, 1.06);
    if (live && !live.low) look.effect({ role: 'city-watermark', at: crossing, size: size * 1.4, state: 'flooded' });
    look.entity({ role: 'city-crossing', at: crossing, size: size * 1.13, facing: g.phone ? Math.PI / 2 : 0,
      state: live && !live.low ? 'flooded' : 'clear' });
    if (live && !live.low) look.hint({ role: 'city-cutoff', at: crossing, size });
    queue.sort((a,b) => a.y - b.y).forEach(({ draw }) => draw());
    surveyCrew(c.canvas, g, lot, effect, age, S);
    if (forecast) {
      const side = S.road === 'road-low' ? 1 : -1;
      const tap = roadTap(g, lot, side);
      const shut = !forecast[side === 1 ? 'low' : 'ridge'];
      look.effect({ role: 'city-watermark', at: tap, size: size * Math.min(1.65, .35 + forecast.peak / forecast.limit),
        state: shut ? 'flooded' : 'overflow' });
      if (shut) look.hint({ role: 'city-cutoff', at: tap, size: size * 1.2 });
    }
    for (const [x, y, s] of [[-.02, .97, 2.35], [1.02, .99, 2.85]]) prop([x * w, y * h], size * s, 'tree');
    if (wet) look.effect({ role: 'city-rain', bounds: { width: w, height: h }, storm });

    if (playing && !cue) look.hint({ role: 'city-active-lot', at: offset(g.lots[districtIndex].center, 0, -24 * size), size });
    const run = live;
    if (run) {
      const lot = g.lots[forecast ? districtIndex : run.round];
      const landing = offset(lot.center, 0, 29 * size);
      const row = S.lots[run.round]?.at(-1);
      if (run.bursts.some(({ excess }) => excess > 0)) {
        look.effect({ role: 'city-watermark', at: offset(landing, 13 * size, 2 * size), size, state: run.low ? 'overflow' : 'flooded' });
      }
      if (!forecast) {
        const side = row?.road === 'road-low' ? 1 : -1;
        const path = route(g, side, lot.u + .042).slice(0,3).concat(branch(g, lot, side), [landing]);
        if (run.served) {
          const phase = cue && moving ? Math.min(1, .45 + elapsed / 610) : 1;
          traffic(g, path, phase, (_, draw) => draw(), true, 'cart', phase < 1 ? 'rolling' : 'celebrate');
          if (phase === 1) look.meter({ role: 'city-households', at: offset(landing, -22 * size, 4 * size), size, value: run.served });
        } else {
          const stop = run[side > 0 ? 'low' : 'ridge'] ? landing : g.p(lot.u + .045, side * .96);
          look.hint({ role: 'city-cutoff', at: stop, size });
        }
      }
    }
    if (!run && cue) {
      look.hint({ role: 'city-cutoff', at: offset(lot.center, 0, 12 * size), size });
    }
    if (status === 'lost') {
      for (const i of S.lots.keys()) {
        if (districtFailed(model.config.districts, S.lots, i, S.lastFailure)) {
          const at = offset(g.lots[i].center, 0, 21 * size);
          road([offset(at, -40 * size, 3 * size), offset(at, 38 * size, -3 * size)], 12 * size, 'closed', 'low');
          look.hint({ role: 'city-cutoff', at, size: size * 1.75 });
        }
      }
    }
    if (status === 'won') {
      const landing = offset(lot.center, 0, 24 * size);
      for (let i = 0; i < 3; i++) {
        const at = offset(landing, (i - 1) * 29 * size, -Math.abs(i - 1) * 12 * size);
        prop(at, 1.28 * size, i === 1 ? 'depot' : 'front');
      }
    }
    if (response) look.effect(response);
  });
}
