// Not One Atom — pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
// The alchemist fills orders: balance the recipe (K1), pour reagents in the mole ratio so the
// limiting one decides the product (K2), and plan for the still's percent yield (K3).
// Sources and boundaries: design/knowledge.json.
(() => {
  const EL = ['H', 'C', 'N', 'O', 'Na', 'Mg', 'Al', 'Cl', 'K', 'Fe', 'Zn'];
  // Standard atomic weights, abridged (IUPAC CIAAW), used only for the brass balance's mass reading.
  const MASS = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, Na: 22.99, Mg: 24.305, Al: 26.982, Cl: 35.45, K: 39.098, Fe: 55.845, Zn: 65.38 };
  const F = {
    H2: { H: 2 }, O2: { O: 2 }, N2: { N: 2 }, Cl2: { Cl: 2 }, H2O: { H: 2, O: 1 }, NH3: { N: 1, H: 3 },
    Na: { Na: 1 }, NaCl: { Na: 1, Cl: 1 }, Mg: { Mg: 1 }, MgO: { Mg: 1, O: 1 }, Fe: { Fe: 1 }, Fe2O3: { Fe: 2, O: 3 },
    Al: { Al: 1 }, Al2O3: { Al: 2, O: 3 }, CH4: { C: 1, H: 4 }, CO2: { C: 1, O: 2 }, C3H8: { C: 3, H: 8 },
    C2H6: { C: 2, H: 6 }, Zn: { Zn: 1 }, HCl: { H: 1, Cl: 1 }, ZnCl2: { Zn: 1, Cl: 2 }, KClO3: { K: 1, Cl: 1, O: 3 },
    KCl: { K: 1, Cl: 1 }, H2O2: { H: 2, O: 2 },
  };
  // Scoop price per reagent (coins per mol).
  const PRICE = { H2: 1, O2: 1, N2: 1, Cl2: 2, Na: 2, Mg: 2, Fe: 2, Al: 2, CH4: 1, C3H8: 2, C2H6: 2, Zn: 3, HCl: 1, KClO3: 3, H2O2: 2 };
  // Real reactions with their smallest whole-number balanced coefficients; `goal` = ordered product.
  const RX = {
    water: { in: ['H2', 'O2'], out: ['H2O'], bal: [2, 1, 2], goal: 2 },
    salt: { in: ['Na', 'Cl2'], out: ['NaCl'], bal: [2, 1, 2], goal: 2 },
    magnesia: { in: ['Mg', 'O2'], out: ['MgO'], bal: [2, 1, 2], goal: 2 },
    ammonia: { in: ['N2', 'H2'], out: ['NH3'], bal: [1, 3, 2], goal: 2 },
    rust: { in: ['Fe', 'O2'], out: ['Fe2O3'], bal: [4, 3, 2], goal: 2 },
    alumina: { in: ['Al', 'O2'], out: ['Al2O3'], bal: [4, 3, 2], goal: 2 },
    marsh: { in: ['CH4', 'O2'], out: ['CO2', 'H2O'], bal: [1, 2, 1, 2], goal: 2 },
    zinc: { in: ['Zn', 'HCl'], out: ['ZnCl2', 'H2'], bal: [1, 2, 1, 1], goal: 3 },
    chlorate: { in: ['KClO3'], out: ['KCl', 'O2'], bal: [2, 2, 3], goal: 2 },
    peroxide: { in: ['H2O2'], out: ['H2O', 'O2'], bal: [2, 2, 1], goal: 2 },
    propane: { in: ['C3H8', 'O2'], out: ['CO2', 'H2O'], bal: [1, 5, 3, 4], goal: 2 },
    ethane: { in: ['C2H6', 'O2'], out: ['CO2', 'H2O'], bal: [2, 7, 4, 6], goal: 2 },
  };
  const MAXC = 8;
  const CUSTOMERS = ['baker', 'smith', 'herb', 'noble'];
  // The campaign: one beat per order. `pace` = share of the customer's patience the shortest
  // correct work uses (the turn-pressure metric in design/levels.json).
  const BEATS = [
    { id: 'teach', pool: ['water', 'magnesia', 'salt'], target: [2, 3], yields: [100], locked: true, pace: 0.3, bonus: 4 },
    { id: 'balance', pool: ['water', 'magnesia', 'salt'], target: [2, 4], yields: [100], pace: 0.42, bonus: 6 },
    { id: 'ratio', pool: ['ammonia', 'rust', 'alumina'], target: [2, 3], yields: [100], pace: 0.5, bonus: 8 },
    { id: 'yield', pool: ['water', 'magnesia', 'ammonia'], target: [2, 3], yields: [50, 75], pace: 0.56, bonus: 9 },
    { id: 'blend', pool: ['marsh', 'zinc', 'chlorate', 'peroxide'], target: [2, 3], yields: [75, 80], pace: 0.64, bonus: 10 },
    { id: 'climax', pool: ['propane', 'ethane', 'rust'], target: [3, 4], yields: [60, 80], pace: 0.74, bonus: 12, tight: true },
  ];
  // Warm-up rung used only by the headless task ladder (difficulty 1): one pre-balanced recipe.
  const STARTER = { id: 'starter', pool: ['chlorate', 'peroxide'], target: [1, 3], yields: [100], locked: true, exact: true, pace: 0.5, bonus: 4 };
  const START_COINS = 12;

  const atomsOf = (f) => EL.map((e) => F[f][e] || 0);
  const species = (rx) => [...rx.in, ...rx.out];

  // Plan an order: needs per reagent (mol, whole scoops) for the target after yield.
  function plan(o) {
    const rx = RX[o.rx];
    const xi = o.target / (rx.bal[rx.goal] * o.yield / 100);
    const need = rx.in.map((_, i) => Math.ceil(rx.bal[i] * xi - 1e-9));
    const cost = need.reduce((s, n, i) => s + n * PRICE[rx.in[i]], 0);
    return { need, cost };
  }
  function distance(o, coef) {
    // Clicks from the current dials to the nearest balanced multiple (k × smallest set).
    const bal = RX[o.rx].bal;
    let best = Infinity;
    for (let k = 1; k * Math.max(...bal) <= MAXC; k++) {
      best = Math.min(best, bal.reduce((s, b, i) => s + Math.abs(coef[i] - k * b), 0));
    }
    return best;
  }
  function makeOrder(beat, index, t) {
    const B = beat === 'starter' ? STARTER : BEATS.find((b) => b.id === beat);
    const rx = t.pick(B.pool);
    const o = { beat, rx, target: t.int(B.target[0], B.target[1]), yield: t.pick(B.yields), locked: !!B.locked,
      customer: CUSTOMERS[index % CUSTOMERS.length] };
    const R = RX[rx];
    const coef = o.locked ? R.bal.slice() : R.bal.map(() => 1);
    const { need, cost } = plan(o);
    const minActions = (o.locked ? 0 : distance(o, coef)) + need.reduce((s, n) => s + n, 0) + 1;
    // A starter has one jar. Customers differ in how many turns they
    // allow for choosing when to fire, even for the same amount.
    o.patience = beat === 'starter' ? minActions + t.int(2, 9) : Math.ceil(minActions / B.pace);
    o.pay = cost + B.bonus;
    o.stock = need.map((n) => (B.exact ? n : B.tight ? n + 1 : n + 5));
    o.coef = coef;
    return o;
  }
  // The guild's advance covers every order bought exactly, with a little slack.
  function advanceFor(orders) {
    let need = START_COINS, earned = 0;
    for (const o of orders) { need = Math.max(need, plan(o).cost - earned + 4); earned += o.pay - plan(o).cost; }
    return need;
  }
  function rentFor(orders) {
    const profit = orders.reduce((s, o) => s + o.pay - plan(o).cost, 0);
    return advanceFor(orders) + Math.ceil(profit * 0.8);
  }

  function begin(S, k) {
    const o = S.orders[k];
    S.order = k;
    S.coef = o.coef.slice();
    S.poured = RX[o.rx].in.map(() => 0);
    S.stock = o.stock.slice();
    S.patience = o.patience;
    S.dist0 = o.locked ? 0 : distance(o, S.coef);
    S.pressure = Math.round(100 * (S.dist0 + plan(o).need.reduce((s, n) => s + n, 0) + 1) / o.patience) / 100;
  }
  function cur(S) { return S.orders[Math.min(S.order, S.orders.length - 1)]; }
  function balanced(S) {
    const o = cur(S), rx = RX[o.rx], sp = species(rx);
    return EL.every((_, e) => {
      let left = 0, right = 0;
      sp.forEach((f, i) => { const n = atomsOf(f)[e] * S.coef[i]; if (i < rx.in.length) left += n; else right += n; });
      return left === right;
    });
  }
  // The brass balance's beam angle in radians (+ = right pan down), shown from the mass difference.
  // Mass alone can nearly match on a wrong recipe (ethane at 1,1,1,1: 62.068 g vs 62.024 g), so the
  // beam is level only when every element balances and otherwise tips at least MIN toward the heavier pan.
  function beamTilt(S) {
    if (balanced(S)) return 0;
    const MIN = 0.06, MAX = 0.32, rx = RX[cur(S).rx];
    let diff = 0, total = 0;
    species(rx).forEach((f, i) => {
      const m = S.coef[i] * Object.entries(F[f]).reduce((s, [e, n]) => s + n * MASS[e], 0);
      diff += i < rx.in.length ? -m : m; total += m;
    });
    return (Math.sign(diff) || 1) * Math.min(MAX, Math.max(MIN, Math.abs(diff / Math.max(1, total)) * 1.6));
  }
  // Theoretical and actual product (mol) of firing now with the current dials and flask.
  function yieldNow(S) {
    const o = cur(S), rx = RX[o.rx];
    const xi = Math.min(...rx.in.map((_, i) => S.poured[i] / S.coef[i]));
    const theo = xi * S.coef[rx.goal];
    return { xi, theo, actual: theo * o.yield / 100 };
  }
  function finishOrder(S, kind, extra) {
    S.history.push({ rx: cur(S).rx, result: kind });
    S.events.push({ kind, order: S.order, ...extra });
    S.last = kind;
    if (kind !== 'deliver') S.rep -= 1;
    if (S.rep <= 0) { S.over = true; return; }
    if (S.order + 1 >= S.orders.length) { S.over = true; S.done = true; return; }
    begin(S, S.order + 1);
  }

  const R = {
    init(seed, t) {
      const orders = BEATS.map((b, i) => makeOrder(b.id, i, t));
      const S = { orders, coins: advanceFor(orders), rent: rentFor(orders), rep: 3, events: [], history: [], last: 'none',
        over: false, done: false, delivered: 0, wasted: 0 };
      begin(S, 0);
      return S;
    },
    actions(S) {
      const o = cur(S), rx = RX[o.rx], acts = [];
      rx.in.forEach((f, i) => {
        if (S.stock[i] > 0 && S.coins >= PRICE[f]) acts.push({ id: `pour-${i}`, type: 'pour', at: `jar-${i}` });
      });
      if (!o.locked) species(rx).forEach((_, i) => {
        if (S.coef[i] < MAXC) acts.push({ id: `up-${i}`, type: 'up', at: `dial-${i}` });
        if (S.coef[i] > 1) acts.push({ id: `down-${i}`, type: 'down', at: `dial-${i}` });
      });
      acts.push({ id: 'fire', type: 'fire', at: 'lever' });
      acts.push({ id: 'wait', idle: true, type: 'wait' });
      return acts;
    },
    apply(S, a) {
      S.events = [];
      const o = cur(S), rx = RX[o.rx];
      const [kind, arg] = a.id.split('-');
      const i = Number(arg);
      S.patience -= 1;
      if (kind === 'pour') {
        S.poured[i] += 1; S.stock[i] -= 1; S.coins -= PRICE[rx.in[i]];
        S.events.push({ kind: 'pour', jar: i });
      } else if (kind === 'up' || kind === 'down') {
        S.coef[i] += kind === 'up' ? 1 : -1;
        S.events.push({ kind: 'dial', dial: i, balanced: balanced(S) });
      } else if (kind === 'fire') {
        const total = S.poured.reduce((s, n) => s + n, 0);
        if (!balanced(S)) {
          // An unbalanced recipe cannot conserve atoms: the still belches and the batch is lost.
          S.patience -= 2;
          S.wasted += total;
          S.poured = S.poured.map(() => 0);
          S.events.push({ kind: 'misfire', lost: total });
          S.last = 'misfire';
        } else if (!total) {
          S.events.push({ kind: 'dry' });
        } else {
          const { xi, theo, actual } = yieldNow(S);
          const left = rx.in.map((_, j) => Math.round((S.poured[j] - xi * S.coef[j]) * 100) / 100);
          S.wasted += left.reduce((s, n) => s + n, 0);
          const extra = { theo: Math.round(theo * 100) / 100, actual: Math.round(actual * 100) / 100, target: o.target, left, yield: o.yield };
          if (actual >= o.target - 1e-9) { S.coins += o.pay; S.delivered += 1; finishOrder(S, 'deliver', extra); }
          else finishOrder(S, 'short', extra);
          return;
        }
      } else {
        S.events.push({ kind: 'wait' });
      }
      if (S.patience <= 0) {
        const lost = S.poured.reduce((sum, amount) => sum + amount, 0);
        S.wasted += lost;
        finishOrder(S, 'walkout', { lost });
      }
    },
    status(S) {
      if (!S.over) return 'playing';
      return S.done && S.rep > 0 && S.coins >= S.rent ? 'won' : 'lost';
    },
    progress(S) {
      // For search agents only (may use the answer); not part of any observation.
      const n = S.orders.length;
      let part = 0;
      if (!S.over) {
        const o = cur(S), { need } = plan(o);
        const bal = o.locked ? 1 : 1 - distance(o, S.coef) / Math.max(1, S.dist0);
        const got = need.reduce((s, x, i) => s + Math.min(x, S.poured[i]), 0) / need.reduce((s, x) => s + x, 0);
        const over = need.reduce((s, x, i) => s + Math.max(0, S.poured[i] - x), 0);
        part = 0.4 * bal + 0.5 * got - 0.04 * over;
      }
      // Coins spent on needed reagents are not lost progress; waste is penalised through `over`.
      const base = (S.delivered + Math.max(0, part)) / n;
      return Math.max(0, Math.min(1, base * (0.55 + 0.15 * S.rep)));
    },
    tags(S, a) {
      const o = cur(S), [kind, arg] = a.id.split('-');
      if (kind === 'pour') {
        const { need } = plan(o);
        return [S.poured[Number(arg)] >= need[Number(arg)] ? 'K2:violate' : 'K2:follow'];
      }
      if (kind === 'fire') {
        // The lever commits the chosen dials. A locked recipe gives no
        // opportunity to act on the balance reading.
        const tags = o.locked ? [] : [beamTilt(S) === 0 ? 'K4:follow' : 'K4:violate'];
        if (!balanced(S)) return ['K1:violate', ...tags];
        tags.push('K1:follow');
        const { theo, actual } = yieldNow(S);
        if (o.yield < 100 && theo >= o.target - 1e-9) tags.push(actual >= o.target - 1e-9 ? 'K3:follow' : 'K3:violate');
        return tags;
      }
      return [];
    },
    phase(S) { return cur(S).beat; },
  };

  // ---- headless environment ----
  const pad = (arr, n, fill) => [...arr, ...Array(n - arr.length).fill(fill)].slice(0, n);
  R.env = {
    observe(S) {
      const o = cur(S), rx = RX[o.rx];
      const sp = species(rx).map((f, i) => {
        const isIn = i < rx.in.length;
        return { side: isIn ? 'in' : 'out', atoms: atomsOf(f), coef: S.coef[i], poured: isIn ? S.poured[i] : 0,
          stock: isIn ? S.stock[i] : 0, price: isIn ? PRICE[f] : 0, ordered: i === rx.goal };
      });
      return {
        order: S.order, orders: S.orders.length, coins: S.coins, rent: S.rent, rep: S.rep, patience: Math.max(0, S.patience),
        target: o.target, yield: o.yield, locked: o.locked, pay: o.pay, last: S.last,
        species: pad(sp, 4, { side: 'none', atoms: EL.map(() => 0), coef: 0, poured: 0, stock: 0, price: 0, ordered: false }),
      };
    },
    toText(obs) {
      const name = (s) => EL.map((e, i) => (s.atoms[i] ? e + (s.atoms[i] > 1 ? s.atoms[i] : '') : '')).join('');
      const side = (k) => obs.species.map((s, i) => [s, i]).filter(([s]) => s.side === k)
        .map(([s, i]) => `[dial ${i}: ${s.coef}] ${name(s)}${k === 'in' ? ` (poured ${s.poured} mol, ${s.stock} left, ${s.price} coin/mol)` : ''}`).join(' + ');
      const goal = obs.species.find((s) => s.ordered);
      return `Order ${obs.order + 1}/${obs.orders}: deliver at least ${obs.target} mol ${name(goal)}; the still's percent yield is ${obs.yield}%.`
        + ` Recipe ${side('in')} -> ${side('out')}${obs.locked ? ' (recipe fixed)' : ''}.`
        + ` Coins ${obs.coins} (rent ${obs.rent}), reputation ${obs.rep}, customer patience ${obs.patience}. Last result: ${obs.last}.`
        + ' pour-i adds 1 mol of reagent i; up-i/down-i turn dial i; fire runs the recipe (an unbalanced recipe misfires); wait passes.';
    },
    task({ difficulty }, random) {
      // Ladder: 1 = one pre-balanced recipe; 2 = two orders with balancing; 3 = three orders with
      // yields; 4 = four orders with bigger recipes, yields and tight stock.
      const ladder = { 1: ['starter'], 2: ['teach', 'balance'], 3: ['balance', 'ratio', 'yield'], 4: ['ratio', 'yield', 'blend', 'climax'] }[difficulty];
      return { beats: ladder, seed: Math.floor(random() * 0xffffffff) >>> 0 };
    },
    setup(S, { spec }) {
      // Same order maker as the campaign, driven by the task's own seeded stream.
      let r = spec.seed >>> 0 || 1;
      const rand = () => { r = (r + 0x6d2b79f5) >>> 0; let x = r; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      const t = { int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)), pick: (a) => a[Math.floor(rand() * a.length)] };
      S.orders = spec.beats.map((b, i) => makeOrder(b, i, t));
      S.rent = rentFor(S.orders);
      S.coins = advanceFor(S.orders);
      begin(S, 0);
    },
    verify(S) {
      const outcome = R.status(S);
      return { success: outcome === 'won', outcome, score: S.coins - S.rent + 10 * S.delivered,
        metrics: { delivered: S.delivered, orders: S.orders.length, coins: S.coins, rent: S.rent, wasted: Math.round(S.wasted * 100) / 100 } };
    },
    counterfactual(S) {
      // Hidden: future orders, the seed and the kernel RNG. The current order stays identical.
      const later = S.orders.map((o, i) => (i <= S.order ? o : { ...o, target: o.target + 1, customer: CUSTOMERS[(CUSTOMERS.indexOf(o.customer) + 1) % 4] }));
      // A one-order day has no later orders, so that variant also moves the RNG to stay a real change.
      return [{ ...S, seed: (S.seed ^ 1) >>> 0 }, { ...S, _rng: (S._rng ^ 1) >>> 0 }, { ...S, orders: later, _rng: (S._rng ^ 2) >>> 0 }];
    },
  };
  // View helpers (read-only).
  R.data = { EL, MASS, F, PRICE, RX, BEATS, MAXC, species, plan, balanced, beamTilt, yieldNow, cur, distance };
  window.GAME_RULES = R;
})();
