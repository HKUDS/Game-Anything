import { createCourt, W, H } from './court.js';
import zh from './i18n/zh-CN.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { sfx, unlock, setMuted, isMuted } from './audio.js';

const {
  RULES, CASES, DIFF, SCORE, START, PRACTICE_GROUNDS, createEnvironment, localizedTrial, order, reasonsFor, recordText, resolve, verdictOf,
  armObjection, callTiming, nextQuestion, openDecision: startDecision, revealQuestion, revealUnits, startQuestion, timedOut,
} = window.ObjectionHearing;
const kernel = window.GAKernel(window.GAME_RULES);

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fast = params.get('fast') === '1';
const asked = params.get('lang') === 'en' || params.get('lang') === 'th' ? params.get('lang') : 'zh-CN';
// Case text (questions, replies, record) exists only in zh-CN and en: th plays the English case with Thai UI text.
const lang = asked === 'th' ? 'en' : asked;
// th falls back to the English table for any key th.json does not have yet.
const fill = (base, over) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, over?.[k] === undefined ? v
  : v && typeof v === 'object' && !Array.isArray(v) ? fill(v, over[k]) : over[k]]));
const L = asked === 'th' ? fill(en, (await import('./i18n/th.json', { with: { type: 'json' } })).default) : lang === 'en' ? en : zh;
const format = (text, fields) => text.replace(/\{(\w+)\}/g, (_, key) => fields[key]);
const nameOf = (reason) => L.reasons[reason][0];
document.documentElement.lang = asked;
document.title = L.title;
document.querySelectorAll('[data-copy]').forEach((el) => { el.textContent = L[el.dataset.copy]; });

window.ga = createEnvironment();
const stage = $('stage');
const narrow = matchMedia('(max-width: 720px) and (orientation: portrait)');
// Phones held sideways lay the courtroom out at native size so every touch target stays thumb-sized.
const short = matchMedia('(max-height: 500px) and (orientation: landscape)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const court = createCourt(stage);
const P = court.people;
// The stage keeps a 900-unit short side on landscape screens and grows to the screen's aspect,
// so the courtroom fills the window instead of letterboxing. Phones lay out natively.
function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  stage.style.setProperty('--ui-scale', 1);
  if (narrow.matches || short.matches) {
    stage.style.transform = stage.style.width = stage.style.height = '';
    court.view(innerWidth, innerHeight, dpr, narrow.matches);
    return;
  }
  const aspect = innerWidth / innerHeight;
  const width = aspect >= W / H ? H * aspect : W, height = width / aspect;
  const scale = innerWidth / width;
  stage.style.width = width + 'px';
  stage.style.height = height + 'px';
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  stage.style.setProperty('--ui-scale', scale);
  court.view(width, height, scale * dpr, false);
}
addEventListener('resize', () => { fit(); fitGrounds(); });
fit();

// Every pose change is a visible state of a character; the action that caused it is kept with it.
const LIFE_STATE = { idle: 'idle', point: 'work', cheer: 'celebrate', slump: 'fail' };
const lives = new Map();
let cause = null;
function live(id, state) {
  const { revision = 0 } = lives.get(id) ?? {};
  lives.set(id, { state, revision: revision + 1, action: cause });
}
for (const [id, person] of Object.entries(P)) {
  const setPose = person.setPose;
  person.setPose = (pose) => { setPose(pose); live(id, LIFE_STATE[pose]); };
}
// Portrait chip for the speech bubble, painted from the speaker's own colours.
function drawFace(canvas, { skin, outfit, hair, hairStyle, glasses }) {
  const c = canvas.getContext('2d');
  const s = canvas.width;
  c.clearRect(0, 0, s, s);
  c.lineWidth = s * 0.06;
  c.strokeStyle = '#1d2747';
  c.fillStyle = outfit;
  c.beginPath(); c.ellipse(s / 2, s * 1.04, s * 0.42, s * 0.34, 0, Math.PI, 0); c.fill(); c.stroke();
  c.fillStyle = skin;
  c.beginPath(); c.arc(s / 2, s * 0.46, s * 0.3, 0, Math.PI * 2); c.fill(); c.stroke();
  if (hairStyle !== 'bald') {
    c.fillStyle = hairStyle === 'cap' ? '#e8483a' : hair;
    c.beginPath(); c.arc(s / 2, s * 0.46, s * 0.3, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#1d2747';
  for (const dx of [-0.11, 0.11]) { c.beginPath(); c.arc(s / 2 + dx * s, s * 0.5, s * 0.035, 0, Math.PI * 2); c.fill(); }
  if (glasses) {
    c.lineWidth = s * 0.03;
    for (const dx of [-0.11, 0.11]) { c.beginPath(); c.arc(s / 2 + dx * s, s * 0.5, s * 0.075, 0, Math.PI * 2); c.stroke(); }
  }
}

const briefing = $('docket');
const caseButtons = CASES.map((trial, i) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'docket-entry';
  const number = document.createElement('span');
  number.textContent = format(L.caseNumber, { number: i + 1 });
  const title = document.createElement('strong');
  title.textContent = localizedTrial(trial, lang).title;
  const locked = document.createElement('small');
  button.append(number, title, locked);
  button.addEventListener('click', () => selectCase(i));
  briefing.appendChild(button);
  return { button, locked };
});

const witnesses = CASES.flatMap((trial) => trial.acts.map(({ witness }) => witness));
// Floor labels name only the roles in the exchange; the speech bubble carries the full name.
const TAGS = [['judge', '', 'judge'], ...witnesses.map((id) => [id, 'wit', 'witness']), ['prosecutor', 'foe', 'prosecutor'],
  ['player', 'me', 'player']];
const tagEls = TAGS.map(([id, cls, role]) => {
  const el = document.createElement('div');
  el.className = 'tag ' + cls;
  el.textContent = L.roles[role];
  $('tags').appendChild(el);
  return [id, el];
});

const storageKey = 'objection.receipt-completed';
let receiptComplete = false;
try { receiptComplete = localStorage.getItem(storageKey) === '1'; } catch { /* Progress is also kept for this visit. */ }
const defaultDiff = Object.hasOwn(DIFF, params.get('diff')) ? params.get('diff') : 'normal';
let diff = defaultDiff;
const seed = Number(params.get('seed')) || (Date.now() % 100000);
let replay = false;
let taskDescriptor = null;
let selected = 0;
let trial = localizedTrial(CASES[0], lang);
let G;
let bubbleOwner = null;
let playedRecord = false;
let last = performance.now();
let lastPaint = -Infinity;
const gameTime = () => G.t + Math.max(0, performance.now() - last) / 1000;

function selectCase(index) {
  if (index === 1 && !receiptComplete && !replay) return;
  selected = index;
  trial = localizedTrial(CASES[index], lang);
  $('pitch').textContent = trial.pitch;
  $('caseTitle').textContent = trial.title;
  $('actTag').textContent = format(L.caseNumber, { number: index + 1 });
  court.setWitness(trial.acts[0].witness);
  court.setDefendant(index);
  caseButtons.forEach(({ button, locked }, i) => {
    const lockedByProgress = !taskDescriptor && i === 1 && !receiptComplete;
    button.disabled = taskDescriptor ? i !== index : lockedByProgress;
    locked.textContent = lockedByProgress ? L.locked : '';
    locked.hidden = !lockedByProgress;
    button.setAttribute('aria-pressed', String(i === index));
  });
}
function phase(name) {
  G.phase = name;
  stage.dataset.phase = name;
  $('passBtn').disabled = !replay && name === 'armedWait';
}
function schedule(fn, delay) {
  const run = G;
  setTimeout(() => { if (run === G) fn(); }, delay);
}
const newStats = () => ({ sustained: 0, perfect: 0, wrong: 0, proper: 0, missed: 0, passed: 0, total: 0 });
function setup() {
  G = {
    list: order(trial, seed), a: 0, i: 0, jury: START, patience: 5, record: null,
    combo: 0, best: 0, viewers: 186, t: 0, shown: 0, seenReason: [],
    stats: newStats(), mistakes: [],
  };
  playedRecord = false;
  $('exhibit').hidden = true;
  $('resultRecord').hidden = true;
  $('end').classList.remove('on');
  $('actCard').classList.remove('on');
  $('ruling').className = 'panel';
  $('lane').style.display = 'none';
  $('chat').replaceChildren();
  $('copy').textContent = L.copy;
  hush(); coach(''); hearts(); jury(); combo(false); viewers(0);
  P.player.setPose('idle');
  P.defendant.setPose('idle');
  P.nora.setPose('idle');
  court.verdict(null);
}
function docket(index = selected) {
  selectCase(index);
  setup();
  phase('intro');
  $('intro').classList.add('on');
}

// The two meters declare their scale, their losing edge and how close the player is to it.
function hearts() {
  $('hearts').innerHTML = Array.from({ length: 5 }, (_, k) => `<i class="${k < G.patience ? '' : 'off'}"></i>`).join('');
  const level = G.patience <= 1 ? 'danger' : G.patience === 2 ? 'caution' : 'ok';
  $('patienceMeter').dataset.gaLevel = level;
  $('patienceWarn').hidden = level !== 'danger';
  $('patienceWarn').textContent = L.patienceLow;
}
const caseLength = () => G.list.reduce((n, questions) => n + questions.length, 0);
function jury() {
  const target = trial.thresholds.acquit;
  const left = 100 - Math.min(100, G.jury * 90 / target);
  $('jury').style.setProperty('--j', left + '%');
  // The verdict comes after the case's last question: reach the acquittal line by then.
  const total = caseLength();
  const done = G.list.slice(0, G.a).reduce((n, questions) => n + questions.length, 0) + Math.min(G.i, G.list[G.a]?.length ?? 0);
  const remaining = Math.max(0, total - done);
  const meter = $('juryMeter');
  Object.assign(meter.dataset, { gaMax: target, gaDue: total, gaTarget: target });
  $('juryNow').textContent = G.jury;
  $('juryGoal').textContent = target;
  $('juryDue').textContent = format(L.juryDue, { current: Math.min(total, done + 1), total });
  const lost = G.jury + SCORE.sustained + SCORE.perfect < target && remaining <= 1 || G.jury + (SCORE.sustained + SCORE.perfect) * remaining < target;
  const final = remaining === 1 && G.jury + SCORE.missed < target;
  const level = lost || final ? 'danger' : G.jury + SCORE.sustained * remaining < target ? 'caution' : 'ok';
  meter.dataset.gaLevel = level;
  $('juryWarn').hidden = level !== 'danger';
  $('juryWarn').textContent = final && !lost ? L.juryFinal : L.juryBehind;
}
function combo(bump) { const n = $('comboN'); n.textContent = '×' + G.combo; if (bump) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); } }
function chat(pool, n = 1) {
  const box = $('chat');
  const bag = typeof pool === 'string' ? pool.split('\n') : pool.slice();
  for (let k = 0; k < n && bag.length; k++) {
    const d = document.createElement('div');
    d.className = 'chat';
    d.textContent = bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
    box.appendChild(d);
  }
  while (box.children.length > 3) box.firstChild.remove();
}
function viewers(delta) { G.viewers = Math.max(60, G.viewers + delta); $('viewers').textContent = G.viewers; }
// Each line names who says it to whom: a bark to the room, or one side of an exchange that the other answers.
function say(id, html, cls, { to = null, kind = 'bark', exchange = '', line = id, at = G } = {}) {
  const person = P[id];
  const bubble = $('bubble');
  if (bubbleOwner !== person) drawFace($('bubbleFace'), person.look);
  bubbleOwner = person;
  bubble.className = 'bubble panel on ' + cls;
  Object.assign(bubble.dataset, { gaLifeSpeech: `${selected}-${at.a}-${at.i}-${line}`, speaker: id, recipient: to ?? '', kind, exchange });
  // The bubble names the role and the person's short name; the case file keeps the full description.
  const role = id === 'judge' || id === 'prosecutor' || id === 'player' ? id : witnessId() === id ? 'witness' : null;
  $('bubbleWho').textContent = role && lang !== 'en' ? L.roles[role] : L.people[id];
  $('bubbleText').innerHTML = html;
  live(id, person.pose === 'idle' ? 'react' : LIFE_STATE[person.pose]);
}
function hush() { $('bubble').className = 'bubble panel'; bubbleOwner = null; }
function splash(text, blue) {
  const s = $('splash');
  s.textContent = text;
  s.className = blue ? 'blue' : '';
  void s.offsetWidth;
  s.classList.add('on');
}
function coach(html) {
  const c = $('coach');
  c.innerHTML = html;
  c.className = html ? 'panel on' : 'panel';
}
const act = () => trial.acts[G.a];
const q = () => G.list[G.a][G.i];
const witnessId = () => act()?.witness;
const defendant = () => selected === 0 ? P.defendant : P.nora;
function reasons() {
  const available = reasonsFor(CASES[selected], G.a);
  if (!G.practice) return available;
  return Object.fromEntries(PRACTICE_GROUNDS[CASES[selected].id].map((id) => [id, available[id]]));
}
const active = () => ['ask', 'decide', 'armedWait'].includes(G.phase);
const proceed = () => {
  if (replay && active()) {
    const action = taskDescriptor && !kernel.api.legalActions().some(({ id }) => id === 'pass') ? 'wait' : 'pass';
    return kernel.api.step(action);
  }
  if (G.phase === 'ask' && G.shown < G.units.length) {
    G.shown = G.units.length;
    openDecision();
  } else if (G.phase === 'decide') call('pass');
};

function showAct() {
  phase('actcard');
  $('actK').textContent = format(L.act, { current: G.a + 1, total: G.list.length });
  $('actTitle').textContent = act().title;
  $('actRule').innerHTML = act().rule;
  $('actCard').classList.add('on');
  court.setWitness(witnessId());
}
function startAct(initialQuestion = 0) {
  if (G.phase !== 'actcard') return;
  $('actCard').classList.remove('on');
  $('actTag').textContent = format(L.actShort, { n: G.a + 1 });
  G.i = initialQuestion;
  $('reasonButtons').replaceChildren(...Object.entries(reasons()).map(([id, { key }]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.dataset.r = b.dataset.gaAction = id;
    b.setAttribute('aria-keyshortcuts', key);
    b.setAttribute('aria-describedby', 'objPreview');
    b.innerHTML = `<kbd>${key}</kbd><span>${nameOf(id)}</span><small class="once" data-ga-limit="1/1">${L.once}</small>`;
    b.addEventListener('click', () => { unlock(); call(id); });
    return b;
  }));
  ask();
}
// A single long word (e.g. "Authentication") must not spill out of a narrow phone ground button:
// shrink that label until the button stops overflowing.
function fitGrounds() {
  for (const b of document.querySelectorAll('#reasonButtons .btn')) {
    const label = b.querySelector('span');
    label.style.fontSize = '';
    const over = () => b.scrollWidth > b.clientWidth || label.scrollWidth > label.clientWidth + 1 || label.getBoundingClientRect().right > b.getBoundingClientRect().right;
    for (let size = parseFloat(getComputedStyle(b).fontSize); b.offsetWidth && over() && size > 10; size -= 0.5) label.style.fontSize = size - 0.5 + 'px';
  }
}
function ask() {
  const Q = q();
  startQuestion(G, Q, DIFF[diff], gameTime());
  phase(G.phase);
  G.units = revealUnits(Q.text, lang);
  G.hotSent = false;
  // Question progress within the act as pips: the case-wide count lives in the jury meter.
  const qNum = $('qNum'), count = G.list[G.a].length;
  qNum.innerHTML = Array.from({ length: count }, (_, k) => `<i class="${k < G.i ? 'done' : k === G.i ? 'now' : ''}"></i>`).join('');
  qNum.setAttribute('aria-label', format(L.question, { current: G.i + 1, total: count }));
  $('ruling').className = 'panel';
  $('lane').style.display = '';
  fitGrounds();
  $('lane').classList.remove('locked');
  $('objBtn').classList.remove('armed');
  document.querySelectorAll('#lane .btn').forEach((b) => b.classList.remove('press'));
  $('qNum').classList.remove('ack');
  P.prosecutor.setFace({ brows: 0.2, mouth: 'open' });
  P.prosecutor.setPose('point');
  P.player.setFace({ brows: -0.1 });
  P.player.setPose('idle');
  const witness = P[witnessId()];
  witness.setFace({ brows: -0.25, mouth: 'flat' });
  witness.sweatOn = witnessId() === 'clerk';
  const tutorial = (selected === 0 ? [L.coachPass, L.coachCross, L.coachManager][G.a] : L.coachPass);
  coach(Q.tutorial ? tutorial : '');
  if (!replay && Math.random() < 0.5) chat(L.chat.waiting);
  renderQuestion();
}
function renderQuestion() {
  // A replayed question that has not started yet leaves the floor to whoever spoke last.
  if (replay && !G.shown) return;
  const trigger = q().trigger ?? Infinity;
  const marked = G.units.map((unit, index) => {
    const cls = index >= G.shown ? 'hid' : index >= trigger && G.phase === 'decide' && selected === 0 ? 'hl' : '';
    return `<span class="c ${cls}">${unit}</span>`;
  });
  say('prosecutor', marked.join(''), 'foe', { to: witnessId(), kind: 'exchange', exchange: `${selected}-${G.a}-${G.i}` });
}
function openDecision() {
  const Q = q();
  const first = startDecision(G, Q, DIFF[diff], gameTime());
  phase(G.phase);
  document.querySelectorAll('#lane .btn').forEach((b) => b.classList.remove('press'));
  $('qNum').classList.remove('ack');
  renderQuestion();
  if (first) {
    const [reason, hint] = L.reasons[Q.answer];
    if (selected === 0) coach(format(L.coachFirst, { hint, key: reasons()[Q.answer].key, reason }));
  }
}
function call(action) {
  if (!active()) return;
  if (replay) return kernel.api.step(action);
  const Q = q();
  const { revealed, perfect } = callTiming(G, action);
  if (action !== 'pass') {
    sfx.objection();
    splash(L.object);
    if (!reducedMotion.matches) court.closeup(1.1);
    P.player.setPose('point');
    P.player.setFace({ brows: 0.35, mouth: 'open' });
    say('player', action === 'noground' ? L.stall : format(L.objectionReason, { reason: nameOf(action) }), 'me', { to: 'judge' });
    document.querySelector(`.btn[data-r="${action}"]`)?.classList.add('press');
  }
  phase('ruling');
  $('lane').classList.add('locked');
  $('objBtn').classList.remove('armed');
  coach('');
  schedule(() => rule(resolve(G, Q, action, revealed, perfect), action), action === 'pass' ? 150 : 750);
}
function showRecord() {
  const panel = $('exhibit');
  const full = G.record === 'full';
  panel.classList.toggle('full', full);
  panel.innerHTML = `<b>${format(L.exhibitNote, { id: full ? '12B' : '12A' })}</b>
    <div class="exhibit-frame" aria-hidden="true"><i class="exhibit-curtain"></i><i class="exhibit-crate"></i><i class="exhibit-trolley"></i></div>
    <p>${recordText(G.record, lang)}</p>`;
  panel.hidden = false;
  playedRecord = true;
  sfx.exhibit(full);
  chat(full ? L.chat.record : L.chat.crop, 2);
}
function recordCall(Q, ruling, action) {
  const st = G.stats;
  st.total++;
  if (ruling.kind === 'sustained') {
    st.sustained++;
    if (ruling.perfect) st.perfect++;
    G.combo++;
    G.best = Math.max(G.best, G.combo);
    return;
  }
  if (ruling.kind === 'passed') {
    st.passed++;
    return;
  }
  G.combo = 0;
  const right = Q.answer === 'pass' ? L.pass : nameOf(Q.answer);
  if (ruling.kind === 'missed') {
    st.missed++;
    G.mistakes.push({ text: Q.text, wrong: L.didNotObject, right, why: Q.why });
    return;
  }
  const wrong = ruling.kind === 'wrongReason';
  const early = ruling.kind === 'early';
  if (wrong) st.wrong++; else st.proper++;
  const said = action === 'noground' ? L.noReason : nameOf(action);
  G.mistakes.push({ text: Q.text, wrong: wrong ? format(L.said, { said }) : early ? L.premature : L.mistaken,
    right: early ? format(L.waitForGround, { right }) : right, why: (action === 'noground' ? L.groundsRule : '') + Q.why });
}
// The courtroom's reaction to a ruling. Live play and committed replay steps both stage it;
// only live play adds sound and the full-screen splash.
function courtReacts(r, action, Q, at, live) {
  if (r.kind === 'sustained') {
    if (live) { sfx.gavel(); schedule(() => sfx.sustained(), 120); }
    court.gavel(); court.sparkle();
    say('judge', Q.record ? L.fullAdmitted : L.sustained, 'judge', { to: 'player', at, line: 'ruling' });
    court.talk(P.judge, 0.9);
    P.judge.setFace({ brows: -0.1 });
    P.prosecutor.setFace({ brows: -0.45, mouth: 'open' });
    P.prosecutor.setPose('slump');
    P.player.setPose('cheer');
    P.player.setFace({ brows: 0.2, mouth: 'smile' });
    court.jurors.forEach((j, k) => schedule(() => { j.bounce = 1; }, k * 60));
    court.gallery.forEach((g) => { g.bounce = 1; });
  } else if (r.kind === 'missed') {
    P.prosecutor.setPose('cheer');
    P.prosecutor.setFace({ brows: 0.1, mouth: 'smile' });
    P.player.setPose('slump');
    P.player.setFace({ brows: -0.3 });
  } else if (r.kind === 'passed') {
    if (r.jury > 1) P.player.setFace({ brows: 0.2, mouth: 'smile' });
  } else {
    if (live) { sfx.gavel(); schedule(() => sfx.overruled(), 100); splash(L.denialSplash, true); }
    court.gavel(); court.shake(0.8);
    const warned = at.a === 0 && G.patience === 1;
    const early = r.kind === 'early';
    const message = warned ? L.lastWarning : early ? L.early : action === 'noground' ? L.noGround : r.kind === 'wrongReason' ? L.wrongGround : L.properQuestion;
    say('judge', message, 'judge', { to: 'player', at, line: 'ruling' });
    court.talk(P.judge, 0.9);
    P.judge.setFace({ brows: 0.45 });
    P.prosecutor.setFace({ brows: 0.1, mouth: 'smile' });
    P.player.setPose('slump');
    P.player.setFace({ brows: -0.35, mouth: 'open' });
  }
}
// What the witness says after the question stands: the other half of the prosecutor's exchange.
function witnessAnswer(r, Q, at, live) {
  const after = r.kind === 'missed' ? Q.reply : r.kind === 'passed' ? (Q.readRecord ? recordText(G.record, lang) : Q.reply)
    : Q.answer === 'pass' && r.kind !== 'sustained' ? Q.reply : '';
  if (!after) return '';
  const id = trial.acts[at.a].witness;
  say(id, after, 'wit', { to: 'prosecutor', kind: 'exchange', exchange: `${selected}-${at.a}-${at.i}`, at, line: 'reply' });
  court.talk(P[id], 1.6);
  if (live) sfx.witness(id, after.length);
  P[id].setFace({ brows: r.kind === 'missed' ? -0.1 : -0.3, mouth: 'open' });
  if (r.kind === 'missed') court.jurors.forEach((j) => { j.bounce = 0.5; });
  return after;
}
function rule(r, action) {
  const Q = q();
  const at = { a: G.a, i: G.i };
  recordCall(Q, r, action);
  jury();
  hearts();
  courtReacts(r, action, Q, at, true);
  const delta = `<span class="${r.jury >= 0 ? 'plus' : 'minus'}">${L.jury} ${r.jury >= 0 ? '+' : ''}${r.jury}</span>`;
  const correct = Q.answer === 'pass' ? L.pass : nameOf(Q.answer);
  let tag, cls, head, ms;
  if (r.kind === 'sustained') {
    combo(true);
    viewers(20 + G.combo * 6);
    chat(r.perfect ? L.chat.perfect : L.chat.sustained, 2);
    tag = L.right; cls = 'ok'; head = nameOf(action) + (r.perfect ? ' · ' + L.perfect : ''); ms = 2600;
  } else if (r.kind === 'missed') {
    combo(false); viewers(-2); sfx.missed();
    chat(L.chat.missed, 2);
    tag = L.missed; cls = 'bad'; head = format(L.missedHead, { right: correct }); ms = 3000;
  } else if (r.kind === 'passed') {
    sfx.pass(); chat(L.chat.passed);
    tag = L.pass; cls = 'meh'; head = Q.good || (Q.readRecord && G.record === 'full') ? L.goodHead : L.passedHead;
    ms = 2300;
  } else {
    const wrong = r.kind === 'wrongReason';
    combo(false); viewers(-4);
    chat(L.chat.overruled, 2);
    const said = action === 'noground' ? L.noReason : nameOf(action);
    tag = L.denied; cls = 'bad';
    head = wrong ? format(L.wrongHead, { said, right: correct }) : r.kind === 'early' ? L.earlyHead : L.properHead;
    ms = 2600;
  }
  if (r.kind === 'passed' && r.jury > 1) chat([L.helps]);
  $('lane').style.display = 'none';
  const cite = Q.ruleId ? ` <small>${RULES[Q.ruleId].citation}</small>` : '';
  $('ruling').innerHTML = `<div class="head"><span class="tagk ${cls}">${tag}</span><span>${head}</span>${delta}</div><div class="why">${Q.why}${cite}</div>`;
  $('ruling').className = 'panel on';
  let answered = false;
  if (Q.record && G.patience > 0) {
    schedule(() => {
      if (G.record === 'crop') say('judge', L.cropAdmitted, 'judge', { to: 'player', at, line: 'record' });
      showRecord();
    }, 1200);
    ms = 4600;
  } else {
    answered = ['missed', 'passed'].includes(r.kind) || (Q.answer === 'pass' && r.kind !== 'sustained');
    if (answered) schedule(() => witnessAnswer(r, Q, at, true), 1100);
  }
  schedule(next, ms + (answered ? 900 : 0));
}
function next() {
  const a = G.a;
  if (!nextQuestion(G, trial.acts.map(({ questions }) => questions.length))) return end();
  if (G.a === a) return ask();
  hush();
  $('ruling').className = 'panel';
  showAct();
}
function end(saveProgress = true) {
  phase('end');
  hush(); coach('');
  $('ruling').className = 'panel';
  $('exhibit').hidden = true;
  const verdict = verdictOf(trial, G.jury, G.patience);
  stage.dataset.verdict = verdict;
  const [title, line] = L.verdicts[verdict];
  const acquit = verdict === 'acquit';
  sfx.verdict(acquit);
  court.gavel();
  court.verdict(acquit ? 'acquit' : 'loss');
  if (acquit) { P.player.setPose('cheer'); defendant().setPose('cheer'); court.sparkle(); }
  else { P.player.setPose('slump'); defendant().setPose('slump'); }
  if (saveProgress && selected === 0 && verdict !== 'contempt') {
    receiptComplete = true;
    try { localStorage.setItem(storageKey, '1'); } catch { /* The continue button works in memory. */ }
  }
  $('verdict').textContent = title;
  $('verdictLine').textContent = format(line, { name: trial.defendant });
  // The loss names the meter that decided it: patience for contempt, the jury line otherwise.
  const causeLine = $('verdictCause');
  causeLine.hidden = acquit;
  causeLine.dataset.gaCause = verdict === 'contempt' ? 'patience' : 'jury';
  causeLine.textContent = acquit ? '' : verdict === 'contempt' ? L.causeContempt
    : format(L.causeJury, { jury: G.jury, target: trial.thresholds.acquit, total: caseLength() });
  $('resultRecord').hidden = !playedRecord;
  $('resultRecord').textContent = playedRecord ? recordText(G.record, lang) : '';
  $('stats').innerHTML = stats().map(([label, count]) => `<div><b>${count}</b>${label}</div>`).join('');
  const mistakes = G.mistakes.map((m) => `<div class="m">“${m.text}”<br>${format(L.mistakeLine, m)} ${m.why}</div>`).join('');
  const mistakeHeading = `<h3>${G.mistakes.length ? L.mistakeTitle : L.clean}</h3>`;
  $('mistakes').innerHTML = replay && mistakes
    ? `<details><summary>${L.mistakeTitle}</summary>${mistakes}</details>`
    : mistakeHeading + mistakes;
  $('nextCase').hidden = selected !== 0 || !receiptComplete;
  const screen = $('end');
  if (!screen.classList.contains('on')) {
    screen.classList.add('on');
    screen.querySelector('.card').scrollTop = 0;
  }
}
function stats() {
  const s = G.stats;
  return [[L.stats.sustained, s.sustained], [L.stats.perfect, s.perfect], [L.stats.missed, s.missed],
    [L.stats.denied, s.wrong + s.proper], [L.stats.streak, G.best]];
}
function shareText() {
  const [title] = L.verdicts[verdictOf(trial, G.jury, G.patience)];
  return [`[${L.title} · ${trial.title} · ${L[diff]}] ${title}`, stats().map(([label, count]) => `${label} ${count}`).join(' · '),
    playedRecord && recordText(G.record, lang), ...G.mistakes.map((m) => `✗ “${m.text}” → ${m.right}`)].filter(Boolean).join('\n');
}

function arm() {
  if (G.phase !== 'ask' && G.phase !== 'decide') return;
  if (replay) return kernel.api.step('arm');
  armObjection(G, gameTime());
  phase(G.phase);
  $('objBtn').classList.add('armed');
  sfx.tension();
  coach(L.choose);
}
// Draw only the committed replay state. Harness search can synchronously try
// many moves and restores before the browser next has a chance to paint.
let replayPending = false;
let paintedAct;
let paintedQuestion;
let paintedHearing;
let stepAction = null;
let settled = null;
const hearingKey = (S) => [S.seed, S.caseId, S.tier, JSON.stringify(S.order)].join('/');
function queueReplay(event, descriptor) {
  if (event === 'reset' || event === 'restore') {
    taskDescriptor = event === 'reset' ? descriptor ?? null : null;
    paintedHearing = undefined;
    stepAction = settled = null;
  } else if (event === 'step') stepAction = descriptor?.id ?? null;
  replay = true;
  stage.setAttribute('data-replay', '');
  if (replayPending) return;
  replayPending = true;
  queueMicrotask(() => {
    replayPending = false;
    if (!replay) return;
    const S = kernel.S, action = stepAction, before = settled;
    cause = action;
    paintReplay(S);
    if (action && before) replayReaction(action, before, S);
    stepAction = null;
    settled = { hearing: hearingKey(S), calls: S.calls.length, docket: S.docket?.length ?? 0 };
  });
}
// A committed step gets the same courtroom reaction live play shows, at once and without sound.
function replayReaction(action, before, S) {
  if (S.verdict) return;
  if (before.hearing !== hearingKey(S)) {
    if ((S.docket?.length ?? 0) > before.docket) { P.player.setPose('cheer'); court.sparkle(); }
    return;
  }
  const call = S.calls.length > before.calls ? S.calls.at(-1) : null;
  if (!call) {
    if (action === 'arm') P.player.setPose('point');
    else {
      P.prosecutor.setPose('point');
      if (S.phase === 'ask' || action === 'pass') court.talk(P.prosecutor, 0.8);
    }
    return;
  }
  const Q = G.list[call.a][call.i];
  const at = { a: call.a, i: call.i };
  courtReacts(call, call.action, Q, at, false);
  const answered = ['missed', 'passed'].includes(call.kind) || (Q.answer === 'pass' && call.kind !== 'sustained');
  if (answered && !Q.record) witnessAnswer(call, Q, at, false);
}

function paintReplay(S, hearQuestion = false) {
  const index = CASES.findIndex(({ id }) => id === S.caseId);
  const hearing = hearingKey(S);
  if ((!S.turn && !hearQuestion) || hearing !== paintedHearing) {
    paintedHearing = hearing;
    paintedAct = paintedQuestion = undefined;
    selectDiff(S.tier);
    docket(index);
    G.list = S.order.map((indices, a) => indices.map((i) => trial.acts[a].questions[i]));
    G.practice = S.tier === 'easy';
    G.jury = S.jury;
    jury();
  }
  if (!S.turn && !hearQuestion) return;
  $('intro').classList.remove('on');
  G.a = S.a;
  G.i = S.i;
  G.jury = S.jury;
  G.patience = S.patience;
  const prevRecord = G.record;
  G.record = S.record;
  G.stats = newStats();
  G.combo = G.best = 0;
  G.mistakes = [];
  for (const entry of S.calls) recordCall(G.list[entry.a][entry.i], entry, entry.action);
  hearts(); jury(); combo(false);
  playedRecord = !!S.record;
  if (S.verdict) {
    $('actCard').classList.remove('on');
    $('lane').style.display = 'none';
    return end(false);
  }
  $('end').classList.remove('on');
  if (S.record && (prevRecord !== S.record || $('exhibit').hidden)) showRecord();
  if (!S.record) $('exhibit').hidden = true;
  if (paintedAct !== S.a) {
    showAct();
    startAct(S.i);
    paintedAct = S.a;
    paintedQuestion = S.i;
  } else if (paintedQuestion !== S.i) {
    ask();
    paintedQuestion = S.i;
  }
  G.decideStart = S.decideStart;
  G.decideLen = S.decideLen;
  phase(S.phase);
  $('objBtn').classList.toggle('armed', S.phase === 'armedWait');
  if (lang === 'en') G.shown = S.shown;
  else {
    const english = localizedTrial(CASES[index], 'en').acts[S.a].questions[S.order[S.a][S.i]];
    G.shown = Math.round(S.shown / revealUnits(english.text, 'en').length * G.units.length);
  }
  renderQuestion();
  paintTimer(S.elapsed);
}

function begin() {
  if (G.phase !== 'intro') return;
  if (replay && !taskDescriptor) {
    replay = false;
    stage.removeAttribute('data-replay');
    docket(receiptComplete ? selected : 0);
  }
  unlock();
  $('intro').classList.remove('on');
  showAct();
}
function beginAct() {
  if (G.phase !== 'actcard') return;
  if (taskDescriptor) paintReplay(kernel.S, true);
  else startAct();
}
addEventListener('keydown', (e) => {
  if (e.repeat || (e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key))) return;
  if (!['Enter', ' ', '1', '2', '3', '4'].includes(e.key)) return;
  e.preventDefault();
  unlock();
  if (G.phase === 'intro' && (e.key === 'Enter' || e.key === ' ')) return begin();
  if (G.phase === 'actcard' && (e.key === 'Enter' || e.key === ' ')) return beginAct();
  if (!active()) return;
  if (e.key === ' ') return arm();
  if (e.key === 'Enter') return proceed();
  const entry = Object.entries(reasons()).find(([, { key }]) => key === e.key);
  if (entry) call(entry[0]);
});
$('objBtn').addEventListener('click', () => { unlock(); arm(); });
$('passBtn').addEventListener('click', () => { unlock(); proceed(); });
const diffs = document.querySelectorAll('.diff');
function selectDiff(value) {
  diff = value;
  diffs.forEach((button) => {
    const selected = button.dataset.d === diff;
    button.disabled = Boolean(taskDescriptor) && !selected;
    button.classList.toggle('sel', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}
diffs.forEach((button) => button.addEventListener('click', () => selectDiff(button.dataset.d)));
selectDiff(diff);
$('start').addEventListener('click', begin);
$('actGo').addEventListener('click', () => { unlock(); beginAct(); });
$('again').addEventListener('click', () => {
  if (taskDescriptor) return kernel.api.reset(taskDescriptor);
  docket();
  begin();
});
$('nextCase').addEventListener('click', () => { if (receiptComplete) docket(1); });
$('docketBack').addEventListener('click', () => {
  if (taskDescriptor) {
    kernel.api.reset(seed);
    replay = false;
    stage.removeAttribute('data-replay');
    selectDiff(defaultDiff);
    docket(receiptComplete ? selected : 0);
  } else docket();
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(shareText()); $('copy').textContent = L.copied; }
  catch { $('copy').textContent = L.copyFailed; }
});
// The sound toggle is a speaker icon; its state is in the icon and the accessible name.
function muteLabel() {
  const muted = isMuted();
  $('mute').classList.toggle('muted', muted);
  $('mute').setAttribute('aria-label', muted ? L.soundOff : L.soundOn);
  $('mute').title = muted ? L.soundOff : L.soundOn;
}
muteLabel();
$('mute').addEventListener('click', () => {
  setMuted(!isMuted());
  muteLabel();
});

docket(params.get('case') === CASES[1].id && receiptComplete ? 1 : 0);
kernel.api.reset(seed);
kernel.on(queueReplay);
const hearingControls = {
  intro: { id: 'call-to-order', run: begin },
  actcard: { id: 'hear-first-question', run: beginAct },
};
window.__GA__ = {
  ...kernel.api,
  status() {
    if (replay) return kernel.api.status();
    if (G.phase !== 'end') return 'playing';
    return verdictOf(trial, G.jury, G.patience) === 'acquit' ? 'won' : 'lost';
  },
  legalActions() {
    if (!replay && G.phase === 'end') return [];
    const control = replay ? null : hearingControls[G.phase];
    const actions = kernel.api.legalActions();
    return control ? [{ id: control.id }, ...actions] : actions;
  },
  step(action) {
    if (!replay && G.phase === 'end') return false;
    const id = typeof action === 'string' ? action : action?.id;
    const control = replay ? null : hearingControls[G.phase];
    if (control && id === control.id) {
      control.run();
      return true;
    }
    return kernel.api.step(action);
  },
  state() {
    const simulated = kernel.api.state();
    if (replay) return simulated;
    return { ...simulated, live: { phase: G.phase, jury: G.jury, patience: G.patience } };
  },
};
document.addEventListener('visibilitychange', () => { last = performance.now(); });
// The press lands on the very next frame: the button sinks and the question number lights up,
// while the ruling itself follows in its own time.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest?.('#lane [data-ga-action]');
  if (!button || !active() || button.disabled) return;
  cause = button.dataset.gaAction;
  button.classList.add('press');
  $('qNum').classList.add('ack');
}, true);
// Life witness: where each visible cast member stands on screen, their pose and what caused it,
// plus the floor axes of the perspective room.
window.__GA_LIFE__ = () => {
  const canvas = court.renderer.domElement;
  const world = stage.getBoundingClientRect(), view = canvas.getBoundingClientRect();
  const px = ([x, y]) => ({ x: view.left - world.left + x * view.width, y: view.top - world.top + y * view.height });
  const cast = ['judge', witnessId() ?? trial.acts[0].witness, 'prosecutor', 'player', selected === 0 ? 'defendant' : 'nora', 'bailiff', 'stenographer'];
  const actors = cast.filter((id) => P[id].g.visible).map((id) => {
    const f = court.figure(P[id]);
    const top = px([f.x, f.top]), feet = px([f.x, f.feet]);
    const { state = 'idle', revision = 0, action = null } = lives.get(id) ?? {};
    return { id, role: id === 'player' ? 'player' : 'npc', state, revision, action, x: top.x, y: top.y, height: feet.y - top.y };
  });
  const d = court.depth();
  return { actors, depth: { mode: 'perspective', origin: px(d.origin), across: px(d.across), away: px(d.away), raised: px(d.raised) } };
};
// Staging witness for the defense lawyer, the character every call is made by: painted bounds,
// face, and the floor contact under the feet. The bench-side close-up uses another camera, so it reports no geometry.
window.__GA_ART_STAGE__ = () => {
  if (court.isClose()) return { scene: 'closeup', subjects: [] };
  const canvas = court.renderer.domElement, view = canvas.getBoundingClientRect();
  const px = ([x, y]) => ({ x: view.left + x * view.width, y: view.top + y * view.height });
  const s = court.stance(P.player);
  const head = px(s.head), feet = px(s.feet), floor = px(s.floor);
  const height = feet.y - head.y;
  return { scene: 'courtroom', subjects: [{ id: 'player', kind: 'actor', layer: canvas,
    bounds: { x: head.x - height * 0.3, y: head.y, width: height * 0.6, height },
    face: { x: head.x - height * 0.17, y: head.y, width: height * 0.34, height: height * 0.3 },
    root: floor, height, contact: s.standing ? { point: feet, surface: floor } : null }] };
};
const lane = $('lane');
const coachPanel = $('coach');
const rulingPanel = $('ruling');
// Floating HUD above the bottom dock follows whichever dock panel (question lane or ruling) is showing.
const hearingLayout = new ResizeObserver(() => {
  stage.style.setProperty('--lane-height', Math.max(lane.offsetHeight, rulingPanel.offsetHeight) + 'px');
  stage.style.setProperty('--coach-height', coachPanel.offsetHeight + 'px');
});
hearingLayout.observe(lane);
hearingLayout.observe(rulingPanel);
hearingLayout.observe(coachPanel);
const timer = $('timer');
function paintTimer(now) {
  if (G.phase === 'ask') {
    timer.classList.add('listen');
    timer.style.setProperty('--t', '100%');
    $('timerText').textContent = L.listen;
  } else if (G.phase === 'decide') {
    timer.classList.remove('listen');
    const left = Math.max(0, G.decideLen - (now - G.decideStart));
    timer.style.setProperty('--t', (left / G.decideLen * 100) + '%');
    $('timerText').textContent = G.decideLen > 50 ? L.pass : format(L.seconds, { n: left.toFixed(1) });
  }
}
function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  G.t += elapsed;
  if (!replay && G.phase === 'ask') {
    const Q = q();
    const before = G.shown;
    revealQuestion(G, DIFF[diff], lang, G.units.length, G.t);
    if (G.shown > before) { sfx.tick(); renderQuestion(); }
    if (Q.trigger != null && G.shown > Q.trigger && !G.hotSent) {
      G.hotSent = true;
      schedule(() => { if (active() && q() === Q) chat(L.chat.hot, 2); }, 900);
    }
    if (Q.trigger == null && !G.hotSent && G.shown > 3 && Math.random() < 0.004) {
      G.hotSent = true; chat(L.chat.falseAlarm);
    }
    if (G.shown >= G.units.length) openDecision();
  }
  paintTimer(replay ? kernel.S.elapsed : G.t);
  const expired = !replay && timedOut(G, G.t);
  if (expired) call(expired);
  if (!fast || G.t - lastPaint >= 0.25 || G.t < lastPaint) {
    court.update(G.t, fast && Number.isFinite(lastPaint) ? Math.max(0, G.t - lastPaint) : elapsed, reducedMotion.matches);
    positionLabels();
    lastPaint = G.t;
  }
  requestAnimationFrame(frame);
}
const header = $('case');
const meters = $('meters');
const mute = $('mute');
const bubble = $('bubble');
const labelObstacles = [header, meters, mute, bubble, ...['gallery', 'combo', 'lane', 'ruling', 'exhibit', 'coach'].map($)];
const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function positionLabels() {
  const close = court.isClose();
  const portrait = narrow.matches;
  const compact = portrait || short.matches;
  $('tags').style.visibility = close ? 'hidden' : '';
  if (['intro', 'actcard', 'end'].includes(G.phase)) return;
  const canvas = court.renderer.domElement;
  const stageWidth = stage.offsetWidth;
  const place = (person, extra) => {
    const [x, y] = court.anchor(person, extra);
    return [x * canvas.offsetWidth + canvas.offsetLeft, y * canvas.offsetHeight + canvas.offsetTop];
  };
  const uiScale = stage.getBoundingClientRect().width / stageWidth;
  if (bubbleOwner) {
    // The bubble sits on the speaker's head and its tail points at them.
    const head = court.figure(bubbleOwner);
    const x = head.x * canvas.offsetWidth + canvas.offsetLeft, y = head.top * canvas.offsetHeight + canvas.offsetTop;
    const half = bubble.offsetWidth / 2;
    const shift = bubbleOwner === P.prosecutor && !close && !compact ? -Math.min(150, half - 40) : 0;
    const insetLeft = compact ? 12 : header.offsetLeft + header.offsetWidth + 12;
    const insetRight = compact ? 12 : stageWidth - meters.offsetLeft + 12;
    const cx = Math.min(Math.max(x + shift, half + insetLeft), stageWidth - half - insetRight);
    const hudBottom = Math.max(header.offsetTop + header.offsetHeight, meters.offsetTop + mute.offsetTop + mute.offsetHeight);
    const cy = portrait ? bubble.offsetHeight + hudBottom + 24 : Math.max(y, bubble.offsetHeight + 40);
    bubble.style.left = cx + 'px';
    bubble.style.top = cy + 'px';
    const reach = Math.max(0, half - 24);
    bubble.style.setProperty('--tail', Math.max(-reach, Math.min(reach, x - cx)) * uiScale + 'px');
  }
  if (close) return;

  const labels = [];
  for (const [id, el] of tagEls) {
    const person = id === 'defendant' ? defendant() : P[id];
    const onPhone = id === 'judge' || id === witnessId();
    el.hidden = !person.g.visible || person === bubbleOwner || (portrait && !onPhone);
    if (!el.hidden) labels.push({ el, point: place(person, 0) });
  }
  const frame = stage.getBoundingClientRect();
  const scale = uiScale;
  const occupied = labelObstacles.map((panel) => panel.getBoundingClientRect())
    .filter(({ width, height }) => width > 0 && height > 0);
  const layout = labels.map(({ el, point: [x, y] }) => {
    const half = el.offsetWidth / 2;
    const cx = Math.min(Math.max(x, half + 6), stageWidth - half - 6);
    const bounds = {
      left: frame.left + (cx - half - 4) * scale,
      right: frame.left + (cx + half + 4) * scale,
      top: frame.top + (y - el.offsetHeight - 4) * scale,
      bottom: frame.top + (y + 4) * scale,
    };
    const covered = occupied.some((region) => intersects(bounds, region));
    if (!covered) occupied.push(bounds);
    return { el, cx, y, covered };
  });
  for (const { el, cx, y, covered } of layout) {
    el.style.left = cx + 'px';
    el.style.top = y + 'px';
    el.toggleAttribute('data-covered', covered);
  }
}
requestAnimationFrame(frame);
