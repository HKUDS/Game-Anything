import art from './art-settings.js';
import { depth } from './cast.js';
import { content, newLook, look } from './art-look.js';
import { drawChamber, petitionBox, positions, seatStates } from './chamber.js';

export const clock = false;
export const quotaKey = 'quotaStory';
export const roundKey = 'storyRound';
export const winKey = 'storyWin';
export const lossKey = 'storyLoss';
export const opening = () => '';

let witness;
let stage;
let lastSeal;
let bubble;
let openingAt = 0;
let openingRun;
const canvas = document.querySelector('#stage > canvas');
const seal = document.querySelector('#result-mark');
const OPENING_LINE_MS = 1700;
const speechLook = newLook();
const resultLook = newLook();

export function decorateShell() {
  for (const selector of ['#ready', '#end', '#menu', '#news', '#mast h1', '#mast .goal', '#mast .story-subtitle']) {
    const element = document.querySelector(selector);
    look.surface({ role: selector.startsWith('#mast') ? 'mast' : 'story-panel', element });
  }
  for (const element of document.querySelectorAll('.setting, #start, #restart, #end-reset, #resume, #reset')) {
    look.hint({ role: 'control', element, state: element.hasAttribute('data-primary') ? 'primary' : 'ready' });
  }
}
export function decorateStat(element, opts) {
  return look.meter({ role: 'readout', element, variant: opts.style, state: opts.meter?.warn ? 'warning' : 'normal' });
}

// The objection on the floor alternates between the two townsfolk; the chair speaks at the vote.
const floorSpeaker = (rebuttal) => rebuttal % 2 ? 4 : 3;
// The speaker who raised the objection the party just answered.
const waitingState = (S) => S.present < S.quorum ? 'warning' : 'normal';
const answeredSpeaker = (S) => floorSpeaker(Math.max(0, S.rebuttal - 1));

function speech({ S, config, t, locale }) {
  const ruleKey = (release) => release.basis === 'present' ? 'majorityPresent' : release.strict ? 'majorityCast' : 'twoThirdsCast';
  if (S.mode === 'read' && S.turn === 0) {
    return { speaker: 5, recipient: 3, kind: 'exchange', exchange: 'opening', key: 'open-0', text: t('openFloor'),
      alternate: { speaker: 3, recipient: 5, key: 'open-1', text: t('openAsk', { prop: content.require('petition').noun[document.documentElement.lang] }) } };
  }
  if (S.mode === 'debate') {
    const speaker = floorSpeaker(S.rebuttal);
    return { speaker, kind: 'bark', key: 'objection-' + S.round + '-' + S.rebuttal, concern: S.intent,
      tag: locale.concerns[S.intent], text: '“' + locale.lines[S.intent][(S.rebuttal + S.round) % 3] + '”' };
  }
  if (S.mode === 'vote') {
    const release = config.ballots[S.round];
    const base = release.basis === 'present' ? S.present : S.yes + S.no;
    const fraction = base * release.numerator / release.denominator;
    const needed = Math.max(1, release.strict ? Math.floor(fraction) + 1 : Math.ceil(fraction));
    const short = S.present < S.quorum;
    return { speaker: 5, kind: 'bark', key: 'vote-' + S.round + '-' + S.present,
      text: short ? t('recallPrompt') : t(ruleKey(release)) + ' · ' + t('ballotNeeded', { needed }) };
  }
  return null;
}

// Wrapped lines leave the bubble wider than its words: shrink it to the longest line.
function fitBubble(el) {
  el.style.width = '';
  const slack = Math.min(...[...el.querySelectorAll('.say')].map((part) => {
    const range = document.createRange();
    range.selectNodeContents(part);
    const rects = [...range.getClientRects()];
    if (!rects.length || !part.offsetWidth) return Infinity;
    return part.getBoundingClientRect().width - (Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left)));
  }));
  if (Number.isFinite(slack) && slack > 2) el.style.width = Math.ceil(el.getBoundingClientRect().width - slack + 1) + 'px';
}

function placeBubble(el, spot, w) {
  fitBubble(el);
  const half = el.offsetWidth / 2;
  const center = Math.min(w - half - 6, Math.max(half + 6, spot.x));
  el.style.left = Math.round(center) + 'px';
  el.style.top = Math.round(spot.feet - spot.height - 6) + 'px';
  el.style.setProperty('--tail', Math.round(spot.x - center) + 'px');
}

function fillBubble(el, line, palette) {
  Object.assign(el.dataset, { gaLifeSpeech: line.key, speaker: 'actor-' + line.speaker, kind: line.kind,
    recipient: line.recipient === undefined ? '' : 'actor-' + line.recipient, exchange: line.exchange ?? line.key });
  el.querySelector('[data-ga-life-line]').textContent = line.text;
  const mark = el.querySelector('canvas');
  const c = mark.getContext('2d');
  const size = mark.width;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, size, size);
  speechLook.frame(c, { viewport: { w: size, h: size }, palette, reducedMotion: true },
    [line.concern, palette.pack], () => {
      speechLook.hint({ role: 'speech-mark', box: { x: 0, y: 0, width: size, height: size }, index: line.concern });
    }, () => {});
}

export function view({ S, config, layout, status, t, locale, button, label, legal, palette }) {
  bubble = undefined;
  if (status !== 'playing') return;
  const { w, phone } = layout;
  const pos = positions(layout);
  const { cast, plate, lectern } = pos;
  const clampX = (x, width) => Math.min(w - width / 2 - 8, Math.max(width / 2 + 8, x));
  const at = (i, width) => ({ x: clampX(cast[i].x, width), y: cast[i].feet + (i < 3 ? plate.gap : plate.npcGap), w: width });
  // Each control carries its consequence, worked out from the public tally, before it is used.
  const action = (id, body, where, style, opts = {}, delta) => {
    if (!legal.has(id)) return;
    const el = button(id, body, where, { style, ...opts });
    look.hint({ role: 'control', element: el, variant: style.split(' ')[0], state: opts.hot ? 'primary' : 'ready' });
    const sub = el.querySelector('.action-sub');
    if (!sub) return;
    sub.dataset.gaPreview = '';
    if (delta) {
      const [key, value, copy] = delta;
      sub.replaceChildren();
      const claim = document.createElement('b');
      Object.assign(claim.dataset, { gaDelta: key, gaValue: String(value) });
      look.hint({ role: 'delta', element: sub, state: value > 0 ? 'gain' : 'cost' });
      claim.textContent = (value > 0 ? '+' : '') + value;
      sub.append(claim, ' ' + copy);
    }
  };
  const mode = S.mode;
  const count = mode === 'debate' ? ' · ' + t('answerSlot', { n: S.rebuttal + 1, total: config.beats }) : '';
  // A short phone has no room for the chapter card; the scene count in the header carries it.
  if (pos.marker) look.surface({ role: 'plate', element: label(locale.chapter[S.round] + count, pos.marker, { style: 'scene-marker' }) });
  // Low on the lectern front, so the chair behind it stays in view.
  const onLectern = { x: lectern.x, y: lectern.top + lectern.height * .72, w: phone ? 176 : 220 };

  if (mode === 'read') {
    action('read', locale.choices[0], onLectern, 'artifact', { hot: true, symbol: '◇', sub: t('readPreview', { n: config.beats }) });
  }
  if (mode === 'pledge') {
    action('witness', locale.choices[1], at(3, plate.npcWidth), 'plate pledge', { hot: true, symbol: '◇', sub: t('pledgeEvidence') });
    action('escort', locale.choices[2], at(4, plate.npcWidth), 'plate pledge', { symbol: '↗', sub: t('pledgeEscort') });
  }
  if (mode === 'debate') {
    for (const [i, id] of ['evidence', 'assure', 'bargain'].entries()) {
      action(id, locale.roles[i][2], at(i, plate.width), 'plate role role-' + i,
        { symbol: ['▤', '◈', '⇄'][i], sub: t('replyPreview', { concern: locale.concerns[i] }) });
    }
  }
  if (mode === 'vote') {
    const waiting = S.present < S.quorum;
    const release = config.ballots[S.round];
    const base = release.basis === 'present' ? S.present : S.yes + S.no;
    const margin = S.yes * release.denominator - base * release.numerator;
    const passes = !waiting && base > 0 && (release.strict ? margin > 0 : margin >= 0);
    action('vote', locale.choices[3], onLectern, 'artifact ballot', { hot: !waiting, symbol: '✦', sub: ' ' },
      ['good', Number(passes), t(passes ? 'votePasses' : 'voteFails')]);
    action('recall', locale.choices[4], at(4, plate.npcWidth), 'plate recall',
      { hot: waiting, symbol: '↶', sub: t('recallPreview', { n: S.pledge === 'escort' ? 2 : 1 }) });
  }
  if (mode === 'vote') {
    const [yes, seats] = pos.tallies;
    const chips = [label(t('roundVote', S), yes, { style: 'tally-chip' }),
      label(t('seats', S), seats, { style: S.present < S.quorum ? 'tally-chip quorum-danger' : 'tally-chip' })];
    look.meter({ role: 'readout', element: chips[0], state: 'normal' });
    look.meter({ role: 'readout', element: chips[1], state: waitingState(S) });
    if (pos.tallyAlign === 'row') {
      // On a phone the count sits in one row on the floor in front of the party, where the
      // reply plates stood during the debate.
      const [a, b] = chips.map((el) => el.offsetWidth);
      const start = pos.tallies[0].x - (a + b + 6) / 2;
      chips[0].style.left = start + a / 2 + 'px';
      chips[1].style.left = start + a + 6 + b / 2 + 'px';
    }
  }
  const idleText = mode === 'pledge' ? t('waitPledge') : mode === 'vote' ? t('waitVote') :
    mode === 'debate' ? t('waitDebate') : locale.choices[5];
  action('wait', idleText, { x: pos.wait.x, y: pos.wait.y, w: pos.wait.width }, 'idle');

  const line = speech({ S, config, t, locale });
  if (!line) return;
  bubble = label('', { x: 0, y: 0 }, { style: 'speech story-speech' + (line.concern !== undefined ? ' objection' : '') +
    (line.speaker === 5 && !line.alternate ? ' chair' : '') });
  look.surface({ role: 'speech', element: bubble });
  const mark = document.createElement('canvas');
  mark.width = mark.height = 48;
  const words = document.createElement('span');
  words.dataset.gaLifeLine = '';
  // The concern's name leads the line in the same flow, so short tags do not take a row of their own.
  const say = document.createElement('span');
  say.className = 'say';
  if (line.tag) {
    const tag = document.createElement('b');
    tag.className = 'concern';
    tag.textContent = line.tag;
    say.append(tag, ' ');
  }
  say.append(words);
  bubble.append(mark, say);
  bubble.line = line;
  bubble.shown = undefined;
  bubble.cast = cast;
  bubble.width = w;
  bubble.palette = palette;
}

function updateBubble(S) {
  if (!bubble) return;
  const { line } = bubble;
  let current = line;
  if (line.alternate) {
    if (openingRun !== S) { openingRun = S; openingAt = performance.now(); }
    const phase = Math.floor((performance.now() - openingAt) / OPENING_LINE_MS) % 2;
    current = phase ? { ...line, ...line.alternate } : line;
  }
  if (bubble.shown === current.key) return;
  bubble.shown = current.key;
  fillBubble(bubble, current, bubble.palette);
  placeBubble(bubble, bubble.cast[current.speaker], bubble.width);
}

function drawSeal({ S, p, layout, status }) {
  if (status === 'playing') {
    lastSeal = undefined;
    return;
  }
  const width = seal.clientWidth, height = seal.clientHeight;
  const signature = [width, height, layout.dpr, status, S.turn, S.seed, S.yes, S.present, S.no].join(':');
  if (signature === lastSeal || !width || !height) return;
  lastSeal = signature;
  seal.width = width * layout.dpr;
  seal.height = height * layout.dpr;
  const c = seal.getContext('2d');
  c.scale(layout.dpr, layout.dpr);
  resultLook.frame(c, { viewport: { w: width, h: height }, palette: p, reducedMotion: true }, signature, () => {
    resultLook.surface({ role: 'story-seal', box: { x: 0, y: 0, width, height }, state: status, samples: seatStates(S) });
  }, () => {});
}

export function paint(ctx, frame) {
  const { S, layout, status } = frame;
  const speaker = S.mode === 'debate' || (S.mode === 'vote' && frame.effect && frame.effect.id !== 'recall')
    ? answeredSpeaker(S) : 3;
  const actors = drawChamber(ctx, frame, art.slots.scene, speaker);
  const pos = positions(layout);
  if (status !== 'playing') {
    seal.style.left = pos.lectern.x + 'px';
    seal.style.top = (pos.lectern.top + pos.lectern.height * .82) + 'px';
  }
  drawSeal(frame);
  updateBubble(S);
  witness = {
    depth: depth(pos.lectern.x, pos.horizon),
    actors: actors.map(({ id, player, x, y, height, pose, action }) => ({
      id, role: player ? 'player' : 'npc', x, y, height, state: pose, revision: S.turn, action,
    })),
    status,
  };
  stage = {
    scene: art.slots.scene + '-' + S.round,
    petition: petitionBox(pos.lectern),
    subjects: actors.map(({ id, x, y, height, root, contact }) => ({
      id, kind: 'actor', layer: canvas, height, root, contact,
      bounds: { x: x - height * .23, y, width: height * .55, height },
      face: { x: x - height * .14, y, width: height * .29, height: height * .215 },
    })),
  };
}

window.__GA_LIFE__ = () => witness;
window.__GA_ART_STAGE__ = () => stage;
