import { instrument as device, newLook, presentation } from './art-look.js';

const TAU = 2 * Math.PI;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const box = (x, y, width, height) => ({ x, y, width, height });

function geometry(w, h, dpr) {
  const phone = w < 680;
  const x = w / 2;
  const faceW = Math.min(w - (phone ? 28 : 104), 772);
  const top = h * (phone ? .282 : .248);
  const bottom = h * .702;
  const pivot = top + (bottom - top) * .15;
  const radius = (bottom - top) * .48;
  return { w, h, phone, dpr, x, faceW, top, bottom, pivot, radius, size: phone ? 90 : 126,
    faceX: x - faceW / 2, gaugeY: bottom - 26, control: { x, y: h * .825 }, signal: h * .757,
    wait: { x: phone ? x + faceW * .36 : x + 176, y: h * .825 }, receiptY: h * .931 };
}

const swingLimit = (g) => Math.min(.84, Math.asin(Math.min(.9, g.faceW * .30 / g.radius)));
function swingAt(g, period, tick, length = g.radius) {
  const share = Math.sin(tick / period * TAU);
  const angle = share * swingLimit(g);
  return { x: g.x + Math.sin(angle) * length, y: g.pivot + Math.cos(angle) * length, share };
}

function traceAt(g, cue, phase) {
  const y = (g.top + g.gaugeY) / 2;
  const height = (g.gaugeY - g.top) * .27;
  const halfWidth = g.faceW * .37;
  return { x: g.x + clamp((phase - cue.anchor) / cue.period, -.48, .48) * halfWidth * 2,
    y: y - Math.sin(phase / cue.period * TAU) * height };
}

function timingRail(look, g, S, state, fraction) {
  const { half, lead, period } = S.cue;
  const span = S.round < 2 ? 7 : period / 2;
  const step = g.faceW * .37 / span;
  const distance = g.faceW * .375;
  const width = (2 * half + 1) * step;
  const pos = clamp(S.tick - lead + fraction - .4, -span, span);
  const ticks = Array.from({ length: Math.floor(span) + 1 }, (_, i) => g.x + step * (2 * i - span));
  look.meter({ role: 'timing-meter', kind: 'bar', box: box(g.x - distance - 8, g.gaugeY - 15, distance * 2 + 16, 32),
    target: box(g.x - width / 2, g.gaugeY - 6, width, 12), value: g.x + pos * step, ticks, state });
}

function drawInstrument(look, g, cue, phase, variant, state) {
  const link = (points, state, width) => look.link({ role: 'timing-link', points, state, width });
  const ready = state === 'ready';
  let at;
  if (variant === 'relay') {
    at = traceAt(g, cue, phase);
    const y = (g.top + g.gaugeY) / 2;
    const height = (g.gaugeY - g.top) * .27;
    const width = g.faceW * .37;
    const targetWidth = width * 4 * (cue.half + .55) / cue.period;
    const samples = Array.from({ length: 65 }, (_, i) => {
      const offset = i / 64 - .5;
      return [g.x + offset * 2 * width, y - (cue.anchor === 0 ? 1 : -1) * Math.sin(offset * TAU) * height];
    });
    look.meter({ role: 'timing-meter', kind: 'trace', box: box(g.x - width, y - height - 15, width * 2, height * 2 + 30),
      target: box(g.x - targetWidth / 2, y - height - 9, targetWidth, height * 2 + 18), samples, state });
  } else {
    at = swingAt(g, cue.period, phase);
    const outer = g.radius + g.size * .59;
    const limit = swingLimit(g);
    const curve = Array.from({ length: 29 }, (_, i) => {
      const a = limit * (i / 14 - 1);
      return [g.x + Math.sin(a) * outer, g.pivot + Math.cos(a) * outer];
    });
    const guide = Array.from({ length: 15 }, (_, i) => {
      const point = swingAt(g, cue.period, cue.anchor + (cue.half + .55) * (i / 7 - 1), outer);
      return [point.x, point.y];
    });
    link(curve, 'track', 2);
    link(guide, ready ? 'ready' : 'band', ready ? 8 : 5);
    look.hint({ role: 'timing-marker', at: swingAt(g, cue.period, cue.anchor, outer + 13), direction: at.share, state });
    link([[g.x, g.pivot], [at.x, at.y - g.size * .39]], 'suspension', g.phone ? 4 : 6);
  }
  const size = variant === 'relay' ? (g.phone ? 43 : 56) : g.size;
  const bounds = box(at.x - size * .5, at.y - size * .5, size, size);
  look.entity({ role: 'timing-instrument', at, size, variant, state, kind: 'prop' });
  return { at, bounds };
}

export function mountScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const look = newLook();
  const receiptLook = newLook();
  let g, witness, actor, renderedCue, event;
  const pointFor = (cue) => device === 'relay'
    ? traceAt(g, cue, cue.anchor + cue.delta)
    : swingAt(g, cue.period, cue.anchor + cue.delta);
  const frameFor = (w, h, time, reducedMotion) => ({
    viewport: { w, h }, time, reducedMotion, locale: document.documentElement.lang,
  });

  function resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    if (g?.w === w && g.h === h && g.dpr === dpr) return g;
    g = geometry(w, h, dpr);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    renderedCue = null;
    return g;
  }

  function paint({ S, config, status, time, age, recovering, receipt, fraction, reduced, steps, last }) {
    const delta = S.tick - S.cue.lead;
    const interpolation = status === 'playing' && S.round >= 2 && !recovering ? fraction : 0;
    const phase = S.cue.anchor + delta + interpolation;
    const state = status !== 'playing' ? status : Math.abs(delta) <= S.cue.half ? 'ready' : 'open';
    const stage = { bounds: box(0, 0, g.w, g.h), box: box(g.faceX, g.top, g.faceW, g.bottom - g.top),
      variant: device, state: status, pivot: { x: g.x, y: g.pivot }, phone: g.phone };
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    look.frame(ctx, frameFor(g.w, g.h, time, reduced), device,
      () => {
        look.background({ ...stage, role: 'timing-landscape', depth: 'far' });
        look.background({ ...stage, role: 'timing-station', depth: 'mid' });
      }, () => {
        const { at, bounds } = drawInstrument(look, g, S.cue, phase, device, state);
        const pivot = device === 'relay' ? { x: g.x, y: (g.top + g.gaugeY) / 2 } : stage.pivot;
        witness = { scene: device, subjects: [{ id: 'instrument', kind: 'actor', layer: canvas, bounds, face: bounds,
          root: pivot, height: bounds.height, contact: { point: pivot, surface: pivot } }] };
        timingRail(look, g, S, state, interpolation);
        look.background({ ...stage, role: 'timing-foreground', depth: 'near', phase: time });
        const spacing = g.faceW * .90 / config.rounds;
        for (let i = 0; i < config.rounds; i++) {
          const offset = i - (config.rounds - 1) / 2;
          const past = S.history[i];
          look.entity({ role: 'timing-receipt', variant: device, size: spacing * .74,
            at: { x: g.x + offset * spacing, y: g.receiptY - spacing * (offset / (config.rounds / 2)) ** 2 * .5 },
            state: past ? (past.ok ? 'hit' : 'miss') : 'open' });
        }
        const verdict = last?.ok ? 'celebrate' : 'fail';
        const pose = status !== 'playing' ? (status === 'won' ? 'celebrate' : 'fail') : !last ? 'idle'
          : last.round && (reduced || (recovering && (age >= 360 || last.idle))) ? verdict : 'work';
        const body = { x: Math.max(g.phone ? 42 : 68, g.faceX - 24), y: g.h * .737 };
        const size = g.phone ? 74 : 133;
        look.entity({ role: 'timing-operator', kind: 'actor', at: body, size, pose, state: pose, variant: device, phase: at.share ?? 0 });
        actor = { id: 'keeper', role: 'player', at: body, height: size, state: pose, revision: steps, action: last?.id ?? null };

        if (receipt !== renderedCue) {
          renderedCue = receipt;
          const at = receipt && pointFor(receipt);
          const decision = status !== 'playing' ? 'terminal-payoff' : receipt?.ok ? 'contact' : 'rejected-action';
          event = receipt ? presentation.event({
            id: String(S.round), kind: decision, at, objectRole: 'timing-instrument',
            state: status !== 'playing' ? status : receipt.ok ? 'hit' : 'miss',
          }) : null;
        }
        const sample = event && presentation.sample(event, age, reduced);
        if (sample) look.effect({ ...sample, role: 'timing-payoff', size: bounds.width, variant: device });
      });
  }

  function feedbackAt(receipt) {
    return { x: pointFor(receipt).x, y: g.gaugeY - 14 };
  }

  function paintReceipt(element, S) {
    const { width, height } = element.getBoundingClientRect();
    if (!width || !height) return;
    element.width = Math.round(width * g.dpr);
    element.height = Math.round(height * g.dpr);
    const c = element.getContext('2d');
    c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    const middle = height / 2;
    const step = (width - 18) / Math.max(1, S.history.length);
    const link = (points) => receiptLook.link({ role: 'timing-link', state: 'receipt', points, width: 1.3 });
    receiptLook.frame(c, frameFor(width, height, 0, true), 'recap', () => {
      receiptLook.surface({ role: 'timing-tray', box: box(0, 0, width, height) });
      link([[8, middle], [width - 8, middle]]);
    }, () => {
      for (const [i, { ok, delta, period }] of S.history.entries()) {
        const x = 9 + step * (i + .5);
        const y = middle - clamp(delta / (period / 2), -1, 1) * (middle - step * .38);
        link([[x, middle], [x, y]]);
        receiptLook.entity({ role: 'timing-receipt', at: { x, y }, size: step * .72, variant: device, state: ok ? 'hit' : 'miss' });
      }
    });
  }

  return { resize, paint, paintReceipt, feedbackAt, stage: () => witness, life: () => ({ actors: actor ? [actor] : [] }) };
}
