// Auntie Chen’s Pills uses deterministic rules. The kernel supplies the seeded random generator.
//
// Pharmacokinetic model (one compartment, IV bolus, first-order elimination):
//   a dose of D mg raises the level by D / Vd                      (Vd = vdPerKg × weight)
//   every hour the level is multiplied by exp(-k),   k = ln 2 / t½  (first-order elimination)
//   renal impairment scales k by (1 - fe) + fe × CrCl / 100        (Dettli fractional method)
// One nurse, one med round per hour: every action spends exactly one hour.
(() => {
  const LN2 = Math.log(2);
  const BEDS = 4;
  const HEARTS = 3;
  const SEVERE = 1.5;        // peak above 1.5 × ceiling costs a heart at once
  const GRACE = 2;           // two hours out of the band are tolerated; the third costs a heart
  const HEAL = 4;            // four steady hours in the band give one heart back
  const IMPAIRED = 50;       // CrCl (mL/min) below which kidneys count as impaired
  const SLOW = 8;            // effective half-life (h) at which a loading dose is required

  // Fictional drugs; parameters follow real archetypes (see design/knowledge.json).
  // Each drug comes in three ward sizes: a small top-up vial and the regular vial (fixed mg), and a
  // weight-based loading dose (mg/kg) that pharmacy prepares to fill the band in one go.
  const DRUGS = {
    calm: { halfLife: 6, renal: 0.1, lo: 10, hi: 20, vials: [150, 350], loadPerKg: 12, vdPerKg: 0.8 },
    cardo: { halfLife: 20, renal: 0.3, lo: 10, hi: 20, vials: [100, 250], loadPerKg: 12, vdPerKg: 0.8 },
    reno: { halfLife: 3, renal: 0.9, lo: 8, hi: 16, vials: [100, 300], loadPerKg: 7.8, vdPerKg: 0.6 },
    aira: { halfLife: 4, renal: 0.1, lo: 10, hi: 16, vials: [100, 160], loadPerKg: 7.5, vdPerKg: 0.5 },
    mild: { halfLife: 2, renal: 0.1, lo: 5, hi: 25, vials: [120, 240], loadPerKg: 12, vdPerKg: 0.8 },
  };
  const SIZES = [1, 2, 3];   // 1 small · 2 regular · 3 loading
  const DRUG_IDS = Object.keys(DRUGS);
  const LOOKS = 6;

  const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
  const kOf = (p) => (LN2 / DRUGS[p.drug].halfLife) * ((1 - DRUGS[p.drug].renal) + DRUGS[p.drug].renal * Math.min(100, p.crcl) / 100);
  const halfLifeOf = (p) => LN2 / kOf(p);
  const doseMg = (p, size) => size === 3 ? Math.round(DRUGS[p.drug].loadPerKg * p.weight) : DRUGS[p.drug].vials[size - 1];
  const riseOf = (p, size) => doseMg(p, size) / (DRUGS[p.drug].vdPerKg * p.weight);
  // The ward's standard order is written for normal kidneys: the regular dose, every time the
  // level would fall from ceiling to floor.
  const stdEvery = (p) => Math.max(1, Math.round(DRUGS[p.drug].halfLife * Math.log2(DRUGS[p.drug].hi / DRUGS[p.drug].lo)));
  const impaired = (p) => p.crcl < IMPAIRED && DRUGS[p.drug].renal >= 0.5;

  // Scenario per difficulty. Roles: who arrives when, on which drug, with which kidneys.
  function scenario(difficulty, t) {
    const jitter = () => t.int(0, 1);
    const weight = (lo = 55, hi = 95) => t.int(lo, hi);
    const look = () => t.int(0, LOOKS - 1);
    if (difficulty === 1) {
      return { hours: 12, minTir: 0.7, roster: [
        { role: 'steady', drug: 'mild', at: 0, level: t.int(10, 14), weight: weight(), crcl: t.int(90, 120), look: look() },
      ] };
    }
    const roster = [
      { role: 'steady', drug: 'calm', at: 0, level: t.int(11, 12), weight: weight(65, 95), crcl: t.int(85, 120), look: look() },
      { role: 'loading', drug: 'cardo', at: 3 + jitter(), level: 0, weight: weight(), crcl: t.int(80, 110), look: look(), acute: true },
      { role: 'kidney', drug: 'reno', at: 10 + jitter(), level: 0, weight: weight(), crcl: t.int(20, 35), look: look() },
      { role: 'narrow', drug: 'aira', at: 16 + jitter(), level: 0, weight: weight(65, 90), crcl: t.int(85, 120), look: look() },
    ];
    if (difficulty === 2) return { hours: 24, minTir: 0.6, roster };
    if (difficulty === 3) {
      roster[2].crcl = t.int(12, 22);
      roster[3].at = 13 + jitter();
      return { hours: 24, minTir: 0.65, roster };
    }
    roster[1].at = 2;
    roster[2].crcl = t.int(10, 18);
    roster[2].at = 8 + jitter();
    roster[3].at = 12 + jitter();
    return { hours: 24, minTir: 0.7, roster };
  }

  function admit(S) {
    for (const p of S.waiting) {
      if (p.at !== S.hour || S.beds[p.bed]) continue;
      S.beds[p.bed] = { ...p, hearts: HEARTS, out: 0, steady: 0, since: -1, doses: 0, inHours: 0, hoursHere: 0,
        mood: 'arrive', trace: [round(p.level, 2)] };
      S.events.push({ kind: 'arrive', bed: p.bed });
    }
    S.waiting = S.waiting.filter((p) => !S.beds[p.bed]);
  }

  function build(S, spec) {
    S.hours = spec.hours;
    S.minTir = spec.minTir;
    S.beds = Array.from({ length: BEDS }, () => null);
    // Every patient on the ward is a different person: a repeated look moves to the next free one.
    const used = new Set();
    S.waiting = spec.roster.map((p, bed) => {
      let look = p.look;
      while (used.has(look)) look = (look + 1) % LOOKS;
      used.add(look);
      return { ...p, look, bed };
    });
    S.hour = 0;
    S.inHours = 0;
    S.patientHours = 0;
    S.crash = -1;
    S.events = [];
    S.history = [];
    admit(S);
  }

  function presentBeds(S) { return S.beds.filter(Boolean); }

  function tir(S) { return S.patientHours ? S.inHours / S.patientHours : 1; }

  // Domain-derived workload: how many med rounds per hour the present patients need to stay in
  // the band (sum of 1 / longest safe interval). Used as the turn-pressure curve.
  function load(S) {
    let need = 0;
    for (const p of presentBeds(S)) {
      const d = DRUGS[p.drug];
      need += 1 / Math.max(1, halfLifeOf(p) * Math.log2(d.hi / d.lo));
    }
    return round(Math.min(1, need), 4);
  }

  const RULES = {
    init(seed, t) {
      const S = { difficulty: 2 };
      build(S, scenario(2, t));
      S.pressure = load(S);
      return S;
    },

    actions(S) {
      const acts = [];
      for (const p of presentBeds(S)) {
        for (const size of SIZES) acts.push({ id: `dose-${p.bed}-${size}`, type: 'dose', bed: p.bed, size });
      }
      acts.push({ id: 'wait', idle: true, type: 'wait' });
      return acts;
    },

    apply(S, a) {
      S.events = [];
      const dosed = a.id === 'wait' ? null : S.beds[a.bed];
      if (dosed) {
        dosed.level = round(dosed.level + riseOf(dosed, a.size));
        dosed.since = 0;
        dosed.doses += 1;
        S.events.push({ kind: 'dose', bed: dosed.bed, size: a.size });
      }
      const hourLog = { hour: S.hour, action: a.id, beds: [] };
      for (const p of presentBeds(S)) {
        const d = DRUGS[p.drug];
        const peak = p.level;
        p.level = round(p.level * Math.exp(-kOf(p)));
        const trough = p.level;
        if (p !== dosed && p.since >= 0) p.since += 1;
        else if (p === dosed) p.since = 1;
        const high = peak > d.hi;
        const severe = peak > d.hi * SEVERE;
        const low = trough < d.lo;
        const good = !high && !low;
        let lost = 0;
        p.hoursHere += 1;
        S.patientHours += 1;
        if (good) {
          p.inHours += 1;
          S.inHours += 1;
          p.out = 0;
          p.steady += 1;
          if (p.steady >= HEAL && p.hearts < HEARTS) { p.hearts += 1; p.steady = 0; S.events.push({ kind: 'heal', bed: p.bed }); }
        } else {
          p.out += 1;
          p.steady = 0;
          if (severe) lost += 1;
          // An acute patient below the floor is untreated: every hour costs a heart.
          if (p.out > GRACE || (low && p.acute)) lost += 1;
        }
        lost = Math.min(lost, p.hearts);
        p.hearts -= lost;
        p.mood = severe ? 'severe' : high ? 'high' : low ? 'low' : 'good';
        p.trace.push(round(trough, 2));
        if (p.trace.length > 30) p.trace.shift();
        if (lost) S.events.push({ kind: 'harm', bed: p.bed, hearts: p.hearts });
        if (high) S.events.push({ kind: severe ? 'severe' : 'high', bed: p.bed });
        else if (low) S.events.push({ kind: 'low', bed: p.bed });
        hourLog.beds.push({ bed: p.bed, peak: round(peak, 2), trough: round(trough, 2), mood: p.mood });
        if (p.hearts <= 0 && S.crash < 0) S.crash = p.bed;
      }
      S.history.push(hourLog);
      if (S.history.length > 30) S.history.shift();
      S.hour += 1;
      if (S.crash >= 0) S.events.push({ kind: 'crash', bed: S.crash });
      else if (S.hour < S.hours) admit(S);
      else S.events.push({ kind: tir(S) >= S.minTir ? 'morning' : 'chart' });
      S.pressure = load(S);
    },

    status(S) {
      if (S.crash >= 0) return 'lost';
      if (S.hour >= S.hours) return tir(S) >= S.minTir ? 'won' : 'lost';
      return 'playing';
    },

    progress(S) {
      const beds = presentBeds(S);
      const hearts = beds.length ? beds.reduce((n, p) => n + p.hearts, 0) / (HEARTS * beds.length) : 1;
      const worst = beds.length ? Math.min(...beds.map((p) => p.hearts)) / HEARTS : 1;
      return 0.35 * (S.hour / S.hours) + 0.35 * Math.min(1, tir(S) / Math.max(0.01, S.minTir + 0.15)) + 0.15 * hearts + 0.15 * worst;
    },

    phase(S) {
      if (S.difficulty === 1) return S.hour < 2 ? 'settle' : 'load';
      if (S.hour < 2) return 'settle';
      if (S.hour < 10) return 'load';
      if (S.hour < 16) return 'kidney';
      return 'night';
    },

    // Knowledge tags (design/knowledge.json):
    //  K1 a new dose adds to the drug still in the blood (first-order elimination, half-life)
    //  K2 a slow drug needs a loading dose; the regular dose takes 4–5 half-lives to build up
    //  K3 weak kidneys slow a renally cleared drug: same loading dose, fewer or smaller refills
    tags(S, a) {
      if (a.id === 'wait') {
        // Waiting while a slow-drug patient sits below the floor acts out "it will build up".
        const beds = presentBeds(S);
        const tags = beds.some((p) => p.level < DRUGS[p.drug].lo && halfLifeOf(p) >= SLOW) ? ['K2:violate'] : [];
        // Compare an in-band reading with the game's next hourly reading.
        const inBand = beds.filter(p => p.level >= DRUGS[p.drug].lo && p.level <= DRUGS[p.drug].hi);
        if (inBand.length) tags.push(inBand.some(p => round(p.level * Math.exp(-kOf(p))) < DRUGS[p.drug].lo)
          ? 'K4:violate' : 'K4:follow');
        return tags;
      }
      const p = S.beds[a.bed];
      if (!p) return [];
      const d = DRUGS[p.drug];
      const rise = riseOf(p, a.size);
      const post = p.level + rise;
      const tags = [];
      if (p.drug === 'aira') {
        const peak = round(post);
        tags.push(peak <= d.hi && round(peak * Math.exp(-kOf(p))) >= d.lo ? 'K5:follow' : 'K5:violate');
      }
      if (rise <= d.hi && post > d.hi) tags.push('K1:violate');
      else if (p.level > 0 && post >= d.lo && post <= d.hi) tags.push('K1:follow');
      if (p.level < d.lo && halfLifeOf(p) >= SLOW) {
        if (post < d.lo) tags.push('K2:violate');
        else if (post <= d.hi) tags.push('K2:follow');
      }
      if (impaired(p) && p.since >= stdEvery(p) && p.level >= d.lo && a.size >= 2) tags.push('K3:violate');
      else if (impaired(p) && p.since >= stdEvery(p) && p.level < d.lo && post <= d.hi) tags.push('K3:follow');
      return tags;
    },

    // Helpers shared with the view and the policies (pure functions of state).
    info: { DRUGS, SIZES, HEARTS, SEVERE, GRACE, HEAL, IMPAIRED, SLOW, kOf, halfLifeOf, riseOf, doseMg, stdEvery, impaired, tir, load },

    env: {
      observe(S) {
        return {
          hour: S.hour,
          hours: S.hours,
          minTir: S.minTir,
          tir: round(tir(S), 4),
          beds: S.beds.map((p) => p ? {
            present: true, drug: p.drug, level: p.level, lo: DRUGS[p.drug].lo, hi: DRUGS[p.drug].hi,
            halfLife: DRUGS[p.drug].halfLife, renal: DRUGS[p.drug].renal, doses: [1, 2, 3].map((size) => doseMg(p, size)),
            vdPerKg: DRUGS[p.drug].vdPerKg, weight: p.weight, crcl: p.crcl, hearts: p.hearts, out: p.out,
            since: p.since, acute: !!p.acute,
          } : {
            present: false, drug: 'none', level: 0, lo: 0, hi: 0, halfLife: 0, renal: 0, doses: [0, 0, 0], vdPerKg: 0,
            weight: 0, crcl: 0, hearts: 0, out: 0, since: -1, acute: false,
          }),
        };
      },
      reward(S) {
        // Small shaping per hour (share of patients in the band), then the verifier at the end.
        const last = S.history[S.history.length - 1];
        const share = last && last.beds.length ? last.beds.filter((b) => b.mood === 'good').length / last.beds.length : 0;
        const st = RULES.status(S);
        return round(0.05 * share + (st === 'won' ? 1 : st === 'lost' ? -1 : 0), 4);
      },
      task({ difficulty }, random) {
        return { difficulty, salt: Math.floor(random() * 1e9) };
      },
      setup(S, { spec }) {
        const t = rngTools(spec.salt);
        S.difficulty = spec.difficulty;
        build(S, scenario(spec.difficulty, t));
        S.pressure = load(S);
      },
      verify(S) {
        const outcome = RULES.status(S);
        if (outcome === 'playing') return null;
        return { success: outcome === 'won', outcome, score: round(tir(S), 4),
          metrics: { tir: round(tir(S), 4), hour: S.hour, crash: S.crash } };
      },
      counterfactual(S) {
        // Patients who have not arrived yet are hidden: change them and the RNG, keep the present.
        const vary = (f) => ({ ...S, waiting: S.waiting.map(f) });
        const rng = { ...S, _rng: (S._rng ^ 0x9e3779b9) >>> 0 };
        if (!S.waiting.length) return [rng];
        return [
          rng,
          vary((p) => ({ ...p, weight: p.weight >= 75 ? p.weight - 15 : p.weight + 15 })),
          vary((p) => ({ ...p, crcl: p.crcl >= 50 ? 25 : 100, level: p.level + 3 })),
          vary((p) => ({ ...p, look: (p.look + 1) % LOOKS })),
        ];
      },
    },
  };

  // Deterministic stand-alone RNG for task setup (same mulberry32 as the kernel).
  function rngTools(seed) {
    let a = (seed >>> 0) || 1;
    const rand = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return { rand, int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)) };
  }

  RULES.info.DRUG_IDS = DRUG_IDS;
  window.GAME_RULES = RULES;
})();
