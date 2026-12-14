  const { slots, rounds, beats } = config;
  const seats = ['player', 'rival'];
  const lock = { id: 'lock', type: 'lock', idle: true };
  const next = { id: 'continue', type: 'continue', idle: true };
  const undo = { id: 'undo', type: 'undo' };
  const clone = (value) => JSON.parse(JSON.stringify(value));
  // Calls and rival play use the shipped calibration. A local rule intervention
  // changes the player's placement against the same deal, call and opponent.
  const shippedSlots = clone(slots);
  const rivalConfig = { ...config, slots: shippedSlots };
  const slotsFor = (S) => S.active === 1 ? shippedSlots : slots;
  const cardId = (slot) => 'card-' + slot;
  const benchFor = (S, seat = seats[S.active]) => S.benches[seats.indexOf(seat)];
  const beatFor = (S) => beats[S.level];
  const bandsFor = (S) => config.bands.map((band) => band * (1 - S.pressure));
  const changesTarget = (S) => beatFor(S).id === config.midgameTurn && S.heat === 2;
  const entryTier = (S) => S.series?.tier === 0;
  const lastHeat = (S) => S.round + 1 === (S.series?.deals.length ?? rounds);
  const trialSeries = [
    { deals: [[0, 0], [0, 1]], quota: 3 },
    { deals: [[0, 0], [3, 1], [4, 2], [8, 0]], quota: 7 },
    { deals: [[0, 0], [4, 2], [8, 0], [8, 1]], quota: 8, transfer: 8 },
  ];
  const mixedPlans = {
    'family-add': 'repeat-then-add', 'family-lower': 'repeat-then-lower',
    'family-repeat': 'repeat-only', 'family-shunt': 'repeat-then-shunt',
  };

  function deal(pattern, shift, handIndex, compact, mixedPlan) {
    const [a0, b0] = shippedSlots.K1.parameters.inputs;
    const [c0, d0] = shippedSlots.K2.parameters.inputs;
    const { repeatedValue, count } = shippedSlots.K3.parameters;
    const { scope, specialInput } = shippedSlots.K4.parameters;
    const a = a0 + shift, b = b0 + shift, c = c0 + shift, d = d0 + shift;
    const equal = Array(count).fill(repeatedValue + shift);
    const card = (rule, input, socket = 0, cost = 1) => ({
      rule, socket, cost, inputs: rule === 'K3' ? input : [input], ...(rule === 'K4' && { scope }),
    });
    const add = (n, socket, cost) => card('K1', n, socket, cost);
    const lower = (n, socket) => card('K2', n, socket);
    const repeat = (input = equal, copies = 1) => ({ ...card('K3', input), copies });
    const override = (socket) => card('K4', specialInput, socket);
    const table = {
      add: () => [[a], [add(b), add(b + 2), add(b + 4)], [0], ['K1']],
      upper: () => [[a, c], [add(b + 2), lower(d, 1), add(b), lower(d + 3, 1)], [2], ['K1']],
      lower: () => [[a, c], [add(b), lower(d, 1), lower(d + 3, 1), add(b + 2)], [1], ['K2']],
      sample: () => [[c], [lower(d + 3), repeat()], [1], ['K2', 'K3']],
      repeat: () => [[a + b], [repeat(), add(b)], [0], ['K3']],
      scope: () => [[a + b, c + d + 3], [override(0), add(b), add(b + 2, 1)], [0], ['K4']],
      'up-down': () => [[c], [add(b + 2), lower(d + 3), add(b), lower(d + 1)], [2, 3], ['K1', 'K2']],
      'down-up': () => [[c], [add(b + 2), lower(d + 3), add(b), lower(d + 1)], [3, 2], ['K1', 'K2']],
      groups: () => [[a + b, c + d + 3], [repeat(), override(1), add(b, 1, 2)], [0, 1], ['K3', 'K4']],
      hand: () => [[a + 2], [add(b + 4), add(b + 6), add(b + 2), ...(handIndex % 2 ? [add(b + 9)] : [])], [0, 1], ['K1']],
      pair: () => [[[c, a + 2]], [lower([b, d]), lower([b + 4, d + 2]), lower([b + 2, d + 4])], [0], ['K2']],
      mixed: () => {
        const follow = {
          'repeat-then-add': add(b, 0), 'repeat-then-lower': lower(d, 0), 'repeat-then-shunt': override(1),
        }[mixedPlan] ?? add(b, 1);
        const followRule = follow.rule === 'K1' ? [] : [follow.rule];
        return [[a + b, c + d], [
          repeat([...equal, ...equal], 2), follow, repeat(equal.map((n) => n * .75)),
          repeat(equal.with(0, equal[0] + 3)),
        ], mixedPlan === 'repeat-only' ? [0] : [0, 1], ['K3', ...followRule]];
      },
      final: () => [[a + b, c + d + 5], [override(handIndex % 2), override(1 - handIndex % 2), add(b, handIndex % 2), add(b + 4, handIndex % 2, 2)], [1, 2], ['K4']],
    };
    const [groups, hand, solution, rules] = table[pattern]();
    const target = readBoard(solution.reduce((state, slot) => place(shippedSlots, state, hand[slot]), groups));
    // Entry competition keeps one competing card alongside the target line.
    // Higher tiers ask players to discriminate among the complete deal.
    const competitor = hand.findIndex((_, index) => !solution.includes(index));
    const bench = compact ? hand.filter((_, index) => solution.includes(index) || index === competitor) : hand;
    return { groups, hand: bench, target, rules, work: solution.length };
  }

  function setupHeat(S, random) {
    const beat = beatFor(S);
    const pattern = beat.heats[S.heat];
    // The two sides use independent deals. Match the exact opening and hold the cards
    // through the two target calls at the center of the campaign.
    const first = S.round === 0;
    const stem = beat.id === config.midgameTurn && [1, 2].includes(S.heat);
    const shift = first ? 0 : S.course?.[S.round] ?? (stem ? 2 : 1 + Math.floor(random() * 5) + S.heat);
    const compact = !first && entryTier(S);
    const own = deal(pattern, shift, S.heat, compact, S.mixedPlan);
    const closing = beat.id === config.climax;
    const otherShift = first ? 1 : S.course || closing || random() < .18 ? shift : shift + 1 + Math.floor(random() * 3);
    const other = deal(pattern, otherShift, S.heat, compact, S.mixedPlan);
    if (closing && !S.series) {
      const margin = .09 + .04 * random();
      other.groups = other.groups.map((value) => value + margin);
    }
    S.target = own.target;
    S.work = own.work;
    S.rules = own.rules;
    S.pressure = beat.pressure;
    S.active = 0;
    S.reveal = null;
    S.benches.forEach((bench, i) => {
      const spec = i ? other : own;
      const hand = spec.hand;
      if (!first && !stem) {
        for (let at = hand.length - 1; at > 0; at--) {
          const j = Math.floor(random() * (at + 1));
          [hand[at], hand[j]] = [hand[j], hand[at]];
        }
      }
      Object.assign(bench, { hand, groups: spec.groups, reading: readBoard(spec.groups),
        work: own.work, placed: [], tried: 0, undos: 0, locked: false });
    });
  }

  function start(tier, random) {
    const state = { round: 0, level: 0, heat: 0, quota: config.tiers[tier], record: [], events: [],
      delta: [0, 0], last: null, finished: false,
      benches: seats.map(() => ({ score: 0, error: 0, seals: Array(beats.length).fill(0) })) };
    state.winningMarks = 0;
    setupHeat(state, random);
    return state;
  }

  const marksNeeded = beats.reduce((total, beat) => total + beat.required, 0) + 3;
  const scoredRounds = beats.reduce((total, beat) => total + (beat.rest.active ? 0 : beat.heats.length), 0);
  const qualifier = (beat, heat) => beat.id !== 'l02' || beat.heats[heat] === 'lower';

  function canQualify(S, seals) {
    return beats.slice(0, S.level + 1).every((beat, level) => {
      if (seals[level] >= beat.required) return true;
      if (level !== S.level) return false;
      const nextHeat = S.heat + Number(Boolean(S.reveal));
      const remaining = beat.heats.filter((_, heat) => heat >= nextHeat && qualifier(beat, heat)).length;
      return seals[level] + remaining >= beat.required;
    });
  }

  function winningMarks(S) {
    const [own, rival] = S.benches;
    const marks = own.seals.reduce((total, seals, level) => total + Math.min(seals, beats[level].required), 0);
    const lead = own.score > rival.score || own.score === rival.score && own.error < rival.error - epsilon;
    return marks + Number(own.score >= S.quota) + Number(lead) + Number(S.record.at(-1)?.id === config.climax && S.record.at(-1).seal);
  }

  function outcome(S, seat) {
    if (!S.finished) return 'playing';
    if (S.series) {
      const qualified = S.benches.filter(({ score, seals }) =>
        score >= S.quota && (S.series.transfer === undefined || seals[S.series.transfer] > 0));
      qualified.sort((a, b) => b.score - a.score || a.error - b.error);
      if (!qualified.length || (qualified.length > 1 && qualified[0].score === qualified[1].score &&
          Math.abs(qualified[0].error - qualified[1].error) < epsilon)) return 'draw';
      return qualified[0] === benchFor(S, seat) ? 'won' : 'lost';
    }
    const won = S.winningMarks === marksNeeded;
    return won === (seat === 'player') ? 'won' : 'lost';
  }

  const practiceTrial = (S) => beatFor(S).heats[S.heat] === 'sample' || (beatFor(S).id === 'l08' && S.heat === 0);

  function actions(S) {
    if (S.reveal) return [next];
    const bench = benchFor(S);
    const rest = beatFor(S).rest.active;
    const moves = bench.hand.flatMap((card, slot) => card && card.cost <= bench.work && place(slotsFor(S), bench.groups, card)
      ? [{ id: cardId(slot), type: card.rule }] : []);
    const placed = bench.placed.length > 0;
    if (rest && S.active === 0 && placed && bench.undos < config.practiceUndos) moves.push(undo);
    if (!entryTier(S) || placed || !moves.length) moves.push(lock);
    return moves;
  }

  function advance(S, tools) {
    if (lastHeat(S)) {
      S.finished = true;
      S.round++;
      return;
    }
    S.round++;
    if (S.series) {
      [S.level, S.heat] = S.series.deals[S.round];
    } else {
      S.heat++;
      if (S.heat === beatFor(S).heats.length) {
        S.heat = 0;
        S.level++;
      }
    }
    setupHeat(S, tools.rand);
    if (changesTarget(S)) S.events.push('target-changed');
  }

  function apply(S, action, tools) {
    const side = S.active, bench = benchFor(S), beat = beatFor(S);
    S.delta = [0, 0];
    S.events = [];
    if (action.id === 'continue') {
      advance(S, tools);
      return;
    }
    if (action.id === 'undo') {
      const { card, slot, before } = bench.placed.pop();
      bench.groups = before;
      bench.reading = readBoard(before);
      bench.hand[slot] = card;
      bench.work += card.cost;
      bench.undos++;
      S.last = { kind: 'undo', seat: side };
      S.events = ['placement-undone'];
      return;
    }
    const from = bench.reading;
    if (action.id !== 'lock') {
      const slot = Number(action.id.slice(-1));
      const card = bench.hand[slot];
      const before = bench.groups;
      bench.groups = place(slotsFor(S), before, card);
      bench.reading = readBoard(bench.groups);
      bench.work -= card.cost;
      bench.hand[slot] = null;
      bench.tried |= 1 << slot;
      bench.placed.push({ slot, card, before });
      S.last = { kind: 'connect', seat: side, card, from, reading: bench.reading };
      S.events = [card.rule];
      return;
    }
    bench.locked = true;
    S.last = { kind: 'lock', seat: side, from };
    if (side === 0) {
      S.active = 1;
      return;
    }
    const readings = S.benches.map(({ reading }) => reading);
    const errors = readings.map((reading) => Math.abs(reading - S.target));
    const bands = bandsFor(S);
    const points = beat.rest.active ? [0, 0] : readings.map((reading) => grade(reading, S.target, bands));
    const final = beat.id === config.climax;
    const seal = points[0] === bands.length && qualifier(beat, S.heat) &&
      (!final || errors[0] < errors[1] - epsilon);
    if (seal) S.benches[0].seals[S.level]++;
    if (S.series && points[1] === bands.length) S.benches[1].seals[S.level]++;
    S.benches.forEach((entry, i) => {
      entry.score += points[i];
      if (!beat.rest.active) entry.error += errors[i];
    });
    S.delta = points;
    S.record.push({ id: beat.id, target: S.target, readings, points, errors, seal });
    S.winningMarks = winningMarks(S);
    S.events = ['heat-scored'];
    if (changesTarget(S) || lastHeat(S) || beat.rest.active) {
      S.reveal = changesTarget(S) ? 'turn' : lastHeat(S) ? 'final' : 'practice';
      S.active = 0;
    } else advance(S, tools);
  }

  function observe(S, seat = seats[S.active]) {
    const bench = benchFor(S, seat);
    return {
      heat: S.round + 1, level: S.level + 1, inLevel: S.heat + 1, target: S.target,
      quota: S.quota, bands: bandsFor(S), reading: bench.reading, groups: bench.groups.map((input) => Array.isArray(input) ? input : [input]), work: bench.work,
      hand: bench.hand.map((card) => card ? { ...card, inputs: card.inputs.map((input) => Array.isArray(input) ? input : [input]),
        scope: card.scope ?? '', copies: card.copies ?? 1 } : { rule: '', socket: 0, cost: 0, inputs: [], scope: '', copies: 1 }),
      tried: bench.tried, reveal: S.reveal ?? '', rest: beatFor(S).rest.active, preview: S.active === 0 && practiceTrial(S),
      match: grade(bench.reading, S.target, bandsFor(S)) === config.bands.length,
      scores: S.benches.map(({ score }) => score), errors: S.benches.map(({ error }) => error),
    };
  }

  function tags(S, action) {
    if (S.reveal || action.id === 'undo') return [];
    const { reading, groups, hand, work, placed } = benchFor(S);
    // Passing an untouched deal carries no reading about how the cards combine.
    if (action.id === 'lock' && !placed.length) return [];
    const activeSlots = slotsFor(S);
    const bands = bandsFor(S);
    const best = line(activeSlots, groups, hand, work, S.target, bands);
    const slot = Number(action.id.slice(-1));
    const card = hand[slot];
    const candidate = action.id === 'lock' ? { score: grade(reading, S.target, bands), error: Math.abs(reading - S.target) } :
      line(activeSlots, place(activeSlots, groups, card), hand.with(slot, null), work - card.cost, S.target, bands);
    const loses = candidate.score < best.score || candidate.error > best.error + epsilon;
    return S.rules.map((rule) => rule + (loses ? ':violate' : ':follow'));
  }

  window.GAME_RULES = {
    config, rivalConfig, grade, readBoard, bandsFor, marksNeeded, practiceTrial,
    init(seed, tools) {
      for (const [id, { parameters }] of Object.entries(shippedSlots)) Object.assign(slots[id].parameters, clone(parameters));
      return start(config.browserTier, tools.rand);
    },
    place: (groups, card) => place(slots, groups, card),
    actions, apply, tags,
    status: (S) => outcome(S, 'player'), phase: (S) => beatFor(S).id,
    progress(S) {
      const own = S.benches[0];
      if (S.reveal === 'final') return S.winningMarks === marksNeeded ? 1 : 0;
      const potential = S.reveal ? 0 : grade(own.reading, S.target, bandsFor(S)) / config.bands.length;
      const pace = (S.round + (S.reveal ? .9 : potential * .8)) / rounds;
      const precision = (own.score / config.bands.length + (beatFor(S).rest.active ? 0 : potential * .8)) / scoredRounds;
      const progress = .25 * pace + .75 * precision;
      return canQualify(S, own.seals) ? progress : progress * .25;
    },
    env: {
      active: (S) => seats[S.active], observe,
      task({ difficulty, split }, random) {
        const mixedPlan = mixedPlans[split] ?? 'separate-sockets';
        const deals = difficulty === 0 && mixedPlan !== 'separate-sockets'
          ? [[0, 0], [8, 0]] : trialSeries[difficulty].deals;
        const readings = beats.map(() => 1 + Math.floor(random() * 8));
        const course = deals.map(([level, heat], round) => {
          if (!round) return 0;
          if (beats[level].id === config.midgameTurn && heat === 2) return 2 + readings[level] / 100;
          const fineReading = level === 0 ? readings[1] : level === 8 && (heat || difficulty === 0) ? readings[9] : 0;
          return readings[level] + heat + fineReading / 10;
        });
        return { tier: difficulty, course, deals, mixedPlan };
      },
      setup(S, { spec }) {
        S.series = { tier: spec.tier, ...trialSeries[spec.tier], deals: spec.deals };
        S.mixedPlan = spec.mixedPlan;
        S.quota = S.series.quota;
        S.course = spec.course;
      },
      seatStatus: outcome,
      reward(S, seat) {
        const terminal = { won: 1, lost: -1, draw: 0, playing: 0 }[outcome(S, seat)];
        const placed = S.series && S.last?.kind === 'connect' && S.last.seat === seats.indexOf(seat);
        const accuracy = (reading) => grade(reading, S.target, bandsFor(S)) / config.bands.length;
        const placement = placed ? .25 * (accuracy(S.last.reading) - accuracy(S.last.from)) : 0;
        return S.delta[seats.indexOf(seat)] / config.bands.length + terminal + placement;
      },
      verify(S, seat) {
        const { score, error, seals } = benchFor(S, seat);
        return { success: outcome(S, seat) === 'won', outcome: outcome(S, seat), score,
          metrics: { totalError: error, qualifying: S.quota, heats: S.record.length, seals } };
      },
      counterfactual(S) {
        return seats.map((seat) => {
          const alternate = clone(S);
          const bench = benchFor(alternate, seat);
          bench.hand.reverse();
          if (alternate.course) {
            alternate.course = alternate.course.map((shift, round) => round > S.round ? 1 + shift % 8 : shift);
          }
          alternate._rng = (S._rng ^ 0x117) >>> 0;
          return { state: alternate, privateTo: seats.filter((id) => id !== seat) };
        });
      },
    },
  };
