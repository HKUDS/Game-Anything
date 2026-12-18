import tokens from './style-pack/tokens.mjs';

const TYPE_SMALL = tokens.type.scale[0];
const TYPE_BODY = tokens.type.scale[1];

const TAU = 2 * Math.PI;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function flightView(S, { consts: c, mech }, legal) {
  const orbit = mech.elements(S.tug);
  const target = mech.target(S);
  const distance = mech.dockInfo(S).d;
  const round = mech.burnPoint(S) === 'round';
  const difference = Math.abs(orbit.r - target.r);
  const ahead = wrap(mech.stationAt(target, S.t).ang - Math.atan2(S.tug.y, S.tug.x));
  const reaches = orbit.rp < target.r + c.CAP * .12 && orbit.ra > target.r - c.CAP * .12;
  const waits = round && difference > c.CAP ? mech.waitFrom(S, orbit.r, target) : 0;
  const forecast = reaches && !S.out ? mech.predictMin(S) : null;
  const nearPass = forecast && forecast.d < c.CAP * 1.25;
  const cue = orbit.rp < c.R_HAZARD ? 'unsafe'
    : legal.has('dock') ? 'dockable'
    : S.fuel < mech.fuelFor(S, .01) ? 'dry'
    : round && difference <= c.CAP * .15 ? ahead > 0 ? 'catchUp' : 'fallBack'
    : round && difference > c.CAP ? waits ? 'opens' : 'window'
    : nearPass ? 'nearPass'
    : reaches ? 'crossing'
    : !mech.burnPoint(S) ? 'moving' : 'adjust';
  const minutes = cue === 'nearPass' ? (forecast.t - S.t) / 60 : waits / 60;
  return { orbit, target, distance, forecast, cue: { key: cue, values: { n: Math.ceil(minutes) } } };
}

function route(map, orbit) {
  if (orbit.eps >= 0) return;
  const angle = orbit.e < .0000001 ? 0 : Math.atan2(orbit.ey, orbit.ex);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const points = [];
  for (let i = 0; i <= 100; i++) {
    const E = TAU * i / 100;
    const x = orbit.a * (Math.cos(E) - orbit.e);
    const y = orbit.a * Math.sqrt(1 - orbit.e ** 2) * Math.sin(E);
    points.push(map.point({ x: x * cosine - y * sine, y: x * sine + y * cosine }));
  }
  return points;
}

// Chart labels use the pack's body size, with a small second line (or a small label on its own).
function chartFont(ctx, map, small) {
  if (small) {
    ctx.font = `${map.fontWeight} ${TYPE_SMALL}px ${map.fontFamily}`;
    return TYPE_SMALL;
  }
  ctx.font = `${map.fontWeight} ${TYPE_BODY}px ${map.fontFamily}`;
  return TYPE_BODY;
}

function tagBox(ctx, text, sub, x, y, map, { small = false, align = 'center', bounds }) {
  const size = chartFont(ctx, map, small);
  const width = ctx.measureText(text).width;
  const subSize = chartFont(ctx, map, true);
  const subWidth = sub ? ctx.measureText(sub).width : 0;
  const w = Math.max(width, subWidth) + 12;
  const h = size + (sub ? subSize + 4 : 0) + 8;
  const left = align === 'center' ? x - w / 2 : align === 'left' ? x : x - w;
  const xx = Math.min(bounds.right - w - 4, Math.max(bounds.left + 4, left));
  const yy = Math.min(bounds.bottom - h - 4, Math.max(bounds.top + 4, y));
  return { left: xx, top: yy, right: xx + w, bottom: yy + h, size, subSize };
}


const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const xy = ([x, y]) => ({ x, y });

export function createChart(canvas, art, look, presentation, { consts: c, mech }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const style = getComputedStyle(document.documentElement);
  const fontFamily = style.getPropertyValue('--ga-font').trim();
  const fontWeight = style.getPropertyValue('--ga-weight').trim();
  let staticKey, map, revision = 0;

  function prepare(S, { target, orbit, forecast }, hovered, w, h, frame) {
    const cx = (frame.left + frame.right) / 2, cy = (frame.top + frame.bottom) / 2;
    const radius = Math.max(target.r * 1.23, orbit.ra * 1.10);
    const room = Math.min(frame.right - frame.left, frame.bottom - frame.top) / 2 - 6;
    const scale = Math.max(24, room) / radius;
    const camera = Math.PI * -.65 - S.st[0].a0;
    const cosine = Math.cos(camera), sine = Math.sin(camera);
    const point = ({ x, y }) => [cx + scale * (x * cosine - y * sine), cy - scale * (x * sine + y * cosine)];
    map = { w, h, cx, cy, scale, point, camera, fontFamily, fontWeight, phone: w < 600, paths: [] };
    for (const ringRadius of new Set(S.st.map(({ r }) => r))) {
      if (ringRadius !== target.r) map.paths.push({ state: 'guide', radius: ringRadius * scale });
    }
    const flightPath = (orbit, state) => {
      const points = route(map, orbit);
      if (points) map.paths.push({ state, points, unsafe: orbit.rp < c.R_HAZARD });
    };
    flightPath(orbit, 'flight');
    if (forecast && forecast.d < c.CAP * 1.25) {
      map.forecast = xy(point(mech.propagate(S.tug, forecast.t - S.t, orbit)));
    }
    const burn = /^burn-(pro|retro)-(\d+)$/.exec(hovered);
    if (burn) flightPath(mech.elements(mech.burned(S.tug, burn[1], Number(burn[2]) / 1000)), 'preview');
  }

  return {
    get map() { return map; },
    draw({ S, view, time, motion, effect, pose, hovered, t, locale, frame, skiffLabel, avoid }) {
      const density = devicePixelRatio || 1;
      const { width: w, height: h } = canvas.getBoundingClientRect();
      if (!w || !h) return null;
      const key = [view, hovered, w, h, density, frame.left, frame.top, frame.right, frame.bottom];
      if (!staticKey || key.some((value, i) => value !== staticKey[i])) {
        prepare(S, view, hovered, w, h, frame);
        staticKey = key;
        revision++;
      }
      const width = Math.round(w * density), height = Math.round(h * density);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(density, 0, 0, density, 0, 0);
      const center = { x: map.cx, y: map.cy };
      const core = { at: center, radius: c.R_HAZARD * map.scale, body: c.R_CORE * map.scale * .56, variant: art.terrain };
      const clock = motion ? time : 0;
      const small = map.phone;
      const size = small ? 1.05 : 1.27;
      const textSize = TYPE_BODY;
      const sinceAction = effect ? time - effect.stamp : Infinity;
      const age = motion ? sinceAction : Infinity;
      const anim = age >= 0 && age < 520 ? age / 520 : 1;
      let tug = S.tug, elapsed = S.t;
      const pass = effect?.action === 'coast' || effect?.action === 'warp';
      if (anim < 1 && pass && effect.from?.tug && effect.from.leg === S.leg && effect.from.tows === S.tows) {
        const delta = (S.t - effect.from.t) * (1 - (1 - anim) ** 2);
        elapsed = effect.from.t + delta;
        tug = mech.propagate(effect.from.tug, delta);
      }
      const [tx, ty] = map.point(mech.stationAt(view.target, elapsed));
      const [sx, sy] = map.point(tug);
      const receiver = { x: tx, y: ty };
      const skiff = { x: sx, y: sy };
      const rhythm = motion ? (1 + Math.sin(time / 420)) / 2 : .5;
      const r = 13 + rhythm * 4;
      const heading = -Math.atan2(tug.vy, tug.vx) - map.camera;
      const acting = motion && pose.state !== 'idle' && pose.until > time;
      const strength = acting ? 1 - Math.max(0, Math.min(1, (pose.until - time) / pose.length)) : 1;
      let geometry;
      look.frame(ctx, { viewport: { w, h }, time, reducedMotion: !motion }, revision, () => {
        look.background({ role: 'orbit-landscape', map, variant: art.terrain });
        for (const path of map.paths.filter(({ state }) => state === 'guide')) look.link({ role: 'orbit-track', at: center, ...path });
        look.tile({ role: 'orbit-field', ...core });
        for (const path of map.paths.filter(({ state }) => state !== 'guide')) look.link({ role: 'orbit-track', ...path });
        if (map.forecast) look.hint({ role: 'orbit-prediction', at: map.forecast });
      }, () => {
        look.effect({ role: 'orbit-heat', ...core, clock });
        look.link({ role: 'orbit-track', state: 'receiver', at: center, radius: view.target.r * map.scale, clock });
        for (const station of S.st) {
          if (station.id !== view.target.id) look.entity({ role: 'orbit-station', state: 'remote', at: xy(map.point(mech.stationAt(station, elapsed))) });
        }
        look.entity({ role: 'orbit-station', state: view.cue.key === 'dockable' ? 'ready' : 'target',
          at: receiver, radius: r, rhythm, contentRole: 'orbit-receiver' });
        if (view.cue.key === 'dockable') look.link({ role: 'orbit-track', state: 'dock', points: [[sx, sy], [tx, ty]] });
        if (acting && pose.state === 'work') look.effect({ role: 'orbit-move', state: 'thrust', at: skiff, heading,
          direction: pose.dir === 'retro' ? 1 : -1, length: (1 - strength) * (pose.size >= 200 ? 30 : pose.size >= 50 ? 20 : 12) + 6 });
        if (acting && pose.state === 'walk') {
          const points = [1, 2, 3, 4].map((k) => map.point(mech.propagate(tug, -k * c.TICK * (effect?.action === 'warp' ? 1.6 : .45))));
          look.effect({ role: 'orbit-move', state: 'wake', points, phase: strength });
        }
        if (acting && pose.state === 'celebrate') look.effect({ role: 'orbit-move', state: 'handoff', at: skiff, phase: strength });
        if (anim < 1 && effect?.action?.startsWith('burn')) look.effect({ role: 'orbit-move', state: 'pulse', at: skiff, phase: anim });
        if (effect?.cue) {
          const berth = S.st.find(({ id }) => id === effect.cue.station);
          const at = berth ? xy(map.point(mech.stationAt(berth, S.t))) : skiff;
          const event = presentation.event({ ...effect.cue, at, anchors: { from: skiff } });
          const cue = presentation.sample(event, sinceAction, !motion);
          if (cue) look.effect(cue);
        }
        look.entity({ role: 'orbit-skiff', state: pose.state, at: skiff, heading, size,
          glow: motion ? .5 + .5 * Math.sin(time / 300) : .5, contentRole: 'orbit-skiff' });
        const bounds = { left: 0, top: frame.top, right: w, bottom: frame.bottom };
        const coreRadius = c.R_HAZARD * map.scale;
        const skiffBox = { left: sx - 25, top: sy - 25, right: sx + 25, bottom: sy + 25 };
        const placed = [];
        // Each label tries a few spots and takes the first one clear of the skiff, the move handles and
        // the labels already placed; the last spot is a fallback when every spot is crowded.
        const body = c.R_CORE * map.scale * .62;
        const coreBox = { left: map.cx - body, top: map.cy - body, right: map.cx + body, bottom: map.cy + body };
        // A required label that finds no free spot takes the one it overlaps least.
        const covered = (box, blocked) => blocked.reduce((sum, o) => sum +
          Math.max(0, Math.min(box.right, o.right) - Math.max(box.left, o.left)) *
          Math.max(0, Math.min(box.bottom, o.bottom) - Math.max(box.top, o.top)), 0);
        const label = (text, sub, spots, tiny = false, required = true, clearCore = false) => {
          const blocked = [...placed, ...(avoid ?? []), skiffBox, ...(clearCore ? [coreBox] : [])];
          const boxes = spots.map(([x, y, align]) => tagBox(ctx, text, sub, x, y, map, { small: tiny, align, bounds }));
          let pick = boxes.findIndex((box) => !blocked.some((other) => overlaps(box, other)));
          if (pick < 0 && !required) return null;
          if (pick < 0) pick = boxes.reduce((best, box, i) => covered(box, blocked) < covered(boxes[best], blocked) ? i : best, 0);
          const box = boxes[pick];
          look.hint({ role: 'orbit-tag', text, sub, box, fontFamily, fontWeight });
          placed.push(box);
          return box;
        };
        const inside = coreRadius * .62;
        label(t('core'), '', [[map.cx, map.cy - inside - textSize], [map.cx, map.cy + inside - textSize],
          [map.cx - inside, map.cy - textSize / 2, 'right'], [map.cx + inside, map.cy - textSize / 2, 'left']]);
        label(t('boundary'), '', [[map.cx, map.cy + inside], [map.cx, map.cy - inside - textSize * 2.4],
          [map.cx + coreRadius * .5, map.cy + coreRadius * .5, 'left'], [map.cx - coreRadius * .5, map.cy + coreRadius * .5, 'right']],
        true, false);
        const name = locale.stations[view.target.id];
        const range = t('reticle', { n: Math.round(view.distance) });
        const tall = textSize * 2 + 12;
        // The receiver's name prefers the side away from the skiff so the two never stack.
        const away = ty >= sy ? [[tx, ty + 16], [tx, ty - 16 - tall]] : [[tx, ty - 16 - tall], [tx, ty + 16]];
        const receiverBox = label(name, range, [...away, [tx + 24, ty - tall / 2, 'left'], [tx - 24, ty - tall / 2, 'right'],
          [tx + 24, ty + 8, 'left'], [tx - 24, ty + 8, 'right'], [tx + 24, ty - tall - 8, 'left'], [tx - 24, ty - tall - 8, 'right'],
          ...away.map(([x, y]) => [x, y + Math.sign(y - ty) * (tall + 12)])], false, true, true);
        if (skiffLabel) {
          const up = receiverBox.top >= sy;
          label(t('skiff'), '', up ? [[sx, sy - 34 - textSize], [sx, sy + 24]] : [[sx, sy + 24], [sx, sy - 34 - textSize]],
            false, false, true);
        }
        geometry = {
          skiff: { x: sx, y: sy, height: 32 * size, width: 36 * size, heading },
          receiver: { x: tx, y: ty, radius: r + 5 },
          center: { x: map.cx, y: map.cy, radius: coreRadius },
          labels: placed,
        };
      });
      return geometry;
    },
  };
}
