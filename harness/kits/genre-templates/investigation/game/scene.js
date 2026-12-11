import { content, look, presentation } from './art-look.js';
import { evidenceRoles, triggerRoles } from './look-roles.mjs';
import art from './art-settings.js';

export const quotaKey = 'quota';
export const roundKey = 'caseNo';
export const winKey = 'winReason';
export const lossKey = 'lossReason';

const ids = [0, 1, 2, 3];
const logIds = [1, 2];
const suspects = ['A', 'B', 'C'];
const windowGuide = (config) => ({ lower: config.window[0], upper: config.window[1] });

function geometry({ w, h, phone }) {
  const compact = phone && h < 680;
  const width = Math.min(w - (phone ? 24 : 128), 1120);
  const left = (w - width) / 2;
  const top = h * (phone ? .368 : .419);
  const widthOfCard = width / (phone ? 2 : 4) - (phone ? 15 : 28);
  const x = (i) => left + width * ((phone ? i % 2 : i) + .5) / (phone ? 2 : 4);
  const y = (i) => top + h * (phone ? .09 + Math.floor(i / 2) * .146 : .132);
  const pin = h * (phone ? .707 : .69);
  const tray = h * (phone ? .831 : .825);
  const footer = h - Math.max(h * .071, 25);
  return { w, h, width, left, top, x, y, pin, tray, footer, phone, compact, widthOfCard };
}

const place = (x, y, w) => ({ x, y, w });
const chars = (node, text, cls) => {
  const child = document.createElement('span');
  child.className = cls;
  child.textContent = text;
  node.append(child);
  return child;
};

export const opening = () => '';
let guidedExhibit = -1;

function describe(button, note) {
  button.setAttribute('aria-describedby', note.id);
}

function delta(note, key, min, max, unit) {
  const signed = (n) => n < 0 ? `−${-n}` : n > 0 ? `+${n}` : '0';
  const range = min === max ? signed(min) : `${signed(min)}…${signed(max)}`;
  const chip = chars(note, `${range} ${unit}`, 'preview-delta');
  chip.dataset.gaDelta = key;
  chip.dataset.gaValue = min === max ? min : `${min}..${max}`;
}

function lastUse(button, t) {
  chars(button, t('lastUse'), 'last-use').dataset.gaLimit = '1/1';
}

const noun = (role, lang) => content.require(role).noun[lang];

for (const node of document.querySelectorAll('#ready, #menu, #end')) {
  look.surface({ role: 'dialog', element: node });
}
for (const node of document.querySelectorAll('#settings button, #ready button, #menu button, #end button')) {
  look.hint({ role: 'control', element: node });
}

export function view({ S, config, layout, status, t, locale, tutorial, button, label: addLabel, stat: addStat, legal }) {
  const lang = document.documentElement.lang;
  guidedExhibit = tutorial && S.turn < 2 ? S.turn : -1;
  const label = (text, where, opts = {}) => look.hint({ role: 'annotation',
    state: opts.style === 'objection' ? 'warning' : 'neutral', element: addLabel(text, where, opts) });
  const stat = (text, opts) => look.meter({ role: 'readout', element: addStat(text, opts) });
  look.meter({ role: 'readout', element: document.querySelector('#stats .round') });
  look.meter({ role: 'readout', element: document.querySelector('#stats .score') });
  const g = geometry(layout);
  const { w, h, phone, x, y, pin, tray, footer, widthOfCard } = g;
  const incidentX = phone ? w * .30 : w * .238;
  if (S.turn < 3 && t('subtitle') !== 'XXX') {
    label(t('subtitle'), place(incidentX, phone ? h * (g.compact ? .299 : .253) : h * .242),
      { style: 'incident', attrs: { 'data-ga-copy': 'subtitle' } });
  }
  if (document.documentElement.dataset.gaState === 'ready') return;
  if (S.review || (S.turn >= 3 && !S.seen.some(Boolean))) {
    label(locale.locations[Math.min(S.round, config.rounds - 1)], place(incidentX,
      phone ? h * .204 : h * .197), { style: 'location' });
  }
  if (status !== 'playing') return;

  document.querySelector('#stats .round').id = 'file-count';
  document.querySelector('#stats .score').setAttribute('aria-describedby', 'file-count');
  if (S.review) {
    const solved = S.verdict !== -1;
    const plaque = label('', place(w / 2, h * (phone ? .578 : .60), Math.min(w - 36, 460)), { style: 'ruling' });
    look.surface({ role: 'case-docket', state: solved ? 'solved' : 'unsolved', element: plaque });
    chars(plaque, t(solved ? 'caseSolved' : 'unsolved'), 'ruling-head');
    if (solved) {
      const delta = S.record.event - (S.record.field[S.verdict] - S.record.offset);
      chars(plaque, t('proved', { name: noun(triggerRoles[S.verdict], lang), delta }), 'ruling-text');
    } else chars(plaque, t('missingProof'), 'ruling-text');
    const next = button('next', t(S.round === config.rounds - 1 ? 'finalFile' : 'nextFile'), place(w / 2, tray),
      { style: 'next-file', hot: true });
    look.hint({ role: 'control', element: next });
    chars(next, `${Math.min(S.round + 2, config.rounds)}/${config.rounds}`, 'file-tab').dataset.gaPreview = '';
  } else {
    stat(t('movesLeft', S), { style: 'move-meter', meter: { max: S.budget, threshold: 3, now: S.time,
      key: 'time', title: t('movesLeft', { time: '' }), warn: S.time <= 3 && '!' } });
    if (S.seen[0] && (S.seen[1] || S.seen[2])) {
      label(t('triggerWindow', windowGuide(config)), place(phone ? w / 2 : x(3), phone ? (y(0) + y(2)) / 2 : g.top + 14),
        { style: 'specimen' });
    }
    const inspections = ids.filter((i) => legal.has(`inspect-${i}`)).length;
    const canPin = logIds.some((i) => legal.has(`link-${i}`));
    const evidenceFee = inspections || canPin ? label(t('evidenceFee'), place(phone ? w / 2 : x(0), h * (phone ? .752 : .743)), {
      style: 'cost-row', attrs: { id: 'evidence-fee', 'data-ga-preview': '' },
    }) : null;
    if (evidenceFee) delta(evidenceFee, 'time', -1, -1, t('moveUnit'));
    for (const i of ids) {
      const id = 'inspect-' + i;
      const name = noun(evidenceRoles[i], lang);
      const where = place(x(i), y(i), widthOfCard);
      const shape = 'evidence evidence-' + i;
      const hot = tutorial && S.turn === i && i < 2;
      const actionable = legal.has(id);
      const card = actionable
        ? button(id, name, where, { hot, style: shape, label: t('inspectLabel', { name }) })
        : label('', where, { style: shape + ' opened' });
      if (!actionable) chars(card, name, 'exhibit-name');
      look.surface({ role: evidenceRoles[i], element: card,
        state: exhibitState(S, i, hot) });
      if (actionable) {
        describe(card, evidenceFee);
        if (inspections === 1) lastUse(card, t);
      } else if (!S.seen[i]) {
        chars(card, t('clockLocked'), 'card-detail');
      } else if (i === 0) {
        chars(card, t('stampedAt', { stamp: S.record.event }), 'card-detail');
      } else if (i === 3) {
        chars(card, t(S.record.offset > 0 ? 'subtractClock' : 'addClock', { amount: Math.abs(S.record.offset) }), 'card-detail');
      } else {
        const field = i === S.record.primary;
        chars(card, t(field ? 'fieldLog' : 'echoLog'), `card-detail ${field ? 'field-source' : 'copied-source'}`);
        const marks = field ? S.record.field : S.record.echo;
        chars(card, marks.map((stamp, j) => suspects[j] + ' ' + stamp).join('  '), 'stamps');
      }
    }
    for (const i of logIds) {
      const id = 'link-' + i;
      const where = place(x(i), pin, Math.min(widthOfCard, 154));
      if (legal.has(id)) {
        const pin = button(id, t(i === 1 ? 'pinA' : 'pinB'), where, { style: 'pin-control' });
        look.hint({ role: 'control', element: pin });
        describe(pin, evidenceFee);
        lastUse(pin, t);
      } else if (i === S.pinned) label(t('pinned'), where, { style: 'pinned' });
      else if (S.rejected.includes(i)) label(t('thrownOut'), where, { style: 'pinned discarded' });
    }
    const copied = S.pinned && S.pinned !== S.record.primary;
    const verdictFee = label(t(copied ? 'badThread' : S.pinned ? 'suspectBench' : 'triggers'), place(w / 2, tray - (g.compact ? 35 : 43)), {
      style: 'cost-row tray-heading', attrs: { id: 'verdict-fee' },
    });
    if (S.pinned) {
      verdictFee.dataset.gaPreview = '';
      const rejection = -Math.min(config.wrongCost, S.time);
      delta(verdictFee, 'time', rejection, copied ? rejection : -1, t(rejection === -1 ? 'moveUnit' : 'movesUnit'));
      if (!copied) delta(verdictFee, 'good', 0, 1, t('solvedUnit'));
    }
    for (const [i, mark] of suspects.entries()) {
      const id = 'accuse-' + i;
      const name = noun(triggerRoles[i], lang);
      const where = place(g.left + g.width * (i + .5) / 3, tray,
        g.width / 3 - (phone ? 9 : 28));
      if (legal.has(id)) {
        const card = button(id, name, where, { style: 'suspect', label: t('chargeLabel', { name }) });
        look.surface({ role: triggerRoles[i], state: 'available', element: card });
        chars(card, mark, 'mark');
        describe(card, verdictFee);
        if (copied) lastUse(card, t);
      } else {
        const card = label(S.seen[1] || S.seen[2] ? name : '', where,
          { style: 'suspect suspect-locked' + (S.blamed.includes(i) ? ' crossed' : '') });
        look.surface({ role: triggerRoles[i], state: S.blamed.includes(i) ? 'rejected' : 'locked', element: card });
        chars(card, mark, 'mark');
      }
    }
    if (S.notice === 'echoRejected' || S.notice === 'timingRejected') {
      label(t(S.notice, { cost: config.wrongCost }), place(phone ? w * .43 : w / 2, footer,
        phone ? w * .69 : 380), { style: 'objection' });
    }
  }
  if (legal.has('wait') && !S.review) look.hint({ role: 'control', element:
    button('wait', t('passTime'), place(w - (phone ? 41 : 34), footer), { object: false, style: 'idle' }) });
}

const world = document.querySelector('#stage > canvas');
const setting = art.slots.setting;
const point = (x, y) => ({ x, y });
const box = (x, y, width, height) => ({ x, y, width, height });
const centered = (x, y, w, h) => box(x - w / 2, y - h / 2, w, h);
const exhibitState = (S, i, hot) => S.seen[i] ? 'opened'
  : i === 3 && !S.seen[1] && !S.seen[2] ? 'locked' : hot ? 'coached' : 'available';
const exhibitBox = (g, i) => centered(g.x(i), g.y(i), g.widthOfCard, g.phone ? (g.compact ? 60 : 88) : 118);
const triggerBox = (g, i) => centered(g.left + g.width * (i + .5) / 3, g.tray, g.width / 3 - (g.phone ? 9 : 28), 45);
const traceBox = (g, playing) => centered(g.w / 2, g.h * (playing ? (g.phone ? .469 : .497) : .449),
  Math.min(g.width * .74, 440), 44);

let keeperFrame;
window.__GA_ART_STAGE__ = () => {
  const subjects = keeperFrame ? [keeperFrame.subject] : [];
  const target = document.querySelector('#objects [data-ga-action]:not(.idle)');
  if (target?.getClientRects().length) {
    const { x, y, width, height } = target.getBoundingClientRect();
    subjects.push({ id: target.dataset.gaAction, kind: 'target', layer: target, bounds: box(x, y, width, height) });
  }
  return { scene: 'incident-bench', subjects };
};
window.__GA_LIFE__ = () => ({ actors: keeperFrame ? [keeperFrame.pose] : [] });

function keeper(g, effect, age, revision, time) {
  const x = g.w * (g.phone ? (g.compact ? .43 : .46) : .46);
  const y = g.top - 6;
  const size = Math.min(g.top * (g.phone ? .32 : .35), g.phone ? 91 : 118);
  const replying = effect && age >= 0 && age < 740;
  const state = !replying ? 'idle' : !effect.good ? 'fail' : effect.id.startsWith('accuse-') ? 'celebrate'
    : effect.id.startsWith('inspect-') ? 'work' : 'react';
  const lift = replying ? Math.sin(Math.PI * Math.min((age + 100) / 840, 1)) : 0;
  const hand = point(.30 + (state === 'react' ? .17 * lift : 0),
    -.50 + (state === 'fail' ? .17 : state === 'celebrate' ? -.48 : -.29) * lift + Math.sin(time * 4) * .02);
  look.entity({ role: 'keeper', at: point(x, y), size, state, pose: state, anchors: { hand } });
  keeperFrame = {
    subject: { id: 'keeper', kind: 'actor', layer: world, root: point(0, 0), height: 1,
      bounds: box(x - size * .37, y - size, size * .99, size),
      face: box(x - size * .22, y - size * .96, size * .44, size * .27),
      contact: { point: point(x, y), surface: point(x, y) } },
    pose: { id: 'keeper', role: 'npc', x, y: y - size, height: size, revision, state,
      action: replying ? effect.id : null },
  };
}

function cord(g, pinned, phase) {
  const [a, b] = [exhibitBox(g, 0), exhibitBox(g, pinned)];
  const bottom = (card) => card.y + card.height - 7;
  let points, curve;
  if (!g.phone) {
    points = [[g.x(0), bottom(a)], [g.x(pinned), bottom(b)]];
    curve = [g.x(0) + (g.x(pinned) - g.x(0)) / 2, Math.min(g.pin - 8, bottom(a) + g.h * .073)];
  } else if (pinned === 2) {
    points = [[a.x + 9, bottom(a)], [a.x - 4, bottom(a)], [a.x - 4, bottom(b)], [b.x + 9, bottom(b)]];
  } else {
    const inner = a.x + a.width;
    points = [[inner - 9, bottom(a)], [inner + 2, bottom(a) + 6], [b.x - 2, bottom(b) + 6], [b.x + 9, bottom(b)]];
  }
  if (!curve && phase < 1) {
    const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
    let remaining = lengths.reduce((sum, value) => sum + value, 0) * phase;
    for (let i = 0; i < lengths.length; i++) {
      if (remaining < lengths[i]) {
        const [x, y] = points[i], [nx, ny] = points[i + 1];
        const fraction = remaining / lengths[i];
        points.splice(i + 1, points.length, [x + (nx - x) * fraction, y + (ny - y) * fraction]);
        break;
      }
      remaining -= lengths[i];
    }
    phase = 1;
  }
  look.link({ role: 'evidence-cord', points, curve, phase });
}

function feedback(g, S, effect, age, reducedMotion, status) {
  if (!effect || age < 0 || age > 900) return;
  const [verb, slot] = effect.id.split('-');
  const index = Number(slot);
  if (!['inspect', 'link', 'accuse', 'next'].includes(verb) && S.ruling !== 'fileExpired') return;
  const terminal = status !== 'playing';
  const kind = terminal ? 'terminal-payoff' : !effect.good ? 'rejected-action' : verb === 'link' ? 'transfer'
    : verb === 'inspect' ? 'contact' : 'state-change';
  const evidence = verb === 'inspect' || verb === 'link';
  const target = terminal ? traceBox(g, false) : evidence ? exhibitBox(g, index) : verb === 'accuse' ? triggerBox(g, index)
    : centered(g.w / 2, g.h * .58, g.width * .65, 72);
  const source = verb === 'link' ? exhibitBox(g, 0) : null;
  const at = (r) => point(r.x + r.width / 2, r.y + r.height - 5);
  const event = presentation.event({ id: effect.id, kind, at: at(target),
    objectRole: evidence ? evidenceRoles[index] : triggerRoles[index] ?? evidenceRoles[0],
    ...(source && { sourceRole: evidenceRoles[0], anchors: { from: at(source) } }),
    state: terminal ? status : effect.good ? 'accepted' : 'rejected' });
  const cue = presentation.sample(event, age, reducedMotion);
  if (cue) look.effect({ ...cue, role: 'presentation-event', area: target, tone: effect.good && status !== 'lost' ? 'success' : 'danger' });
}

export function paint(ctx, { S, layout, time, effect, age, motion, status }) {
  const g = geometry(layout);
  const bounds = box(0, 0, g.w, g.h);
  const focal = point(g.w * (g.phone ? .77 : .72), g.top - 8);
  const size = Math.min(g.top * .78, g.w * (g.phone ? .40 : .225));
  const frame = { viewport: layout, time, reducedMotion: !motion, locale: document.documentElement.lang };
  const playing = status === 'playing';
  look.frame(ctx, frame, setting, () => {
    look.background({ role: 'inquiry-site', bounds, horizon: g.top, variant: setting, state: setting, at: focal, size });
    look.tile({ role: 'evidence-bench', footprint: box(g.left, g.top, g.width, g.h - g.top),
      polygon: [[g.left + g.width * .054, g.top], [g.left + g.width * .946, g.top],
        [g.w - 3, g.h], [3, g.h]] });
  }, () => {
    look.entity({ role: 'incident-signal', at: focal, variant: setting, state: setting, size });
    keeper(g, effect, motion ? age : 1200, S.turn, time);
    if (playing) look.surface({ role: 'paper-feed', box: box(g.left + 13, g.h * (g.phone ? .749 : .732),
      g.width - 26, g.phone ? 19 : 27) });
    if (!S.review) {
      for (const i of ids) look.surface({ role: evidenceRoles[i], box: exhibitBox(g, i),
        state: exhibitState(S, i, i === guidedExhibit) });
      if (S.pinned) cord(g, S.pinned, motion && effect?.id.startsWith('link-') ? Math.max(0, Math.min(1, age / 470)) : 1);
      for (const i of ids.slice(0, 3)) look.surface({ role: triggerRoles[i], box: triggerBox(g, i),
        state: S.blamed.includes(i) ? 'rejected' : S.pinned ? 'available' : 'locked' });
    } else {
      const state = S.verdict !== -1 ? 'solved' : 'unsolved';
      const value = motion && effect?.id.startsWith('accuse-') ? Math.max(0, Math.min(1, age / 500)) : 1;
      look.meter({ role: 'case-trace', box: traceBox(g, playing), state, value });
      if (playing) look.surface({ role: 'case-docket', box: centered(g.w / 2, g.h * (g.phone ? .578 : .60),
        Math.min(g.w - 36, 460), g.phone ? 103 : 112), state });
    }
    if (!playing) look.surface({ role: 'case-docket', state: status,
      box: centered(g.w / 2, g.h * (g.h < 500 ? .5 : .68), Math.min(g.phone ? 302 : 476, g.w - 28), g.phone ? 230 : 296) });
    feedback(g, S, effect, age, !motion, status);
  });
}
