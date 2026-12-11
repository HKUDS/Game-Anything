// Room dressing uses projected grid coordinates. Only geometry.js decides where one may stand.
export const actFor = (bay) => bay < 3 ? 'workshop' : bay < 7 ? 'works' : 'vault';

const gates = [
  [[0, 'arch']], [[0, 'arch'], [-2.8, 'pier'], [2.8, 'pier']],
  [[-1.8, 'arch'], [1.8, 'arch']], [[0, 'arch'], [-2.8, 'stack'], [2.8, 'stack']],
  [[0, 'shutter'], [-2.5, 'stack'], [2.5, 'stack']], [[0, 'arch'], [-2.7, 'rack'], [2.7, 'rack']],
  [[0, 'arch'], [-2.9, 'pier'], [2.9, 'pier']], [[0, 'iris'], [-2.9, 'pier'], [2.9, 'pier']],
  [[-1.8, 'shutter'], [1.8, 'shutter']], [[0, 'vault-gate'], [-2.5, 'stack'], [2.5, 'stack']],
];

export function roomScenery(look, f, enemy, bay, bench, walkable) {
  const act = actFor(bay);
  const variant = enemy.visual;
  const narrow = variant === 'test-bay';
  const span = variant === 'span-bay';
  const { project, face, cell, small, compact } = f;
  const points = (vertices) => vertices.map(([x, y]) => {
    const point = project(x, y);
    return [point.x, point.y];
  });
  const ground = (id, kind, polygon) => look.tile({ id, role: 'room-dressing', variant: kind, act, polygon });
  const border = (id, kind, path) => look.link({ id, role: 'room-edge', variant: kind, act, points: points(path) });
  const sides = [-1, 1];

  // Far wall with a silhouette visible behind the device, even from the phone camera.
  ground('rear-wall', 'wall', face(-3.54, -4.75, 3.54, -3.5));
  for (const [i, [x, kind]] of (bench ? gates[5] : gates[bay]).entries()) {
    const at = project(x, -3.53);
    look.entity({ id: 'dressing-' + i, role: 'room-fixture', kind: 'prop', act, variant: kind, at,
      size: (small ? .74 : compact ? .68 : 1.1) * (kind === 'vault-gate' ? 1.28 : 1) });
  }

  if (!small && !compact) for (const side of sides) {
    // Closed service galleries sit beyond the playable floor, behind the near bulkheads.
    ground('side-gallery-' + side, 'wall', points([
      [side*3.55,-3.5],[side*4.56,-3.3],[side*4.52,2.75],[side*3.55,1.9],
    ]));
    border('gallery-rim-' + side, 'rim', [[side*3.55,-3.5],[side*3.55,1.9],[side*4.52,2.75]]);
    for (const y of [-2.1, .65]) look.entity({
      id: 'gallery-lamp:' + side + ':' + y, role: 'room-fixture', kind: 'prop',
      act, variant: act === 'workshop' ? 'rack' : 'stack', at: project(side * 4.05, y), size: .86,
    });
  }
  const shape = narrow ? [[-1.5,-2.5],[1.5,-2.5],[1.5,2.5],[-1.5,2.5],[-1.5,-2.5]]
    : [[-3.5,-3.5],[3.5,-3.5],[3.5,3.5],[-3.5,3.5],[-3.5,-3.5]];
  if (narrow) for (const s of sides) {
    ground('shoulder-' + s, 'shoulder', points([[s * 1.5,-2.5],[s * 3.4,-3.5],[s * 3.4,2.8],[s * 1.5,2.5]]));
    border('side-rail-' + s, 'trim', [[s * 1.57,-2.48],[s * 1.57,2.48],[s * 3.38,2.8]]);
  }
  if (span) ground('channel', 'channel', face(-3.55, -.5, 3.55, .5));
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    // Keep the temporary shutter out of this cached layer.
    if ((narrow || span) && (x || y) && !walkable(enemy, x, y)) continue;
    if (span && !x && !y) continue;
    const { rect, polygon } = cell(x, y);
    look.tile({ id: 'tile:' + x + ':' + y, role: 'floor', footprint: rect, polygon, act,
      variant: span && !y ? 'bridge' : Math.abs(x) <= 1 && Math.abs(y) <= 1 ? 'center' : 'outer',
      seed: bay * 359 + (x + 3) * 41 + (y + 3) * 73 });
    if (span && !y) ground('bridge-deck', 'grate', polygon);
  }
  border('floor-rail', 'rim', shape);
  if (span) {
    for (const y of [-.5, .5]) border('channel-lip-' + y, 'rim', [
      [-3.5,y],[enemy.bridge-.5,y],[enemy.bridge+.5,y],[3.5,y],
    ]);
  }

  if (act === 'workshop') {
    const limit = narrow ? 2.46 : 3.47;
    ground('approach', 'runner', face(-.48, -limit, .48, limit));
  } else if (act === 'works') {
    for (const s of sides) {
      for (const [from, to] of span ? [[-3.45,-.55],[.55,3.45]] : [[-3.45,3.45]]) {
        ground('service-trench-' + s + ':' + from, 'grate', face(s * 2.65, from, s * 3.35, to));
        border('service-feed-' + s + ':' + from, 'trim', [[s * 2.66,from],[s * 2.66,to]]);
      }
    }
  } else {
    for (const r of [1.45, 2.62, 3.28]) {
      const corners = Array.from({ length: 8 }, (_, i) => {
        const angle = (i + .5) * Math.PI / 4;
        return [Math.sin(angle) * r, Math.cos(angle) * r];
      });
      border('vault-ring-' + r, 'inlay', [...corners, corners[0]]);
    }
    for (const s of sides) ground('vault-runner-' + s, 'runner',
      points([[s*.5,-.55],[s*3.46,-2.7],[s*3.46,-1.95],[s*.5,.55]]));
  }
  if (!compact) {
    const beams = act === 'workshop' ? [[[-3.3,-3.5],[-2.5,-3.5],[1.62,3.5],[.47,3.5]]]
      : act === 'works' ? sides.map(s => [[s*2.4,-3.5],[s*2.98,-3.5],[s*1.28,3.5],[s*.4,3.5]])
        : [[[-.53,-3.5],[.53,-3.5],[2.44,3.5],[-2.44,3.5]]];
    look.background({ id: 'light', role: 'room-light', act, polygon: points(shape), beams: beams.map(points) });
  }

  const [, , c, d] = face(-3.5, -3.5, 3.5, 3.5);
  look.background({ id: 'threshold', role: 'apron', bounds: { x: 0, y: f.end, width: f.dx * 7, height: 50 },
    polygon: [d, c], compact });
}

// Banks show the existing latch sequence. Each contains real latches and only one drives the attack clock.
export function latchBanks(enemy, released, count) {
  const banks = Math.min(count, enemy.latches);
  return Array.from({ length: banks }, (_, i) => {
    const start = Math.floor(i * enemy.latches / banks);
    const end = Math.floor((i + 1) * enemy.latches / banks);
    return { left: Math.max(0, end - Math.max(start, released)), active: released >= start && released < end };
  });
}
