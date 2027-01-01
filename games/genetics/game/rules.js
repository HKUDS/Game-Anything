// What Will Bloom — pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
// Snapdragon-like plants carry three genes (sources in design/knowledge.json):
//   C colour  (incomplete dominance: CC red, Cc pink, cc ivory)                       K4
//   F petals  (F_ plain, ff frilly)  — linked to C, 10% recombination (10 map units)  K3
//   T height  (T_ tall,  tt dwarf)   — on another chromosome, assorts independently   K6
// Genome g = [c1, f1, c2, f2, t1, t2]; allele 1 = C / F / T, 0 = c / f / t.
// Homolog 1 is (g[0], g[1]), homolog 2 is (g[2], g[3]).
// Pot labels hold only what a breeder could know: phenotype, pedigree and progeny records.
// A label mask lists the possible counts of dominant alleles: bit0 = 0, bit1 = 1, bit2 = 2.
(() => {
  const POTS = 10;
  const KIDS = 4;            // seedlings raised from one cross
  const LINK = 0.1;          // C–F recombination fraction
  const TESTED = 4;          // all-dominant test-cross offspring before a label says "tested"
  const GROWOUT = 12;        // seeds the customer sows from a seed-line plant
  const STRIKES = 3;
  const BUSY = 40;           // bench chores (pick, drop, compost, deliver) per week before dusk

  const dom = (m) => (m & 6) !== 0 && (m & 1) === 0;          // shows the dominant trait for sure
  const bits = (n) => 1 << n;
  const phen = (g) => ({ c: g[0] + g[2], f: g[1] | g[3], t: g[4] | g[5] });
  const code = (g) => { const p = phen(g); return p.c * 4 + (p.f ? 0 : 2) + (p.t ? 0 : 1); };

  // ---- the season: every customer brings their own plants ----------------------------------
  // Stock plant: g, label masks for F and T, known C/F phase (0 unknown, 1 cis, 2 trans), name.
  function stockPlant(g, name, src, kF, kT, ph = 0, par = null) {
    return { g, name, src, kF, kT, ph, par };
  }
  const pureMask = (a, b) => bits(a + b);
  function pure(c, f, t, name, src = 'pure') {
    return stockPlant([c, f, c, f, t, t], name, src, pureMask(f, f), pureMask(t, t), 0);
  }

  function makeOrder(kind, t, { teach = false, weeks } = {}) {
    if (kind === 'pink') {
      const petal = t.int(0, 1);  // both parents share the petal form
      const tall = 1;
      const stock = [pure(1, petal, tall, 'ruby'), pure(0, petal, tall, 'snow')];
      if (t.chance(0.5)) stock.reverse();
      return { id: 'pink', who: 'florist', want: { c: 1, f: petal, t: -1 }, line: false,
        weeks: teach ? null : (weeks ?? 8), strikes: !teach, stock };
    }
    if (kind === 'dwarf') {
      const col = () => t.pick([[1, 1], [1, 0], [0, 0]]);
      const carrier = (name) => { const [a, b] = col(); const f = t.int(0, 1);
        return stockPlant([a, f, b, f, 1, 0], name, 'heir', pureMask(f, f), bits(1), 0); };
      const [a, b] = col();
      const stock = [carrier('may'), carrier('june'), stockPlant([a, 1, b, 1, 1, 1], 'tower', 'pure', 4, 4, 0)];
      shuffle(stock, t);
      return { id: 'dwarf', who: 'boy', want: { c: -1, f: -1, t: 0 }, line: true, weeks: weeks ?? null, strikes: false, stock };
    }
    if (kind === 'twins') {
      const red = t.chance(0.5);                       // red-frilly needs trans, ivory-frilly needs cis
      const tt = [1, 1];
      const cis = stockPlant([1, 1, 0, 0, ...tt], 'ada', 'twin', 2, 4, 1, [8, 2]);    // CF / cf: red smooth × ivory frilly
      const trans = stockPlant([1, 0, 0, 1, ...tt], 'ida', 'twin', 2, 4, 2, [10, 0]);  // Cf / cF: red frilly × ivory smooth
      const stock = [cis, trans];
      if (t.chance(0.5)) { stock.reverse(); stock[0].name = 'ada'; stock[1].name = 'ida'; }
      return { id: 'twins', who: 'twins', want: { c: red ? 2 : 0, f: 0, t: -1 }, line: false, weeks: weeks ?? 5, strikes: true, stock };
    }
    // seed line: tall plants of one colour that come true. The market plants are hybrids (Tt),
    // which their labels cannot tell: the breeder has to raise a pure one and prove it.
    const c = t.chance(0.5) ? 1 : 0;
    const f = t.int(0, 1);
    const cand = [0, 1].map((i) => stockPlant([c, f, c, f, 1, 0], ['oak', 'elm'][i], 'market', pureMask(f, f), 6, 0));
    const tc = 1 - c;
    const tester = stockPlant([tc, 1, tc, 1, 0, 0], 'pip', 'pure', 4, 1, 0);
    const stock = [...cand, tester];
    shuffle(stock, t);
    return { id: 'seed', who: 'merchant', want: { c: c * 2, f: -1, t: 1 }, line: true, weeks: weeks ?? 9, strikes: true, stock };
  }
  function shuffle(a, t) { for (let i = a.length - 1; i > 0; i--) { const j = t.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } }

  const SEASON = ['pink', 'dwarf', 'twins', 'seed'];

  function arrive(S) {
    const o = S.plan[S.oi];
    S.order = { id: o.id, who: o.who, want: o.want, line: o.line, strikes: o.strikes,
      due: o.weeks == null ? null : S.week + o.weeks, weeks: o.weeks };
    S.pots = Array(POTS).fill(null);
    S.sel = -1;
    restock(S);
    S.events.push({ kind: 'arrive', order: o.id, who: o.who });
  }
  function restock(S) {
    const o = S.plan[S.oi];
    o.stock.forEach((s, i) => { S.pots[o.slots?.[i] ?? i] = newPlant(S, { ...s, g: [...s.g] }, null); });
  }
  function newPlant(S, s, par) {
    const p = { id: S.nextId++, name: s.name || null, src: s.src || 'bred', g: s.g, kF: s.kF, kT: s.kT, ph: s.ph || 0,
      par: par ? par.map((q) => code(q.g)) : (s.par ? [...s.par] : null), gen: par ? Math.max(...par.map((q) => q.gen)) + 1 : 0,
      tF: 0, tT: 0, born: S.week };
    return p;
  }

  // ---- inheritance --------------------------------------------------------------------------
  function gamete(g, t, shuffled) {
    if (shuffled) return [t.int(0, 1), t.int(0, 1), t.int(0, 1)];
    const h = t.chance(0.5) ? 0 : 1;
    const cross = t.chance(LINK);
    const c = g[h * 2];
    const f = g[((cross ? 1 - h : h) * 2) + 1];
    const tt = t.chance(0.5) ? g[4] : g[5];
    return [c, f, tt];
  }
  function child(a, b, t, shuffled) {
    const x = gamete(a.g, t, shuffled), y = gamete(b.g, t, shuffled);
    return [x[0], x[1], y[0], y[1], x[2], y[2]];
  }
  // Label inference: what the child's pot label may say, from the parents' labels only.
  function kidMask(ma, mb, shown) {
    let m = 0;
    for (let i = 0; i < 3; i++) if (ma & bits(i)) for (let j = 0; j < 3; j++) if (mb & bits(j)) {
      const pa = [i === 0 ? 0 : 1, i === 2 ? 1 : 0], pb = [j === 0 ? 0 : 1, j === 2 ? 1 : 0];
      for (const x of new Set(pa)) for (const y of new Set(pb)) m |= bits(x + y);
    }
    return m & (shown ? 6 : 1);
  }
  // Progeny refinement: keep parent genotypes able to make every observed child phenotype.
  function refine(ma, mb, kids, self) {
    const can = (i, j) => kids.every((k) => (k ? (i > 0 || j > 0) : (i < 2 && j < 2)));
    let na = 0, nb = 0;
    for (let i = 0; i < 3; i++) if (ma & bits(i)) for (let j = 0; j < 3; j++) if (mb & bits(j)) {
      if (self && i !== j) continue;
      if (can(i, j)) { na |= bits(i); nb |= bits(j); }
    }
    return [na || ma, nb || mb];
  }
  const knownHomo = (p) => (p.kF === 1 || p.kF === 4) && phen(p.g).c !== 1;

  function breed(S, ia, ib, t) {
    const a = S.pots[ia], b = S.pots[ib];
    const shuffled = S.scenario === 'ablation';
    const empty = S.pots.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
    const n = Math.min(KIDS, empty.length);
    const kids = [];
    for (let k = 0; k < n; k++) {
      const g = child(a, b, t, shuffled);
      const pp = phen(g);
      const kid = newPlant(S, { g, name: null, src: 'bred',
        kF: kidMask(a.kF, b.kF, pp.f), kT: kidMask(a.kT, b.kT, pp.t),
        ph: 0 }, [a, b]);
      // Phase is known when both parents' C–F haplotypes are certain.
      if (knownHomo(a) && knownHomo(b) && pp.c === 1 && kid.kF === 2) {
        const ca = a.g[0], fa = a.kF === 4 ? 1 : 0;
        kid.ph = ca === fa ? 1 : 2;
      }
      S.pots[empty[k]] = kid;
      kids.push(empty[k]);
    }
    // progeny records refine both parents' labels
    const ks = kids.map((i) => phen(S.pots[i].g));
    for (const L of ['F', 'T']) {
      const key = `k${L}`, low = L.toLowerCase();
      const obs = ks.map((p) => p[low]);
      const [na, nb] = refine(a[key], b[key], obs, ia === ib);
      a[key] = na; if (ia !== ib) b[key] = nb;
      // test cross: partner is homozygous recessive, this plant shows the dominant trait
      for (const [p, q] of ia === ib ? [] : [[a, b], [b, a]]) {
        if (q[key] === 1 && p[key] & 4 && p[key] & 2) p[`t${L}`] += obs.length;
        if (q[key] === 1 && p[key] === 2) p[`t${L}`] = 0;
      }
    }
    S.events.push({ kind: 'cross', a: ia, b: ib, kids, wanted: kids.filter((i) => matches(S, S.pots[i])) });
  }

  // ---- order logic ---------------------------------------------------------------------------
  function matches(S, p) {
    const w = S.order.want, q = phen(p.g);
    return (w.c < 0 || w.c === q.c) && (w.f < 0 || w.f === q.f) && (w.t < 0 || w.t === q.t);
  }
  const proven = (p, L) => (L === 'F' ? p.kF : p.kT) === 4 || (L === 'F' ? p.tF : p.tT) >= TESTED;
  function provenLine(S, p) {
    const w = S.order.want;
    if (w.c === 1) return false;
    return (w.f !== 1 || proven(p, 'F')) && (w.t !== 1 || proven(p, 'T'));
  }
  function growOut(S, p, t) {
    if (S.scenario === 'ablation') return Array.from({ length: GROWOUT }, () => t.chance(0.5));
    return Array.from({ length: GROWOUT }, () => matches(S, { g: child(p, p, t, false) }));
  }

  // ---- knowledge tags (visible information only) ----------------------------------------------
  function needHap(S) {
    const w = S.order.want;
    return w.f === 0 && (w.c === 0 || w.c === 2) ? [w.c / 2, 0] : null;
  }
  function haps(p) {
    const c = phen(p.g).c;
    const f = p.kF === 4 ? 2 : p.kF === 1 ? 0 : p.kF === 2 ? 1 : -1;
    if (f < 0) return null;
    if (c !== 1 || f !== 1) return [[c > 0 ? 1 : 0, f > 0 ? 1 : 0], [c > 1 ? 1 : 0, f > 1 ? 1 : 0]];
    if (!p.ph) return null;
    return p.ph === 1 ? [[1, 1], [0, 0]] : [[1, 0], [0, 1]];
  }
  const has = (hs, h) => hs && hs.some((x) => x[0] === h[0] && x[1] === h[1]);
  function tags(S, a) {
    const out = [];
    const p = S.sel >= 0 ? S.pots[S.sel] : null;
    if (!p) return out;
    const w = S.order.want;
    const bench = S.pots.filter(Boolean);
    const parents = a.type === 'cross' ? [p, S.pots[a.at]] : a.type === 'self' ? [p] : [];
    // Score choices from the visible colours and labels, never hidden alleles.
    if (w.c === 1 && parents.length) {
      const colours = parents.map(q => phen(q.g).c);
      if (colours.includes(0) && colours.includes(2)) out.push('K4:follow');
      else if (!colours.includes(1)) out.push('K4:violate');
    }
    if (w.t === 0 && parents.length && parents.some(q => q.kT === 2)) {
      out.push(parents.some(q => q.kT === 4) ? 'K5:violate' : 'K5:follow');
    }
    if (S.order.line && w.t === 1 && w.c >= 0 && matches(S, p)) {
      if (a.type === 'deliver') out.push(proven(p, 'T') ? 'K6:follow' : 'K6:violate');
      if (a.type === 'cross' && p.kT === 6 && S.pots[a.at].kT === 1) out.push('K6:follow');
    }
    // K1 hidden recessives
    for (const L of ['F', 'T']) {
      if (w[L.toLowerCase()] !== 0) continue;
      const key = `k${L}`;
      const shows = bench.some((q) => q[key] === 1);
      if (a.type === 'compost' && p[key] === 2 && !shows) out.push('K1:violate');
      if (parents.length && parents.every((q) => !(q[key] & 4)) && parents.some((q) => q[key] === 2)) out.push('K1:follow');
    }
    // K2 seed lines must be proven
    if (S.order.line && a.type === 'deliver' && matches(S, p)) out.push(provenLine(S, p) ? 'K2:follow' : 'K2:violate');
    if (S.order.line && a.type === 'cross') {
      const q = S.pots[a.at];
      for (const L of ['F', 'T']) if (w[L.toLowerCase()] === 1) {
        const key = `k${L}`;
        if ((p[key] === 1) !== (q[key] === 1) && [p, q].some((x) => x[key] === 6)) out.push('K2:follow');
      }
    }
    // K3 linkage: a known double heterozygote without the wanted haplotype
    const h = needHap(S);
    if (h && parents.length) {
      const lacking = (q) => { const hs = haps(q); return hs && !has(hs, h) && phen(q.g).c === 1 && q.kF === 2; };
      const holder = bench.some((q) => has(haps(q), h));
      if (holder && parents.some(lacking)) out.push('K3:violate');
      else if (parents.some((q) => phen(q.g).c === 1 && q.kF === 2 && has(haps(q), h))) out.push('K3:follow');
    }
    return [...new Set(out)];
  }

  // ---- heuristic for search agents (may read hidden genotypes) ---------------------------------
  function potential(S, p) {
    const w = S.order.want, g = p.g, q = phen(g);
    const parts = [];
    const h = needHap(S);
    if (h) {
      const hom = [[g[0], g[1]], [g[2], g[3]]].filter((x) => x[0] === h[0] && x[1] === h[1]).length;
      parts.push([0.15, 0.55, 1][hom]);
    } else {
      if (w.c >= 0) parts.push(q.c === w.c ? 1 : (w.c === 1 ? 0.5 : (g[0] === w.c / 2 || g[2] === w.c / 2) ? 0.4 : 0));
      if (w.f >= 0) parts.push(w.f === q.f ? (w.f && S.order.line ? (proven(p, 'F') ? 1 : 0.6) : 1) : (w.f === 0 && (g[1] === 0 || g[3] === 0) ? 0.4 : 0));
    }
    if (w.t >= 0) {
      if (w.t === q.t) parts.push(w.t && S.order.line ? (proven(p, 'T') ? 1 : g[4] + g[5] === 2 ? 0.8 + 0.04 * Math.min(p.tT, TESTED) : 0.4) : 1);
      else parts.push(w.t === 0 && (g[4] === 0 || g[5] === 0) ? 0.4 : 0);
    }
    const v = parts.reduce((x, y) => x * y, 1);
    return v;
  }

  window.GAME_RULES = {
    init(seed, t) {
      const S = { week: 1, oi: 0, filled: 0, strikes: 0, strikesMax: STRIKES, lost: null, sel: -1, nextId: 1,
        scenario: 'season', events: [], reward: 0, busy: 0, plan: [], order: null, pots: [], said: 'hello' };
      S.plan = SEASON.map((k, i) => makeOrder(k, t, { teach: i === 0 }));
      arrive(S);
      return S;
    },
    actions(S) {
      const acts = [];
      const empty = S.pots.some((p) => !p);
      if (S.sel < 0) {
        S.pots.forEach((p, i) => { if (p) acts.push({ id: `pick-${i}`, at: i, type: 'pick' }); });
      } else {
        S.pots.forEach((p, i) => { if (p && i !== S.sel && empty) acts.push({ id: `cross-${i}`, at: i, type: 'cross' }); });
        if (empty) acts.push({ id: 'self', at: S.sel, type: 'self' });
        acts.push({ id: 'deliver', at: S.sel, type: 'deliver' });
        acts.push({ id: 'compost', at: S.sel, type: 'compost' });
        acts.push({ id: 'drop', at: S.sel, type: 'drop' });
      }
      acts.push({ id: 'wait', idle: true, type: 'wait' });
      return acts;
    },
    apply(S, a, t) {
      S.events = [];
      S.reward = 0;
      const p = S.sel >= 0 ? S.pots[S.sel] : null;
      // a week holds at most BUSY bench chores; after that the light goes and the week ends
      if (a.type !== 'cross' && a.type !== 'self' && a.type !== 'wait' && ++S.busy >= BUSY) {
        S.busy = 0; S.sel = -1; S.week += 1; S.events.push({ kind: 'dusk' });
        if (S.order.due != null && S.week > S.order.due) { S.lost = 'late'; S.reward = -1; S.events.push({ kind: 'late' }); }
        return;
      }
      if (a.type === 'pick') { S.sel = a.at; S.said = 'picked'; S.events.push({ kind: 'pick', at: a.at }); return; }
      if (a.type === 'drop') { S.events.push({ kind: 'drop', at: S.sel }); S.sel = -1; return; }
      if (a.type === 'compost') {
        S.events.push({ kind: 'compost', at: S.sel, plant: code(p.g) });
        S.pots[S.sel] = null; S.sel = -1;
        if (!S.pots.some(Boolean)) { restock(S); S.events.push({ kind: 'restock' }); }
        return;
      }
      if (a.type === 'deliver') {
        const at = S.sel; S.sel = -1;
        if (!matches(S, p)) {
          S.events.push({ kind: 'reject', at, why: 'wrong', plant: code(p.g) });
          if (S.order.strikes) { S.strikes += 1; S.reward = -0.1; }
          S.said = 'wrong';
          if (S.strikes >= S.strikesMax) { S.lost = 'strikes'; S.reward = -1; }
          return;
        }
        if (S.order.line) {
          const sown = growOut(S, p, t);
          if (!sown.every(Boolean)) {
            S.events.push({ kind: 'reject', at, why: 'line', plant: code(p.g), sown });
            S.lost = 'line'; S.reward = -1; S.said = 'line';
            return;
          }
          S.events.push({ kind: 'accept', at, plant: code(p.g), sown, order: S.order.id });
        } else S.events.push({ kind: 'accept', at, plant: code(p.g), order: S.order.id });
        S.filled += 1; S.oi += 1; S.reward = 0.25; S.said = 'thanks';
        if (S.oi >= S.plan.length) { S.reward = 1; S.events.push({ kind: 'season' }); return; }
        arrive(S);
        return;
      }
      // time passes: cross, self or wait
      if (a.type === 'cross' || a.type === 'self') {
        breed(S, S.sel, a.type === 'self' ? S.sel : a.at, t);
        S.said = S.events.at(-1).wanted.length ? 'look' : 'grow';
        S.sel = -1;
      } else { S.events.push({ kind: 'wait' }); S.said = 'wait'; }
      S.week += 1; S.busy = 0;
      if (S.order.due != null && S.week > S.order.due) { S.lost = 'late'; S.reward = -1; S.events.push({ kind: 'late' }); }
    },
    status(S) {
      if (S.lost) return 'lost';
      return S.oi >= S.plan.length ? 'won' : 'playing';
    },
    progress(S) {
      if (S.oi >= S.plan.length) return 1;
      const best = S.pots.reduce((m, p) => (p ? Math.max(m, potential(S, p)) : m), 0);
      const picked = S.sel >= 0 ? potential(S, S.pots[S.sel]) : 0;
      const bonus = picked > 0 && picked >= best ? 0.02 : 0;
      const room = S.pots.filter((p) => !p).length >= 2 ? 0.02 : 0;
      const w = S.order.want;
      const tester = S.order.line && ((w.t === 1 && S.pots.some((p) => p && p.kT === 1)) || (w.f === 1 && S.pots.some((p) => p && p.kF === 1))) ? 0.04 : 0;
      const clock = S.order.due == null ? 0 : 0.03 * Math.min(1, (S.week - (S.order.due - S.order.weeks)) / S.order.weeks);
      return (S.filled + 0.85 * best + bonus + room + tester - 0.03 * S.strikes - clock) / S.plan.length;
    },
    tags,
    phase(S) { return S.plan[Math.min(S.oi, S.plan.length - 1)].id; },
    // exported helpers for the view and agents (pure functions)
    helpers: { phen, code, matches, proven, provenLine, haps, KIDS, POTS, TESTED, GROWOUT },
    env: {
      observe(S) {
        const w = S.order.want;
        return {
          week: S.week,
          weeksLeft: S.order.due == null ? -1 : Math.max(0, S.order.due - S.week + 1),
          strikes: S.strikes, strikesMax: S.strikesMax,
          order: S.oi >= S.plan.length ? S.plan.length - 1 : S.oi, orders: S.plan.length, filled: S.filled,
          want: { colour: w.c, petal: w.f, height: w.t, seedLine: S.order.line },
          selected: S.sel,
          pots: S.pots.map((p) => (p ? {
            occupied: true, colour: phen(p.g).c, frilly: !phen(p.g).f, dwarf: !phen(p.g).t,
            petalLabel: p.kF, heightLabel: p.kT, phase: p.ph, testedPetal: Math.min(p.tF, 99), testedHeight: Math.min(p.tT, 99),
            parentA: p.par ? p.par[0] : -1, parentB: p.par ? p.par[1] : -1, stock: p.src !== 'bred',
          } : { occupied: false, colour: -1, frilly: false, dwarf: false, petalLabel: 0, heightLabel: 0, phase: 0,
            testedPetal: 0, testedHeight: 0, parentA: -1, parentB: -1, stock: false })),
        };
      },
      reward(S) { return S.reward; },
      task({ difficulty, scenario }, random) {
        // The tutorial always starts on the left. In training, locate the two
        // labelled parents on the bench before choosing the cross.
        const first = Math.floor(random() * POTS);
        const second = (first + 1 + Math.floor(random() * (POTS - 1))) % POTS;
        const orders = SEASON.slice(0, difficulty);
        if (scenario === 'shuffled') {
          for (let i = orders.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [orders[i], orders[j]] = [orders[j], orders[i]];
          }
        }
        return { orders, scenario, slots: [first, second] };
      },
      setup(S, { spec }) {
        const orders = new Map(S.plan.map(o => [o.id, o]));
        S.plan = spec.orders.map(id => {
          const o = orders.get(id);
          return { ...o, weeks: o.weeks ?? (id === 'pink' ? 12 : 8) };
        });
        S.plan.find(o => o.id === 'pink').slots = spec.slots;
        // Old task snapshots explicitly marked shuffled used the coin-flip control.
        S.scenario = spec.shuffled ? 'ablation' : spec.scenario || 'season';
        S.oi = 0; S.filled = 0; S.events = [];
        arrive(S);
      },
      verify(S) {
        const outcome = window.GAME_RULES.status(S);
        return { success: outcome === 'won', outcome, score: S.filled - 0.25 * S.strikes,
          metrics: { filled: S.filled, strikes: S.strikes, week: S.week } };
      },
      counterfactual(S) {
        const clone = (x) => JSON.parse(JSON.stringify(x));
        const variants = [{ ...clone(S), _rng: (S._rng ^ 0x5bd1e995) >>> 0 }, { ...clone(S), seed: (S.seed ^ 1) >>> 0 }];
        const v = clone(S);
        let changed = false;
        for (const p of v.pots) {
          if (!p) continue;
          if (p.kT === 6) { p.g[5] = 1 - p.g[5]; if (!(p.g[4] | p.g[5])) p.g[4] = 1; changed = true; }
          if (p.kF === 6) { p.g[3] = 1 - p.g[3]; if (!(p.g[1] | p.g[3])) p.g[1] = 1; changed = true; }
          if (p.kF === 2 && phen(p.g).c === 1 && !p.ph) { [p.g[1], p.g[3]] = [p.g[3], p.g[1]]; changed = true; }
        }
        for (const o of v.plan.slice(v.oi + 1)) for (const s of o.stock) { s.g = s.g.map((x, i) => (i === 5 ? 1 - x : x)); changed = true; }
        if (changed) variants.push(v);
        return variants;
      },
    },
  };
})();
