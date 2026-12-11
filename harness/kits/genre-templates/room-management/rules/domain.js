  const stations = [0, 1, 2].map((id) => ({ id: 'station-' + id, type: 'station-' + id }));
  const shippedOffset = 0;
  let stationOffset = shippedOffset;
  const matches = (S, id) => id === 'station-' + (S.queue[S.guest][S.part] + stationOffset) % 3;
  const costOf = (S, id, right) => {
    if (right) return config.stationCost[Number(id.at(-1))];
    return id === wait.id ? config.waitCost?.[S.tier] ?? config.rework : config.rework;
  };
  const rushLimit = (tier, round) => config.limits[tier] - Math.min(2, Math.floor(round / 3)) * config.rushCost;
  const rushOver = (S) => S.guest === S.queue.length || S.time <= 0;
  const nextTicket = (random) => clone(config.recipes[Math.floor(random() * config.recipes.length)]);

  register({
    structureParameters: () => ({ K1: { stationOffset } }),
    setStructureParameter(id, key, value) {
      if (id !== 'K1' || key !== 'stationOffset' || ![0, 1, 2].includes(value)) throw new Error('Invalid room witness parameter');
      stationOffset = value;
    },
    start(S, random) {
      stationOffset = shippedOffset;
      const queue = clone(config.recipes.slice(0, 3));
      const future = Array.from({ length: config.rounds - 1 }, () =>
        Array.from({ length: 3 }, () => nextTicket(random)));
      return { ...S, queue, future, guest: 0, part: 0, time: config.limits[S.tier],
        target: config.targets[S.tier], served: 0 };
    },
    alternate(round) { return round.map(([first, second]) => [(first + 1) % 3, (second + 1) % 3]); },
    actions: () => [...stations, wait],
    tags(S, a) { return a.id === wait.id ? [] : tags(matches(S, a.id)); },
    phase(S) { return S.round === 0 ? 'opening' : S.round < 4 ? 'rush' : 'closing'; },
    advantage(S) { return S.part * .36 + S.time * .012; },
    observe(S) {
      return { round: S.round, good: S.good, bad: S.bad, target: S.target, time: S.time,
        guest: S.guest, part: S.part, queue: clone(S.queue) };
    },
    preview(S, id) {
      const right = matches(S, id);
      const cost = costOf(S, id, right);
      const orders = Number(right && S.part === 1);
      const time = S.time - cost;
      const refill = rushOver({ ...S, time, guest: S.guest + orders }) && S.round + 1 < config.rounds;
      return { cost, orders, refill, timeDelta: refill ? rushLimit(S.tier, S.round + 1) - S.time : -cost };
    },
    apply(S, a) {
      const right = matches(S, a.id);
      S.time -= costOf(S, a.id, right);
      result(S, a.id, a.id === wait.id ? 'timeSpent' : right ? 'workDone' : 'wrongStation', right);
      if (right) {
        S.part++;
        if (S.part === 2) {
          S.part = 0;
          S.guest++;
          S.good++;
          S.served++;
          result(S, a.id, 'ticketDone', true);
        }
      }
      if (rushOver(S)) {
        const missed = S.queue.length - S.guest;
        S.bad += missed;
        S.round++;
        if (missed) result(S, a.id, 'roundLate', false);
        if (S.future.length) {
          S.queue = S.future.shift();
          S.guest = 0;
          S.part = 0;
          S.time = rushLimit(S.tier, S.round);
        }
      }
    },
  });
