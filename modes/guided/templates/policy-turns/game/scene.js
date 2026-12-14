import { newLook, presentation } from './art-look.js';

const look = newLook();
const plot = newLook();
const MOVES = [-0.5, -0.25, 0, 0.25, 0.5];
const SIGNALS = ['tighten', 'steady', 'ease', null];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// One screen layout drives both the painted props and the clickable controls that sit on them.
export function layout(w, h) {
  const phone = w < 700 && h >= w;
  const u = phone ? w / 390 : Math.min(w / 1280, h / 800);
  const s = phone ? 0.8 * w / 390 : w / 760;
  const x0 = phone ? w / 2 - 491 * s : 0;
  const y0 = phone ? Math.round(h * 0.27) : h - 380 * s;
  const ground = phone ? h - 120 * u : Math.min(h - 22 * u, y0 + 300 * s);
  const fan = phone ? { x: 103 * u, y: ground - 80 * u, r: 72 * u }
    : { x: Math.max(x0 + 150 * s, 230 * u), y: ground - 126 * u, r: 92 * u };
  // The throttle rail: one notch per fan order, slow on the left, fast on the right.
  const knob = { w: Math.max(52, Math.round((phone ? 60 : 70) * u)), h: Math.max(48, Math.round((phone ? 48 : 56) * u)) };
  const pitch = knob.w + Math.max(12, (phone ? 12 : 14) * u);
  const rail = phone ? { x: w / 2, y: h - 52 * u } : { x: fan.x, y: fan.y - fan.r - 70 * u };
  rail.x = Math.max(rail.x, 2 * pitch + knob.w / 2 + 12);
  const stops = MOVES.map((move, i) => ({ move, x: rail.x + (i - 2) * pitch, y: rail.y }));
  rail.left = stops[0].x - knob.w / 2 - 10 * u;
  rail.right = stops[4].x + knob.w / 2 + 10 * u;
  const flagW = Math.max(96, Math.round((phone ? 100 : 150) * u)), flagH = Math.max(48, Math.round(48 * u));
  const mast = { x: w - (phone ? 20 : 42) * u, base: ground + 2 * u };
  mast.top = mast.base - (phone ? 300 : 350) * u;
  const step = flagH + Math.max(10, 12 * u);
  const flags = SIGNALS.map((signal, i) => ({ signal, x: mast.x - 10 * u - flagW / 2,
    y: mast.top + 30 * u + flagH / 2 + i * step, w: flagW, h: flagH }));
  const site = { x: w * (phone ? .49 : .57), y: h * (phone ? .48 : .54), scale: phone ? .8 : 1.68 * u };
  const tongue = phone ? fan.x : site.x - 107 * site.scale;
  const intakeY = site.y + 43 * site.scale;
  const pipe = [[fan.x, fan.y], [tongue, fan.y], [tongue, intakeY], [site.x + 72 * site.scale, intakeY]];
  const crew = [
    { id: 'fan-hand', x: phone ? fan.x + fan.r + 21 * u : fan.x - fan.r - 46 * u, y: ground, size: (phone ? 0.86 : 1.18) * u, faces: phone ? -1 : 1 },
    { id: 'signaller', x: phone ? flags[0].x - flagW / 2 - 19 * u : mast.x - 52 * u, y: ground, size: (phone ? 0.86 : 1.18) * u, faces: phone ? 1 : -1 },
  ];
  const gauge = { x: site.x + 110 * site.scale, y: site.y - 68 * site.scale, width: 18 * u, height: 120 * site.scale };
  return { w, h, phone, u, s, x0, y0, ground, fan, knob, rail, stops, mast, flags, pipe, crew, gauge, site };
}

let painted;
const crewWitness = [];

window.__GA_ART_STAGE__ = () => painted && ({ scene: 'policy-site', subjects: painted.subjects });
window.__GA_LIFE__ = () => painted && ({ actors: painted.actors });

export function paint(output, { S, config, w, h, layout: L, canvas, forecast, pressing, actionId, stamp,
  time, age, reducedMotion, locale, feedback, palette }) {
  if (!S || !w || !h) return;
  const order = Object.hasOwn(window.GAME_RULES.moves, actionId);
  const said = Object.hasOwn(window.GAME_RULES.statements, actionId);
  const flash = Math.max(0, 1 - age / 570);
  const target = config.dynamics.target;
  const danger = Math.abs(S.reading - target) > S.tolerance;
  const bounds = { x: 0, y: 0, width: w, height: h };
  const frame = { viewport: { w, h }, time, reducedMotion, locale, palette };
  const chosen = pressing ? S.orders.at(-1)?.move : undefined;
  const lags = config.dynamics.lag.map(({ turns }) => turns);
  const tail = lags.at(-1);
  const [[entry, y], [exit]] = L.pipe.slice(-2);
  const beads = Array.from({ length: tail + 1 }, (_, i) => {
    const move = S.orders.find(({ period }) => S.period - period === i)?.move;
    return { x: entry + (exit - entry) * (.08 + .84 * i / tail), y, move, due: move !== undefined && lags.includes(i) };
  });
  const subjects = [], actors = [];
  look.frame(output, frame, [L.ground], () => {
    look.background({ role: 'policy-landscape', bounds, depth: L.ground, at: L.site, compact: L.phone });
  }, () => {
    look.entity({ role: 'policy-site', at: L.site, size: L.site.scale, state: S.outcome ?? (danger ? 'warning' : 'normal') });
    look.link({ role: 'policy-duct', points: L.pipe, width: 15 * L.u, beads,
      strength: order || said ? flash : 0, state: pressing ? 'queued' : 'settled' });
    look.meter({ role: 'policy-column', box: L.gauge, value: S.reading, next: forecast.reading,
      range: [target - 8, target + config.crisis.highReading + 1.5], target, tolerance: S.tolerance,
      state: danger ? 'warning' : 'normal' });
    look.entity({ role: 'policy-mast', at: L.mast, size: L.u, flags: L.flags,
      signal: pressing ? S.lastGuidance : S.promise, state: pressing ? 'ready' : 'idle' });
    look.link({ role: 'policy-rail', points: [[L.rail.left, L.rail.y], [L.rail.right, L.rail.y]], stops: L.stops,
      width: 12 * L.u, state: pressing ? 'queued' : 'ready' });
    look.entity({ role: 'policy-instrument', at: L.fan, size: L.fan.r, value: S.instrument,
      state: S.outcome ?? (chosen !== undefined ? 'queued' : 'ready') });
    if (chosen !== undefined) {
      const { x, y } = L.stops.find(({ move }) => move === chosen);
      look.hint({ role: 'policy-selection', at: { x, y }, size: 26 * L.u, state: 'queued' });
    }
    L.crew.forEach((member, i) => {
      const acted = i === 0 ? order : said;
      const pose = acted && age < 900 ? (actionId === 'hold' || actionId === 'no-comment' ? 'react' : 'work') : 'idle';
      const { size, x, y } = member, height = 66 * size;
      const face = { x: x - 10 * size, y: y - height + 4 * size, width: 20 * size, height: 18 * size };
      const root = { x, y };
      const actorBounds = { x: x - 20 * size, y: y - height, width: 40 * size, height };
      look.entity({ role: 'policy-crew', kind: 'actor', at: root, size, pose, facing: member.faces, variant: member.id });
      crewWitness[i] ??= { revision: 0, action: '', stamp: null };
      if (pose !== 'idle' && crewWitness[i].stamp !== stamp) {
        crewWitness[i] = { revision: crewWitness[i].revision + 1, action: actionId, stamp };
      }
      const id = member.id;
      actors.push({ id, role: 'npc', x, y: y - height, height, state: pose, ...crewWitness[i] });
      subjects.push({ id, kind: 'actor', layer: canvas, root, height, face, bounds: actorBounds,
        contact: { point: root, surface: root } });
    });
    const { x, y, r } = L.fan;
    subjects.push({ id: 'fan', kind: 'target', layer: canvas, bounds: { x: x - r, y: y - r, width: 2 * r, height: 2 * r } });
    if (feedback) {
      const at = { instrument: L.fan, gauge: { x: L.gauge.x, y: L.gauge.y + L.gauge.height / 2 },
        site: L.site, crew: { x: L.mast.x - 26 * L.u, y: L.mast.top + 34 * L.u } };
      const objectRole = { instrument: 'policy-instrument', gauge: 'policy-column', site: 'policy-site', crew: 'policy-mast' };
      const event = presentation.event({ ...feedback, at: at[feedback.target], objectRole: objectRole[feedback.target],
        ...(feedback.kind === 'transfer' && { sourceRole: 'policy-mast', anchors: { from: at.crew } }) });
      const cue = presentation.sample(event, age, reducedMotion);
      if (cue) look.effect({ ...cue, role: 'policy-response' });
    }
    if (S.outcome) look.hint({ role: 'policy-selection', at: L.fan, size: L.fan.r * 1.05, state: S.outcome });
  });
  painted = { actors, subjects };
}

export function trace(output, box, S, target, locale, palette) {
  const samples = S.history.map(({ reading }) => reading);
  const range = [Math.min(target - S.tolerance - 1, ...samples), Math.max(target + S.tolerance + 1, ...samples)];
  plot.frame(output, { viewport: { w: box.width, h: box.height }, time: 0, locale, palette }, [], () => {}, () => {
    plot.meter({ role: 'policy-trace', kind: 'trace', box, samples, range, target, tolerance: S.tolerance });
  });
}

const icons = newLook();
export function paintIcon(canvas, { name, signal, palette, locale }) {
  const output = canvas.getContext('2d');
  const size = name === 'won' || name === 'lost' ? 192 : 48;
  canvas.width = canvas.height = size;
  output.setTransform(size / 20, 0, 0, size / 20, 0, 0);
  icons.frame(output, { viewport: { w: 20, h: 20 }, time: 0, palette, locale }, [], () => {}, () => {
    icons.hint({ role: 'policy-glyph', name, signal });
  });

}
