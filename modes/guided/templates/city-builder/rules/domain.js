  const roads = ['road-low', 'road-ridge'];
  const plans = {
    density: ['zone-homes', 'zone-compact'], store: ['zone-homes', 'zone-basin'],
    site: ['site-left', 'site-right'], clock: ['pace-steady', 'pace-burst'],
    release: ['store-release', 'zone-basin'],
  };
  const surveyProfiles = {
    'family-level': [0, 0], 'family-switch': [0, 1], 'family-reverse': [1, 0], 'family-raised': [1, 1],
  };
  const district = (S) => config.districts[S.round];
  const permit = (S) => config.permits[district(S).permits[S.window]];
  const k = Object.fromEntries(Object.entries(config.slots).map(([id, { parameters }]) => [id, parameters]));
  const shipped = clone(k);
  const [source, firstSite] = k.K3.directedLinks[0];
  const outlet = k.K3.directedLinks.at(-1)[1];
  const otherSite = k.K2.excessRoute;
  const limit = (S, slots) => slots.K4.rateLimit * permit(S).limit * config.tiers[S.tier].headroom;
  const required = (S) => Math.max(1, district(S).permits.length - 1);
  const round = (value) => Math.round(value * 10) / 10;
  const settlement = (response) => response.served > 0;

  function survey(S, road, slots = k) {
    const P = permit(S);
    const prefer = P.exposure ?? (P.survey ? S.variant % 2 : 0);
    const factor = roads.indexOf(road) === prefer ? .80 + .035 * S.variant : 1.37 + .025 * S.variant;
    const { input, area, coefficient } = slots.K1;
    const exposed = area * .14 * config.exposureScale * (1 + (P.extra ?? 0));
    return { exposed, coefficient: coefficient * factor, input };
  }

  function upstream(S) {
    const P = permit(S);
    return Boolean(P.reverse) !== Boolean(S.variant % 2) ? otherSite : firstSite;
  }

  function network(S, slots = k) {
    const position = slots.K3.position === firstSite ? upstream(S) :
      upstream(S) === firstSite ? slots.K3.position : firstSite;
    return slots.K3.directedLinks.map((edge) => edge.map((node) => node === firstSite ? position : node));
  }

  function predict(S, road = S.road, plan = S.plan, slots = k) {
    const P = permit(S);
    const steady = slots.K4.duration;
    const site = survey(S, road, slots);
    const loading = site.input * site.exposed * site.coefficient;
    const build = P.plan === 'density' && plan === 'zone-homes' ? loading * .12 : 0;
    const volume = loading + build + slots.K2.incoming * P.ambient + slots.K4.volume * (P.burst ?? 0);
    const position = plan === 'site-left' ? firstSite : plan === 'site-right' ? otherSite : upstream(S);
    const links = network(S, slots);
    const intercepted = links.some(([from, to]) => from === source && to === position) &&
      links.some(([from, to]) => from === position && to === outlet);
    const hasStore = (P.plan === 'store' && plan === 'zone-basin') || P.plan === 'release' ||
      (P.plan === 'site' && intercepted);
    const capacity = hasStore ? slots.K2.freeCapacity : 0;
    const initial = P.plan === 'release' ? capacity * .75 : 0;
    const release = plan === 'store-release' ? capacity * .55 : 0;
    const duration = steady * (plan === 'pace-burst' ? P.short ?? .69 : P.shortLast && S.window === 2 ? .83 : 1);
    const demands = [{ volume, duration }];
    if (P.twin) demands.push({ volume: volume * (1.02 + .018 * S.variant), duration: duration * .94 });
    let stored = initial - release;
    const bursts = demands.map(({ volume, duration }, index) => {
      const captured = Math.min(volume, capacity - stored);
      stored += captured;
      const excess = volume - captured;
      const diverted = P.diversion && position === upstream(S) && captured > 0 ? excess * P.diversion : 0;
      return { volume, duration, at: index * (steady + 1), captured, excess, diverted,
        excessRoute: k.K2.excessRoute, rate: (excess - diverted) / duration, alternate: Math.max(diverted, excess - diverted) / duration };
    });
    const peak = Math.max(...bursts.map(({ rate }) => rate));
    const alternate = Math.max(...bursts.map(({ alternate }) => alternate));
    const max = limit(S, slots);
    const low = peak <= max;
    const ridgeLimit = max * (P.ridgeLimit ?? (P.protect === 'ridge' ? 1.65 : 1.24));
    const ridge = alternate <= ridgeLimit;
    const protection = P.protect === 'ridge' ? ridge : P.protect === 'both' ? low && ridge : low;
    const connected = road === roads[0] ? low : ridge;
    const households = plan === 'zone-homes' ? 3 : 2;
    const deadline = P.deadline ? shipped.K4.duration * P.deadline : null;
    const onTime = deadline === null || duration <= deadline;
    const served = protection && connected && onTime ? households : 0;
    return { loading, peak, low, ridge, served, households, stored, capacity, release, position,
      intercepted, links, bursts, limit: max, ridgeLimit, deadline, onTime, accepted: served > 0 };
  }

  function actions(S) {
    const P = permit(S);
    const rest = district(S).rest && S.window === 0;
    const ids = S.stage === 0 ? roads : S.stage === 1 ? plans[P.plan] :
      rest && !S.forecastUsed ? ['preview'] : rest && S.review && !S.undoUsed ? ['undo'] : [];
    return [...ids.map((id) => ({ id, type: S.stage === 0 ? 'connect' : S.stage === 1 ? 'plan' : id })), wait];
  }

  function safePlan(S, road) {
    return plans[permit(S).plan].some((plan) => settlement(predict(S, road, plan)));
  }

  function pressure(S) {
    const P = permit(S);
    // Exposure is the required site's peak against its licensed outlet, before upgrades.
    // For rest windows a free rehearsal measures the layout after a workable intervention.
    const candidate = plans[P.plan][P.plan === 'clock' || (P.reverse && upstream(S) === firstSite) ? 1 : 0];
    const opening = predict(S, roads[0], candidate, shipped);
    const unmitigated = P.survey ? Math.max(opening.peak, predict(S, roads[1], candidate, shipped).peak) : opening.peak;
    const expected = district(S).rest ? Math.min(...roads.flatMap((road) =>
      plans[P.plan].map((plan) => predict(S, road, plan, shipped).peak))) : unmitigated;
    const load = expected / (opening.limit * (P.protect === 'ridge' ? 1.65 : 1));
    const timePressure = opening.deadline ? opening.bursts[0].duration / opening.deadline : 0;
    return cap(Math.max(load / 2, timePressure), 1);
  }

  function enter(S) {
    Object.assign(S, { stage: 0, road: '', plan: '', variant: S._draws[S.round][S.window],
      forecastUsed: 0, undoUsed: 0, review: false, current: null, rehearsal: null, previousPlan: '' });
    S.campaignPressure = pressure(S);
    const P = permit(S);
    S.condition = { ambient: P.ambient, burst: P.burst ?? 0, limit: P.limit,
      exposure: P.extra ?? 0, survey: Boolean(P.survey), priorFill: P.plan === 'release' ? .75 : 0,
      orientation: upstream(S), reverse: Boolean(P.reverse), diversion: P.diversion ?? 0, twin: Boolean(P.twin),
      preferredRoad: roads[P.exposure ?? (P.survey ? S.variant % 2 : 0)] };
    S.selectedPeak = 0;
  }

  function start(seed, tier, random) {
    const S = { seed, tier, round: 0, window: 0, good: 0, bad: 0, districtsOpen: 0,
      target: config.districts.length, endRound: config.rounds, last: '', notice: '', lastFailure: '', events: [], reward: 0,
      lots: config.districts.map(() => []), lastRun: null,
      _draws: config.districts.map(({ permits }, i) =>
        permits.map((_, j) => i < 2 && !j ? 0 : Math.floor(random() * 3))) };
    enter(S);
    return S;
  }

  function advance(S) {
    const before = S.good;
    const complete = S.stage === 2;
    const report = complete ? predict(S) : null;
    const passed = Boolean(report?.served);
    const lots = S.lots[S.round];
    const prior = lots.reduce((sum, { served }) => sum + served, 0);
    lots.push({ road: S.road, plan: S.plan, served: report?.served ?? 0,
      low: report?.low ?? false, ridge: report?.ridge ?? false, households: report?.households ?? 0 });
    const unmitigated = complete && S.round === 1 ? predict(S, S.road, 'zone-homes') : null;
    S.lastRun = report && { ...report, round: S.round, before: prior, after: prior + report.served,
      beforeLow: unmitigated?.low ?? null, beforeRidge: unmitigated?.ridge ?? null };
    S.bad += Number(!passed);
    S.window++;
    const requiredDeliveries = S.apprentice ? 1 : required(S);
    if (S.window === district(S).permits.length) {
      if (lots.filter(({ served }) => served).length >= requiredDeliveries) S.good++;
      S.districtsOpen = S.good;
      S.round++;
      S.window = 0;
    }
    const done = S.round === S.endRound;
    const ceremony = S.lastRun?.round === 1 ? 'alternateReport' : S.lastRun?.round === 4 ? 'expansionReport' : '';
    result(S, 'wait', ceremony || (passed ? 'serviced' : complete ? 'blocked' : 'skipped'), passed);
    if (!done) enter(S);
    else if (status(S) === 'lost') S.lastFailure = S.good < S.target ? 'districtShort' : 'tooManyMisses';
    S.reward = (S.good - before) / S.target + (done ? (status(S) === 'won' ? 1 : -1) : 0);
  }

  function apply(S, { id }) {
    S.reward = 0;
    if (id === 'wait') return advance(S);
    if (id === 'preview') {
      S.forecastUsed = 1;
      S.review = true;
      S.rehearsal = predict(S);
      return result(S, id, 'previewReady', true);
    }
    if (id === 'undo') {
      S.undoUsed = 1;
      S.previousPlan = S.plan;

      S.stage = 1;
      S.plan = '';
      S.current = null;
      S.selectedPeak = round(predict(S).peak);
      return result(S, id, 'revised', true);
    }
    if (S.stage === 0) {
      S.road = id;
      S.stage = 1;
      S.selectedPeak = round(predict(S).peak);
      result(S, id, 'roadReady', true);
    } else {
      S.plan = id;
      S.stage = 2;
      S.current = predict(S);
      S.selectedPeak = round(S.current.peak);
      if (S.apprentice && S.current.accepted) S.reward = .25;
      result(S, id, 'planReady', settlement(S.current));
    }
  }

  function actionTags(S, { id }) {
    if (S.stage === 0 && roads.includes(id)) {
      const good = safePlan(S, id);
      if (!good && !roads.some((road) => safePlan(S, road))) return [];
      const ids = permit(S).extra ? ['K1', 'K2'] : ['K1'];
      return ids.map((key) => `${key}:${good ? 'follow' : 'violate'}`);
    }
    if (S.stage !== 1 || id === 'wait') return [];
    const rule = { store: 'K2', site: 'K3', release: 'K2', clock: 'K4' }[permit(S).plan];
    if (!rule || !safePlan(S, S.road)) return [];
    const ids = permit(S).diversion ? [rule, 'K4'] : [rule];
    const good = settlement(predict(S, S.road, id));
    return ids.map((key) => `${key}:${good ? 'follow' : 'violate'}`);
  }

  const status = (S) => S.round < S.endRound ? 'playing'
    : S.good >= S.target && S.bad <= config.tiers[S.tier].misses ? 'won' : 'lost';
  const phase = (S) => config.districts[Math.min(S.round, config.rounds - 1)].id;
  const observe = ({ round, window, good, bad, stage, variant, lots, tier, road,
    forecastUsed, review, undoUsed, previousPlan }) =>
    clone({ round, window, good, bad, stage, variant, lots, tier, road,
      forecastUsed, review, undoUsed, previousPlan });
  const progress = (S) => {
    let served = 0, stranded = 0;
    for (const lots of S.lots) {
      const misses = lots.filter((lot) => !lot.served).length;
      served += lots.length - misses;
      stranded += Math.max(0, misses - 1);
    }
    const headroom = S.stage === 1 ? (safePlan(S, S.road) ? .31 : -.52)
      : S.stage === 2 ? (S.current.served ? .68 : -.82) : 0;
    return cap(.38 + (served + headroom - 1.28 * S.bad - .65 * stranded) / 140, .99);
  };

  window.GAME_RULES = {
    config,
    init(seed, { rand }) {
      for (const [id, parameters] of Object.entries(shipped)) Object.assign(k[id], clone(parameters));
      return start(seed, config.browserTier, rand);
    },
    structureParameters: () => clone(k),
    setStructureParameter(id, key, value) {
      if (!Object.hasOwn(k, id) || !Object.hasOwn(k[id], key) || typeof k[id][key] !== typeof value ||
          !(['string', 'number'].includes(typeof value)) ||
          (typeof value === 'number' && (!Number.isFinite(value) || value <= 0))) throw new Error('Invalid city slot parameter');
      k[id][key] = value;
    },
    actions, apply, status, progress, phase, tags: actionTags, observe, predict, survey, network,
    route: upstream, names: { firstSite, otherSite }, round,
    env: {
      observe, reward: (S) => S.reward,
      task({ difficulty, split }, random) {
        const surveyProfile = surveyProfiles[split] ?? [];
        // Each family apprenticeship has two later permits that respond to the survey.
        const apprenticeships = surveyProfile.length ? [5, 6, 8] : [1, 2, 3, 6, 8];
        return { tier: difficulty, surveyProfile,
          ...(difficulty === 0 && { district: apprenticeships[Math.floor(random() * apprenticeships.length)] }) };
      },
      setup(S, { spec }) {
        S.tier = spec.tier;
        S.surveyProfile = spec.surveyProfile;
        if (S.surveyProfile.length) {
          const firstDistrict = spec.district ?? 0;
          for (const [i, { permits }] of config.districts.entries()) {
            for (const [j, id] of permits.entries()) {
              const permit = config.permits[id];
              if (i === firstDistrict && j === 0 || !permit.survey && permit.plan !== 'site') continue;
              const parity = S.surveyProfile[(i + j) % S.surveyProfile.length];
              S._draws[i][j] = parity === 1 ? 1 : S._draws[i][j] === 2 ? 2 : 0;
            }
          }
        }
        if (spec.district !== undefined) {
          Object.assign(S, { apprentice: true, round: spec.district, endRound: spec.district + 1, target: 1 });
          enter(S);
        } else S.campaignPressure = pressure(S);
      },
      verify(S) {
        const outcome = status(S);
        return { success: outcome === 'won', outcome, score: S.good,
          metrics: { districts: S.good, missedDeliveries: S.bad } };
      },
      counterfactual(S) {
        return [{ ...S, _rng: S._rng ^ 311, _draws: S._draws.map((draws, i) =>
          draws.map((draw, j) => i > S.round || (i === S.round && j > S.window) ? (draw + 1) % 3 : draw)) }];
      },
    },
  };
