import { sampleRoute } from './flow.mjs';
import { benchSpot, cargoRole, crewAnchor, drawCargo, drawYard, fixedYard, footprint, machineRole, makeProjector, receiverAt } from './art.js';
import { content, events, look, portraitLook, settings } from './art-look.js';

export const quotaKey = 'quota';
export const roundKey = 'shift';
export const winKey = 'millWin';
export const lossKey = 'millMiss';
export const opening = () => '';

let lastLayers;
let preview;
let shownPlayback = '';
const stage = document.querySelector('#stage');
const layer = stage.querySelector('canvas');
let painted;
window.__GA_ART_STAGE__ = () => ({ scene: 'switchyard', subjects: painted ? [painted.subject] : [] });
window.__GA_LIFE__ = () => painted ? { actors: painted.life, depth: painted.depth } : null;

const crewIds = ['feed-hand', 'silo-hand'];
const LINE_S = 1.45;
const BARK_MS = 1550;
const bubble = document.createElement('div');
bubble.className = 'annotation speech crew-speech';
bubble.setAttribute('aria-hidden', 'true');
bubble.hidden = true;
const portrait = document.createElement('canvas');
portrait.width = portrait.height = 25;
const spoken = document.createElement('span');
spoken.dataset.gaLifeLine = '';
bubble.append(portrait, spoken);
stage.append(look.hint({ element: bubble, role: 'label' }));

// Who speaks now: a two-line hand-off at the start of the shift, then one bark per move and wave verdict.
function crewCue({ S, config, time, effect, age, motion, status }) {
  if (status !== 'playing') return null;
  if (S.turn === 0) {
    const i = motion ? Math.floor(time / LINE_S) : 0;
    if (i > 1) return null;
    return { speaker: i, to: 1 - i, line: i ? 'lineReply' : 'lineHail', kind: 'exchange', key: 'opening-' + i };
  }
  if (!effect || age < 0) return null;
  // Reduced motion holds each call until the next move instead of timing it out.
  const endMs = S.playback && motion ? S.playback.end * config.tickMs : 0;
  if (effect.id === 'launch' && S.review && age >= endMs && (!motion || age < endMs + BARK_MS * 1.3)) {
    const clean = S.playback.caught === S.wave.length;
    return { speaker: 1, line: clean ? 'barkClean' : 'barkLeak', kind: 'bark', key: 'verdict-' + S.turn, mood: clean ? 'celebrate' : 'fail' };
  }
  if (motion && age >= BARK_MS) return null;
  const line = /^(place|upgrade)/.test(effect.id) ? 'barkFit' : effect.id === 'launch' ? 'barkFeed'
    : effect.id === 'wait' ? 'barkLeak' : effect.id === 'next' ? 'barkNext' : null;
  if (!line) return null;
  const speaker = effect.id === 'wait' ? 1 : 0;
  return { speaker, line, kind: 'bark', key: effect.id + '-' + S.turn, mood: speaker ? 'fail' : 'work', action: effect.id };
}

function speak(cue, hands, t, layout, receiverBounds) {
  bubble.hidden = !cue;
  if (!cue) return;
  const actor = hands[cue.speaker];
  const id = cue.key + '-' + cue.line;
  const words = t(cue.line);
  if (spoken.textContent !== words) spoken.textContent = words;
  if (bubble.dataset.gaLifeSpeech !== id) {
    Object.assign(bubble.dataset, { gaLifeSpeech: id, speaker: crewIds[cue.speaker], kind: cue.kind,
      recipient: cue.to === undefined ? '' : crewIds[cue.to], exchange: cue.kind === 'exchange' ? 'shift-start' : '' });
    portraitLook.frame(portrait.getContext('2d'), { viewport: { w: 25, h: 25 }, time: 0, reducedMotion: true },
      cue.speaker, () => portraitLook.entity({ role: 'portrait', at: { x: 11, y: 25 }, size: 9,
        state: 'idle', facing: 1, variant: cue.speaker }), () => {});
  }
  const half = bubble.offsetWidth / 2;
  const y = actor.y - 4;
  const clearsReceiver = y < receiverBounds.top || y - bubble.offsetHeight > receiverBounds.bottom;
  const desired = cue.speaker && !clearsReceiver && actor.x + half > receiverBounds.left
    ? receiverBounds.left - half - 10 : actor.x;
  const center = Math.min(layout.w - half - 5, Math.max(half + 5, desired));
  const left = Math.round(center) + 'px';
  const top = Math.round(y) + 'px';
  if (bubble.style.left !== left) bubble.style.left = left;
  if (bubble.style.top !== top) bubble.style.top = top;
  bubble.style.setProperty('--tail', Math.round(Math.min(half - 8, Math.max(8 - half, actor.x - center))) + 'px');
}

function buttonName(config, S, id, t) {
  const [type, index, role] = id.split('-');
  const site = Number(index);
  const isUpgrade = type === 'upgrade';
  const kind = isUpgrade ? S.stations[site][0] : Number(role);
  const tool = config.tools[kind];
  const n = isUpgrade ? tool.upgrade : tool.price + config.surcharges[site];
  const name = content.require(machineRole(kind)).noun[document.documentElement.lang];
  return { label: t(isUpgrade ? 'upgradeLabel' : 'fitLabel', { name, n }), n, name };
}

function placementHint(el, site, kind, level) {
  const candidate = { site, kind, level };
  const show = () => { preview = candidate; };
  const hide = () => { if (preview === candidate) preview = null; };
  el.addEventListener('pointerenter', show);
  el.addEventListener('pointerleave', hide);
  el.addEventListener('focus', show);
  el.addEventListener('blur', hide);
}

function forecast(ledger, S, t) {
  const box = document.createElement('div');
  box.className = 'arrival-strip';
  box.setAttribute('aria-label', t('timing'));
  const last = S.wave.at(-1)[0];
  for (let lane = 0; lane < 2; lane++) {
    const row = document.createElement('div');
    row.className = 'arrival-track';
    look.meter({ element: row, role: 'readout', variant: 'arrival' });
    row.dataset.lane = t(lane ? 'lowerShort' : 'upperShort');
    for (const [at, from, kind] of S.wave) {
      if (from !== lane) continue;
      const token = document.createElement('i');
      token.className = 'chip kind-' + kind;
      token.style.left = (4 + at / Math.max(1, last) * 91) + '%';
      token.title = content.require(cargoRole(kind)).noun[document.documentElement.lang];
      row.append(look.hint({ element: token, role: 'label', variant: 'cargo' }));
    }
    box.append(row);
  }
  ledger.append(box);
}

// Lay each site's buttons beside its pad so no two targets touch and all stay on the yard floor.
const GAP = 12;
function candidates({ nodes, point: { x, y }, beside }) {
  const boxes = nodes.map((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  const span = (key) => boxes.reduce((sum, box) => sum + box[key], 0) + GAP * (boxes.length - 1);
  const reach = beside ? 40 : 30;
  const shapes = boxes.length === 1
    ? [0, 1, -1, 2, -2, 3, -3].flatMap((i) => [0, 1, -1, 2, -2, 3, -3].map((j) => [i * reach, j * reach]))
      .filter(([dx, dy]) => !beside || dx || dy)
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).map(([dx, dy]) => [{ dx, dy }])
    : [0, 28, -28, 56, -56, 84, -84, 112, -112].flatMap((shift) => [0, 28, -28, 56, -56].flatMap((slide) =>
      [['w', shift, slide], ['h', shift, slide]])).map(([key, shift, slide]) => {
      let at = slide - span(key) / 2;
      return boxes.map((box) => {
        const along = at + box[key] / 2;
        at += box[key] + GAP;
        return key === 'w' ? { dx: along, dy: shift } : { dx: shift, dy: along };
      });
    });
  return shapes.map((offsets) => boxes.map((box, i) => {
    const cx = x + offsets[i].dx, cy = y + offsets[i].dy;
    return { left: cx - box.w / 2, right: cx + box.w / 2, top: cy - box.h / 2, bottom: cy + box.h / 2, cx, cy };
  }));
}

function arrange(groups, fixed, yard, phone, protectedObjects) {
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) + GAP) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + GAP);
  const outside = (r) => (r.right - r.left) * (r.bottom - r.top) - Math.max(0, Math.min(r.right, yard.right) - Math.max(r.left, yard.left)) *
    Math.max(0, Math.min(r.bottom, yard.bottom) - Math.max(r.top, yard.top));
  const options = groups.map(candidates);
  const chosen = groups.map(() => null);
  const clash = (rects, skip) => rects.reduce((sum, r) => sum + outside(r) +
    fixed.reduce((area, t) => area + overlap(r, t), 0) +
    chosen.reduce((area, other, j) => j === skip || !other ? area : area + other.reduce((a, t) => a + overlap(r, t), 0), 0), 0);
  const pick = (g) => {
    let best;
    for (const [index, rects] of options[g].entries()) {
      const occlusion = rects.reduce((sum, r) => sum + protectedObjects.reduce((area, object) => area + overlap(r, object), 0), 0);
      const score = clash(rects, g) * 100 + occlusion * 8 + index * (phone ? 1 : 5);
      if (!best || score < best.score) best = { score, rects };
    }
    chosen[g] = best.rects;
  };
  const total = () => groups.reduce((sum, _, g) => sum + clash(chosen[g], g), 0);
  // Greedy order can corner a late site: revisit crowded sites with every other placement fixed,
  // and if a clash remains, start again from each site in turn and keep the cleanest layout.
  const indices = groups.map((_, g) => g);
  const orders = [...indices.map((start) => [...indices.slice(start), ...indices.slice(0, start)]),
    ...indices.map((start) => [...indices.slice(start), ...indices.slice(0, start)].reverse())];
  let best;
  for (const order of orders) {
    chosen.fill(null);
    order.forEach(pick);
    for (let pass = 0; pass < 8 && total() > 0; pass++) order.forEach(pick);
    const score = total();
    if (!best || score < best.score) best = { score, layout: [...chosen] };
    if (!score) break;
  }
  for (const [g, { nodes }] of groups.entries()) {
    for (const [i, el] of nodes.entries()) {
      el.style.left = best.layout[g][i].cx + 'px';
      el.style.top = best.layout[g][i].cy + 'px';
    }
  }
}

// The small line under a button states what the move does before it is used.
function withPreview(el, delta) {
  const sub = el.querySelector('.action-sub');
  sub.dataset.gaPreview = '';
  look.hint({ element: sub, role: 'delta', state: delta ? 'gain' : 'cost' });
  if (delta) {
    const claim = document.createElement('span');
    Object.assign(claim.dataset, delta);
    claim.textContent = sub.textContent;
    sub.replaceChildren(claim);
  }
  return el;
}

// Keep a fixed control fully on the yard floor whatever width its label takes in the pack's face.
const rectOf = (el, yard) => {
  if (yard) {
    const r = el.getBoundingClientRect();
    const dx = Math.max(0, yard.left - r.left) - Math.max(0, r.right - yard.right);
    if (dx) el.style.left = parseFloat(el.style.left) + dx + 'px';
  }
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
};

export function view({ S, config, layout, status, t, button, label, stat, legal }) {
  preview = null;
  const project = makeProjector(layout);
  const { panel, action } = project;
  stat(t('budgetLabel', { n: S.funds }), { style: 'parts' });
  if (status !== 'playing') return;
  const lanes = config.layouts[S.layoutId];
  const ledger = label(t(S.review ? 'shiftReport' : 'forecast'), panel, { style: 'ledger heading' });
  if (project.compact) ledger.style.top = Math.round(document.querySelector('#mast').getBoundingClientRect().bottom + 6) + 'px';
  if (S.review) {
    const summary = document.createElement('div');
    summary.className = 'ledger-summary';
    summary.textContent = t('waveTally', { caught: S.playback.caught, leaked: S.wave.length - S.playback.caught });
    summary.dataset.waveTally = '';
    ledger.append(summary);
  } else {
    forecast(ledger, S, t);
  }
  const legend = document.createElement('div');
  legend.className = 'machine-guide';
  for (const kind of [0, 1]) {
    const row = document.createElement('div');
    row.className = 'machine-guide-row';
    const icon = document.createElement('i');
    icon.className = 'chip kind-' + kind;
    row.append(look.hint({ element: icon, role: 'label', variant: 'cargo' }), content.require(machineRole(kind)).noun[document.documentElement.lang] + ' / ' +
      content.require(cargoRole(kind)).noun[document.documentElement.lang]);
    legend.append(row);
  }
  ledger.append(legend);

  const yard = { left: project.left + 6, top: project.top + 6, right: project.left + project.width - 6, bottom: project.top + project.height - 6 };
  // The feed hand's call-outs rise above them; keep that air clear of buttons.
  const voice = crewAnchor(project, 0);
  const half = Math.min(95, layout.w * .24 + 5);
  const center = Math.min(layout.w - half, Math.max(half, voice.x));
  const taken = [{ left: center - half, right: center + half, top: voice.y - 52, bottom: voice.y }];
  // A phone or short landscape yard has no spare floor beside the outlet; its drawn silo and crew carry the name there.
  if (!layout.phone && !project.compact) {
    const receiver = receiverAt(project, lanes);
    taken.push(rectOf(label(t('outlet'), { x: receiver.x, y: receiver.y - project.scale * 9 },
      { style: 'site-tag outlet' })));
  }
  if (legal.has('launch')) {
    const pieces = S.wave.length;
    taken.push(rectOf(withPreview(button('launch', t('launch'), action,
      { hot: true, style: 'lever lever-start', sub: t('launchRange', { n: pieces }) }), { gaDelta: 'good', gaValue: '0..' + pieces }), yard));
  }
  if (legal.has('wait')) taken.push(rectOf(button('wait', t('bypass'), project.at(...layout.phone ? [14, 44] : [25, 94]), { style: 'bypass' }), yard));
  if (legal.has('next')) taken.push(rectOf(button('next', t(S.round === config.rounds - 1 ? 'finish' : 'nextWave'), action,
    { hot: true, style: 'lever lever-next' }), yard));

  const groups = [];
  for (const [site, [x, y]] of config.sites.entries()) {
    const [kind, level] = S.stations[site];
    const id = 'upgrade-' + site;
    const point = project.at(x, y);
    const nodes = [];
    if (legal.has(id)) {
      const { n, label: name } = buttonName(config, S, id, t);
      const el = withPreview(button(id, t('upgradeMark'), point, { style: 'tile upgrade kind-' + kind, label: name, sub: String(n) }));
      placementHint(el, site, kind, 1);
      nodes.push(el);
    } else if (level) {
      label('↑', { x: point.x + 12, y: point.y + 16 },
        { style: 'tuned', attrs: { 'aria-label': t('readyLabel') } });
    }
    for (const kind of [0, 1].filter((kind) => legal.has('place-' + site + '-' + kind))) {
      const id = 'place-' + site + '-' + kind;
      const { n, name, label: description } = buttonName(config, S, id, t);
      const first = S.turn === 0 && site === 0 && kind === 0;
      const el = withPreview(button(id, first ? name : t('mark' + kind), point,
        { hot: first, style: first ? 'tile install' : 'tile kind-' + kind, label: description, sub: String(n) }));
      placementHint(el, site, kind, 0);
      nodes.push(el);
    }
    if (nodes.length) groups.push({ nodes, point, beside: kind >= 0 });
  }
  arrange(groups, taken, yard, layout.phone, objectBounds(S, config, project));
}

function objectBounds(S, config, project) {
  const lanes = config.layouts[S.layoutId];
  return [footprint(receiverAt(project, lanes), project.scale, 4.5, 6.3, 3.2),
    ...config.sites.flatMap((site, i) => (S.stations[i][0] >= 0 || (S.turn === 0 && i === 0))
      ? [footprint(project.at(...site), project.targetScale, 2.65, 3.4, 1.8)] : [])];
}

export function tutorialClear(S, config, layout) {
  return layout ? objectBounds(S, config, makeProjector(layout)) : [];
}

function cover(project, route, x, y, range, state, variant) {
  for (let i = 0; i < route.length - 1; i++) {
    if ((x - route[i][0]) ** 2 + (y - route[i][1]) ** 2 > range ** 2) continue;
    look.link({ role: 'coverage', points: [project.at(...route[i]), project.at(...route[i + 1])],
      width: Math.max(4, project.scale * .28), state, variant });
  }
}

function interpolate(route, tick) {
  const lo = Math.max(0, Math.min(route.length - 1, Math.floor(tick)));
  const hi = Math.min(route.length - 1, lo + 1);
  const part = Math.max(0, tick - lo);
  return route[lo].map((from, i) => from + (route[hi][i] - from) * part);
}

function present(input, age, motion) {
  const cue = events.sample(events.event(input), age, !motion);
  if (cue) look.effect(cue);
}

function render(data, project, routes, tick) {
  const { S, config, time, motion, layout, status, effect, age } = data;
  const { stations, playback, wave } = S;
  const reacted = Boolean(effect && age >= 0 && (!motion || age < 950));
  const gesture = reacted ? motion ? Math.max(.2, 1 - age / 950) : .65 : 0;
  const cue = crewCue(data);
  const crew = [0, 1].map((i) => cue?.speaker === i ? cue.mood ?? 'work' : 'idle');
  const lanes = config.layouts[S.layoutId];
  const { actor, hands } = drawYard(project, { settings, lanes,
    sites: config.sites, stations, time, gesture, running: !!playback && tick < playback.end,
    initial: S.turn === 0, status, crew });
  speak(cue, hands, data.t, layout, footprint(receiverAt(project, lanes), project.scale, 4.5, 6.3, 3.2));
  const [bx, by] = benchSpot(project.phone);
  painted = {
    subject: { ...actor, id: 'shift-lead', kind: 'actor', layer },
    life: [{ id: 'shift-lead', role: 'player', x: actor.face.x + actor.face.width / 2,
      y: actor.face.y, height: actor.height, revision: S.turn,
      state: reacted ? 'work' : 'idle', action: reacted ? effect.id : null },
    ...hands.map((hand, i) => ({ id: crewIds[i], role: 'npc', x: hand.x, y: hand.y, height: hand.height,
      revision: S.turn, state: crew[i], action: cue?.speaker === i ? cue.action ?? null : null }))],
    depth: { mode: 'orthographic', origin: project.at(bx, by), across: project.at(bx + 4, by),
      away: project.at(bx, by + 4), raised: { x: actor.root.x, y: actor.root.y - actor.height } },
  };

  if (!S.review && status === 'playing') {
    stations.forEach(([kind, level], site) => {
      if (kind < 0) return;
      const [x, y] = config.sites[site];
      const tool = config.tools[kind];
      for (const route of routes) cover(project, route, x, y, tool.range + (level ? tool.boost : 0), 'installed', kind);
    });
    const hint = preview ?? (S.turn === 0 ? { site: 0, kind: 0, level: 0 } : null);
    if (hint) {
      const [x, y] = config.sites[hint.site];
      const tool = config.tools[hint.kind];
      for (const route of routes) cover(project, route, x, y,
        tool.range + (hint.level ? tool.boost : 0), 'guide', hint.kind);
    }
  }

  if (S.turn === 0 && motion) {
    drawCargo(project.at(...interpolate(routes[0], .2 + (time % 2) * .48)), 0, project.scale, 'moving');
  }

  const changedSite = effect && /^(place|upgrade)-(\d+)/.exec(effect.id);
  if (changedSite) {
    const site = Number(changedSite[2]);
    const kind = stations[site][0];
    present({ id: effect.id, kind: changedSite[1] === 'upgrade' ? 'state-change' : 'contact', state: 'accepted',
      at: project.at(...config.sites[site]), objectRole: machineRole(kind), cueId: 'fit' }, age, motion);
  }

  if (status !== 'playing') {
    present({ id: 'dispatch-result', kind: 'terminal-payoff', state: status,
      at: receiverAt(project, lanes), objectRole: 'receiver' }, age, motion);
  }
  if (!playback) return;
  const results = new Map(playback.events.map((event) => [event[1], event]));
  for (const [id, [start, lane, kind]] of wave.entries()) {
    const event = results.get(id);
    if (tick < start || !event) continue;
    const [intercept, , site] = event;
    const position = project.at(...interpolate(routes[lane], Math.min(tick, intercept) - start));
    if (tick < intercept) {
      drawCargo(position, kind, project.scale, 'moving');
      continue;
    }
    const since = tick - intercept;
    if (site === -1 && (since < 1.6 || tick >= playback.end)) {
      const spread = project.scale * .64;
      look.effect({ role: 'spill', state: 'leaked', size: project.scale, at: {
        x: position.x + (id % 4 - 1.5) * spread, y: position.y + (lane ? 1 : -1) * spread * 1.5,
      } });
    }
    if (site >= 0 && since < 1.3) {
      const tower = project.at(...config.sites[site]);
      const fraction = since / 1.3;
      const to = { x: position.x + (tower.x - position.x) * fraction, y: position.y + (tower.y - position.y) * fraction };
      look.effect({ role: 'trace', state: 'caught', points: [position, to], width: project.scale * .27, phase: fraction });
      drawCargo(to, kind, project.scale, 'caught', 1 - fraction);
      present({ id: 'intercept-' + id, kind: 'transfer', state: 'accepted', at: tower, anchors: { from: position },
        objectRole: machineRole(stations[site][0]), sourceRole: cargoRole(kind) }, since * config.tickMs, motion);
    }
  }
}

export function paint(ctx, data) {
  const { layout, S, config, age, fast, motion, status, time, lang } = data;
  const project = makeProjector(layout);
  if (lastLayers?.id !== S.layoutId) {
    lastLayers = { id: S.layoutId, routes: config.layouts[S.layoutId].map((route) => sampleRoute(route, config.travel)) };
  }
  const { playback } = S;
  const tick = !playback ? -1 : fast || !motion || status !== 'playing'
    ? playback.end : Math.min(playback.end, Math.max(0, age) / config.tickMs);
  const isRunning = !!playback && tick < playback.end;
  const playbackState = isRunning ? 'running' : '';
  if (shownPlayback !== playbackState) {
    shownPlayback = playbackState;
    stage.dataset.playback = playbackState;
  }
  look.frame(ctx, { viewport: layout, time, locale: lang, reducedMotion: !motion }, 'yard',
    () => fixedYard(project, layout), () => render(data, project, lastLayers.routes, tick));
  return tick;
}
