  const wait = { id: 'wait', type: 'wait', idle: true };
  const strike = { id: 'strike', type: 'strike', line: 0 };
  const crossStrike = { id: 'cross-strike', type: 'strike', line: 1 };
  const dodge = { id: 'dodge', type: 'dodge' };
  const patch = { id: 'patch', type: 'patch' };
  const fits = ['quick', 'long'].map((gear) => ({ id: 'fit-' + gear, type: 'fit', gear }));
  const moves = [
    { id: 'move-n', type: 'move', dx: 0, dy: -1 },
    { id: 'move-e', type: 'move', dx: 1, dy: 0 },
    { id: 'move-s', type: 'move', dx: 0, dy: 1 },
    { id: 'move-w', type: 'move', dx: -1, dy: 0 },
  ];
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const distance = (x, y) => Math.hypot(x, y);
  const cross = ([a, b], [x, y]) => a * y - b * x;
  const product = { multiply: 1, 'half-product': .5 };
  const projection = { 'signed cross-product': 1, 'half signed cross-product': .5 };
  const comparisons = { '>': (input, limit) => input > limit, '>=': (input, limit) => input >= limit };
  const aggregations = { 'sum signed': (inputs, zero) => inputs.reduce((sum, input) => sum + input, zero) };
  const rotate = ([x, y], quarter) => [[x, y], [-y, x], [-x, -y], [y, -x]][quarter];
  const slotParameters = (knowledge) => Object.fromEntries(knowledge.rules.map(({ id, parameters }) => [id, parameters]));

  function walkable(e, x, y) {
    if (e.visual === 'test-bay' && (Math.abs(x) > 1 || Math.abs(y) > 2)) return false;
    if (Math.abs(x) > 3 || Math.abs(y) > 3 || !(x || y)) return false;
    if (e.blocked && x === e.pad[0] && y === e.pad[1]) return false;
    return e.visual !== 'span-bay' || y !== 0 || x === e.bridge;
  }

  function threatens(e, x, y) {
    if (e.attack === 'jab') return x === e.aimX && y === e.aimY;
    if (e.attack === 'burst') return Math.abs(x) + Math.abs(y) <= 2;
    if (e.attack === 'none') return false;
    const lane = e.aimRow ? y === e.aimY : x === e.aimX;
    return lane || (e.attack === 'split' && Math.abs(x) + Math.abs(y) <= 1);
  }

  function resolve(slots, tool, e, x, y, line) {
    const { K1, K2, K3, K4 } = slots;
    const reach = distance(x, y);
    const contact = reach <= tool.reach && e.contacts.some(([u, v]) => u === x && v === y) && walkable(e, x, y);
    const input = K1.input * tool.force * K1.scale * reach / 2 * product[K1.multiplier];
    const frame = rotate(K2.frame, (e.rotation + (K2.frameOffset ?? 0)) % 4);
    // Choose a local aim line. The fill's reference direction controls the departure
    // from square of the alternative line; the main line is the radial reference.
    const angle = Math.abs(cross(K2.frame, K2.direction)) / (distance(...K2.frame) * distance(...K2.direction));
    const slant = (.45 + (1 - angle) * .76) * (e.visual === 'mirror-bay' ? -1 : 1);
    const direction = line ? [-y + x * slant, x + y * slant] : [x, y];
    const fraction = cross(frame, direction) / (distance(...frame) * distance(...direction));
    const projected = e.aim ? input / product[K1.multiplier] * projection[K2.projection] * fraction : input;
    const oriented = e.signed ? projected : Math.abs(projected);
    const [support, resistance] = K3.contributions;
    const counter = e.visual === 'mirror-bay' ? K1.input * K1.scale * projection[K2.projection] / (2 * support) : e.counter;
    const opposed = e.resist ? resistance * e.sign * counter * (K3.oppositionScale ?? 1) : 0;
    const fitted = e.fit ? support * tool.contribution * e.sign * (K3.fitScale ?? 1) : 0;
    const net = aggregations[K3.aggregation]([oriented, opposed, fitted], K3.zeroResult);
    const limit = K4.limit * e.load;
    const compare = comparisons[K4.comparison];
    return { contact, input, projected, net, limit, aligned: net * e.sign, requiredSign: e.sign,
      release: contact && compare(net * e.sign, limit), withoutOpposition: compare((net - opposed) * e.sign, limit) };
  }

  function strikeOptions(slots, tool, e, x, y) {
    const lines = e.aim ? [0, 1] : [0];
    return lines.map((line) => resolve(slots, tool, e, x, y, line));
  }

  const caches = new WeakMap();
  function routeDistances(slots, tool, e, lanesOnly = false) {
    const key = [e.visual, e.contacts.flat().join(','), e.rotation, e.sign, e.load, e.blocked, e.bridge,
      e.fit, e.resist, tool.force, tool.reach, tool.contribution, lanesOnly].join(':');
    // The live structure setter invalidates this cache when a rule parameter changes.
    let cache = caches.get(slots);
    if (!cache) { cache = new Map(); caches.set(slots, cache); }
    if (cache.has(key)) return cache.get(key);
    const lanes = !lanesOnly && routeDistances(slots, tool, e, true);
    const cells = e.contacts.filter(([x, y]) => walkable(e, x, y) && (lanesOnly || strikeOptions(slots, tool, e, x, y).some(({ release }) => release)));
    const distances = new Map(cells.map(([x, y]) => [x + 7 * y, 0]));
    for (const [x, y] of cells) {
      for (const { dx, dy } of moves) {
        const u = x + dx, v = y + dy, id = u + 7 * v;
        if (!distances.has(id) && walkable(e, u, v) && (!lanes || alongLane(e, lanes, u, v, x, y))) {
          distances.set(id, distances.get(x + 7 * y) + 1);
          cells.push([u, v]);
        }
      }
    }
    cache.set(key, distances);
    return distances;
  }
  function alongLane(e, paths, x, y, u, v) {
    const from = paths.get(x + 7 * y) ?? 20, to = paths.get(u + 7 * v) ?? 20;
    return to < from || to === 0 && from === 0 ||
      e.visual === 'fit-bay' && from + to === 1 && u * y === v * x;
  }

  function activeLanes(slots, tool, e, x, y) {
    const paths = routeDistances(slots, tool, e, true);
    const isExposed = e.stance === 'warn' && threatens(e, x, y);
    return moves.filter(({ dx, dy }) => {
      const u = x + dx, v = y + dy;
      if (!walkable(e, u, v)) return false;
      return alongLane(e, paths, x, y, u, v) || isExposed && !threatens(e, u, v);
    });
  }
export { resolve, routeDistances, slotParameters, threatens, walkable, strikeOptions, activeLanes, moves };
