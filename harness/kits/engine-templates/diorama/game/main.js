// View: a lit diorama from diorama/ (the shared kit), drawn from state every frame. Moves happen on
// things in the scene: each legal action that names a world object gets a hotspot that follows that
// object on screen, and a click on the object itself (picked in 3D) does the same. The rules never
// wait for the view; the view eases toward state.
import { createDiorama } from './diorama/diorama.js';

const t = await window.GAI18n;
const K = window.GAKernel(window.GAME_RULES);
const params = new URLSearchParams(location.search);
const FAST = params.has('fast');
const world = document.getElementById('world');
const hotspots = document.getElementById('hotspots');
const bubbles = document.getElementById('bubbles');
const hudActions = document.getElementById('hud-actions');
const ceremony = document.getElementById('ceremony');
const goal = document.getElementById('goal');
const clock = document.getElementById('clock');
const meter = document.getElementById('harvest');
const total = document.getElementById('total');
const warning = document.getElementById('warning');
const result = document.getElementById('result');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let keeperFrame;
let reaction;
let revision = 0;


const d = createDiorama(world, { look: params.get('look') || 'toon',
  shots: { landscape: { cam: [-0.4, 12, 16], look: [-0.8, 0.4, -0.8], fov: 32 }, portrait: { cam: [0, 17, 14], look: [0, 0, 0.4], fov: 36 } } });
d.yard({ w: 22, d: 16 });
d.mood('day');
// Decor goes in named slots; the kit keeps things apart. The beds below come from the rules' board positions.
// Planting beds: the frame and soil are static; the crop on each bed grows with state.
const beds = new Map();
// Beds sit in a tight triangle so the set stays readable on a phone (the A18 audit checks this).
const BEDS = [[-2.3, -0.9], [2.3, -0.9], [0, 2.1]];
K.def.init(1, { int: () => 0, pick: (a) => a[0], chance: () => false, float: () => 0 }).plots.forEach((p, i) => {
  const [x, z] = BEDS[i % BEDS.length];
  const bed = d.prop('crate', { x, z, id: p.id, scale: 1 });
  bed.scale.set(2.6, 0.45, 1.9); bed.userData.ring = 1.9;
  const soil = d.part(d.geo.box(2.3, 0.1, 1.6), '#7a4a2b', { outline: 0 }); soil.position.set(x, 0.47, z); d.scene.add(soil);
  beds.set(p.id, { x, z });
});
d.prop('house', { slot: 'back' });
d.prop('well', { slot: 'back' });
d.prop('fence', { slot: 'back', w: 6 });
for (const s of [1.1, 0.9]) d.prop('tree', { slot: 'left', s });
d.prop('tree', { slot: 'right', s: 1.2 }); d.prop('pine', { slot: 'right', s: 1.1 }); d.prop('pine', { slot: 'back', s: 1 });
d.prop('barrel', { slot: 'left' }); d.prop('crate', { slot: 'right' }); d.prop('lantern', { slot: 'right' });
d.prop('bush', { slot: 'front' }); d.prop('rock', { slot: 'front' }); d.prop('bush', { slot: 'front', s: 0.8 });
for (let i = 0; i < 4; i++) d.prop('flower', { slot: 'front', color: i % 2 ? d.C.accent : d.C.accent2 });
const keeper = d.person('keeper', { x: -2.9, z: 3.9, ry: 0.4, outfit: '#3e9381', hat: 'straw', hairStyle: 'none',
  pants: '#2f3f73', face: 'smile' });
d.bake();
d.highlight(null);

// Crops are live meshes, built after baking.
const crops = new Map();
for (const [id, { x, z }] of beds) {
  const g = new d.THREE.Group(); g.position.set(x, 0.5, z); d.scene.add(g);
  const sprouts = [];
  for (let i = 0; i < 6; i++) {
    const s = new d.THREE.Group(); s.position.set(-0.75 + (i % 3) * 0.75, 0, i < 3 ? -0.35 : 0.35);
    const stem = d.part(d.geo.cylinder(0.05, 0.07, 1, 6), d.C.leaf, { outline: 0 }); stem.position.y = 0.5; s.add(stem);
    for (const side of [-1, 1]) { const leaf = d.part(d.geo.sphere(0.16, 8, 6), d.C.leafLight ?? d.C.leaf); leaf.scale.set(1.6, 0.5, 0.9); leaf.position.set(side * 0.16, 0.55, 0); leaf.rotation.z = side * 0.5; s.add(leaf); }
    const fruit = d.part(d.geo.sphere(0.2, 12, 10), d.C.accent); fruit.position.y = 1.05; s.add(fruit);
    g.add(s); sprouts.push({ s, fruit });
  }
  crops.set(id, { g, sprouts, h: 0 });
}

const shown = new Map();
const ease = (key, target, k = 0.12) => {
  const v = shown.has(key) ? shown.get(key) : target;
  const n = FAST || reducedMotion.matches ? target : v + (target - v) * k;
  shown.set(key, n); return n;
};

function drawCrops() {
  for (const p of K.S.plots) {
    const c = crops.get(p.id);
    const h = ease(`${p.id}.h`, 0.25 + p.growth * 0.38);
    c.sprouts.forEach(({ s, fruit }, i) => {
      s.scale.set(0.6 + h * 0.4, h, 0.6 + h * 0.4);
      fruit.visible = p.growth >= 2;
      fruit.scale.setScalar(1 / Math.max(0.3, h) * 0.9);
      s.rotation.z = FAST || reducedMotion.matches ? 0 : Math.sin(performance.now() / 700 + i) * 0.05;
    });
  }
}

// Hotspots follow their objects on screen. Their size comes from the bed's projected footprint.
const screen = (x, y, z) => { const [u, v] = d.project(x, y, z); return { x: u * innerWidth, y: v * innerHeight }; };
function placeHotspots() {
  const targets = [...hotspots.children].map((button) => {
    const bed = beds.get(button.dataset.at);
    const c = screen(bed.x, 0.6, bed.z), e = screen(bed.x + 1.3, 0.6, bed.z);
    return { button, ...c, radius: Math.abs(e.x - c.x) };
  });
  for (const target of targets) {
    // A shallow landscape framing can put adjacent projected beds close together.
    const gap = 10;
    const limit = targets.filter((other) => other !== target).reduce((radius, other) => {
      const horizontal = (Math.abs(target.x - other.x) - gap) / 2;
      const vertical = (Math.abs(target.y - other.y) - gap) / 1.6;
      return Math.min(radius, Math.max(horizontal, vertical));
    }, target.radius);
    const r = Math.max(28, limit);
    Object.assign(target.button.style, { left: `${target.x - r}px`, top: `${target.y - r * 0.8}px`,
      width: `${2 * r}px`, height: `${1.6 * r}px` });
  }
  const bubble = bubbles.firstChild;
  if (bubble && !bubble.hidden) {
    const [u, v] = d.anchor('keeper', 0.25);
    const half = bubble.offsetWidth / 2;
    const height = bubble.offsetHeight;
    const gap = 8;
    const left = Math.max(half + gap, Math.min(u * innerWidth, innerWidth - half - gap));
    const floor = height + 56;
    const ceiling = innerHeight - 96;
    const preferred = Math.min(ceiling, Math.max(floor, v * innerHeight));
    const boxes = [...hotspots.querySelectorAll('button, .tag, [data-ga-preview], [data-ga-limit]')]
      .map((element) => element.getBoundingClientRect());
    const keeperBounds = keeperFrame?.subject.bounds;
    if (keeperBounds) {
      const { x, y, width, height } = keeperBounds;
      boxes.push({ left: x, top: y, right: x + width, bottom: y + height });
    }
    const obstacles = boxes.filter((box) => box.left < left + half + gap && box.right > left - half - gap);
    const choices = [preferred, ...obstacles.flatMap((box) => [box.top - gap, box.bottom + height + gap])];
    const free = choices.filter((y) => y >= floor && y <= ceiling
      && obstacles.every((box) => y <= box.top - gap || y - height >= box.bottom + gap));
    free.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    bubble.style.left = `${left}px`;
    bubble.style.top = `${free[0] ?? preferred}px`;
  }
}

let ended = null;
function stageEnding(status) {
  if (status === ended) return;
  ended = status;
  d.celebrate(status === 'won');
  d.mood(status === 'won' ? 'gold' : status === 'lost' ? 'night' : 'day');
  if (status === 'won') { d.react('keeper', 'happy', { emote: '♥', hop: true }); keeper.setPose('cheer'); }
  else if (status === 'lost') { d.react('keeper', 'sad', { emote: '…' }); keeper.setPose('slump'); }
  else { keeper.setFace('smile'); keeper.setPose('idle'); }
}

function layout() {
  const S = K.S;
  hotspots.replaceChildren(); hudActions.replaceChildren();
  for (const a of K.api.legalActions()) {
    const b = document.createElement('button');
    b.setAttribute('data-ga-action', a.id);
    if (a.at && beds.has(a.at)) {
      b.className = 'hotspot'; b.dataset.at = a.at;
      b.dataset.gaWorldObject = a.at;
      const o = S.plots.find((p) => p.id === a.at);
      b.insertAdjacentHTML('beforeend', '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C9 7 5 10.5 5 14.5a7 7 0 0 0 14 0C19 10.5 15 7 12 2z"/></svg>');
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = t('action.tend');
      if (!S.turn && a.id === 'tend-plot-0') tag.dataset.gaPrompt = a.id;
      b.append(tag);
      const preview = document.createElement('span');
      preview.dataset.gaPreview = '';
      if (o.growth === 2) {
        const delta = document.createElement('span');
        delta.dataset.gaDelta = 'score';
        delta.dataset.gaValue = '1';
        delta.textContent = t('hud.harvestGain');
        preview.append(delta);
      } else preview.textContent = t('hud.growthGain');
      const limit = document.createElement('span');
      limit.dataset.gaLimit = `${S.waterLeft}/${K.def.delivery(S)}`;
      limit.textContent = limit.dataset.gaLimit;
      b.append(preview, limit);
      hotspots.append(b);
    } else {
      b.className = 'ga-button'; b.textContent = t('action.wait'); hudActions.append(b);
    }
  }
  const bubble = document.createElement('div');
  bubble.className = 'bubble ga-dialogue';
  bubble.textContent = t(S.keeper.line);
  if (S.lastAction) bubble.dataset.gaConfirmed = S.lastAction;
  bubbles.replaceChildren(bubble);
  const status = K.api.status();
  const checkpoint = K.def.quota(S);
  const due = S.missedQuota ? S.day - 1 : checkpoint.day;
  const target = S.missedQuota ? S.missedQuota : checkpoint.target;
  const danger = S.day === due && S.score < target;
  goal.textContent = t(S.turn ? 'goal.next' : 'goal.start', S);
  goal.hidden = status !== 'playing';
  bubble.hidden = status !== 'playing';
  clock.textContent = t('hud.season', { day: Math.min(S.day, due), days: due });
  meter.dataset.gaMax = S.target;
  meter.dataset.gaDue = due + 1;
  meter.dataset.gaTarget = target;
  meter.dataset.gaLevel = danger ? 'danger' : 'ok';
  total.textContent = `${S.score}/${target || S.target}`;
  warning.hidden = !danger;
  result.hidden = status === 'playing';
  result.textContent = status === 'playing' ? '' : t(`ending.${status}`);
  if (status === 'lost') result.dataset.gaCause = 'score';
  else delete result.dataset.gaCause;
  if (status !== 'playing') {
    const retry = document.createElement('button');
    retry.className = 'ga-button';
    retry.setAttribute('data-ga-restart', '');
    retry.setAttribute('data-ga-ui', 'restart');
    retry.textContent = t('action.retry');
    hudActions.replaceChildren(retry);
  }
  stageEnding(status);
  placeHotspots();
}

// Acknowledge a press at once, before the click lands: the pressed hotspot or button shows it.
document.body.addEventListener('pointerdown', (e) => e.target.closest('[data-ga-action]')?.setAttribute('aria-pressed', 'true'));
document.body.addEventListener('click', (e) => {
  if (e.target.closest('[data-ga-restart]')) return K.api.reset(Number(params.get('seed')) || 1);
  const id = e.target.closest('[data-ga-action]')?.getAttribute('data-ga-action');
  if (id) return K.api.step(id);
  if (e.target.closest('button')) return;
  const picked = d.pick(e.clientX, e.clientY);
  const action = picked && K.api.legalActions().find((a) => a.at === picked);
  if (action) K.api.step(action.id);
});
world.addEventListener('pointermove', (e) => {
  const picked = d.pick(e.clientX, e.clientY);
  d.highlight(picked && K.api.legalActions().some((a) => a.at === picked) ? picked : null);
});

// Ceremonies: a harvest gets a staged beat in the world (sparkle and the keeper's reaction).
K.on((ev, action) => {
  layout();
  if (ev !== 'step') {
    reaction = null;
    if (K.api.status() === 'playing') {
      keeper.setPose('idle');
      keeper.setFace('smile');
    }
  } else {
    const status = K.api.status();
    const pose = status === 'won' ? 'celebrate' : status === 'lost' ? 'fail' : action.at ? 'work' : 'react';
    reaction = { action: action.id, time: window.GAPlayTime(), pose };
    revision += 1;
    if (status === 'playing') keeper.setPose(action.at ? 'wave' : 'cheer');
  }
  if (ev !== 'step' || FAST) return;
  for (const e of K.S.events || []) {
    if (e.kind === 'harvest') {
      d.sparkle(e.at); d.react('keeper', 'happy', { hop: false });
      ceremony.textContent = t('keeper.harvest');
      ceremony.classList.remove('go'); void ceremony.offsetWidth; ceremony.classList.add('go');
    }
  }
});

function resize() { d.view(innerWidth, innerHeight, Math.min(3, devicePixelRatio || 1)); placeHotspots(); }
addEventListener('resize', resize);
resize();
K.api.reset(Number(params.get('seed')) || 1);
window.__GA__ = K.api;
window.__GA_ART_STAGE__ = () => ({ scene: 'garden', subjects: keeperFrame ? [keeperFrame.subject] : [] });
window.__GA_LIFE__ = () => ({
  actors: keeperFrame ? [keeperFrame.actor] : [],
  depth: { mode: 'perspective', origin: screen(0, 0, 0), across: screen(1, 0, 0),
    away: screen(0, 0, 1), raised: screen(0, 1, 0) },
});
// The art suite (A18) reads this in every captured frame: overlaps, cut-off or tiny subjects, hidden faces, bare floor.
window.__GA_LAYOUT__ = () => d.audit();
layout();
let last = null;
requestAnimationFrame(function frame(ms) {
  if (reaction && !reducedMotion.matches && ms - reaction.time >= 600) {
    reaction = null;
    if (K.api.status() === 'playing') keeper.setPose('idle');
  }
  drawCrops();
  d.update(ms / 1000, Math.min(0.05, Math.max(0, (ms - (last ?? ms)) / 1000))); last = ms;
  const stance = d.stance(keeper);
  const project = ([u, v]) => ({ x: u * innerWidth, y: v * innerHeight });
  const head = project(stance.head);
  const foot = project(stance.feet);
  const height = foot.y - head.y;
  const face = { x: head.x - height * 0.16, y: head.y, width: height * 0.32, height: height * 0.3 };
  keeperFrame = height > 0 ? {
    subject: { id: 'keeper', kind: 'actor', layer: d.renderer.domElement, root: foot, height, face,
      bounds: { x: head.x - height * 0.25, y: head.y, width: height * 0.5, height },
      contact: { point: foot, surface: project(stance.floor) } },
    actor: { id: 'keeper', role: 'player', x: head.x, y: head.y, height, revision,
      state: reaction?.pose ?? 'idle', action: reaction?.action },
  } : null;
  placeHotspots();
  requestAnimationFrame(frame);
});
