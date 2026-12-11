import { look, newLook, presentation } from './art-look.js';

const at = (x, y) => ({ x, y });
const box = (x, y, width, height) => ({ x, y, width, height });

export function composition(w, h) {
  const phone = w < 680;
  const short = h < 620;
  const size = Math.min(w * (phone ? .34 : .19), h * (short ? .28 : .34), 225);
  const foot = h * (phone ? .585 : .625);
  const actionY = h * (short ? .72 : .788);
  const docket = [w * (phone ? .235 : .29), w * (phone ? .765 : .71)];
  const propWidth = Math.min(w * (phone ? .41 : .24), h * .34);
  const propHeight = Math.min(h * .121, propWidth * .62);
  return { w, h, phone, short, foot, size, actionY, docket, x: [w * .23, w * .77],
    work: box(w / 2 - size * .62, foot - size * .66, size * 1.24, size * .78),
    targets: docket.map((x) => box(x - propWidth / 2, actionY - propHeight - (phone ? 56 : 49),
      propWidth, propHeight)) };
}

export function actionFeedback(layout, action, state, status, previous) {
  const { x, y, width, height } = layout.work;
  const isTerminal = status !== 'playing';
  const kind = isTerminal ? 'terminal-payoff' : action === 'wait' ? 'rejected-action' :
    state.material !== previous.material || action === 'open' ? 'transfer' : action === 'read' ? 'contact' : 'state-change';
  const target = layout.targets[Number(action === 'right')];
  return presentation.event({ id: 'story-' + state.index, kind,
    at: at(x + width / 2, y + height * .65),
    anchors: { from: at(target.x + target.width / 2, target.y + target.height / 2) },
    objectRole: 'story-work', sourceRole: 'story-target', state: isTerminal ? status : action });
}

export function paint(ctx, layout, art, S, { motion, idle, age, status, legal, cue }) {
  const { w, h, foot, size, work, targets } = layout;
  const frame = { viewport: layout, time: idle, reducedMotion: !motion };
  const variant = art.room;
  const actors = [];
  look.frame(ctx, frame, variant, () => {
    look.background({ role: 'story-room', bounds: box(0, 0, w, h), horizon: foot, variant });
  }, () => {
    look.background({ role: 'story-light', bounds: box(0, 0, w, h), horizon: foot, variant });
    const lean = motion && age >= 0 && age < 560 ? Math.sin(Math.PI * age / 560) : 0;
    const absent = S.room === 'front-desk' && S.index >= 12;
    const responding = age >= 0 && age < 680 && S.index > 0;
    const responder = S.last === 'left' && !absent && status === 'playing' ? 'creator' : 'editor';
    for (const [i, id] of ['creator', 'editor'].entries()) {
      const x = layout.x[i];
      const state = id === 'creator' && absent ? 'absent' : responding && responder === id ?
        ({ won: 'celebrate', lost: 'fail' }[status] ?? 'work') : 'idle';
      look.entity({ role: 'story-person', at: at(x, foot), size, kind: id, contentRole: id, state,
        phase: responder === id ? lean : 0 });
      if (state === 'absent') continue;
      const y = foot - size * .83;
      actors.push({ id, role: 'npc', x, y, face: at(x, y + size * .12), root: at(x, foot),
        bounds: box(x - size * .3, y, size * .6, foot - y), state, revision: S.index,
        action: responding && responder === id ? S.history.at(-1)?.id ?? '' : '' });
      if (S.promise === id && status === 'playing') {
        look.link({ role: 'story-promise', at: at(x, foot - size * .31), size, state: 'bound' });
      }
    }
    look.tile({ role: 'story-desk', bounds: box(0, foot, w, h - foot),
      polygon: [[w * .12, foot], [w * .88, foot], [w * 1.13, h], [-w * .13, h]] });
    look.entity({ role: 'story-work', box: work, variant, state: status, ending: S.ending, active: S.index > 0 });
    if (S.index > 0) look.surface({ role: 'story-proof', box: box(work.x + work.width * .23,
      work.y + work.height * .64, work.width * .54, work.height * .30), state: status,
      material: S.material, variant, credit: S.credit, permission: S.permission, edited: S.edited,
      strip: S.index > 8 && !['none', 'house'].includes(S.material), ending: S.ending });
    if (S.index >= 7) look.meter({ role: 'story-reach', box: box(work.x + work.width * .16,
      work.y + work.height + 7, work.width * .68, 6), value: S.reach });
    if (status === 'playing') for (const { id, idle: wait } of legal) {
      if (!wait) look.hint({ role: 'story-target', box: targets[Number(id === 'right')], kind: id,
        state: S.index < 2 ? 'ready' : 'available', variant });
    }
    const sampled = cue && presentation.sample(cue, age, !motion);
    if (sampled) look.effect(sampled);
  });
  return actors;
}

const portraitLook = newLook();

export function paintPortrait(output, id) {
  const frame = { viewport: { w: 28, h: 28 }, time: 0, reducedMotion: true };
  portraitLook.frame(output, frame, 'portrait', () => {}, () => {
    portraitLook.entity({ role: 'story-person', at: at(14, 32), size: 36, kind: id, contentRole: id, state: 'portrait' });
  });
}
