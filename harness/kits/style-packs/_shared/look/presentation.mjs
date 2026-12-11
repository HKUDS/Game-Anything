import { easeOut } from '../draw.mjs';
import { motionTheme } from '../recipes.mjs';

export const presentationKinds = Object.freeze(['contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff']);
const treatments = new Set(['stamp', 'held-pose', 'particles']);
export const maxPresentationParticles = 16;

function point(anchor) {
  const { x, y, z } = anchor ?? {};
  if (!Number.isFinite(x) || !Number.isFinite(y) || (z !== undefined && !Number.isFinite(z))) {
    throw new TypeError('Presentation event needs a finite anchor');
  }
  return Object.freeze(z === undefined ? { x, y } : { x, y, z });
}

export function createPresentation(content, tokens, choices = {}) {
  const motion = motionTheme(tokens, false);
  const styles = new Map(presentationKinds.map((kind) => {
    const { treatment = 'stamp', durationMs = motion.contact,
      ease = easeOut, particleCount = 8 } = { ...choices.default, ...choices[kind] };
    if (!treatments.has(treatment) || !Number.isFinite(durationMs) || durationMs <= 0 || typeof ease !== 'function') {
      throw new TypeError(`Invalid presentation treatment for "${kind}"`);
    }
    if (treatment === 'particles' && (!Number.isInteger(particleCount) || particleCount < 1 || particleCount > maxPresentationParticles)) {
      throw new RangeError(`Presentation particles for "${kind}" must number 1–${maxPresentationParticles}`);
    }
    return [kind, { treatment, durationMs, ease, particleCount: treatment === 'particles' ? particleCount : 0 }];
  }));

  function event({ id, kind, objectRole, sourceRole, cueId, deltas = {}, at, anchors = {}, state, space }) {
    if (!styles.has(kind)) throw new TypeError(`Unknown presentation event kind "${kind}"`);
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('Presentation event needs a stable id');
    const object = content.require(objectRole);
    const source = sourceRole === undefined ? undefined : content.require(sourceRole);
    function cueFor(key) {
      if (!Object.hasOwn(object.cues, key)) throw new Error(`Missing content cue "${key}" for role "${objectRole}"`);
      return object.cues[key];
    }
    const changes = Object.entries(deltas).map(([key, value]) => {
      if (!Number.isFinite(value)) throw new TypeError(`Presentation delta "${key}" must be finite`);
      return [key, Object.freeze({ value, cue: cueFor(key) })];
    });
    return Object.freeze({ id, kind, state, space, at: point(at),
      anchors: Object.freeze(Object.fromEntries(Object.entries(anchors).map(([key, anchor]) => [key, point(anchor)]))),
      object, source, cue: cueId === undefined ? undefined : cueFor(cueId), deltas: Object.freeze(Object.fromEntries(changes)) });
  }

  function sample(event, ageMs, reducedMotion = false) {
    const { treatment, durationMs, ease, particleCount } = styles.get(event.kind);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= durationMs) return null;
    const phase = reducedMotion ? 1 : ageMs / durationMs;
    return { ...event, role: 'presentation', phase, durationMs, easedPhase: reducedMotion ? 1 : ease(phase),
      treatment: reducedMotion && treatment === 'particles' ? 'stamp' : treatment,
      particleCount: reducedMotion ? 0 : particleCount, reducedMotion };
  }

  return Object.freeze({ event, sample });
}
