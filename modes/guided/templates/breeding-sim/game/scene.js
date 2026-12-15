import { look, content, response } from './art-look.js';

const methods = {
  measure: 'meter:readout', 'bench-hint': 'hint:label', 'name-tag': 'hint:label', 'match-mark': 'hint:label',
  'lineage-mark': 'hint:label', 'tool-preview': 'hint:delta', 'tool-symbol': 'hint:control', 'tool-label': 'hint:control',
  'copy-count': 'surface:plate', 'copy-marks': 'surface:panel', good: 'hint:label', bad: 'hint:label',
  'order-line': 'hint:label',
};
const add = (parent, tag, value, { className, attrs } = {}) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  for (const [name, content] of Object.entries(attrs ?? {})) node.setAttribute(name, content);
  const style = methods[className?.split(' ')[0]] ??
    (tag === 'button' ? 'hint:control' : attrs?.['data-ga-delta'] ? 'hint:delta' : 'surface:breeding-layout');
  const [method, role] = style.split(':');
  const state = attrs?.['data-ga-level'] === 'danger' ? 'warning'
    : attrs?.['data-primary'] !== undefined ? 'primary' : method === 'hint' && role === 'control' ? 'ready'
      : method === 'hint' && role === 'delta' ? 'gain' : 'normal';
  look[method]({ role, state, variant: className?.split(' ')[0], element: node });
  parent.append(node);
  return node;
};

function traits(specimen, locale) {
  return [locale.colour[specimen.colour], locale.edge[Number(!specimen.frilly)], locale.height[Number(!specimen.dwarf)]];
}

function matching(p, w) {
  return p.occupied && (w.colour < 0 || p.colour === w.colour) &&
    (w.petal < 0 || w.petal === Number(!p.frilly)) && (w.height < 0 || w.height === Number(!p.dwarf));
}

function proved(p, w, n) {
  return !w.seedLine || (w.petal !== 1 || p.petalLabel === 4 || p.testedPetal >= n) &&
    (w.height !== 1 || p.heightLabel === 4 || p.testedHeight >= n);
}

// Only a pedigree label settles a dominant trait; recessive traits always breed true.
function certain(p, w) {
  return (w.petal !== 1 || p.petalLabel === 4) && (w.height !== 1 || p.heightLabel === 4);
}

function lineage(p, locale, t, config, want) {
  if (!p) return '';
  if (p.phase) return [1, 0].map((bit) => t('linkedTag', {
    colour: locale.colour[2 * bit], edge: locale.edge[p.phase === 1 ? bit : 1 - bit],
  })).join(' / ');
  if (p.heightLabel === 2 && want.height === 0) return t('carrier', { trait: locale.height[0] });
  if (p.petalLabel === 2 && want.petal === 0) return t('carrier', { trait: locale.edge[0] });
  if (want.seedLine && matching(p, want)) {
    if (proved(p, want, config.proofCount)) return t('lineReady');
    return t('tested', { n: testCount(p, want), target: config.proofCount });
  }
  return '';
}

function testCount(p, w) {
  const counts = [];
  if (w.petal === 1 && p.petalLabel !== 4) counts.push(p.testedPetal);
  if (w.height === 1 && p.heightLabel !== 4) counts.push(p.testedHeight);
  return counts.length ? Math.min(...counts) : 0;
}

function button(parent, id, act, attrs = {}, className = '') {
  const control = add(parent, 'button', '', { className: 'ga-button ' + className,
    attrs: { type: 'button', 'data-ga-action': id, 'data-ga-world-object': id, ...attrs } });
  control.onclick = () => act(id);
  return control;
}

// Each meter reads a numeric state path; the warning shows before the move that can lose.
function meter(root, { key, label, value, max, level, warning, attrs = {} }) {
  const el = add(root, 'div', '', { className: 'measure', attrs: { 'data-ga-meter': key, 'data-ga-min': 0,
    'data-ga-max': max, 'data-ga-level': level, ...attrs } });
  add(el, 'span', label, { className: 'meter-label', attrs: { 'data-ga-meter-label': '' } });
  add(el, 'span', value, { className: 'meter-value' });
  if (warning) add(el, 'b', warning, { attrs: { 'data-ga-warning': '' } });
  return el;
}

function telemetry(root, o, S, t, config, selected) {
  const due = S.order.due;
  const late = due != null && due - o.week <= 1;
  meter(root, { key: 'filled', label: t('ordersLabel'), max: o.orders,
    value: `${o.filled}/${o.orders} · ${t('weekOf', { week: o.week, due: due ?? '—' })}`,
    level: late ? 'danger' : 'ok', warning: late ? t('dueSoon') : '',
    attrs: due == null ? {} : { 'data-ga-deadline': 'week', 'data-ga-due': due + 1, 'data-ga-target': o.orders,
      'data-ga-deadline-display': 'last-turn' } });
  if (S.order.strikes || o.strikes) {
    const last = o.strikes === o.strikesMax - 1;
    meter(root, { key: 'strikes', label: t('returnsLabel'), value: `${o.strikes}/${o.strikesMax}`, max: o.strikesMax,
      level: last ? 'danger' : 'ok', warning: last ? t('lastReturn') : '',
      attrs: { 'data-ga-threshold': o.strikesMax, 'data-ga-fail': 'above' } });
  }
  if (o.want.seedLine) {
    const risky = selected && matching(selected, o.want) && !certain(selected, o.want);
    meter(root, { key: 'misfits', label: t('offLabel'), value: `${S.misfits ?? 0}/${config.growout}`, max: config.growout,
      level: risky ? 'danger' : 'ok',
      warning: !risky ? '' : proved(selected, o.want, config.proofCount) ? t('risk') : t('unproven'),
      attrs: { 'data-ga-threshold': 1, 'data-ga-fail': 'above' } });
  }
}

// One numeric claim per changed meter. Ranges cover a grow-out that can still fail.
function claim(root, key, value, text) {
  add(root, 'span', text, { attrs: { 'data-ga-delta': key, 'data-ga-value': value } });
}

function deliverPreview(root, { S, o, t, config, selected, dusk }) {
  const w = o.want;
  if (dusk) return void add(root, 'span', '◷ +1');
  if (!matching(selected, w)) {
    if (S.order.strikes) claim(root, 'strikes', '1', `${t('returnsLabel')} +1`);
    else claim(root, 'filled', '0', `${t('ordersLabel')} +0`);
    return;
  }
  if (!w.seedLine || certain(selected, w)) return void claim(root, 'filled', '1', `${t('ordersLabel')} +1`);
  claim(root, 'filled', '0..1', `${t('ordersLabel')} +0–1`);
  claim(root, 'misfits', `0..${config.growout}`, `${t('offLabel')} 0–${config.growout}`);
}

function lineFor(S, t, who) {
  const notable = S.events.findLast((event) => ['cross', 'wait', 'compost', 'reject', 'dusk', 'drop'].includes(event.kind));
  if (notable?.kind === 'cross') return t(notable.wanted.length ? 'bark.look' : 'bark.grow',
    { n: notable.kids.length, matches: notable.wanted.length });
  if (notable?.kind === 'reject') return t(notable.why === 'wrong' ? 'bark.wrong' : 'line');
  if (notable) return t('bark.' + notable.kind);
  return who.bark;
}

export function view({ ui, S, observed: o, t, locale, config, status, legal, act }) {
  const w = o.want;
  const selected = o.selected >= 0 ? o.pots[o.selected] : null;
  const empty = o.pots.filter((p) => !p.occupied).length;
  const brood = Math.min(config.offspring, empty);
  const dusk = S.busy + 1 >= config.choresPerWeek;
  telemetry(ui.stats, o, S, t, config, selected);

  const who = locale.orders[S.order.id];
  const counter = add(ui.scenery, 'div', '', { className: 'counter' });
  const bubble = add(counter, 'section', '', { className: 'order-bubble', attrs: { 'aria-label': who.name } });
  const sample = add(bubble, 'div', '', { className: 'order-sample', attrs: { role: 'img',
    'aria-label': [w.colour, w.petal, w.height].map((v, i) => v < 0 ? '' : [locale.colour, locale.edge, locale.height][i][v])
      .filter(Boolean).join(' · ') } });
  const said = add(bubble, 'p', lineFor(S, t, who), { className: 'order-line' });
  said.dataset.tone = S.events.some((e) => e.kind === 'reject' || e.kind === 'late') ? 'danger' : '';
  look.hint({ role: 'label', state: said.dataset.tone ? 'warning' : 'normal', element: said });
  const spot = add(counter, 'div', '', { className: 'patron-spot', attrs: { 'aria-hidden': 'true' } });

  const bench = add(ui.objects, 'div', '', { className: 'breeding-bench', attrs: { role: 'group', 'aria-label': locale.bench } });
  const hint = add(bench, 'p', !selected ? t('hintPick') : brood ? t('hintCross', { n: brood }) : t('hintFull'),
    { className: 'bench-hint', attrs: { id: 'bench-hint', 'data-ga-preview': '' } });
  hint.hidden = status !== 'playing';
  const track = add(bench, 'div', '', { className: 'breeding-track' });
  const tools = add(ui.objects, 'div', '', { className: 'breeding-tools' });

  const slotNodes = o.pots.map((p, i) => {
    const id = legal.has('pick-' + i) ? 'pick-' + i : legal.has('cross-' + i) ? 'cross-' + i : '';
    const label = p.occupied ? [content.require('breeding-specimen').noun[document.documentElement.lang] ?? locale.creature, ...traits(p, locale)].join(', ') : t('emptySlot');
    const ready = matching(p, w) && proved(p, w, config.proofCount);
    const attributes = {
      'aria-label': p.occupied && id ? t(id.startsWith('cross-') ? 'cross' : 'pick', { name: label, n: i + 1 }) : label,
      'data-slot': i, 'data-occupied': String(p.occupied), 'data-chosen': String(o.selected === i),
      'data-match': String(ready),
    };
    if (id) attributes['aria-describedby'] = 'bench-hint';
    if (id && ready && o.selected < 0) attributes['data-recommended'] = '';
    const slot = id ? button(track, id, act, attributes, 'slot') : add(track, 'div', '', { className: 'slot', attrs: attributes });
    // A colour tag maps the order's colour words onto the bench; the customer's starters are marked.
    if (p.occupied) add(slot, 'span', locale.colour[p.colour], { className: 'name-tag', attrs: p.stock ? { 'data-stock': '' } : {} });
    const note = lineage(p, locale, t, config, w);
    if (note && id) slot.setAttribute('aria-label', attributes['aria-label'] + ' · ' + note);
    if (ready) add(slot, 'span', '✓', { className: 'match-mark', attrs: { 'aria-hidden': 'true' } });
    else if (p.phase) add(slot, 'span', p.phase === 1 ? 'Ⅱ' : 'Ⅹ', { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    else if (p.heightLabel === 2 && w.height === 0 || p.petalLabel === 2 && w.petal === 0) {
      add(slot, 'span', '◇', { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    } else if (w.seedLine && matching(p, w)) {
      add(slot, 'span', `${testCount(p, w)}/${config.proofCount}`, { className: 'lineage-mark', attrs: { title: note, 'aria-hidden': 'true' } });
    }
    return slot;
  });

  const previews = {
    self: (root) => add(root, 'span', `◷ +${brood}`),
    deliver: (root) => deliverPreview(root, { S, o, t, config, selected, dusk }),
    compost: (root) => add(root, 'span', '−1'),
    drop: (root) => add(root, 'span', '0/2'),
  };
  for (const [id, symbol] of [['self', '⟲'], ['deliver', '✓'], ['compost', '−'], ['drop', '↶'], ['wait', '◷']]) {
    const attrs = { 'data-tool': id };
    if (id === 'deliver' && selected && matching(selected, w) && proved(selected, w, config.proofCount)) attrs['data-primary'] = '';
    if (!legal.has(id)) {
      add(tools, 'div', '', { className: 'bench-tool inactive', attrs: { 'aria-hidden': 'true', ...attrs } });
      continue;
    }
    const go = button(tools, id, act, attrs, 'bench-tool');
    if (id === 'wait') go.removeAttribute('data-ga-world-object');
    add(go, 'span', symbol, { className: 'tool-symbol', attrs: { 'aria-hidden': 'true' } });
    add(go, 'span', t(id), { className: 'tool-label' });
    if (previews[id]) previews[id](add(go, 'span', '', { className: 'tool-preview', attrs: { 'data-ga-preview': '' } }));
  }
  ui.news.textContent = '';
  ui.news.hidden = true;
  const rect = (node) => node.getBoundingClientRect();
  return { observed: o, slots: slotNodes.map(rect), bubble: rect(bubble), sample: rect(sample), spot: rect(spot),
    bench: rect(bench), order: S.order.id, tone: said.dataset.tone };
}

export function drawResult(tally, S, t) {
  tally.replaceChildren();
  const copies = S.events.find((event) => event.sown)?.sown;
  if (!copies) return;
  add(tally, 'p', t('deliveryCheck', { matched: copies.filter(Boolean).length, total: copies.length }), { className: 'copy-count' });
  const marks = add(tally, 'div', '', { className: 'copy-marks', attrs: { 'aria-hidden': 'true' } });
  for (const good of copies) add(marks, 'span', good ? '✓' : '×', { className: good ? 'good' : 'bad' });
}

const timings = { react: 700, celebrate: 1100, fail: 1100 };
const center = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const clamp = (x) => Math.min(1, Math.max(0, x));
const inherited = (code) => ({ colour: Math.floor(code / 4), edge: !!(code & 2), short: !!(code & 1) });
const orders = ['blend', 'recessive', 'linked', 'line'];
let witness = { life: { actors: [] }, stage: { scene: 'counter', subjects: [] } };
export const lifeWitness = () => witness.life;
export const stageWitness = (layer) => ({ scene: witness.stage.scene,
  subjects: witness.stage.subjects.map((subject) => ({ ...subject, layer })) });

function poseOf(effect, age, status) {
  if (status !== 'playing') return { state: status === 'won' ? 'celebrate' : 'fail', amount: 1 };
  if (!effect) return { state: 'idle', amount: 0 };
  const state = effect.events.some((e) => e.kind === 'accept') ? 'celebrate'
    : effect.events.some((e) => e.kind === 'reject' || e.kind === 'late') ? 'fail' : 'react';
  return age < timings[state] ? { state, amount: clamp(age / 90) * clamp((timings[state] - age) / 220) }
    : { state: 'idle', amount: 0 };
}

export function paint(ctx, { geometry, w, h, art, status, locale, time, age, effect, reducedMotion }) {
  const { slots, bench, bubble, order, spot, sample, tone, observed } = geometry;
  const events = effect?.events ?? [];
  const elapsed = Math.max(0, age);
  const cross = events.find((e) => e.kind === 'cross');
  const delivery = events.find((e) => e.kind === 'accept' || e.kind === 'reject');
  const pose = poseOf(effect, elapsed, status);
  const who = delivery?.kind === 'accept' && pose.state === 'celebrate' ? delivery.order : order;
  const s = spot.height / 152;
  const foot = { x: center(spot).x, y: spot.bottom - 12 * s };
  const bounds = { x: foot.x - 52 * s, y: foot.y - 135 * s, width: 104 * s, height: 135 * s };
  const face = { x: foot.x - 25 * s, y: foot.y - 130 * s, width: 50 * s, height: 49 * s };
  const id = 'customer-' + who;
  witness = {
    life: { actors: [{ id, role: 'npc', x: foot.x, y: bounds.y, height: bounds.height, state: pose.state,
      revision: effect?.serial ?? 0, action: effect?.id ?? null }] },
    stage: { scene: 'counter', subjects: [{ id, kind: 'actor', bounds, face, root: foot, height: bounds.height,
      contact: { point: foot, surface: foot } }] },
  };

  const coordinates = slots.map(center);
  const receiving = { x: center(sample).x, y: sample.bottom - 5 };
  const railY = [slots[0].bottom - 6, slots[5].bottom - 6];
  const frame = { viewport: { w, h }, reducedMotion, locale, time };
  const key = [...railY, bench.left, bench.right, spot.bottom];
  function specimen(form, at, size, state, extra = {}) {
    look.entity({ role: 'breeding-specimen', kind: 'prop', at, size, state, form, colours: art.colours, ...extra });
  }
  function cue(kind, at, state, extra = {}) {
    const event = response.event({ id: String(effect?.serial ?? 0) + '-' + kind, kind, at, state,
      objectRole: 'breeding-specimen', ...extra });
    const sample = response.sample(event, elapsed, reducedMotion);
    if (sample) look.effect(sample);
  }
  look.frame(ctx, frame, key, () => {
    look.background({ role: 'breeding-house', bounds: { x: 0, y: 0, width: w, height: h }, horizon: spot.bottom });
    for (const y of railY) look.surface({ role: 'breeding-rail', box: { x: 0, y, width: w, height: 16 },
      points: [[0, y - 3], [bench.left + 12, y - 14], [bench.right - 12, y - 14], [w, y - 3]] });
  }, () => {
    look.background({ role: 'breeding-air', bounds: { x: 0, y: 0, width: w, height: h }, horizon: spot.bottom });
    look.entity({ role: 'breeding-patron', kind: 'actor', at: foot, size: s, bounds, face,
      state: pose.state, phase: reducedMotion ? Number(pose.state !== 'idle') : pose.amount, variant: orders.indexOf(who) });
    const tip = bubble.right < face.x ? { x: face.x + 4, y: face.y + face.height * .7 }
      : { x: face.x + face.width * .3, y: face.y - 4 };
    look.surface({ role: 'breeding-order', box: bubble, anchors: { tip }, state: tone ? 'warning' : 'normal' });
    const want = observed.want;
    specimen({ colour: want.colour < 0 ? 1 : want.colour, edge: want.petal === 0, short: want.height === 0 },
      receiving, Math.min(sample.width / 78, sample.height / 104), 'sample', { alpha: want.colour < 0 ? .7 : 1 });

    if (cross && elapsed < 330 && cross.a !== cross.b) {
      look.link({ role: 'breeding-pair', points: [coordinates[cross.a], coordinates[cross.b]],
        state: 'crossing', phase: reducedMotion ? .48 : elapsed / 330 });
    }
    for (const [i, r] of slots.entries()) {
      const p = observed.pots[i];
      const selected = observed.selected === i;
      const at = { x: coordinates[i].x, y: r.bottom - 17 };
      const size = Math.min((r.width - 3) / 76, (r.height - 24) / 94);
      look.tile({ role: 'breeding-cradle', footprint: r, at, size, state: selected ? 'selected' : p.occupied ? 'occupied' : 'empty' });
      if (!p.occupied) continue;
      const index = cross?.kids.indexOf(i) ?? -1;
      const born = index >= 0 && elapsed < 800;
      const beat = clamp((elapsed - 100 - index * 47) / 310);
      const growth = born && !reducedMotion ? .54 + beat * .46 : 1;
      const picked = events.some((e) => e.kind === 'pick' && e.at === i) && elapsed < 260;
      const hop = picked && !reducedMotion ? Math.sin(elapsed / 260 * Math.PI) * 9 : 0;
      specimen({ colour: p.colour, edge: p.frilly, short: p.dwarf }, { x: at.x, y: at.y - hop },
        size * growth * (selected ? 1.04 : 1), selected ? 'selected' : 'resting',
        { alpha: born && !reducedMotion ? .39 + beat * .61 : 1, variant: i });
      if (born && (reducedMotion || beat > 0 && beat < 1)) {
        look.effect({ role: 'breeding-hatch', at: { x: at.x, y: at.y - 27 * size },
          phase: reducedMotion ? .65 : beat, state: cross.wanted.includes(i) ? 'matching' : 'other' });
      }
    }
    if (cross) cue('contact', coordinates[cross.b], 'crossing');
    const local = events.find((e) => ['pick', 'drop', 'compost', 'dusk', 'late'].includes(e.kind));
    if (local) cue('state-change', coordinates[local.at] ?? receiving, local.kind);
    if (delivery) {
      const from = coordinates[delivery.at];
      const phase = reducedMotion || status !== 'playing' ? 1 : clamp(elapsed / 330);
      const at = { x: from.x + (receiving.x - from.x) * phase,
        y: from.y + (receiving.y - from.y) * phase - Math.sin(phase * Math.PI) * 34 };
      if (elapsed < 330 || status !== 'playing') specimen(inherited(delivery.plant), at, .62, 'in-transit');
      cue(delivery.kind === 'accept' ? 'transfer' : 'rejected-action', at, delivery.kind,
        { sourceRole: 'breeding-specimen', objectRole: 'breeding-order', cueId: 'deliver',
          deltas: { deliver: Number(delivery.kind === 'accept') }, anchors: { from } });
    }
    if (status !== 'playing') cue('terminal-payoff', receiving, status, { objectRole: 'breeding-order' });
  });
}
