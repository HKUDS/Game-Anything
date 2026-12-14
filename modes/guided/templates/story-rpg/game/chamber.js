import { content, look, presentation } from './art-look.js';

// One tableau for every screen: the party stands in the foreground on the left (or across the
// front on a phone), the chair sits behind the lectern, and the two townsfolk the party can call
// on stand to the right by the door. Every control is placed from these anchors. Labels and
// plates keep their pixel size, so a short screen (a small phone, or a phone on its side) packs
// the figures closer: each anchor blends from its short-screen spot to its tall-screen spot.
const blend = (h, short, tall) => Math.min(1, Math.max(0, (h - short) / (tall - short)));
export function positions({ w, h, phone }) {
  if (phone) {
    const k = blend(h, 568, 844);
    const f = (low, high) => h * (low + (high - low) * k);
    const lectern = { x: w * .5, top: f(.4, .43), width: w * .42, height: h * .075 };
    const unit = f(.125, .14), townsfolk = f(.12, .135), npcFeet = f(.5, .545);
    return { phone, short: k < 1, w, h, edge: 7, top: h * .205, horizon: f(.465, .47), bottom: h * .9, lectern,
      marker: k < .5 ? null : { x: w * .5, y: h * .232 }, door: { x: w * .83, width: w * .2 },
      tallies: [{ x: w * .5, y: f(.745, .805) + 22 }, { x: w * .5, y: f(.745, .805) + 22 }], tallyAlign: 'row',
      seatSpan: w * .62,
      cast: [
        { x: w * .17, feet: f(.745, .805), height: unit, facing: 1 },
        { x: w * .5, feet: f(.731, .79), height: unit * 1.04, facing: 1 },
        { x: w * .83, feet: f(.749, .81), height: unit * .96, facing: 1 },
        { x: w * .18, feet: npcFeet, height: townsfolk, facing: 1 },
        { x: w * .83, feet: npcFeet + h * .005, height: townsfolk, facing: -1 },
        { x: lectern.x, feet: lectern.top + lectern.height * .55, height: townsfolk, facing: 1 },
      ],
      plate: { gap: 6 + 10 * k, npcGap: 8, width: Math.min(118, (w - 36) / 3), npcWidth: Math.min(170, (w - 26) / 2) },
      // The pass keeps to the bottom edge, so a reply plate that wraps to four lines still clears it.
      wait: { x: w - 75, y: Math.max(h * .945, h - 30), width: 126 } };
  }
  const k = blend(h, 390, 700);
  const f = (low, high) => h * (low + (high - low) * k);
  const lectern = { x: w * .585, top: f(.46, .5), width: Math.min(w * .2, h * .34), height: h * .13 };
  const gap = 8 + 28 * k;
  return { phone, short: k < 1, w, h, edge: Math.max(24, w * .027), top: h * .215, horizon: h * .53, bottom: h * .875, lectern,
    marker: { x: w * .42, y: h * .252 }, door: { x: w * .905, width: Math.min(w * .1, h * .18) },
    tallies: [{ x: lectern.x, y: f(.66, .705) }, { x: lectern.x, y: f(.735, .75) }],
    seatSpan: lectern.width * .9,
    cast: [
      { x: w * .105, feet: f(.66, .755), height: f(.25, .29), facing: 1 },
      { x: w * .255, feet: f(.645, .725), height: f(.26, .3), facing: 1 },
      { x: w * .405, feet: f(.67, .765), height: f(.24, .28), facing: 1 },
      { x: w * .735, feet: f(.65, .735), height: f(.24, .28), facing: -1 },
      { x: w * .905, feet: f(.66, .75), height: f(.25, .29), facing: -1 },
      { x: lectern.x, feet: lectern.top + lectern.height * .55, height: f(.24, .25), facing: -1 },
    ],
    plate: { gap, npcGap: gap, width: Math.min(w * .15 - 12, 190), npcWidth: Math.min(w * .155, 200) },
    // On a short screen the pass sits under the lectern, clear of the plates on both sides.
    wait: h < 560 ? { x: lectern.x - 15, y: h - 33, width: 130 } : { x: w - 112, y: Math.max(h * .935, h - 36), width: 170 } };
}

// Who acts and who answers for each move, so every move shows on a face in the room.
export function performers(effect, speaker) {
  if (!effect) return {};
  const verdict = effect.good ? 'celebrate' : 'fail';
  switch (effect.id) {
    case 'read': return { 0: 'work', 5: 'react' };
    case 'witness': return { 0: 'work', 3: 'celebrate' };
    case 'escort': return { 2: 'work', 4: 'celebrate' };
    case 'evidence': return { 0: 'work', [speaker]: verdict };
    case 'assure': return { 1: 'work', [speaker]: verdict };
    case 'bargain': return { 2: 'work', [speaker]: verdict };
    case 'recall': return { 4: 'walk', 5: 'react' };
    case 'vote': return { 5: 'work', 0: verdict, 1: verdict, 2: verdict };
    default: return { 5: 'react' };
  }
}

const exchanges = {
  read: [0, 5], witness: [0, 3], escort: [2, 4], evidence: [0], assure: [1], bargain: [2],
  recall: [4, 5], vote: [5, 1],
};
const chest = ({ x, feet, height }) => ({ x, y: feet - height * .6 });
export const petitionBox = ({ x, top, width, height }) => ({
  x: x - width * .43, y: top - height * .43, width: width * .86, height: height * .48,
});

export function drawChamber(ctx, frame, art, speaker) {
  const { S, p, layout, time, motion, age, visualAge, status, effect } = frame;
  const pos = positions(layout);
  const { w, h, phone, lectern } = pos;
  const strength = motion ? (age >= 0 && age < 920 ? Math.sin(Math.min(1, age / 300) * Math.PI / 2) : 0) : (age < 1300 ? 1 : 0);
  const acting = strength > .1 ? performers(effect, speaker) : {};
  const actors = [];
  const draw = (i) => {
    const spot = pos.cast[i];
    const returning = effect?.id === 'recall' && motion && age >= 0 && age < 920 ? 1 - age / 920 : 0;
    const away = i === 4 ? (S.mode === 'vote' && S.present < S.quorum ? 1 : returning) : 0;
    const at = { x: spot.x + away * spot.height * .12, y: spot.feet };
    const pose = acting[i] ?? 'idle';
    look.entity({ role: 'delegate', kind: 'actor', at, pose, state: pose, facing: spot.facing,
      size: spot.height, index: i, strength: pose === 'idle' ? 0 : strength });
    actors.push({ id: 'actor-' + i, player: i < 3, x: at.x, y: at.y - spot.height, height: spot.height,
      root: at, pose, action: pose === 'idle' ? '' : effect.id,
      contact: { point: at, surface: { x: at.x, y: spot.feet } } });
  };
  const short = S.mode === 'vote' && S.present < S.quorum;
  const box = petitionBox(lectern);
  const object = { x: lectern.x, y: box.y + box.height / 2 };
  look.frame(ctx, { viewport: { w, h }, time, reducedMotion: !motion, palette: p }, art, () => {
    look.background({ role: 'chamber', state: art, variant: art, landmarks: pos });
  }, () => {
    look.entity({ role: 'door', state: short ? 'short' : 'closed', landmarks: pos });
    look.background({ role: 'standards', variant: art, landmarks: pos, phase: S.round });
    const lights = phone ? 3 : 5;
    for (let i = 0; i < lights; i++) {
      look.entity({ role: 'lantern', state: status === 'lost' ? 'dark' : 'lit', index: i,
        at: { x: w * (i + .5) / lights, y: pos.top + (pos.horizon - pos.top) * .12 }, size: phone ? 7 : 11 });
    }
    draw(5);
    look.entity({ role: 'lectern', box: lectern });
    look.entity({ role: 'petition', box, variant: content.require('petition').visual.symbol,
      state: status !== 'playing' ? status : S.mode === 'read' ? 'closed' : 'open' });
    if (S.mode === 'debate' || S.mode === 'vote' || status !== 'playing') {
      const pitch = Math.min(pos.seatSpan / S.seatCount, 18);
      look.meter({ role: 'seats', state: short ? 'warning' : 'normal',
        box: { x: lectern.x - pitch * S.seatCount / 2, y: lectern.top + lectern.height + pitch, width: pitch * S.seatCount, height: pitch },
        samples: seatStates(S) });
    }
    [3, 4, 1, 0, 2].sort((a, b) => pos.cast[a].feet - pos.cast[b].feet).forEach(draw);

    if (status !== 'playing') look.effect({ role: 'story-response', at: object, state: status, size: box.width * .57, phase: 1 });
    const pair = exchanges[effect?.id];
    if (!pair) return;
    const [from, to = speaker] = pair;
    const objectRole = ['read', 'vote'].includes(effect.id) ? 'petition' : effect.id === 'recall' ? 'door' : 'delegate';
    const at = objectRole === 'petition' ? object : chest(pos.cast[to]);
    const kind = status !== 'playing' ? 'terminal-payoff' : !effect.good ? 'rejected-action' :
      objectRole === 'petition' ? 'contact' : effect.id === 'recall' ? 'state-change' : 'transfer';
    const event = presentation.event({ id: S.turn + ':' + effect.id, kind, objectRole, sourceRole: 'delegate',
      cueId: effect.id === 'read' ? 'contact' : undefined,
      at, anchors: { from: chest(pos.cast[from]) }, state: status === 'playing' ? effect.good ? 'gain' : 'cost' : status });
    const cue = presentation.sample(event, visualAge, !motion);
    if (cue) look.effect({ ...cue, role: 'story-response', size: pos.cast[to].height * .17 });
  });
  return actors.sort((a, b) => a.id.localeCompare(b.id));
}

export const seatStates = ({ seatCount, yes, no, present }) => Array.from({ length: seatCount }, (_, i) =>
  i < yes ? 'yes' : i < yes + no ? 'no' : i < present ? 'present' : 'empty');
