// Ten Winters: pure rules. No DOM, no Math.random, no Date: only S and the tools the kernel passes in.
// One turn is half a year (spring = growing season, autumn = into winter). The warden has two ranger
// days per season; "end season" (the idle action) runs the ecology for half a year.
//
// The ecology (see design/knowledge.json for sources):
//   K1 predator–prey (Lotka–Volterra): wolves eat deer in proportion to encounters (type II functional
//      response), wolves breed from what they eat, so the pack rises and falls a season behind the herd.
//   K2 trophic 10% rule: only ~10% of what one level eats becomes new body mass at the next level.
//      Fawns = 10% of forage eaten in the growing season; pups = 10% of deer biomass eaten (a deer
//      weighs about two wolves). A herd can therefore feed roughly one wolf for every ten deer.
//   K3 carrying capacity: the meadow regrows logistically toward a capacity set by its health; a herd
//      that eats more than about half of the standing forage in a season damages the meadow, which
//      lowers the capacity for every following season.
// All randomness is the weather table drawn at reset; given the visible forecast, ending the season is
// deterministic, which is what the field projection on screen shows.
(() => {
  const P = {
    forageEach: 5,          // forage (in deer-body-masses) one deer eats per season
    efficiency: 0.10,       // K2: fraction of food eaten that becomes new biomass one level up
    deerPerWolfMass: 2,     // a deer weighs about two wolves
    killMax: 4,             // deer one wolf can kill in a season at most
    killHalf: 60,           // herd size at which a wolf kills half its maximum
    grazable: 0.75,         // share of standing forage deer can reach
    perMeadow: 40,          // standing forage capacity per point of meadow health
    hay: 220,               // forage in one winter hay drop
    hayTrample: 3,          // meadow health lost where the herd crowds the feeding ground
    damageAbove: 0.5,       // grazing pressure above which the meadow is damaged
    healBelow: 0.35,        // grazing pressure below which the meadow heals
    deerFloor: 15, wolfFloor: 2, meadowFloor: 25,
  };

  // Scenario profiles. The default campaign (no task) is ten years from the post-reintroduction state.
  const PROFILES = [
    { years: 3, deer: 105, wolves: 9, meadow: 88, forage: 0.75, drought: 0, winter: 0, storm: 0.0 },
    { years: 5, deer: 135, wolves: 7, meadow: 78, forage: 0.65, drought: 0.15, winter: 0.2, storm: 0.15 },
    { years: 8, deer: 150, wolves: 6, meadow: 72, forage: 0.6, drought: 0.3, winter: 0.35, storm: 0.25 },
    { years: 10, deer: 160, wolves: 6, meadow: 68, forage: 0.55, drought: 0.4, winter: 0.5, storm: 0.3 },
  ];
  const CAMPAIGN = 3;
  const AP = 2;

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const total = (S) => S.years * 2;
  // Deer the meadow can feed through a whole year without being damaged (shown as the meadow line).
  const deerCap = (meadow) => Math.round(meadow * 1.5);

  // Weather for each season from the hidden noise table and the scenario's pressure profile.
  // Years ramp: calm first two years, drought pressure mid-run, the long winter at the end.
  function weather(S, spec) {
    const out = [];
    for (let c = 0; c < S.years * 2; c++) {
      const y = Math.floor(c / 2) + 1, spring = c % 2 === 0;
      const u = S.noise[c % S.noise.length], v = S.noise[(c * 7 + 3) % S.noise.length];
      const late = S.years <= 3 ? 0 : clamp((y - 2) / Math.max(1, S.years - 2), 0, 1);
      if (spring) {
        const dry = u < spec.drought * (0.4 + late) ? 1 : 0;
        out.push({ grow: dry ? 0.55 : Math.round((0.85 + v * 0.35) * 100) / 100, snow: 0, dry });
      } else {
        const lastYears = y > S.years - 2 && S.years >= 8;
        let snow = u < spec.winter * (0.2 + late) * 1.2 ? 2 : u < 0.2 + 0.55 * late ? 1 : 0;
        if (lastYears && v < spec.storm * 2.4) snow = 3;
        out.push({ grow: 1, snow, dry: 0 });
      }
    }
    return out;
  }

  function build(S, spec) {
    S.profile = spec.level;
    S.years = spec.years;
    S.deer = spec.deer; S.wolves = spec.wolves; S.meadow = spec.meadow;
    S.forage = Math.round(spec.meadow * P.perMeadow * spec.forage);
    S.stock = 0;
    S.weather = weather(S, spec);
    S.history = [[S.deer, S.wolves, S.meadow]];
    S.pressure = pressureOf(S);
  }

  function init(seed, t) {
    const S = {
      clock: 0, year: 1, season: 0, pressure: 0, ap: AP, fed: 0, bonus: 0, collar: 0, used: [], years: 10, profile: CAMPAIGN,
      deer: 0, wolves: 0, meadow: 0, forage: 0, stock: 0,
      noise: Array.from({ length: 20 }, () => Math.round(t.rand() * 1000) / 1000),
      weather: [], history: [], events: [], last: null, cause: '', line: 'start',
    };
    build(S, { ...PROFILES[CAMPAIGN], level: CAMPAIGN });
    return S;
  }

  // One half-year of ecology. Pure function of the numbers and this season's weather.
  function season(S) {
    const w = S.weather[S.clock];
    const spring = S.season === 0;
    const cap = S.meadow * P.perMeadow;
    let F = S.forage;
    // Meadow regrowth: logistic toward the capacity the meadow's health allows.
    F += (spring ? 1.0 : 0.15) * w.grow * F * (1 - F / Math.max(1, cap));
    F = clamp(F, 30, Math.max(30, cap));
    const standing = F;
    // Deer eat (hay only helps in winter and never feeds the meadow).
    const need = S.deer * P.forageEach;
    const reach = P.grazable * F;
    const hay = S.fed * P.hay;
    const grazed = Math.min(need, reach);
    const eaten = Math.min(need, grazed + hay);
    F -= grazed;
    const food = need > 0 ? eaten / need : 1;
    const pressure = grazed / Math.max(1, standing);
    let meadow = S.meadow;
    if (pressure > P.damageAbove) meadow -= Math.round(40 * (pressure - P.damageAbove));
    else if (pressure < P.healBelow) meadow += spring ? 3 : 1;
    meadow = clamp(meadow, 0, 100);
    // Wolves hunt: type II functional response; deep snow makes deer easier to catch.
    const perWolf = P.killMax * S.deer / (S.deer + P.killHalf) * (1 + 0.15 * w.snow);
    const kills = Math.min(Math.round(S.wolves * perWolf), Math.floor(S.deer * 0.5));
    // Deer: fawns are 10% of the growing-season forage eaten (K2); hunger and snow kill in winter.
    // Hay the herd did not need to survive puts does in condition: 10% of it becomes extra fawns next spring.
    const bonus = spring ? 0 : Math.round(P.efficiency * Math.max(0, Math.min(hay, grazed + hay - need)));
    const fawns = spring ? Math.round(P.efficiency * eaten) + S.bonus : 0;
    const starved = Math.round(S.deer * (1 - food) * (spring ? 0.2 : 0.45 + 0.12 * w.snow));
    const aged = Math.round(S.deer * (spring ? 0.04 : 0.06 + 0.02 * w.snow));
    const deer = Math.max(0, S.deer + fawns - kills - starved - aged);
    // Wolves: pups are 10% of the deer biomass eaten (K2); a pack that cannot eat starves.
    const pups = spring ? Math.round(P.efficiency * kills * P.deerPerWolfMass) : 0;
    const fedEach = S.wolves ? kills / S.wolves : 0;
    const hungry = Math.round(S.wolves * clamp((2 - fedEach) / 2, 0, 1) * 0.45);
    const wolfAged = Math.round(S.wolves * 0.1);
    const wolves = Math.max(0, S.wolves + pups - hungry - wolfAged);
    return { deer, wolves, meadow, forage: Math.round(F), fawns, kills, starved: starved + aged, pups,
      wolfLost: hungry + wolfAged, bonus, pressure: Math.round(pressure * 100), food: Math.round(food * 100), hay };
  }

  function causeOf(S) {
    if (S.deer < P.deerFloor) return 'deer';
    if (S.wolves < P.wolfFloor) return 'wolves';
    if (S.meadow < P.meadowFloor) return 'meadow';
    return '';
  }

  const ACTIONS = {
    'cull-deer': { at: 'herd', ok: (S) => S.deer >= 30 },
    'cull-wolf': { at: 'pack', ok: (S) => S.wolves >= 5 && S.collar === 0 },
    'release-wolf': { at: 'crate', ok: (S) => S.stock > 0 },
    'feed-deer': { at: 'barn', ok: (S) => S.season === 1 && S.fed === 0 && S.meadow > P.meadowFloor + P.hayTrample },
    'restore-meadow': { at: 'meadow', ok: (S) => S.meadow <= 94 },
  };
  const cullSize = (S) => Math.max(6, Math.round(S.deer * 0.15));

  function actions(S) {
    const out = [];
    if (S.ap > 0) for (const [id, a] of Object.entries(ACTIONS)) if (a.ok(S) && !S.used.includes(id)) out.push({ id, at: a.at });
    out.push({ id: 'end-season', idle: true });
    return out;
  }

  // Immediate, previewable effect of each ranger action on the three meters.
  function effect(S, id) {
    if (id === 'cull-deer') return { deer: -cullSize(S) };
    if (id === 'cull-wolf') return { wolves: -2 };
    if (id === 'release-wolf') return { wolves: 2 };
    if (id === 'restore-meadow') return { meadow: Math.min(6, 100 - S.meadow) };
    if (id === 'feed-deer') return { meadow: -P.hayTrample };
    return {};
  }

  function apply(S, a) {
    S.events = [];
    if (a.idle) {
      const r = season(S);
      S.last = { ...r, clock: S.clock, weather: S.weather[S.clock] };
      S.events.push({ kind: 'season', fawns: r.fawns, kills: r.kills, pups: r.pups });
      if (r.kills > 0) S.events.push({ kind: 'hunt', n: r.kills });
      if (r.starved > S.deer * 0.12) S.events.push({ kind: 'hunger', n: r.starved });
      if (r.meadow < S.meadow) S.events.push({ kind: 'overgrazed', n: S.meadow - r.meadow });
      S.deer = r.deer; S.wolves = r.wolves; S.meadow = r.meadow; S.forage = r.forage; S.bonus = r.bonus;
      S.clock += 1; S.season = S.clock % 2; S.year = Math.floor(S.clock / 2) + 1;
      S.ap = AP; S.fed = 0; S.used = []; S.collar = Math.max(0, S.collar - 1);
      // A neighbouring reserve offers a wolf pair each spring from year two (at most two waiting).
      if (S.season === 0 && S.clock >= 2 && S.stock < 2) { S.stock += 1; S.events.push({ kind: 'offer' }); }
      S.history.push([S.deer, S.wolves, S.meadow]);
      S.pressure = pressureOf(S);
      S.cause = causeOf(S);
      if (S.cause) S.events.push({ kind: 'collapse', what: S.cause });
      else if (S.clock >= total(S)) S.events.push({ kind: 'charter' });
      S.line = S.cause ? `lost-${S.cause}` : S.clock >= total(S) ? 'won' : lineFor(S, r);
      return;
    }
    S.ap -= 1;
    S.used.push(a.id);
    const d = effect(S, a.id);
    if (a.id === 'cull-deer') S.deer += d.deer;
    if (a.id === 'cull-wolf') S.wolves += d.wolves;
    if (a.id === 'release-wolf') { S.wolves += d.wolves; S.stock -= 1; S.collar = 2; }
    if (a.id === 'feed-deer') { S.fed = 1; S.meadow += d.meadow; }
    if (a.id === 'restore-meadow') { S.meadow += d.meadow; S.forage += d.meadow * 10; }
    S.events.push({ kind: a.id });
    S.line = `did-${a.id}`;
  }

  // Which NPC line the season's ecology prompts (message keys only).
  function lineFor(S, r) {
    if (S.events.some((e) => e.kind === 'overgrazed')) return 'warn-graze';
    if (r.wolfLost > r.pups && r.wolfLost >= 2) return 'warn-pack';
    if (r.kills > r.fawns && S.season === 0) return 'warn-wave';
    if (S.deer > deerCap(S.meadow)) return 'warn-herd';
    return S.season === 0 ? 'spring' : 'autumn';
  }

  function status(S) {
    if (S.cause) return 'lost';
    if (S.clock >= total(S)) return 'won';
    return 'playing';
  }

  // Margin of each meter above its floor, 0..1, and how far the herd sits from the meadow's line.
  function health(S) {
    const cap = deerCap(S.meadow);
    const deerOk = clamp((S.deer - P.deerFloor) / 40, 0, 1) * clamp(1 - Math.max(0, S.deer - cap) / Math.max(20, cap), 0, 1);
    const wolfOk = clamp((S.wolves - P.wolfFloor) / 5, 0, 1) * clamp(1 - Math.max(0, S.wolves * 10 - S.deer) / Math.max(40, S.deer), 0, 1);
    const meadowOk = clamp((S.meadow - P.meadowFloor) / 45, 0, 1);
    return Math.min(deerOk, wolfOk, meadowOk);
  }
  function progress(S) {
    if (status(S) === 'won') return 1;
    return 0.75 * (S.clock / total(S)) + 0.25 * health(S);
  }

  // K tags: an action acts out a misconception (violate) or applies the rule (follow).
  function tags(S, a) {
    const cap = deerCap(S.meadow);
    if (a.id === 'cull-wolf') return [S.wolves * 10 <= S.deer ? 'K1:violate' : 'K1:follow'];
    if (a.id === 'release-wolf') return [(S.wolves + 2) * 10 > S.deer ? 'K2:violate' : 'K2:follow'];
    if (a.id === 'feed-deer') return [S.deer >= 0.7 * cap ? 'K3:violate' : 'K3:follow'];
    if (a.id === 'cull-deer') return S.deer > cap ? ['K3:follow'] : [];
    return [];
  }

  // Beats follow the year: the return of the pack, the boom, the dry years, the long winter.
  function phase(S) {
    const f = Math.min(S.clock, total(S) - 1) / total(S);
    return f < 0.2 ? 'return' : f < 0.5 ? 'boom' : f < 0.8 ? 'dry-years' : 'long-winter';
  }

  // Campaign pressure for the difficulty curve: how hard this season's weather pushes, 0..1.
  function pressureOf(S) {
    const w = S.weather[Math.min(S.clock, total(S) - 1)];
    return Math.round(clamp((w.dry ? 0.5 : (1.2 - w.grow) * 0.6) + w.snow * 0.22, 0, 1) * 100) / 100;
  }

  function observe(S) {
    const w = S.weather[Math.min(S.clock, total(S) - 1)];
    return {
      year: S.year, season: S.season ? 'autumn' : 'spring', seasonsLeft: Math.max(0, total(S) - S.clock),
      deer: S.deer, wolves: S.wolves, meadow: S.meadow, forage: S.forage, meadowFeeds: deerCap(S.meadow),
      rangerDays: S.ap, wolfPairs: S.stock, hay: S.fed,
      forecast: { grow: w.grow, snow: w.snow, dry: !!w.dry },
      trend: S.history.map(([d, wv, m]) => [d, wv, m]),
    };
  }

  window.GAME_RULES = {
    P, PROFILES, init, actions, apply, status, progress, tags, phase, season, effect, deerCap, cullSize, causeOf,
    pressureOf,
    env: {
      observe,
      task({ difficulty }) {
        return { ...PROFILES[clamp(difficulty, 0, 3)], level: clamp(difficulty, 0, 3) };
      },
      setup(S, { spec }) { build(S, spec); S.ap = AP; },
      reward(S) {
        const st = status(S);
        return st === 'won' ? 1 : st === 'lost' ? -1 : 0;
      },
      verify(S) {
        const outcome = status(S);
        return { success: outcome === 'won', outcome, score: S.clock + (outcome === 'won' ? total(S) : 0),
          metrics: { seasons: S.clock, deer: S.deer, wolves: S.wolves, meadow: S.meadow } };
      },
      counterfactual(S) {
        // Future weather beyond the visible forecast is private to the scenario.
        const later = (i) => i > S.clock;
        return [
          { ...S, noise: S.noise.map((x, i) => Math.round((1 - x) * 1000) / 1000) , weather: S.weather.map((w, i) => (later(i) ? { ...w, grow: w.snow ? w.grow : 0.6, snow: w.snow ? 3 : 0, dry: w.snow ? 0 : 1 } : w)) },
          { ...S, _rng: (S._rng ^ 1) >>> 0, weather: S.weather.map((w, i) => (later(i) ? { ...w, snow: w.snow ? 0 : 0, grow: 1.2, dry: 0 } : w)) },
        ];
      },
    },
  };
})();
