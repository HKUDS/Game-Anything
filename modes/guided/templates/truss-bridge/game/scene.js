import { look, presentation } from './art-look.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const { BAY, positions, forcesAt } = window.GAME_RULES.lib;

// Three framings share one model. Every editable member gets a marker a quarter of the way along
// diagonals and end braces and at the middle of chords and uprights, so neighbouring markers stay a
// thumb apart: on phones the rise is at least four target pitches and a bay at least one.
export function geometry({ w, h, mode }, site) {
  const phone = mode === 'phone', short = mode === 'short';
  let gap, left, deck, rise;
  if (phone) {
    gap = Math.min(w - 52, site.bays * 128);
    left = (w - gap) / 2;
    deck = Math.round(h * .66);
    rise = clamp(deck - 300, 150, 236);
  } else if (short) {
    gap = Math.min(w - 290, site.bays * 120, 640);
    left = Math.max(96, (w - gap) / 2 - 50);
    deck = h - 50;
    rise = clamp(deck - 114, 150, 230);
  } else {
    gap = Math.min(w * .74, 970, 420 + site.bays * 86);
    left = (w - gap) / 2;
    deck = Math.round(h * .64);
    rise = Math.min(h * .28, 98 + site.h * 30);
  }
  const right = left + gap;
  const scale = gap / (site.bays * BAY);
  const at = (x) => left + x * scale;
  const points = site.nodes.map((n) => ({ x: at(n.x), y: deck - n.y / site.h * rise }));
  const markers = site.slots.map((s) => {
    const [a, b] = points[s.a].x <= points[s.b].x ? [points[s.a], points[s.b]] : [points[s.b], points[s.a]];
    const fraction = s.kind === 'diag' || s.kind === 'end' ? .25 : .5;
    return { x: mix(a.x, b.x, fraction), y: mix(a.y, b.y, fraction) };
  });
  const crew = phone ? { x: Math.min(right + 17, w - 30), s: .59 } : short ? { x: left - 58, s: .72 } : { x: left - 111, s: .9 };
  return { w, h, phone, short, compact: phone || short, left, right, deck, rise, at, points, markers, crew };
}

function bridge(g, site, mats, marks, testing = false, broken = [], drop = 0) {
  for (const [i, at] of g.points.entries()) {
    if (site.nodes[i].fix) look.tile({ role: 'bridge-support', at,
      state: i > 0 && i < site.bays ? 'pier' : 'bank', height: g.h - g.deck });
  }
  for (const [k, slot] of site.slots.entries()) {
    const material = mats[k];
    if (!material && testing) continue;
    const bad = broken.includes(k);
    let points = [g.points[slot.a], g.points[slot.b]];
    if (drop > 0 && (bad || broken.length === 0)) {
      points = points.map(({ x, y }, end) => ({ x, y: y + drop * (20 + 7 * end + k % 3 * 4) }));
    }
    look.link({ role: 'bridge-member', id: slot.id, points, variant: material || 'empty',
      state: bad ? 'broken' : material ? 'fitted' : 'empty', load: testing ? marks[k] : 0 });
    if (Math.abs(marks[k] || 0) >= .5) look.hint({ role: 'bridge-force', points, state: marks[k] > 0 ? 'pull' : 'push' });
  }
  for (const at of g.points) look.tile({ role: 'bridge-joint', at });
}

function cart(g, site, x, y, size, phase, drop = 0) {
  look.entity({ role: 'bridge-cart', contentRole: 'cart-' + site.truck.kind, at: { x, y }, size, phase, tilt: drop * .77,
    axleGap: g.at(site.truck.spacing) - g.left, state: drop ? 'falling' : 'rolling' });
}

function worker(g, pose, poseAge) {
  const { x, s } = g.crew;
  const y = g.deck - 8;
  const root = { x, y };
  look.entity({ role: 'bridge-crew', at: root, size: s, pose, age: poseAge });
  return { id: 'crew', kind: 'actor', height: 47 * s, root,
    bounds: { x: x - 17 * s, y: y - 47 * s, width: 45 * s, height: 51 * s },
    face: { x: x - 9 * s, y: y - 45 * s, width: 19 * s, height: 20 * s },
    contact: { point: root, surface: root } };
}

export function beginTest(site, result, started) {
  const stops = positions(site.bays, site.truck).slice(0, result.at + 1);
  return { site, result, stops, started, duration: 1.6 + Math.min(1.3, result.x * .045), samples: new Map() };
}

function runFrame(g, effect, time) {
  const { site, result, stops, duration, samples } = effect;
  const elapsed = time - effect.started;
  const crew = worker(g, 'work', elapsed);
  const phase = clamp(elapsed / duration, 0, 1);
  const arrive = phase >= 1;
  const drop = result.pass ? 0 : clamp((elapsed - duration) * 2, 0, 1);
  const position = clamp((phase - .14) / .86, 0, 1) * (stops.length - 1);
  const sample = Math.floor(position);
  const cartAt = mix(stops[sample], stops[sample + 1] ?? stops[sample], position - sample);
  const x = phase < .14 ? mix(parked(g, site), g.left, phase / .14) : g.at(cartAt);
  if (!samples.has(sample)) samples.set(sample, forcesAt(site, result.mats, stops[sample]).force);
  bridge(g, site, result.mats, arrive ? result.peak : samples.get(sample), true, arrive ? result.broken : [], drop);
  if (!arrive && phase >= .14) {
    for (const offset of [0, site.truck.spacing]) {
      const axle = cartAt - offset;
      if (axle >= 0 && axle <= site.bays * BAY) look.hint({ role: 'bridge-axle', at: { x: g.at(axle), y: g.deck } });
    }
  }
  cart(g, site, x, g.deck - 11 + 112 * drop * drop, g.compact ? .68 : 1.05, elapsed * 18, drop);
  if (arrive && !result.pass) look.effect({ role: 'bridge-failure', at: { x, y: g.deck - 9 }, phase: drop });
  return crew;
}

const parked = (g, site) => Math.max(g.left - (g.compact ? 14 : 20), g.at(site.truck.spacing) - g.left + 14);

export function paint(ctx, { g, S, time, effect, response, pose, poseAge, reducedMotion, lang }) {
  let crew;
  const frame = { viewport: g, time, reducedMotion, locale: lang };
  look.frame(ctx, frame, [g.left, g.right, g.deck],
    () => look.background({ role: 'bridge-valley', bounds: { x: 0, y: 0, width: g.w, height: g.h },
      banks: [g.left, g.right], horizon: g.deck }),
    () => {
      look.background({ role: 'bridge-weather', banks: [g.left, g.right], horizon: g.deck });
      if (effect) crew = runFrame(g, effect, time);
      else {
        const success = S.outcome === 'won';
        const failed = S.outcome === 'lost' && S.lastTest;
        const x = success ? Math.min(g.w - 24, g.right + 44) : parked(g, S.site);
        bridge(g, S.site, failed ? failed.mats : S.site.mats, S.marks, false, failed ? failed.broken : [], failed ? 1 : 0);
        cart(g, S.site, failed ? g.at(failed.x) : x, g.deck - 12 + (failed ? 68 : 0), g.compact ? .65 : 1.05,
          time * .2, failed ? .72 : 0);
        crew = worker(g, success ? 'celebrate' : pose, poseAge);
        look.hint({ role: 'bridge-flag', at: { x: success ? g.right + 12 : g.left - 11, y: g.deck - 3 },
          state: success ? 'cleared' : 'ready' });
      }
      if (response) {
        const at = response.slot === undefined
          ? { x: clamp(g.at(response.x), 25, g.w - 25), y: g.deck - 20 }
          : g.markers[response.slot];
        if (!at) return;
        const cue = presentation.event({ id: response.id, kind: response.kind, objectRole: response.objectRole,
          state: response.state, at });
        const sample = presentation.sample(cue, (time - response.started) * 1000, reducedMotion);
        if (sample) look.effect(sample);
      }
    });
  return crew;
}
