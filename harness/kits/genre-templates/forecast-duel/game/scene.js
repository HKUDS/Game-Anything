import { newLook, presentation } from './art-look.js';

const kilnBase = [354, 279];

// `top` is the bottom edge of the HUD chips: on phones the trace board starts below them, so a HUD that
// wraps to a second line pushes the board down instead of sitting under it.
export function layoutFor(w, h, top = 0) {
  if (w < 740) return h < 700 ? pocket(w, h, top) : portrait(w, h, top);
  return h < 520 ? strip(w, h) : landscape(w, h);
}

// Short landscape screens (a phone on its side): one HUD band on top, the trace board and today's slip
// on the left, the tags in a row, the pennant pole low on the right and the bowls along the bottom,
// so the strip above the flags stays clear for the first-call prompt.
function strip(w, h) {
  const u = Math.min(w / 1280, h / 800), s = h / 390;
  const bowlH = 60, bowlY = h - 8 - bowlH;
  const bowlW = Math.min(108, (w - 170 - 5 * 8) / 6);
  const flagW = 112, flagH = 44, poleX = w - 24;
  const flagsTop = h - 8 - (3 * flagH + 16);
  const kiln = { x: w * 0.44, y: bowlY - 22, k: 0.78 * s };
  const next = { x: w - 196, y: flagsTop + 20, k: 0.38 * s };
  const anchors = [at(kiln, 300, 205), at(kiln, 330, 250), [next.x + 40 * next.k, next.y - 132 * next.k]];
  const tagW = Math.min(150, (w - 236 - 170 - 16) / 3);
  return {
    phone: false, compact: true, w, h, u, horizon: h * 0.42, sky: [128, 200], kiln, next,
    board: { x: 12, y: 88, w: 210, h: 66 },
    tags: anchors.map((anchor, i) => ({ x: 236 + i * (tagW + 8), y: 88, w: tagW, anchor })),
    bark: null,
    pole: { x: poleX, top: flagsTop - 10, bottom: h - 6, dir: 1 },
    flags: [0, 1, 2].map((i) => ({ x: poleX - 6 - flagW, y: flagsTop + i * (flagH + 8), w: flagW, h: flagH })),
    slip: { x: 12, y: 160, w: 210, h: 48 },
    plank: { x: 6, y: bowlY + bowlH - 2, w: 12 + 6 * bowlW + 5 * 8, h: h - bowlY - bowlH + 2 },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: 12 + i * (bowlW + 8), y: bowlY, w: bowlW, h: bowlH })),
  };
}

// The phone composition leaves a gap between the kiln and the foreground workbench.
function portrait(w, h, top) {
  const u = w / 390;
  const rowH = 72, gap = 8, margin = 3;
  const bowlY = h - 12 - rowH, plankY = bowlY - 6;
  const flagH = 46;
  const flagsTop = plankY - 100, pole = w - 23 * u;
  const flagW = (w - 36 - 2 * gap) / 3;
  const board = { x: w * .565, y: Math.max(99, Math.ceil(top) - 41), w: w * .435 - 12, h: 60 };
  const tagY = board.y + board.h + 8;
  const kiln = { x: 174 * u, y: flagsTop - 82, k: 1.25 * u };
  const next = { x: w - 59 * u, y: kiln.y - 47 * u, k: 0.59 * u };
  const half = (w - 24 - 8) / 2;
  const bowlW = (w - 2 * margin - 5 * gap) / 6;
  return {
    phone: true, compact: false, single: true, w, h, u, horizon: h * .435, kiln, next, board,
    tags: [
      { x: 12, y: tagY, w: half, anchor: at(kiln, 300, 205) },
      { x: 12, y: tagY + 34, w: half, anchor: at(kiln, 330, 250) },
      { x: 12 + half + 8, y: tagY, w: half, anchor: [next.x + 40 * next.k, next.y - 132 * next.k] },
    ],
    bark: { x: 12 + half + 8, y: tagY + 34, w: Math.min(148, half) },
    pole: { x: pole, top: flagsTop - 64, bottom: plankY, dir: -1, peak: flagsTop - 38 },
    flags: [0, 1, 2].map((i) => ({ x: 12 + i * (flagW + gap), y: flagsTop, w: flagW, h: flagH })),
    slip: { x: 12, y: flagsTop + flagH + 8, w: w * .63, h: 36 },
    plank: { x: 4, y: plankY, w: w - 8, h: h - plankY },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: margin + i * (bowlW + gap), y: bowlY, w: bowlW, h: rowH })),
  };
}

// Short phones: the HUD and readings stay on top, the three flags stand in a row on the plank
// and the six bowls fill two rows below, which leaves the middle band to the kiln and the keepers.
function pocket(w, h, top) {
  const u = w / 390;
  const rowH = 56, gap = 8;
  const rows = [h - 10 - rowH * 2 - gap, h - 10 - rowH];
  const plankY = rows[0] - 6;
  const flagH = 44, poleX = w - 14;
  const flagW = (poleX - 8 - 12 - 2 * gap) / 3, flagsY = plankY - 8 - flagH;
  const half = (w - 24 - gap) / 2, third = (w - 24 - 2 * gap) / 3;
  const board = { x: 12, y: Math.max(172, Math.ceil(top) + 6), w: half, h: 44 };
  const tagY = board.y + board.h + 6, tagH = 38;
  // The painted yard and its keepers keep their place when a wrapping HUD pushes the chips down.
  const tagY0 = 172 + board.h + 6;
  const k = Math.min(0.8 * u, (flagsY - 12 - tagY0 - tagH) / 300);
  const kiln = { x: w * 0.46, y: flagsY - 10, k };
  const next = { x: w - 34 * u, y: kiln.y - 40 * k, k: k * 0.5 };
  const anchors = [at(kiln, 300, 205), at(kiln, 330, 250), [next.x + 40 * next.k, next.y - 132 * next.k]];
  const bowlW = (w - 24 - 2 * gap) / 3;
  return {
    phone: true, compact: true, single: false, w, h, u, horizon: tagY0 + tagH + 24, sky: [tagY0 + tagH + 8, tagY0 + tagH + 48], kiln, next, board,
    tags: anchors.map((anchor, i) => ({ x: 12 + i * (third + gap), y: tagY, w: third, anchor })),
    bark: null,
    // The flags share one height, so the filed pennant climbs to the top of the pole instead.
    pole: { x: poleX, top: flagsY - 48, bottom: plankY, dir: -1, peak: flagsY - 30 },
    flags: [0, 1, 2].map((i) => ({ x: 12 + i * (flagW + gap), y: flagsY, w: flagW, h: flagH })),
    slip: { x: 12 + half + gap, y: board.y, w: half, h: board.h },
    plank: { x: 4, y: plankY, w: w - 8, h: h - plankY },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: 12 + (i % 3) * (bowlW + gap), y: rows[Math.floor(i / 3)], w: bowlW, h: rowH })),
  };
}

function landscape(w, h) {
  const u = Math.min(w / 1280, h / 800);
  const k = 2.24 * u;
  const kiln = { x: w * 0.47, y: h - 240 * u, k };
  const bowlW = 118 * u, gap = 10 * u, row = 6 * bowlW + 5 * gap;
  const left = Math.max(232 * u, kiln.x - row / 2);
  const bowlH = 96 * u, bowlY = h - 112 * u;
  const flagW = 128 * u, flagH = 62 * u, flagGap = 18 * u, poleX = w - 64 * u;
  const next = { x: w - 330 * u, y: h - 372 * u, k: 0.8 * u };
  return {
    phone: false, compact: false, w, h, u, horizon: h * 0.43, kiln, next,
    board: { x: 28 * u, y: 152 * u, w: 286 * u, h: 94 * u },
    tags: [
      { x: kiln.x - 292 * u, y: kiln.y - 174 * u, w: 168 * u, anchor: at(kiln, 300, 205) },
      { x: kiln.x - 304 * u, y: kiln.y - 116 * u, w: 168 * u, anchor: at(kiln, 330, 250) },
      { x: next.x - 120 * u, y: next.y - 200 * u, w: 168 * u, anchor: [next.x + 40 * next.k, next.y - 132 * next.k] },
    ],
    bark: { x: kiln.x + 118 * k - 110 * u, y: kiln.y - 152 * u, w: 220 * u },
    pole: { x: poleX, top: h - 450 * u, bottom: h - 150 * u, dir: 1 },
    flags: [0, 1, 2].map((i) => ({ x: poleX - 6 * u - flagW, y: h - 430 * u + i * (flagH + flagGap), w: flagW, h: flagH })),
    slip: { x: 28 * u, y: 258 * u, w: 286 * u, h: 72 * u },
    plank: { x: left - 24 * u, y: bowlY + bowlH - 2 * u, w: row + 48 * u, h: h - bowlY - bowlH + 2 * u },
    bowls: Array.from({ length: 6 }, (_, i) => ({ x: left + i * (bowlW + gap), y: bowlY, w: bowlW, h: bowlH })),
  };
}

function at(group, x, y) {
  return [group.x + (x - kilnBase[0]) * group.k, group.y + (y - kilnBase[1]) * group.k];
}

const canvasLooks = new WeakMap();
const center = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 });
const box = ({ x, y, w, h }) => ({ x, y, width: w, height: h });

function frame(canvas, view, key, fixed, dynamic = () => {}) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  let look = canvasLooks.get(canvas);
  if (!look) {
    look = newLook();
    canvasLooks.set(canvas, look);
  }
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  const bounds = { x: 0, y: 0, width: w, height: h };
  look.frame(ctx, { viewport: { w, h }, time: 0, reducedMotion: true, ...view },
    key, () => fixed(look, bounds), () => dynamic(look, bounds));
}

export function paintGlyph(canvas, { kind, variant, index, symbol, move, palette }) {
  frame(canvas, {}, [kind, variant, index, symbol, move], (look, bounds) => {
    look.surface({ role: 'forecast-stock', box: bounds, palette });
    look.entity({ role: kind === 'flag' ? 'forecast-flag' : 'forecast-sample', kind, variant, index, symbol, move,
      at: { x: bounds.width / 2, y: bounds.height / 2 }, size: bounds });
  });
}

export function paintTrace(canvas, samples, palette) {
  frame(canvas, {}, samples, (look, bounds) => look.meter({ role: 'forecast-trace', box: bounds, samples, palette }));
}

export function paintRecord(canvas, palette, variant, history, days, symbols) {
  frame(canvas, {}, [history, days], (look, bounds) =>
    look.meter({ role: 'forecast-record', box: bounds, palette, variant, history, days, symbols }));
}

let painted = { scene: null, subjects: [], actors: [] };
window.__GA_LIFE__ = () => ({ actors: painted.actors });
window.__GA_ART_STAGE__ = () => ({ scene: painted.scene, subjects: painted.subjects });

export function paintScene(canvas, palette, variant, view, layout) {
  const { horizon, tags, plank, pole, kiln, next, u } = layout;
  const worksite = { variant, horizon, palette, seed: 51 };
  const instrument = (group, secondary) => ({
    role: 'forecast-instrument', variant, at: { x: group.x, y: group.y },
    size: group.k, secondary, leads: view.leads, result: view.outcome, state: view.status,
  });
  const cast = view.cast.map((actor) => {
    const [x, y] = at(kiln, ...actor.at);
    return { ...actor, x, y, height: 67 * kiln.k };
  });
  frame(canvas, view, [variant, horizon, plank, tags, pole], (look, bounds) => {
    look.background({ role: 'forecast-yard', bounds, ...worksite });
    look.entity({ role: 'forecast-bench', box: box(plank) });
  }, (look, bounds) => {
    look.background({ role: 'forecast-air', bounds, ...worksite });
    look.entity(instrument(next, true));
    look.entity(instrument(kiln, false));
    look.entity({ role: 'forecast-mast', ...pole, size: u });
    if (view.stage === 'temp' || view.ended) for (const [i, shelf] of layout.bowls.entries()) {
      const index = i === 0 ? view.outcome : i - 1;
      const at = { x: shelf.x + shelf.w / 2, y: shelf.y + shelf.h * .53 };
      look.entity({
        role: 'forecast-sample', variant, index, symbol: view.symbols[index], at,
        size: { width: shelf.w * .91, height: shelf.h * .9 },
      });
      if (i > 0 && index === view.called) look.hint({
        role: 'forecast-stamp', at: { x: at.x + shelf.w * .32, y: at.y - shelf.h * .24 },
        state: view.hit ? 'success' : 'danger', size: shelf.w * .14,
      });
    }
    if (view.pennant !== 'none') {
      const slot = ['warmer', 'same', 'cooler'].indexOf(view.pennant);
      const goal = pole.peak ?? center(layout.flags[slot]).y;
      const progress = Math.min(1, view.pennantAge / 550);
      const size = { width: 47 * u, height: 41 * u };
      look.entity({ role: 'forecast-flag', move: view.pennant, size, facing: pole.dir,
        at: { x: pole.x + pole.dir * size.width * .45, y: goal + (pole.bottom - 30 * u - goal) * (1 - progress) ** 2 } });
    }
    for (const actor of cast) look.entity({
      ...actor, role: 'forecast-keeper', kind: 'actor', at: { x: actor.x, y: actor.y },
      size: kiln.k, facing: actor.face, player: actor.role === 'player',
    });
    if (view.showSignals) for (const tag of tags) {
      look.link({ role: 'forecast-cord', points: [[tag.x + 18, tag.y + (tag.anchor[1] > tag.y ? 25 : 0)], tag.anchor] });
    }
    for (const { id, kind, pick, age, state, delta, index } of view.responses) {
      const contact = kind === 'contact';
      const from = center(contact ? layout.flags[pick] : layout.bowls[pick]);
      const to = contact ? { x: pole.x, y: pole.peak ?? from.y } : { x: kiln.x, y: kiln.y - kiln.k * 39 };
      const cue = presentation.sample(presentation.event({
        id, kind, at: to, anchors: { from }, state,
        objectRole: contact ? 'forecast-flag' : 'forecast-instrument',
        ...(kind === 'transfer' && { sourceRole: 'forecast-sample' }),
        ...(delta !== undefined && { cueId: 'trust', deltas: { trust: delta } }),
      }), age, view.reducedMotion);
      if (cue) look.effect({ ...cue, variant, index, symbol: view.symbols[index] });
    }
  });

  painted = {
    scene: variant === 'kiln' ? 'kiln-yard' : variant,
    subjects: cast.map(({ id, x, y, height }) => ({
      id, kind: 'actor', layer: canvas, height,
      bounds: { x: x - height * .3, y: y - height, width: height * .6, height },
      face: { x: x - height * .16, y: y - height, width: height * .32, height: height * .32 },
      root: { x, y }, contact: { point: { x, y }, surface: { x, y } },
    })),
    actors: cast.map(({ id, role, x, y, height, revision, state, action }) =>
      ({ id, role, x, y: y - height, height, revision, state, action })),
  };
}
