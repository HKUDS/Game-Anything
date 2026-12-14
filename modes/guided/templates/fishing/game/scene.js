import { content, look, newLook, presentation } from './art-look.js';
import art from './art-settings.js';

export const quotaKey = 'quota';
export const roundKey = 'ticks';
export const winKey = 'fishWin';
export const lossKey = 'fishMiss';

const sites = [0, 1];
const point = (layout, spot) => ({
  x: layout.w * (spot === 0 ? (layout.phone ? .27 : .29) : (layout.phone ? .74 : .70)),
  y: layout.h * (layout.phone ? .52 : .535) + spot * layout.h * .055,
});
const fishRole = (fish) => 'fishing-fish-' + fish;
const releaseCopy = (t, { fish, size }, lang) => t('releaseCard', { fish: content.require(fishRole(fish)).noun[lang], size });

// Feedback hangs on the water just below the float or cast target it describes;
// y is the top edge, under the lowest label of that spot.
export function guideClear(layout, S) {
  if (!layout || S.mode === 'ready') return [];
  const { x, y } = point(layout, S.spot);
  return [{ left: x - 30, right: x + 30, top: y - 127, bottom: y + 18 }];
}

export function feedbackAt(layout, S) {
  const { x, y } = point(layout, S.spot);
  const { phone } = layout;
  // Between casts both spots are labelled, so the note drops below the lower spot's name.
  const base = S.mode === 'ready' ? point(layout, 1).y + (phone ? 82 : 90) : y + (S.mode === 'fight' ? (phone ? 151 : 115) : phone ? 80 : 88);
  // On phones the far spot sits beside the rod, so its feedback opens toward open water.
  return { x: phone && S.spot === 1 ? x - layout.w * .22 : x, y: base };
}

export function record(log, t, lang) {
  return log.map((entry) => releaseCopy(t, entry, lang));
}

let paintedRig;
// Lowest edge of the stats on a phone. The rod reaches up to it, never into it.
let hudFloor = 0;

const specimen = newLook();
export function resultArt(canvas, log) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const density = devicePixelRatio || 1;
  canvas.width = Math.round(w * density);
  canvas.height = Math.round(h * density);
  const ctx = canvas.getContext('2d');
  ctx.scale(density, density);
  const box = { x: 0, y: 0, width: w, height: h };
  const species = [...new Set(log.map(({ fish }) => fish))];
  specimen.frame(ctx, { viewport: { w, h }, time: 0, reducedMotion: true }, 'specimen', () => {
    specimen.surface({ role: 'fishing-board', box });
    specimen.meter({ role: 'fishing-scale', box });
  }, () => {
    if (!species.length) {
      const at = { x: w / 2, y: h * .55 };
      specimen.hint({ role: 'fishing-rings', at, radius: 44 });
      specimen.entity({ role: 'fishing-float', at, radius: 14, state: 'drift' });
    }
    for (const [i, fish] of species.entries()) {
      specimen.entity({ role: 'fishing-fish', contentRole: fishRole(fish), state: 'specimen',
        at: { x: w * (i + 1) / (species.length + 1), y: h * .44 }, size: Math.min(w * .0066, 2.12), angle: -.09 });
    }
  });
}

window.__GA_LIFE__ = () => ({ actors: paintedRig ? [paintedRig.pose] : [] });
window.__GA_ART_STAGE__ = () => ({ scene: art.site, subjects: paintedRig ? [paintedRig.subject] : [] });

export function view({ S, config, layout, status, t, button, label, stat, legal }) {
  if (status !== 'playing') return;
  const { w, h, phone } = layout;
  const deck = h * .87;
  const { x, y } = point(layout, S.spot);
  const light = t(S.light === 'soft' ? 'early' : S.light === 'fading' ? 'fading' : 'midday');
  const conditions = stat(t('conditions', { light, wind: t('wind' + S.weather) }), { style: 'weather' });
  hudFloor = phone ? conditions.parentElement.getBoundingClientRect().bottom : 0;
  if (S.mode === 'ready') {
    // Each spot is a place on the water: the cast lands inside the rings, the other spot is a move,
    // and the spot's name sits on the water below it.
    for (const site of sites) {
      const at = point(layout, site);
      if (site === S.spot) {
        button('cast', t('cast'), { x, y, w: phone ? 113 : 150 }, { style: 'cast-action', hot: true });
        label(t('site' + site), { x, y: y + (phone ? 50 : 56) }, { style: 'site-name' });
      } else if (legal.has('spot-' + site)) {
        button('spot-' + site, t('cue' + site), { x: at.x, y: at.y }, {
          style: 'move-action', sub: t('timeCost'), label: t('site' + site) + ' · ' + t('timeCost'),
        });
        label(t('site' + site), { x: at.x, y: at.y + (phone ? 58 : 64) }, { style: 'site-name' });
      } else {
        label(t('cue' + site), { x: at.x, y: at.y }, { style: 'site-cue' });
        label(t('site' + site), { x: at.x, y: at.y + (phone ? 42 : 46) }, { style: 'site-name' });
      }
    }
    label(t('rig', { bait: t('bait-' + S.bait), depth: t('depth-' + S.depth) }),
      { x: w * .5, y: deck - 46 }, { style: 'rig' });
    if (legal.has('bait-' + (1 - S.bait))) {
      button('bait-' + (1 - S.bait), t('bait-' + (1 - S.bait)), { x: w * .27, y: deck + 13 },
        { style: 'tackle bait', symbol: '◒' });
      button('depth-' + (1 - S.depth), t('depth-' + (1 - S.depth)), { x: w * .59, y: deck + 13 },
        { style: 'tackle depth', symbol: '↧' });
    }
    button('wait', t('wait'), { x: w * .87, y: deck + 13 }, { object: false, style: 'idle' });
    return;
  }

  if (S.mode === 'fight') {
    const load = S.tension + S.fight[S.pulse % S.fight.length] + 16;
    const max = config.lineLimit[S.tier] - (S.round >= config.beats[1] ? 8 : 0);
    const surge = load >= max || S.fight[S.pulse % S.fight.length] >= 20;
    // On phones the fight reads downward from the fish, clear of the stats above the water.
    const row = (i) => phone ? y + 56 + i * 38 : [y - 97, y - 55, y + 94][i];
    label(t(surge ? 'run' : 'lull'), { x, y: row(0) }, { style: 'tug ' + (surge ? 'surge' : 'lull') });
    const meter = label(t('load', { load: Math.max(0, load), max }), { x, y: row(1) },
      { style: 'line-gauge', attrs: { 'data-ga-hud': 'line', 'aria-label': t('tension') } });
    meter.dataset.gaLevel = surge ? 'danger' : 'ok';
    look.meter({ role: 'fishing-tension', element: meter, state: meter.dataset.gaLevel });
    label(t('distance', { length: S.distance }), { x, y: row(2) }, { style: 'distance' });
    button('yield', t('yield'), { x: w * (phone ? .19 : .24), y: deck + 13, w: phone ? Math.min(118, w * .33) : 164 },
      { style: 'fight-action', hot: surge });
    button('reel', t('reel'), { x: w * (phone ? .555 : .61), y: deck + 13, w: phone ? Math.min(110, w * .31) : 164 },
      { style: 'fight-action', hot: !surge });
    button('wait', t('hold'), { x: w * (phone ? .875 : .88), y: deck + 13 }, { object: false, style: 'idle' });
    return;
  }

  const bite = S.mode === 'bite';
  const guiding = legal.has('mend');
  const primary = guiding ? 'mend' : bite ? 'strike' : 'wait';
  button(primary, t(primary), { x, y: y + 47, w: phone ? 140 : 165 }, { style: 'cast-action', hot: true });
  const other = bite ? 'wait' : 'strike';
  if (legal.has(other)) button(other, t(other), { x: w * .25, y: deck + 13 }, { style: 'tackle' });
  if (legal.has('recast')) button('recast', t('recast'), { x: w * .56, y: deck + 13 }, { style: 'tackle' });
  if (guiding) button('wait', t('wait'), { x: w * .87, y: deck + 13 }, { object: false, style: 'idle' });
}

function tackle(layout, S, effect, age, motion) {
  if (S.mode !== 'ready' || !S.casts) return;
  const { w, h, phone } = layout;
  const deck = h * .841;
  const r = phone ? 18 : 25;
  const ease = Math.sin(Math.PI * Math.max(0, Math.min(1, age / 680)));
  const lift = (type) => motion && effect?.id.startsWith(type + '-') ? -ease * (phone ? 30 : 43) : 0;

  const bx = w * .27, dx = w * .59;
  look.entity({ role: 'fishing-bait', variant: S.bait, radius: r,
    at: { x: bx, y: deck - 4 + lift('bait') }, anchors: { tray: { x: bx, y: deck } } });
  look.entity({ role: 'fishing-depth', variant: S.depth, radius: r,
    at: { x: dx, y: deck - (S.depth ? 19 : 13) + lift('depth') }, anchors: { tray: { x: dx, y: deck } } });
}

export function paint(c, frame) {
  const { S, config, layout, time, motion, effect, age } = frame;
  const { w, h, phone } = layout;
  const bounds = { x: 0, y: 0, width: w, height: h };
  const stage = { viewport: layout, time, reducedMotion: !motion };
  look.frame(c, stage, art.site, () => {
    look.background({ role: 'fishing-shore', bounds, layout, horizon: h * .337, variant: art.site });
  }, () => {
    look.background({ role: 'fishing-current', bounds, layout, horizon: h * .337, weather: S.weather });
    for (const spot of sites) look.tile({ role: 'fishing-habitat', at: point(layout, spot), state: config.sites[spot] === 0 ? 'shallow' : 'deep' });
    look.tile({ role: 'fishing-deck', bounds });
    paintRig(c, frame);
  });
}

let target;
export const focalTarget = () => target;

function paintRig(c, { S, config, layout, time, motion, status, effect, age, elapsed }) {
  const { w, h, phone } = layout;
  const { x, y } = point(layout, S.spot);
  const drawFish = S.notice === 'landed' && (age < 1600 || status === 'won');
  const loaded = S.mode === 'fight';
  const bob = motion ? Math.sin(time * 3) : 0;
  const pulse = loaded ? S.fight[S.pulse % S.fight.length] : 0;
  const hookAge = motion ? Math.max(0, Math.min(1, age / 420)) : 1;
  const retrieval = effect?.id === 'recast';
  const retrieving = motion && retrieval && age >= 0 && age < 575;
  const showFloat = S.mode !== 'ready' || drawFish || retrieving;
  // The rod pivots in a deck socket. Its spool is the readable front of
  // this mechanical actor, and the socket stays fixed as the shaft flexes.
  const shoulder = [w * (phone ? .85 : .84), h * .83];
  const reel = { x: shoulder[0] - 13, y: shoulder[1] - 14 };
  const radius = phone ? 17 : 24;
  const moving = motion && effect?.id.startsWith('spot-') && age < 620;
  // Every move shows on the rod: a nod while waiting, a dip while re-rigging, a lift on casts and strikes.
  const reacts = motion && effect && age < 620;
  const kind = effect?.id.replace(/-\d$/, '');
  const flexBy = { reel: 13, wait: 10, bait: -18, depth: -18, spot: 14 }[kind] ?? 32;
  // On phones the rod stays low, below the stats that share the top of the screen: the tip, the bow
  // above it and the lift of a cast all stay under them. A short phone leaves less room, so the tip
  // rises and lifts less.
  const tipY = phone ? Math.max(24, Math.min(80, y - hudFloor - 56)) : 110;
  const flex = reacts ? Math.sin(Math.PI * hookAge) * flexBy * (phone ? tipY / 80 : 1) : 0;
  const lastX = moving ? point(layout, 1 - S.spot).x : x;
  // The tip leans past a near spot; over a spot beside the reel it stays just right of the float,
  // so the rod neither folds back nor crosses that spot's labels.
  const lean = Math.min(w * .14, 148);
  const near = (px) => px + lean < shoulder[0] - 90;
  const tipFor = (px) => px + (near(px) ? lean : Math.min(w * .07, 90));
  const tipX = tipFor(x) + (tipFor(lastX) - tipFor(x)) * (1 - hookAge);
  // A far rod bows out to the right of its own line instead of curling over the tip.
  const bowX = near(x) ? Math.min(shoulder[0] - w * .2, (shoulder[0] + tipX) / 2 + 40) : Math.max(shoulder[0], tipX) + 18;
  const tip = [tipX, y - tipY + (loaded ? pulse * .82 : 0) + bob * 4 - flex];
  const rodBend = (loaded ? pulse * 1.4 + 15 : 9) - flex * .46;
  const splash = motion && age >= 0 && age < 470 &&
    (['cast', 'strike', 'reel', 'yield'].includes(effect?.id) || S.notice === 'firmBite');
  let fy = y + bob * 3;
  if (S.mode === 'nibble') fy += 5 + Math.abs(bob) * 4;
  if (S.mode === 'bite') fy += 17;
  if (S.mode === 'drift' && effect?.id === 'cast') fy -= 95 * Math.sin(Math.PI * hookAge);
  const bowY = near(x) ? y - tipY - 70 : (shoulder[1] + tip[1]) / 2 - 30;
  look.link({ role: 'fishing-rod', points: [shoulder, [bowX, bowY + rodBend], tip], width: phone ? 7 : 9,
    state: loaded ? 'loaded' : 'slack' });
  const angle = reacts && ['reel', 'yield', 'recast'].includes(effect.id)
    ? hookAge * Math.PI * (effect.id === 'yield' ? -4 : 4) : -.32;
  const root = { x: shoulder[0], y: shoulder[1] };
  look.entity({ role: 'fishing-reel', at: reel, radius, angle, anchors: { root } });
  const face = { x: reel.x - radius, y: reel.y - radius, width: radius * 2, height: radius * 2 };
  const rodTop = Math.min(tip[1], y - tipY - 20 + rodBend);
  const corners = { x: Math.min(tip[0], face.x), y: rodTop,
    width: Math.max(shoulder[0] + 14, tip[0] + 5) - Math.min(tip[0], face.x),
    height: root.y + 9 - rodTop };
  paintedRig = {
    subject: { id: 'rig', kind: 'actor', layer: c.canvas, bounds: corners, face, root,
      height: corners.height, contact: { point: root, surface: { x: shoulder[0], y: shoulder[1] - 3 } } },
    pose: { id: 'rig', role: 'player', x: corners.x, y: corners.y, height: corners.height,
      revision: S.turn, state: reacts ? 'work' : 'idle', action: reacts ? effect.id : null },
  };

  target = { role: 'rings', x, y, width: phone ? 184 : 236, height: phone ? 62 : 80 };
  let endX = x;
  if (showFloat) {
    const driftBack = retrieving ? Math.min(1, age / 550) ** .88 : 0;
    endX += (loaded ? bob * Math.max(6, pulse * .55) : 0) + (shoulder[0] - x) * driftBack;
    fy += (shoulder[1] - y) * driftBack - 23 * Math.sin(driftBack * Math.PI);
    const state = loaded && pulse > 20 ? 'danger' : loaded ? 'loaded' : 'slack';
    look.link({ role: 'fishing-line', state, points: [tip, [endX + (loaded ? 5 : 22), fy - 39], [endX, fy]],
      width: loaded ? 2.3 : 1.4 });
    if (S.mode !== 'bite' && !loaded) {
      const radius = phone ? 13 : 16;
      look.entity({ role: 'fishing-float', state: S.mode === 'nibble' ? 'nibble' : 'drift', at: { x: endX, y: fy }, radius });
      target = { role: 'float', x: endX, y: fy - radius * .4, width: radius * 1.2, height: radius * 2.3 };
    }
  }
  const u = Math.max(0, Math.min(1, age / 480));
  if (loaded || S.mode === 'bite' || S.mode === 'nibble' || splash || drawFish) {
    const state = drawFish ? 'landed' : ['drift', 'ready'].includes(S.mode) ? 'nibble' : S.mode;
    const radius = (state === 'nibble' ? 20 : 49) + (motion ? u * 19 : 5);
    look.effect({ role: 'fishing-ripple', at: { x: endX, y: fy }, state, radius });
    if (S.mode === 'bite') target = { role: 'submerged float', x: endX, y: fy, width: radius * 2, height: radius * .67 };
  }
  if (loaded || drawFish) {
    const fish = loaded ? config.sites[S.spot] : S.catchLog.at(-1).fish;
    const tug = pulse >= 20;
    const shift = motion ? Math.sin(time * (tug ? 10 : 3)) * (tug ? 12 : 4) : 0;
    const size = loaded ? (phone ? 1.45 : 2) : (phone ? 1.58 : 1.95);
    const fyFish = loaded ? fy + (phone ? -5 : 22) : fy - 31 - (motion ? Math.sin(u * 2.8) * 36 : 0);
    const angle = loaded ? (tug ? -.32 : .12) : -.2 + (motion && age < 1200 ? Math.sin(age / 115) * .18 * (1 - age / 1200) : 0);
    const at = { x: loaded ? endX + shift : x, y: fyFish };
    if (drawFish) look.effect({ role: 'fishing-net', at: { x, y: fy }, size });
    look.entity({ role: 'fishing-fish', contentRole: fishRole(fish), state: loaded ? 'fight' : 'landed', at, size, angle });
    target = { role: 'fish', ...at, width: size * 72, height: size * (fish ? 31 : 42) };
  }
  if (S.mode === 'ready' && !drawFish) {
    const reach = phone ? 92 : 118;
    for (let i = 0; i < 3; i++) {
      const grow = motion ? (time * .45 + i / 3) % 1 : i / 3;
      look.hint({ role: 'fishing-rings', at: { x, y }, radius: reach * (.62 + grow * .55), strength: 1 - grow * .8 });
    }
  }
  if (effect?.kind) {
    const at = effect.kind === 'terminal-payoff' ? { x, y } : { x: endX, y: fy };
    const objectRole = drawFish ? fishRole(S.catchLog.at(-1).fish) : 'fishing-float';
    const event = presentation.event({ id: effect.id, kind: effect.kind, state: status === 'playing' ? S.mode : status, at,
      objectRole, ...(drawFish && { cueId: 'released' }),
      ...(effect.kind === 'transfer' && { anchors: { from: { x, y } } }) });
    const shown = presentation.sample(event, elapsed, !motion);
    if (shown) look.effect(shown);
  }
  tackle(layout, S, effect, age, motion);
  if (art.site === 'lantern') look.entity({ role: 'fishing-lantern', at: { x: w * .09, y: h * .78 } });
}
