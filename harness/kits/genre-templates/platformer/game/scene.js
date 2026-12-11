const width = 284;

export function layoutFor(w, h, dpr) {
  const phone = w <= 700;
  const scale = Math.min((w - (phone ? 14 : 48)) / width, h * 1.8 / width);
  const left = (w - width * scale) / 2;
  const floor = h * (phone ? .56 : h < 535 ? .56 : .61);
  // The jump control hangs below the striped fall line so it never sits on the drop.
  const rail = Math.min(h - (phone ? 147 : 90), floor + Math.max(93, h * .155, scale * 27 + 34));
  const at = (x, y) => [left + x * scale, floor - y * scale];
  return { w, h, dpr, phone, scale, left, floor, at,
    controls: Object.fromEntries([['run', 48], ['jump', 135], ['wait', 227]].map(([id, x]) =>
      [id, { x: Math.round(at(x, 0)[0]), y: Math.round(rail) }])) };
}

const point = (x, y) => ({ x, y });

export function paint(output, { look, effects, state: S, before, layout, time, setting, lang,
  status, effect, age, motion, frameMs, config }) {
  const { w, h, floor, scale: s, at } = layout;
  const { edge, from, to, rise, brake } = S.rooms[S.round];
  const bounds = { x: 0, y: 0, width: w, height: h };
  const room = { bounds, horizon: floor - h * .19, seed: S.round + 1, variant: setting };
  const [a] = at(edge, 0), [b, top] = at(from, rise);
  const bottom = floor + s * 23;
  const deck = (lo, hi, height, state) => {
    const [x, y] = at(lo, height);
    look.tile({ role: 'runway-deck', state, variant: setting, scale: s,
      footprint: { x, y, width: (hi - lo) * s, height: 8 * s },
      grip: state === 'launch' ? brake : 0 });
  };
  const reset = !before || before.round !== S.round || S.events.includes('fall');
  const blend = motion && !reset ? Math.min(1, age / frameMs) : 1;
  const x = S.x * blend + (before?.x ?? S.x) * (1 - blend);
  const y = S.y * blend + (before?.y ?? S.y) * (1 - blend);
  const active = effect && age < 330;
  const signals = active ? effect.events : [];
  const state = status === 'won' || signals.includes('sample') ? 'celebrate'
    : status === 'lost' || signals.includes('fall') ? 'fail'
    : !S.ground ? 'work'
    : active ? effect.id === 'run' && S.vx > 0 && !signals.includes('land') ? 'walk' : 'react'
    : 'idle';
  const stride = state === 'walk' ? (motion ? Math.cos(age / 70) : 1) * (.5 + Math.min(1, S.vx / config.physics.speed) * .5)
    : Math.sin(time * 5) * .26;
  const [actorX, actorY] = at(x, y);
  const [dockX, dockY] = at(to - 8, rise);
  const unit = s * (layout.phone ? 1.55 : 1.12);
  const actorAt = point(actorX, actorY), dockAt = point(dockX, dockY);
  const complete = status === 'won' || S.ground === 2 && signals.includes('sample');
  const key = [setting, S.round, edge, from, to, rise, brake].join('/');
  look.frame(output, { viewport: layout, time, reducedMotion: !motion, locale: lang }, key, () => {
    look.background({ ...room, role: 'courtyard' });
    look.tile({ role: 'gap', scale: s, polygon: [[a, floor + 4 * s], [b, top + 4 * s],
      [b - s * 3, bottom], [a + s * 3, bottom]] });
    deck(-35, edge, 0, 'launch');
    deck(from, to, rise, 'landing');
    look.link({ role: 'fall-line', points: [[a + 2 * s, bottom], [b - 2 * s, bottom]], width: 3 * s });
    for (const [id, control] of Object.entries(layout.controls)) {
      const start = id === 'jump' ? bottom + s * 2 : floor + s * 8;
      look.link({ role: 'control-tether', points: [[control.x, start], [control.x, control.y - 33]], width: s });
    }
    look.entity({ role: 'checkpoint', at: point(...at(21, 0)), size: s });
  }, () => {
    look.background({ ...room, role: 'near-field', depth: 'foreground' });
    look.entity({ role: 'pickup-dock', at: dockAt, size: s, state: complete ? 'secured' : 'waiting' });
    const kind = status !== 'playing' ? 'terminal-payoff' : signals.includes('fall') ? 'rejected-action'
      : complete ? 'transfer' : signals.includes('land') && S.ground === 2 ? 'contact' : active ? 'state-change' : null;
    if (kind) {
      const objectRole = complete ? 'pickup-dock' : 'courier';
      const anchor = complete ? point(dockX, dockY - 17 * s) : point(actorX, actorY - (state === 'fail' ? 12 : 2) * unit);
      const event = effects.event({ id: effect?.id ?? status, kind, objectRole, at: anchor, state: status,
        ...(kind === 'transfer' && { anchors: { from: actorAt }, sourceRole: 'courier' }) });
      const cue = effects.sample(event, motion ? age : 0, !motion);
      if (cue) look.effect(cue);
    }
    look.entity({ role: 'courier', at: actorAt, size: unit, kind: 'actor', state,
      pose: { stride, airborne: !S.ground, rising: S.vy > 0 } });
  });
  return {
    position: { x, y, round: S.round },
    actor: { root: actorAt, height: 26 * unit, state,
      bounds: { x: actorX - 11 * unit, y: actorY - 27 * unit, width: 23 * unit, height: 28 * unit },
      face: { x: actorX - 4 * unit, y: actorY - 24 * unit, width: 10 * unit, height: 9 * unit },
      contact: S.ground && y === S.y && state !== 'fail' ? { point: actorAt, surface: actorAt } : null,
    },
    pickup: { x: dockX - 9 * s, y: dockY - 32 * s, width: 18 * s, height: 33 * s },
  };
}
