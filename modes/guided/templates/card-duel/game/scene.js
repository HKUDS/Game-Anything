import { content, newLook, presentation } from './art-look.js';
import { cardRole } from './look-roles.mjs';

function canvasHost(canvas, measure = () => canvas.getBoundingClientRect()) {
  const look = newLook();
  const ctx = canvas.getContext('2d', { alpha: false });
  let last;
  return (time, reduced, signature, key, fixed, dynamic) => {
    const { width, height } = measure();
    const ratio = devicePixelRatio || 1;
    if (width <= 0 || height <= 0) return;
    const pw = Math.round(width * ratio), ph = Math.round(height * ratio);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      last = undefined;
    }
    if (last === signature) return;
    last = signature;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const box = { x: 0, y: 0, width, height };
    look.frame(ctx, { viewport: { w: width, h: height }, time: time / 1000,
      locale: document.documentElement.lang, reducedMotion: reduced },
    key, () => fixed(look, box), () => dynamic?.(look, box));
    return true;
  };
}

const glyphs = new Map();
export function paintGlyph(canvas, rule) {
  const key = rule + '/' + devicePixelRatio;
  if (!glyphs.has(key)) {
    const source = document.createElement('canvas');
    drawGlyph(source, rule);
    glyphs.set(key, source);
  }
  const source = glyphs.get(key);
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext('2d').drawImage(source, 0, 0);
}

function drawGlyph(canvas, rule) {
  const frame = canvasHost(canvas, () => ({ width: 112, height: 56 }));
  const contentRole = cardRole(rule);
  const estimate = content.require(contentRole).visual.symbol.startsWith('estimate-');
  frame(0, true, rule, rule, (look, box) => {
    look.surface({ role: 'duel-glyph', contentRole, box, state: rule });
    const strokes = {
      K1: [[[12, 28], [100, 28]], [[56, 13], [56, 43]]],
      K2: [[[12, 28], [23, 11], [89, 11], [100, 28], [89, 45], [23, 45], [12, 28]], [[12, 28], [100, 28]]],
      K3: [17, 28, 39].map((y) => [[28, y], [84, y]]),
      K4: [[[56, 6], [81, 28], [56, 50], [31, 28], [56, 6]], [[42, 40], [70, 16]]],
    };
    if (estimate) {
      strokes.K2 = [[[12, 28], [29, 13], [45, 13], [65, 28], [100, 28]], [[29, 43], [45, 43], [65, 28]]];
      strokes.K4 = [[[40, 28], [51, 40], [74, 15]]];
    }
    for (const points of strokes[rule]) look.link({ role: 'duel-wire', points, state: rule === 'K2' ? 'parallel' : 'series' });
    if (rule === 'K1' || rule === 'K2') {
      const terminal = content.require('duel-terminal').visual.symbol;
      for (const x of [12, 100]) look.entity({ role: 'duel-terminal', at: { x, y: 28 },
        size: terminal === 'estimate-group' && x === 100 ? 1.1 : .8 });
    }
  });
}

// A clockwork scorekeeper watches the table and lights up on each move.
function scorekeeper(canvas, x, y, size, time, active) {
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(canvas.width / canvas.clientWidth, 0, 0, canvas.height / canvas.clientHeight, 0, 0);
  ctx.translate(x, y);
  ctx.scale(size, size);
  const box = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const edge = '#302333', brass = '#d29852', lamp = active ? '#ffed86' : '#95d7d2';
  box(-32, -18, 64, 36, edge);
  box(-28, -24, 56, 48, edge);
  box(-25, -21, 50, 42, brass);
  box(-21, -16, 42, 27, edge);
  const gaze = active ? 0 : Math.sin(time / 620) * 4;
  for (const eye of [-10, 10]) box(eye + gaze - 4, active ? -11 : -8, 8, active ? 16 : 10, lamp);
  box(-10, 14, 20, 4, edge);
  box(-3, -34, 6, 12, edge);
  box(-6, -40, 12, 10, lamp);
  ctx.restore();
}

export function createHallPainter(canvas) {
  const frame = canvasHost(canvas);
  let actors = [];
  function draw({ time, playerAction, reduced, age, level, turn, cue, last, verdict, event }) {
    const key = level + '/' + cue;
    const reacting = !reduced && age < 500 && last?.seat === 1;
    // The verdict has a permanent lamp and seal. Switching preferences
    // after the reveal must not bring the transient payoff back on screen.
    const response = event && !(reduced && event.kind === 'terminal-payoff') &&
      presentation.sample(event, reduced ? 0 : age, reduced);
    let assistant;
    const painted = frame(time, reduced, [key, turn, verdict, reacting, response?.id, response?.phase, reduced ? 0 : Math.floor(time / 24)].join('/'), key,
      (look, area) => {
        const { width: w, height: h } = area;
        const back = cue === 'final' ? .24 : .30;
        const points = [[back, .307], [1 - back, .307], [.99, .96], [.01, .96]].map(([x, y]) => [w * x, h * y]);
        look.background({ role: 'duel-hall', bounds: area, horizon: h * .31, seed: 79, level, cue });
        look.surface({ role: 'duel-table', points, area, level, cue });
      },
      (look, area) => {
        const { width: w, height: h } = area;
        const final = cue === 'final';
        const size = Math.min(w * .00365, h * .00191) * (final ? 1.13 : 1);
        const clock = reduced ? 0 : time;
        const at = { x: w * .5 + size * 5 * Math.sin(clock / 470),
          y: h * .307 - size * (50 + 4 * Math.sin(clock / 330)) };
        look.entity({ role: 'duel-rival', at, size, state: reacting ? 'react' : 'idle', level, cue });
        look.entity({ role: 'duel-hands', at: { x: at.x, y: h * .316 }, size, level, cue, state: reacting ? 'react' : 'idle' });
        if (verdict) look.surface({ role: 'duel-certificate', at: { x: w * .5, y: h * (h > 600 ? .79 : .74) },
          radius: Math.min(w * .104, h * .074), state: verdict });
        if (!reduced && cue === 'turn') look.effect({ role: 'duel-lock', area, phase: Math.min(1, age / 620) });
        if (response) look.effect(response);
        const face = { x: at.x - size * 28, y: at.y - size * 44, width: size * 56, height: size * 69 };
        const root = { x: at.x, y: h * .316 };
        actors = [{ id: 'rival', role: 'npc', kind: 'actor', face, bounds: face, root, ...root,
          contact: { point: root, surface: root }, height: size * 115, layer: canvas,
          revision: turn, state: reacting ? 'react' : 'idle', action: playerAction ?? '' }];
        const active = reduced ? Boolean(playerAction) : age < 460;
        const jump = active && !reduced ? Math.sin(Math.PI * age / 460) * 15 : 0;
        const x = w * .78, y = h * .21 + size * (Math.cos(clock / 370) * 5 - jump);
        assistant = { x, y, size, clock, active };
        const bounds = { x: x - size * 32, y: y - size * 24, width: size * 64, height: size * 48 };
        actors.push({ id: 'scorekeeper', role: 'npc', kind: 'actor', face: bounds, bounds,
          root: { x, y }, x, y, height: bounds.height, layer: canvas, revision: turn,
          state: active ? 'react' : 'idle', action: playerAction ?? '' });
      });
    // The pixel pack composites offscreen. Draw the scorekeeper after that blit.
    if (painted) scorekeeper(canvas, assistant.x, assistant.y, assistant.size, assistant.clock, assistant.active);
  }
  return { draw, subjects() {
    const { left, top } = canvas.getBoundingClientRect();
    const translate = ({ x, y, ...rest }) => ({ ...rest, x: x + left, y: y + top });
    return actors.map(({ face, root, ...actor }) => ({ ...actor, ...translate(root),
      face: translate(face), bounds: translate(face), root: translate(root),
      contact: { point: translate(root), surface: translate(root) } }));
  } };
}

export function createGauge(canvas) {
  const frame = canvasHost(canvas);
  let actor;
  function draw({ time, playerAction, reduced, age, reading, target, bands, points, rival, previous, cue, turn, last, result }) {
    const range = target + Math.max(target * .4, Math.abs(reading - target), Math.abs((rival ?? target) - target),
      Math.abs((previous ?? target) - target), bands[0]) * 1.15;
    const start = Math.max(0, target * 2 - range);
    const progress = reduced || age >= 360 ? 1 : (1 - (1 - age / 360) ** 3);
    const from = last?.seat === 0 && last.kind === 'connect' ? last.from : reading;
    const shown = from + (reading - from) * progress;
    frame(time, reduced, [cue, shown, target, points, rival, previous, result, turn].join('/'), cue,
      (look, box) => look.surface({ role: 'duel-glyph', box, state: 'K1' }),
      (look, box) => {
        look.meter({ role: 'duel-scale', box, value: shown, target, rival, previous, range: [start, range], bands, points, cue, result });
        actor = { id: 'bench-meter', role: 'player', kind: 'actor', layer: canvas,
          height: box.height, revision: turn, action: playerAction ?? '', state: progress < 1 ? 'work' : 'idle' };
      });
  }
  return { draw, subject() {
    if (!actor) return null;
    const { left: x, top: y, width, height } = canvas.getBoundingClientRect();
    const face = { x: x + width * .38, y, width: width * .24, height };
    const root = { x: x + width / 2, y: y + height / 2 };
    return { ...actor, ...root, face, bounds: face, root, contact: { point: root, surface: root } };
  } };
}

export function paintCertificate(canvas, status) {
  const frame = canvasHost(canvas);
  frame(0, true, status, status, (look, box) => {
    const radius = box.width < 500 ? 21 : 40;
    look.surface({ role: 'duel-certificate', box, state: status, at: { x: radius + 10, y: radius + 10 }, radius });
  });
}
