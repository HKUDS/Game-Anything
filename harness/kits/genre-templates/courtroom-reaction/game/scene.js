import { look, effects, effectDuration, palette } from './art-look.js';

const HOLD_MS = 900;
const BLEND_MS = 260;

function rectangle(el) {
  const { left: x, top: y, width, height, bottom, right } = el.getBoundingClientRect();
  return { x, y, width, height, bottom, right };
}

// Keep the live objects and cast anchors in the same coordinate space as the DOM hit regions.
export function makeScene(canvas, { band, slip }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -100;
  let invalidated = true;
  let published;
  let previousCue;
  motion.addEventListener('change', () => { invalidated = true; });
  window.__GA_LIFE__ = () => published?.life ?? null;
  window.__GA_ART_STAGE__ = () => published?.stage ?? null;

  function paint(now, view) {
    const reducedMotion = motion.matches;
    const age = now - view.feedbackAt;
    const cueVisible = Boolean(view.feedback && age < effectDuration);
    if (!invalidated && cueVisible === previousCue && (reducedMotion || view.paused || now - last < 32)) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    previousCue = cueVisible;
    invalidated = false;
    last = now;
    const dpr = Math.min(3, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const stage = rectangle(band);
    const record = slip.hidden || getComputedStyle(slip).visibility === 'hidden' ? null : rectangle(slip);
    const floor = Math.round(stage.bottom);
    const size = Math.max(36, Math.min(stage.height * .57, stage.width * .35, 215));
    const bayWidth = stage.width * .68;
    const bayHeight = Math.min(stage.height * .9, bayWidth * .88);
    const setback = Math.min(52, (stage.height - bayHeight) * .3);
    const bay = { x: stage.x, y: floor - bayHeight - setback, width: bayWidth, height: bayHeight };
    const focus = { x: bay.x + bay.width * .53, y: bay.y + bay.height * .49 };
    const key = [floor, record && [record.x, record.y, record.width, record.height].map(Math.round)];
    const t = reducedMotion ? 0 : now;
    const clockR = Math.min(31, (bay.y - stage.y) * .34);
    const lamp = { x: stage.x + stage.width * .82, y: stage.y + Math.max(18, stage.height * .16) };
    const phone = { x: stage.x + stage.width * .69, y: floor - size * .8 };
    const subjects = [];
    const actors = [];
    look.frame(ctx, { viewport: { w, h }, time: t / 1000, reducedMotion, locale: view.locale, palette }, key, () => {
      look.background({ role: 'dispatch-room', bounds: { x: 0, y: 0, width: w, height: h }, horizon: floor, seed: 27 });
      if (record) look.surface({ role: 'record-backing', box: record });
    }, () => {
      look.entity({ role: 'dispatch-machine', box: bay, at: focus, phase: Math.max(0, 1 - view.age / 450),
        state: view.status !== 'playing' ? view.status : view.stopped ? 'held' : view.ok ? 'clear' : 'working' });
      if (clockR >= 15) look.meter({ role: 'shift-dial', kind: 'dial', value: (t / 60000) % 1, range: [0, 1],
        box: { x: focus.x - clockR, y: (stage.y + bay.y) / 2 - clockR, width: clockR * 2, height: clockR * 2 } });
      look.effect({ role: 'pendant-light', at: lamp, anchors: { from: { x: lamp.x, y: stage.y } }, floor, size });
      look.hint({ role: 'wall-receiver', at: phone, size: size * .17, state: view.ringing ? 'ringing' : 'idle' });
      for (const [id, x, role] of [['caller', stage.x + stage.width * .76, 'npc'], ['clerk', stage.x + stage.width * .92, 'player']]) {
        const a = view.cast[id];
        const age = now - a.at;
        const enter = a.hold || age < HOLD_MS;
        const from = reducedMotion || a.hold ? a.state : enter ? a.prev : a.state;
        const pose = reducedMotion || enter ? a.state : 'idle';
        const phase = reducedMotion || a.hold ? 1 : Math.max(0, Math.min(1, (enter ? age : age - HOLD_MS) / BLEND_MS));
        const at = { x, y: floor };
        const drawn = look.entity({ role: id, at, size, pose, from, phase, facing: id === 'caller' ? 1 : -1,
          state: pose, talking: id === 'caller' && view.talking });
        if (id === 'caller' && (view.talking || pose === 'work')) {
          look.link({ role: 'receiver-wire', points: [[phone.x, phone.y], [drawn.hand.x, drawn.hand.y]] });
        }
        actors.push({ id, role, x, y: drawn.bounds.y, height: drawn.bounds.height, revision: a.revision,
          state: phase < .5 ? from : pose, action: a.action });
        subjects.push({ id, kind: 'actor', layer: canvas, bounds: drawn.bounds, face: drawn.face,
          root: at, contact: { point: at, surface: at }, height: drawn.bounds.height });
      }
      if (cueVisible) {
        const cue = effects.sample(effects.event({ ...view.feedback, at: focus, objectRole: 'dispatch-machine' }), age, reducedMotion);
        if (cue) look.effect(cue);
      }
    });
    const visible = (box) => ({ x: Math.round(box.x), y: Math.round(box.y),
      width: Math.round(box.width), height: Math.round(box.height) });
    published = { life: { actors, depth: null }, stage: { scene: 'dispatch-room', subjects,
      objects: { machine: visible(bay), record: record && visible(record) } } };
  }

  return { paint, invalidate() { invalidated = true; } };
}
