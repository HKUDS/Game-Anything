// Tomorrow's Sky: pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
// The season is a hidden synoptic timeline (fronts, highs, humid nights, unstable days) laid out
// hour by hour. The player sees today's sky, barograph, wind, humidity and the telegraph, then
// hoists tomorrow's forecast. Tomorrow's real weather comes from the same timeline.
// Sources for every rule are in design/knowledge.json.
(() => {
  const CATS = ['sun', 'cloud', 'rain', 'storm', 'fog'];
  const TEMPS = ['warmer', 'same', 'cooler'];
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const SLOTS = [8, 13, 18];
  const GENERA = ['Ci', 'Cs', 'As', 'Ns', 'Sc', 'Cu', 'Cg', 'Cb', 'St'];
  const EVENTS = ['hay', 'laundry', 'sports', 'kite'];
  const OWNER = { hay: 'bao', laundry: 'mei', sports: 'lin', kite: 'doudou' };

  // Difficulty tiers. Tier 3 is the default game a person plays.
  const TIERS = {
    1: { days: 6, start: 10, target: 1, wire: 1, sf: [0.9, 1.05], big: 0, blocks: ['front'], practice: true },
    2: { days: 8, start: 8, target: 12, wire: 1, sf: [0.85, 1.15], big: 1, blocks: ['front', 'humid', 'convect'] },
    3: { days: 16, start: 6, target: 24, wire: 0.6, sf: [0.8, 1.25], big: 3, blocks: ['front', 'humid', 'convect', 'humid', 'convect', 'front'] },
    4: { days: 16, start: 4, target: 34, wire: 0.3, sf: [0.75, 1.35], big: 4, blocks: ['front', 'cold', 'humid', 'convect', 'cold', 'humid', 'convect', 'front'] },
  };
  const DEFAULT_TIER = 3;

  // ---------- season generation (hidden) ----------
  function genSeason(t, tierId) {
    const tier = TIERS[tierId];
    const N = tier.days + 4;                     // day 0 (yesterday) … days+3 (look-ahead for the telegraph)
    const flav = Array(N).fill('dry');
    const fogNo = Array(N).fill(0);              // 1: a humid evening that stays clear (breeze at night)
    const sys = [];
    // Short blocks (fog night, convective build-up, lone cold front) are shuffled; the first warm
    // front lands second or third so every season meets each sign inside its playable days.
    const fronts = tier.blocks.filter((b) => b === 'front');
    const pool = tier.blocks.filter((b) => b !== 'front');
    for (let i = pool.length - 1; i > 0; i--) { const j = t.int(0, i); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    if (fronts.length) pool.splice(tierId >= 3 ? Math.min(pool.length, t.int(1, 2)) : t.int(0, Math.min(1, pool.length)), 0, fronts.shift());
    // A second warm front arrives late in the season, before the last short blocks.
    for (const f of fronts) pool.splice(Math.max(0, pool.length - 2), 0, f);
    // The opening two days are a settled high: the first decision is a readable one.
    let d = 3;
    const sf = () => Math.round((tier.sf[0] + t.rand() * (tier.sf[1] - tier.sf[0])) * 100) / 100;
    while (d < N) {
      const block = pool.length ? pool.shift() : t.pick(['dry', 'humid', 'front', 'convect', 'dry']);
      if (block === 'front') {
        const r = d + 2;                         // rain day
        const s = { kind: 'wc', sf: sf(), amp: 0.9 + t.int(0, 4) / 10, tw: 24 * r + 10 + t.int(-3, 3) };
        const slow = t.chance(0.7);
        s.tc = slow ? 24 * (r + 1) + 13 + t.int(-2, 3) : s.tw + 12 + t.int(0, 2);
        sys.push(s);
        for (let k = d; k <= (slow ? r + 1 : r) && k < N; k++) flav[k] = 'sys';
        d = (slow ? r + 2 : r + 1);
        if (d < N) flav[d] = 'post';
        d += 1;
      } else if (block === 'cold') {
        const st = d + 1;
        sys.push({ kind: 'c', sf: sf(), amp: 0.9 + t.int(0, 4) / 10, tw: null, tc: 24 * st + 13 + t.int(-2, 3) });
        flav[d] = 'sys'; if (st < N) flav[st] = 'sys';
        if (st + 1 < N) flav[st + 1] = 'post';
        d = st + 2;
      } else if (block === 'humid') {
        flav[d] = 'humid';
        fogNo[d] = t.chance(0.12) ? 1 : 0;
        if (d + 1 < N) flav[d + 1] = fogNo[d] ? 'dry' : 'fogday';
        d += 2;
      } else if (block === 'convect') {
        flav[d] = 'build';
        if (d + 1 < N) flav[d + 1] = 'storm';
        d += 2;
      } else {
        flav[d] = t.chance(0.5) ? 'dry' : 'humid';
        if (flav[d] === 'humid') { fogNo[d] = 1; }
        d += 1;
      }
    }
    // A humid evening followed by a non-high day cannot fog: keep the flag honest.
    for (let k = 0; k < N - 1; k++) if (flav[k] === 'humid' && flav[k + 1] !== 'fogday') fogNo[k] = 1;
    return { N, flav, fogNo, sys };
  }

  // ---------- the hourly timeline ----------
  const lerpKeys = (keys, x) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (x <= keys[i][0]) { const [x0, y0] = keys[i - 1], [x1, y1] = keys[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return keys[keys.length - 1][1];
  };
  function sysWindow(s) { return [s.tw != null ? s.tw - 44 / s.sf : s.tc - 30, s.tc + 8]; }
  function systemAt(S, t) {
    for (const s of S.sea.sys) { const [a, b] = sysWindow(s); if (t >= a && t < b) return s; }
    return null;
  }
  const BASE_P = { dry: 1021, humid: 1023, fogday: 1024, build: 1017, storm: 1016, post: 1018, sys: 1020 };
  function pressure(S, t) {
    const flav = S.sea.flav;
    const dn = Math.floor((t - 12) / 24), f = (t - 12) / 24 - dn;
    const b0 = BASE_P[flav[Math.max(0, Math.min(flav.length - 1, dn))]];
    const b1 = BASE_P[flav[Math.max(0, Math.min(flav.length - 1, dn + 1))]];
    let p = b0 + (b1 - b0) * f;
    for (const s of S.sea.sys) {
      const keys = s.tw != null
        ? [[s.tw - 44 / s.sf, 0], [s.tw, -10 * s.amp], [s.tc, -14 * s.amp], [s.tc + 3, -8 * s.amp], [s.tc + 24, -2 * s.amp], [s.tc + 40, 0]]
        : [[s.tc - 30, 0], [s.tc, -9 * s.amp], [s.tc + 3, -4 * s.amp], [s.tc + 24, -1 * s.amp], [s.tc + 36, 0]];
      if (t > keys[0][0] && t < keys[keys.length - 1][0]) p += lerpKeys(keys, t);
    }
    return Math.round(p * 10) / 10;
  }
  // Regime label at hour t: drives clouds, wind, humidity and temperature.
  function regime(S, t) {
    const s = systemAt(S, t);
    if (s) {
      if (s.tw != null && t < s.tw + 1) {
        const D = (s.tw - t) * s.sf;
        if (D > 30) return 'ci';
        if (D > 16) return 'cs';
        if (D > 7) return 'as';
        if (D > 5) return 'ns';
        return 'rain';
      }
      if (t < s.tc - 4) return s.tw != null ? 'warm' : 'cfpre';
      if (t < s.tc - 1) return 'cfnear';
      if (t <= s.tc + 1) return 'cf';
      return 'cfpost';
    }
    const day = Math.floor(t / 24), h = t - 24 * day;
    const f = S.sea.flav[Math.min(day, S.sea.flav.length - 1)];
    if (f === 'fogday' && h >= 4 && h < 10) return 'fog';
    if (f === 'storm' && h >= 14 && h < 17) return 'tstorm';
    if (f === 'sys') return 'dry';        // hours of a system day before its cloud shield arrives
    return f;
  }
  // Observable weather at hour t.
  function wx(S, t) {
    const day = Math.floor(t / 24), h = t - 24 * day;
    const rg = regime(S, t);
    const sunUp = h >= 6 && h <= 18;
    let cl = [], cover = 0, pr = 'none', wd = 0, bf = 2, rh = 60;
    switch (rg) {
      case 'dry': cl = h >= 10 && h <= 17 ? ['Cu'] : []; cover = h >= 10 && h <= 17 ? 3 : (h >= 18 && h <= 19 ? 1 : 0); wd = 0; bf = h >= 18 ? 1 : 2; rh = h >= 10 && h <= 17 ? 50 : 72; break;
      case 'humid': {
        const clear = !S.sea.fogNo[day];
        cl = h >= 11 && h <= 16 ? ['Cu'] : []; cover = h >= 11 && h <= 16 ? 3 : 1;
        wd = 2; bf = h >= 17 ? (clear ? 0 : 2) : 1; rh = h >= 17 ? (clear ? 94 : 82) : 68; break;
      }
      case 'fogday': cl = h >= 11 && h <= 16 ? ['Cu'] : []; cover = h >= 11 && h <= 16 ? 2 : 1; wd = 3; bf = 2; rh = h >= 17 ? 78 : 62; break;
      case 'fog': cl = ['St']; cover = 8; pr = 'fog'; wd = 3; bf = 0; rh = 100; break;
      case 'build': cl = h < 11 ? [] : h < 15 ? ['Cu', 'Cg'] : ['Cu', 'Cg', 'Cb']; cover = h < 11 ? 1 : h < 15 ? 4 : 4; wd = 4; bf = 2; rh = 66; break;
      case 'storm': cl = h < 11 ? ['Cu'] : h < 14 ? ['Cu', 'Cg'] : ['Sc', 'Cu']; cover = h < 11 ? 2 : h < 14 ? 5 : 4; wd = 4; bf = 2; rh = 74; break;
      case 'tstorm': cl = ['Cb']; cover = 8; pr = 'thunder'; wd = 6; bf = 5; rh = 92; break;
      case 'post': cl = h >= 10 && h <= 17 ? ['Cu'] : []; cover = h >= 10 && h <= 17 ? 2 : 0; wd = 7; bf = h >= 17 ? 3 : 4; rh = 46; break;
      case 'ci': cl = ['Ci']; cover = 3; wd = 2; bf = 2; rh = 58; break;
      case 'cs': cl = ['Cs', 'Ci']; cover = 7; wd = 3; bf = 3; rh = 66; break;
      case 'as': cl = ['As']; cover = 8; wd = 3; bf = 4; rh = 76; break;
      case 'ns': cl = ['Ns']; cover = 8; wd = 3; bf = 4; rh = 88; break;
      case 'rain': cl = ['Ns']; cover = 8; pr = 'rain'; wd = 4; bf = 5; rh = 97; break;
      case 'warm': cl = ['Sc', 'Cu']; cover = 6; wd = 5; bf = 3; rh = 84; break;
      case 'cfpre': cl = ['Cu', 'Sc']; cover = 5; wd = 5; bf = 4; rh = 80; break;
      case 'cfnear': cl = ['Cg', 'Cb', 'Sc']; cover = 7; wd = 5; bf = 4; rh = 82; break;
      case 'cf': cl = ['Cb']; cover = 8; pr = 'thunder'; wd = 6; bf = 6; rh = 95; break;
      case 'cfpost': cl = ['Cu', 'Sc']; cover = 4; pr = t <= (systemAt(S, t)?.tc ?? 0) + 2 ? 'rain' : 'none'; wd = 7; bf = 5; rh = 70; break;
      default: cl = []; cover = 1;
    }
    const halo = cl.includes('Cs') && sunUp;
    return { rg, cl, cover, pr, wd, bf, rh, halo, p: pressure(S, t), temp: tempAt(S, t) };
  }
  // Daily maximum temperature from the regime at 14:00, with recovery after a cold front.
  const TMAX = { dry: 24, humid: 25, fogday: 23, fog: 23, build: 28, storm: 27, tstorm: 27, post: 18, ci: 23, cs: 23, as: 22, ns: 21, rain: 19, warm: 27, cfpre: 27, cfnear: 26, cf: 22, cfpost: 20 };
  function buildTmax(S) {
    const out = [];
    for (let d = 0; d < S.sea.N; d++) {
      const rg = regime(S, 24 * d + 14);
      let v = TMAX[rg];
      if (d > 0 && (rg === 'dry' || rg === 'humid' || rg === 'fogday') && out[d - 1] < v - 2) v = out[d - 1] + 3;
      out.push(v + S.sea.tj[d]);
    }
    return out;
  }
  function tempAt(S, t) {
    const day = Math.floor(t / 24), h = t - 24 * day;
    const tx = S.sea.tmax ? S.sea.tmax[Math.min(day, S.sea.N - 1)] : 22;
    const curve = Math.max(0, Math.sin(Math.PI * (h - 5) / 20));
    return Math.round(tx - 9 + 9 * curve);
  }
  function hourCat(w) {
    if (w.pr === 'thunder') return 'storm';
    if (w.pr === 'rain') return 'rain';
    if (w.pr === 'fog') return 'fog';
    return w.cover >= 7 ? 'cloud' : 'sun';
  }
  // A day's weather, judged over the town's daytime (06:00–18:00).
  function dayCat(S, day) {
    let thunder = 0, rain = 0, fog = 0, cloud = 0;
    for (let h = 6; h <= 18; h++) {
      const c = hourCat(wx(S, 24 * day + h));
      if (c === 'storm') thunder++; else if (c === 'rain') rain++; else if (c === 'fog') fog++; else if (c === 'cloud') cloud++;
    }
    if (thunder) return 'storm';
    if (rain >= 3) return 'rain';
    if (fog >= 2) return 'fog';
    return cloud >= 7 ? 'cloud' : 'sun';
  }
  function tempTrend(S, day) {
    const d = S.sea.tmax[day + 1] - S.sea.tmax[day];
    return d >= 2 ? 'warmer' : d <= -2 ? 'cooler' : 'same';
  }
  // Upstream and downstream towns. Weather in the westerlies travels west to east:
  // Westbrook's day is roughly our tomorrow, Eastfield's day is roughly our yesterday.
  function windowCat(S, from, to) {
    let thunder = 0, rain = 0, cloud = 0, n = 0;
    for (let t = from; t <= to; t++) {
      if (t < 0 || t >= 24 * S.sea.N) continue;
      const c = hourCat(wx(S, t)); n++;
      if (c === 'storm') thunder++; else if (c === 'rain') rain++; else if (c === 'cloud') cloud++;
    }
    if (thunder) return 'storm';
    if (rain >= 3) return 'rain';
    return cloud * 2 >= n ? 'cloud' : 'sun';
  }
  function telegraph(S, day) {
    if (!S.wire[day]) return { west: 'none', east: 'none' };
    const lag = S.lag[day];
    return {
      west: windowCat(S, 24 * day + 6 + lag, 24 * day + 18 + lag),
      east: windowCat(S, 24 * day + 6 - lag, 24 * day + 18 - lag),
    };
  }

  // ---------- what the forecaster can see today ----------
  const dialCat = (p) => (p >= 1015 ? 'sun' : p >= 1000 ? 'cloud' : p >= 985 ? 'rain' : 'storm');
  function today(S) {
    const d = S.day, t0 = 24 * d;
    const slots = SLOTS.map((h) => wx(S, t0 + h));
    const baro = [];
    for (let k = 8; k >= 0; k--) baro.push(Math.round(pressure(S, t0 + 18 - 3 * k) * 10));
    return { slots, baro, tele: telegraph(S, d), catToday: dayCat(S, d) };
  }
  // Rule readings from today's observations only. Each returns {reading, violate} or null.
  // Different tasks can share a season id and day. Derive the reading
  // directly from this state's weather, including after a reset or restore.
  function patterns(S) {
    const T = today(S);
    const ev = T.slots[2], mid = T.slots[1];
    const p18 = T.baro[8] / 10, p06 = T.baro[4] / 10, p15 = T.baro[7] / 10;
    const dp12 = p18 - p06, dp3 = p18 - p15;
    const out = {};
    const high = (w) => w.cl.some((g) => g === 'Ci' || g === 'Cs' || g === 'As');
    // K1: the warm-front cloud ladder (cirrus → cirrostratus halo → altostratus → nimbostratus).
    // Cirrus alone is only the first warning; the veil (Cs, often with a halo) or altostratus means rain.
    if (high(ev) && ev.pr === 'none' && dp12 <= -1.5 && (ev.cl.includes('Cs') || (ev.cl.includes('As') && dp12 > -3))) {
      out.K1 = { reading: 'rain', violate: ['sun', 'cloud', 'fog'] };
    }
    // K2: the barometer's trend, not the words printed on its dial.
    const dial = dialCat(p18);
    if (dp12 <= -3 && dial === 'sun') out.K2 = { reading: 'wet', violate: ['sun', 'cloud', 'fog'] };
    else if (dp12 >= 3 && dial !== 'sun') out.K2 = { reading: 'sun', violate: ['rain', 'storm', 'fog'] };
    // K3: weather travels west to east; read the upstream town, not the downstream one.
    const { west, east } = T.tele;
    if (west !== 'none' && west !== east) out.K3 = { reading: west, violate: CATS.filter((c) => c !== west && (c === east || isWet(c) !== isWet(west))) };
    // K4: after a cold front passes (thunder, wind veers to W/NW, barometer rising) it clears and cools.
    const stormed = T.slots.some((w) => w.pr === 'thunder') || T.catToday === 'storm';
    if (stormed && (ev.wd === 6 || ev.wd === 7) && dp3 >= 0.5 && ev.bf >= 3) out.K4 = { reading: 'sun', violate: ['rain', 'storm', 'fog'] };
    // K7: clear, calm, humid evening under high pressure → radiation fog by morning.
    const fogSigns = ev.cover <= 2 && ev.bf === 0 && ev.rh >= 90 && p18 >= 1015 && dp12 > -1.5;
    if (fogSigns) out.K7 = { reading: 'fog', violate: ['sun', 'cloud', 'rain', 'storm'] };
    // K5: small flat fair-weather cumulus in a steady high → fair tomorrow.
    const fairCu = mid.cl.length === 1 && mid.cl[0] === 'Cu' && mid.cover <= 4 && !ev.cl.some((g) => g === 'Cg' || g === 'Cb' || g === 'Ci' || g === 'Cs');
    if (fairCu && Math.abs(dp12) < 2 && !stormed && !fogSigns) out.K5 = { reading: 'sun', violate: ['rain', 'storm', 'fog'] };
    // K6: cumulus towering into congestus/cumulonimbus by evening without a front → storms tomorrow.
    const tower = (mid.cl.includes('Cg') || ev.cl.includes('Cb')) && !stormed && Math.abs(dp12) < 2 && !high(ev);
    if (tower) out.K6 = { reading: 'storm', violate: ['sun', 'cloud', 'fog'] };
    return out;
  }
  const isWet = (c) => c === 'rain' || c === 'storm';
  const klass = (c) => (isWet(c) ? 'wet' : c === 'fog' ? 'fog' : 'dry');
  function skyScore(fc, act) {
    if (fc === act) return 2;
    if (!isWet(fc) && isWet(act)) return act === 'storm' ? -6 : -4;
    if (isWet(fc) && !isWet(act)) return -2;          // false alarm: the hay stays uncut, sports day is called off
    if (fc === 'rain' && act === 'storm') return -2;
    if (fc === 'storm' && act === 'rain') return -1;
    return act === 'fog' ? -3 : -1;                     // unforecast fog: lanes and the school road are dangerous
  }
  function tempScore(fc, act) {
    if (fc === act) return 1;
    if ((fc === 'warmer' && act === 'cooler') || (fc === 'cooler' && act === 'warmer')) return -1;
    return 0;
  }
  function grandpaCall(S) {
    const T = today(S);
    return T.slots[2].rh >= 85 ? 'rain' : T.catToday;
  }

  function setupSeason(S, t, tierId) {
    const tier = TIERS[tierId];
    S.tier = tierId; S.days = tier.days; S.target = tier.target; S.trust = tier.start; S.start = tier.start;
    S.sea = genSeason(t, tierId);
    S.sid = t.int(1, 2147483646);
    S.sea.tj = Array.from({ length: S.sea.N }, () => t.int(-1, 1));
    S.sea.tmax = null;
    S.sea.tmax = buildTmax(S);
    S.wire = Array.from({ length: S.sea.N }, (_, d) => (d <= 2 ? true : t.chance(tier.wire)));
    S.lag = Array.from({ length: S.sea.N }, () => 24 + t.int(-4, 4));
    const evs = [];
    for (let d = 0; d < S.sea.N; d++) evs.push({ kind: EVENTS[(d + t.int(0, 3)) % EVENTS.length], big: false });
    // Big days (double stakes) belong to the closing storm season: tomorrow's index runs past the
    // last practise day, so the climax beat carries the stakes the level plan promises.
    const bigPool = [];
    for (let d = Math.ceil(tier.days * 0.5) + 2; d <= tier.days + 1; d++) bigPool.push(d);
    for (let k = 0; k < tier.big && bigPool.length; k++) evs[bigPool.splice(t.int(0, bigPool.length - 1), 1)[0]].big = true;
    S.ev = evs;
  }

  window.GAME_RULES = {
    meta: { CATS, TEMPS, DIRS, SLOTS, GENERA, EVENTS, OWNER, TIERS },
    init(seed, t) {
      const S = { day: 1, stage: 'temp', ptemp: null, hits: 0, gHits: 0, history: [], events: [] };
      setupSeason(S, t, DEFAULT_TIER);
      return S;
    },
    actions(S) {
      if (S.stage === 'sky') {
        return [
          ...CATS.map((c) => ({ id: `fly-${c}`, at: `flag-${c}`, type: 'fly' })),
          { id: 'wait', idle: true },
        ];
      }
      return [
        { id: 'temp-warmer', at: 'pennant-warmer', type: 'temp' },
        { id: 'temp-cooler', at: 'pennant-cooler', type: 'temp' },
        { id: 'wait', idle: true },
      ];
    },
    apply(S, a) {
      S.events = [];
      if (S.stage === 'temp') {
        S.ptemp = a.idle ? 'same' : a.id.slice(5);
        S.stage = 'sky';
        S.events.push({ kind: 'pennant', temp: S.ptemp });
        return;
      }
      const temp = S.ptemp || 'same';
      const pick = a.idle ? dayCat(S, S.day) : a.id.slice(4);
      const d = S.day;
      const act = dayCat(S, d + 1), tact = tempTrend(S, d);
      const big = S.ev[d + 1].big ? 2 : 1;
      const ds = skyScore(pick, act) * big, dt = tempScore(temp, tact) * big;
      const g = grandpaCall(S);
      const P = patterns(S);
      const why = Object.keys(P).find((k) => P[k].reading === act || (P[k].reading === 'wet' && isWet(act))) || 'none';
      // A blown call (dry, wet or fog on the wrong side) costs the town's faith: trust halves
      // (except in the practice season, tier 1).
      const blown = klass(pick) !== klass(act), halved = blown && !TIERS[S.tier].practice, before = S.trust;
      S.trust = Math.max(0, Math.min(60, S.trust + ds + dt));
      if (halved) S.trust = Math.floor(S.trust / 2);
      if (pick === act) S.hits++;
      if (g === act) S.gHits++;
      const rec = { day: d + 1, fc: pick, lazy: !!a.idle, temp, act, tact, ds, dt, blown, halved, delta: S.trust - before, big: big > 1, ev: S.ev[d + 1].kind, grandpa: g, why, trust: S.trust };
      S.history.push(rec);
      S.events.push({ kind: 'reveal', ...rec });
      S.day += 1; S.stage = 'temp'; S.ptemp = null;
    },
    status(S) {
      if (S.trust <= 0) return 'lost';
      if (S.day > S.days) return S.trust >= S.target ? 'won' : 'lost';
      return 'playing';
    },
    progress(S) { return Math.max(0, Math.min(1, S.trust / (S.target + 10))); },
    phase(S) {
      if (S.day <= 2) return 'first-sky';
      if (S.day <= Math.ceil(S.days * 0.5)) return 'fronts';
      return 'storm-season';
    },
    tags(S, a) {
      if (a.idle && S.stage === 'temp') return [];
      const P = patterns(S);
      const out = [];
      if (S.stage === 'sky') {
        const c = a.idle ? dayCat(S, S.day) : a.id.slice(4);
        for (const [id, r] of Object.entries(P)) {
          const ok = r.reading === c || (r.reading === 'wet' && isWet(c));
          if (ok) out.push(`${id}:follow`);
          else if (r.violate.includes(c)) out.push(`${id}:violate`);
        }
      } else if (P.K4 && a.id === 'temp-cooler') out.push('K4:follow');
      return out;
    },
    // Pure helpers for the view and the tools (same bytes in browser and Node).
    wx, dayCat, tempTrend, klass, telegraph, today, patterns, pressure, dialCat, regime, skyScore, tempScore, grandpaCall,
    env: {
      observe(S) {
        const T = today(S);
        const slot = (w) => ({
          clouds: GENERA.map((g) => w.cl.includes(g)),
          cover: w.cover, halo: w.halo, precip: w.pr, windFrom: DIRS[w.wd], windForce: w.bf, humidity: w.rh, temp: w.temp,
        });
        return {
          day: S.day, days: S.days, trust: S.trust, target: S.target, stage: S.stage, pennant: S.ptemp || 'none',
          morning: slot(T.slots[0]), noon: slot(T.slots[1]), evening: slot(T.slots[2]),
          barograph: T.baro, westbrook: T.tele.west, eastfield: T.tele.east, todayWeather: T.catToday,
          tomorrowEvent: S.ev[S.day + 1].kind, bigDay: S.ev[S.day + 1].big,
        };
      },
      reward(S) {
        const last = S.events.find((e) => e.kind === 'reveal');
        let r = last ? (last.ds + last.dt) / 6 : 0;
        const st = window.GAME_RULES.status(S);
        if (st === 'won') r += 1; else if (st === 'lost') r -= 1;
        return r;
      },
      task({ difficulty }) {
        return { tier: difficulty };
      },
      setup(S, { spec, seed }, t) {
        const tools = t || makeTools(S);
        setupSeason(S, tools, spec.tier);
      },
      verify(S) {
        const outcome = window.GAME_RULES.status(S);
        if (outcome === 'playing') return null;
        return { success: outcome === 'won', outcome, score: S.trust, metrics: { hits: S.hits, days: S.history.length, grandpaHits: S.gHits } };
      },
      counterfactual(S) {
        // Change what happens after tomorrow's look-ahead window while keeping today's view.
        const horizon = 24 * (S.day + 2) + 8;
        const shift = (dh) => {
          const V = JSON.parse(JSON.stringify(S));
          for (const s of V.sea.sys) if (sysWindow(s)[0] > horizon) { s.tc += dh; if (s.tw != null) s.tw += dh; }
          for (let d = S.day + 4; d < V.sea.N; d++) if (V.sea.flav[d] === 'humid' || V.sea.flav[d] === 'dry') V.sea.flav[d] = V.sea.flav[d] === 'humid' ? 'dry' : 'humid';
          return V;
        };
        const variants = [{ ...S, seed: (S.seed ^ 1) >>> 0 }, { ...S, _rng: (S._rng ^ 1) >>> 0 }];
        const v = shift(6);
        variants.push(v);
        return variants;
      },
    },
  };
  // Fallback tools when a host calls setup without passing the kernel tools.
  function makeTools(S) {
    const rand = () => {
      S._rng = (S._rng + 0x6d2b79f5) >>> 0;
      let x = S._rng;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    return { rand, int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)), pick: (arr) => arr[Math.floor(rand() * arr.length)], chance: (p) => rand() < p };
  }
})();
