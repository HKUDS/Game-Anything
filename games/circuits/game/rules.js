// Light the Town — pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
// One night (18:00–24:00, twelve half-hour ticks) in a hillside town on a 120 V supply.
// Shops and homes ask to be wired. The player hangs each one on a line, side by side (parallel)
// or in a chain (series), and may fit fuses. Running each half hour applies Ohm's law
// (I = V / R), Kirchhoff's current law (line amps = sum of branch amps), Kirchhoff's voltage
// law (a chain shares the 120 V) and the fuse-versus-wire rule (NEC 240.4(D)).
(() => {
  const V = 120;
  const T = 12;
  const DIM = 0.9;          // a lamp below 90% of its rated volts reads as dim (not lit)
  const BURN = 1.25;        // a lantern above 125% of its rated volts burns out
  const FUSES = [15, 20, 30];
  const WIRE = { 14: 15, 12: 20, 10: 30 }; // copper gauge (AWG) -> largest fuse allowed, NEC 240.4(D)
  const BLOW_COST = 1;      // a bang on top of the dark half hour
  const DECLINE_COST = 3;   // a turned-away customer goes to bed angry

  // Building kinds: base resistance (ohms at 120 V) and the appliance that switches on later.
  const KINDS = {
    house:     { R: 40, app: 'kettle', aR: 15 },
    noodle:    { R: 24, app: 'stove', aR: 20 },
    karaoke:   { R: 30, app: 'speaker', aR: 20 },
    arcade:    { R: 20, app: 'cabinet', aR: 40 },
    bakery:    { R: 60, app: 'oven', aR: 12 },
    laundry:   { R: 30, app: 'dryer', aR: 15 },
    teahouse:  { R: 40, app: 'boiler', aR: 15 },
  };
  const LANTERNS = [{ n: 4, vr: 30, r: 15 }, { n: 6, vr: 20, r: 10 }, { n: 3, vr: 40, r: 20 }];
  const SURPRISE_R = [12, 10, 15]; // a resident plugs in a space heater (10–12 A) for one half hour

  const LINE_SETS = {
    roomy: [{ id: 'a', gauge: 10, fuse: 30, opens: 0 }, { id: 'b', gauge: 10, fuse: 30, opens: 0 }],
    town: [{ id: 'a', gauge: 14, fuse: 15, opens: 0 }, { id: 'b', gauge: 12, fuse: 20, opens: 0 },
      { id: 'c', gauge: 10, fuse: 15, opens: 3 }],
  };
  const SPECS = {
    1: { lines: 'roomy', main: 100, patience: 14, buildings: 5, lanterns: 0, surprises: 0, surgeTicks: 2 },
    2: { lines: 'town', main: 70, patience: 16, buildings: 7, lanterns: 1, surprises: 3, surgeTicks: 2 },
    3: { lines: 'town', main: 52, patience: 14, buildings: 7, lanterns: 2, surprises: 3, surgeTicks: 3 },
  };

  const r2 = (x) => Math.round(x * 100) / 100;
  const par = (a, b) => (a * b) / (a + b);
  const clock = (tick) => `${18 + Math.floor(tick / 2)}:${tick % 2 ? '30' : '00'}`;

  // ---- Scenario generation (seeded) -------------------------------------------------------
  function makeSpec(d, random) {
    const base = SPECS[d] || SPECS[2];
    const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
    const order = Object.keys(KINDS).filter((k) => k !== 'house');
    for (let i = order.length - 1; i > 0; i--) { const j = int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    // The second customer at dusk is always a small one (bakery or tea house) so the opening teaches cleanly.
    const small = order.findIndex((k) => k === 'bakery' || k === 'teahouse');
    order.unshift(order.splice(small, 1)[0]);
    const kinds = ['house', ...order].slice(0, base.buildings);
    // Two customers at 18:00, then one per half hour; lanterns arrive at 19:30 and 21:30.
    const total = kinds.length + base.lanterns;
    const ticks = [0, ...Array.from({ length: total - 1 }, (_, i) => i)];
    const lanternTicks = base.lanterns ? (base.lanterns === 1 ? [3] : [3, 7]) : [];
    const reqs = [];
    let k = 0, li = 0;
    for (const tick of ticks) {
      if (li < lanternTicks.length && tick === lanternTicks[li] && !reqs.some((q) => q.tick === tick && q.kind === 'lantern')) {
        const L = LANTERNS[li === 0 ? 0 : int(1, 2)];
        reqs.push({ tick, kind: 'lantern', lantern: { ...L } });
        li++;
        continue;
      }
      const kind = kinds[k++];
      if (!kind) continue;
      const K = KINDS[kind];
      const from = Math.max(tick + 1, int(4, 9));
      reqs.push({ tick, kind, R: K.R, app: { name: K.app, R: K.aR, from, to: Math.min(T, from + base.surgeTicks) } });
    }
    const surprises = [];
    for (let i = 0; i < base.surprises; i++) {
      surprises.push({ tick: int(4, T - 1), u: random(), R: SURPRISE_R[int(0, 2)] });
    }
    return { difficulty: d, lines: base.lines, main: base.main, patience: base.patience, reqs, surprises };
  }

  function build(S, spec) {
    S.difficulty = spec.difficulty;
    S.main = spec.main;
    S.patience = spec.patience;
    S.patienceMax = spec.patience;
    S.lines = LINE_SETS[spec.lines].map((l) => ({ id: l.id, gauge: l.gauge, max: WIRE[l.gauge], fuse: l.fuse,
      opens: l.opens, open: l.opens === 0, blown: false, amps: 0, branches: [] }));
    S.els = {};
    S.schedule = spec.reqs.map((q, i) => ({ ...q, id: `e${i}` }));
    S.surprises = spec.surprises.map((x) => ({ ...x }));
    S.pending = [];
    arrive(S);
    refresh(S);
  }

  // ---- Circuit maths ------------------------------------------------------------------------
  function elR(S, e, t, extra) {
    if (e.lantern) {
      if (e.status === 'burnt') return Infinity;
      return e.mode === 'series' ? e.lantern.n * e.lantern.r : e.lantern.r / e.lantern.n;
    }
    let R = e.R;
    if (e.app && t >= e.app.from && t < e.app.to) R = par(R, e.app.R);
    if (extra && extra[e.id]) R = par(R, extra[e.id]);
    return R;
  }
  // Currents and volts on one line at tick t. extra: {elementId: ohms} plugged in for this tick.
  function lineCalc(S, line, t, extra) {
    let amps = 0;
    const volts = {};
    for (const branch of line.branches) {
      const Rs = branch.map((id) => elR(S, S.els[id], t, extra));
      const Rb = Rs.reduce((a, b) => a + b, 0);
      const I = Number.isFinite(Rb) ? V / Rb : 0;
      amps += I;
      branch.forEach((id, i) => { volts[id] = Number.isFinite(Rs[i]) ? I * Rs[i] : 0; });
    }
    return { amps, volts };
  }
  // Volts each lamp of an element sees, and whether it glows properly.
  function lampState(e, v) {
    if (e.lantern) {
      const per = e.mode === 'series' ? v / e.lantern.n : v;
      if (per > BURN * e.lantern.vr) return 'burn';
      return per >= DIM * e.lantern.vr && per <= 1.1 * e.lantern.vr ? 'lit' : 'dim';
    }
    return v >= DIM * V ? 'lit' : 'dim';
  }
  // Highest current a line will carry over the rest of the night with what is known now.
  function peakAmps(S, line, from) {
    let peak = 0;
    for (let t = from; t < T; t++) peak = Math.max(peak, lineCalc(S, line, t).amps);
    return peak;
  }

  // Refresh the shown amps/volts/lamp states for the current half hour (no consequences).
  function refresh(S) {
    const t = Math.min(S.tick, T - 1);
    S.totalAmps = 0;
    for (const line of S.lines) {
      const { amps, volts } = lineCalc(S, line, t);
      line.amps = r2(amps);
      line.peak = r2(peakAmps(S, line, t));
      if (!line.blown) S.totalAmps += amps;
      for (const branch of line.branches) for (const id of branch) {
        const e = S.els[id];
        e.volts = r2(volts[id] || 0);
        if (e.status === 'on') e.glow = line.blown || S.tripped ? 'dark' : lampState(e, volts[id] || 0);
      }
    }
    S.totalAmps = r2(S.totalAmps);
    S.clock = clock(S.tick);
  }

  function arrive(S) {
    for (const q of S.schedule) {
      if (q.tick !== S.tick) continue;
      const e = { id: q.id, kind: q.kind, status: 'waiting', line: null, mode: null, volts: 0, glow: 'dark', arrived: q.tick };
      if (q.lantern) e.lantern = { ...q.lantern };
      else { e.R = q.R; e.app = { ...q.app }; }
      S.els[q.id] = e;
      S.pending.push(q.id);
    }
  }

  // Run the current half hour: apply the physics, then move the clock on.
  function runTick(S, tools) {
    const t = S.tick;
    const ev = S.events;
    for (const id of S.pending) { S.els[id].status = 'declined'; S.els[id].glow = 'dark'; S.patience -= DECLINE_COST; ev.push({ kind: 'declined', at: id }); }
    S.pending = [];
    // Hidden surprise plug-ins this half hour.
    const extra = {};
    const connected = Object.values(S.els).filter((e) => e.status === 'on' && !e.lantern);
    for (const s of S.surprises) {
      if (s.tick !== t || !connected.length) continue;
      const e = connected[Math.floor(s.u * connected.length)];
      extra[e.id] = extra[e.id] ? par(extra[e.id], s.R) : s.R;
      ev.push({ kind: 'surprise', at: e.id, amps: r2(V / s.R) });
    }
    // Lanterns over their rating burn out first; the branch opens.
    for (const line of S.lines) {
      const { volts } = lineCalc(S, line, t, extra);
      for (const branch of line.branches) for (const id of branch) {
        const e = S.els[id];
        if (e.lantern && e.status === 'on' && !line.blown && lampState(e, volts[id]) === 'burn') {
          e.status = 'burnt'; e.glow = 'dark'; ev.push({ kind: 'burnout', at: id, line: line.id });
        }
      }
    }
    // Fuses, wires, then the main breaker.
    let total = 0;
    for (const line of S.lines) {
      if (line.blown || !line.open) continue;
      const { amps } = lineCalc(S, line, t, extra);
      if (amps > line.max + 1e-9 && line.fuse > line.max) {
        S.fire = { line: line.id, amps: r2(amps) };
        ev.push({ kind: 'fire', line: line.id, amps: r2(amps) });
        S.patience = Math.min(S.patience, 0);
        S.status = 'lost';
        S.cause = 'fire';
        S.tick = t;
        refresh(S);
        return;
      }
      if (amps > line.fuse + 1e-9) {
        line.blown = true;
        S.blows += 1;
        S.patience -= BLOW_COST;
        ev.push({ kind: 'blow', line: line.id, amps: r2(amps) });
      } else total += amps;
    }
    S.tripped = total > S.main + 1e-9;
    if (S.tripped) { S.patience -= BLOW_COST; ev.push({ kind: 'trip', amps: r2(total) }); }
    // Count the glowing and the dark.
    let lit = 0, dark = 0;
    for (const line of S.lines) {
      const { volts } = lineCalc(S, line, t, extra);
      for (const branch of line.branches) for (const id of branch) {
        const e = S.els[id];
        if (e.status !== 'on') { dark++; continue; }
        const state = line.blown || S.tripped ? 'dark' : lampState(e, volts[id]);
        if (state === 'lit') lit++; else dark++;
      }
    }
    S.litTicks += lit;
    S.darkTicks += dark;
    S.patience -= dark;
    S.lastLit = lit;
    S.lastDark = dark;
    ev.push({ kind: 'tick', lit, dark, clock: clock(t) });
    S.tick = t + 1;
    if (S.patience <= 0) { S.status = 'lost'; S.cause = 'patience'; }
    else if (S.tick >= T) { S.status = 'won'; }
    S.tripped = false;
    if (S.status === 'playing') {
      for (const line of S.lines) if (!line.open && S.tick >= line.opens) { line.open = true; ev.push({ kind: 'open', line: line.id }); }
      arrive(S);
    }
    refresh(S);
    tools.log(`tick ${clock(t)} lit ${lit} dark ${dark}`, 'tick');
  }

  function knownTick(S) {
    const trial = JSON.parse(JSON.stringify({ ...S, events: [], surprises: [] }));
    runTick(trial, { log() {} });
    return trial;
  }

  // ---- Projection used by progress(): the rest of the night with what is known now ----------
  function projectedPatience(S) {
    let p = S.patience - S.pending.length * DECLINE_COST;
    const blown = new Set(S.lines.filter((l) => l.blown).map((l) => l.id));
    for (let t = S.tick; t < T; t++) {
      for (const line of S.lines) {
        if (!line.open && t < line.opens) continue;
        const { amps, volts } = lineCalc(S, line, t);
        if (amps > line.max + 1e-9 && line.fuse > line.max) return -1;
        let out = blown.has(line.id) && t === S.tick;
        if (amps > line.fuse + 1e-9) { out = true; if (!blown.has(line.id)) { p -= BLOW_COST; blown.add(line.id); } }
        for (const branch of line.branches) for (const id of branch) {
          const e = S.els[id];
          if (e.status !== 'on' || out) { p -= 1; continue; }
          const st = lampState(e, volts[id]);
          if (st !== 'lit') p -= 1;
        }
        if (!out && t > S.tick) blown.delete(line.id);
      }
    }
    return p;
  }

  // ---- Actions ------------------------------------------------------------------------------
  function lineOf(S, id) { return S.lines.find((l) => l.id === id); }
  function head(S) { return S.pending.length ? S.els[S.pending[0]] : null; }

  function place(S, e, line, mode) {
    e.line = line.id;
    e.mode = mode;
    e.status = 'on';
    if (!e.lantern && mode === 'series' && line.branches.length) line.branches[line.branches.length - 1].push(e.id);
    else line.branches.push([e.id]);
    S.pending.shift();
  }

  function fuseUnlocked(S) { return S.tick > 0 || Object.values(S.els).some((e) => e.status === 'on'); }

  window.GAME_RULES = {
    init(seed, t) {
      const S = { difficulty: 2, tick: 0, T, status: 'playing', cause: null, fire: null, tripped: false,
        litTicks: 0, darkTicks: 0, blows: 0, lastLit: 0, lastDark: 0, events: [], coach: 'start', main: 70,
        patience: 0, patienceMax: 0, lines: [], els: {}, schedule: [], surprises: [], pending: [], totalAmps: 0, clock: '18:00' };
      build(S, makeSpec(2, t.rand));
      return S;
    },
    actions(S) {
      const acts = [];
      const q = head(S);
      if (q) {
        for (const line of S.lines) {
          if (!line.open) continue;
          acts.push({ id: `hang-${line.id}`, at: line.id, type: 'hang' });
          if (q.lantern || line.branches.length) acts.push({ id: `chain-${line.id}`, at: line.id, type: 'chain' });
        }
      }
      if (fuseUnlocked(S)) {
        for (const line of S.lines) {
          if (!line.open) continue;
          if (line.blown) acts.push({ id: `mend-${line.id}`, at: line.id, type: 'mend' });
          else if (line.fuse < FUSES[FUSES.length - 1]) acts.push({ id: `swap-${line.id}`, at: line.id, type: 'swap' });
        }
      }
      acts.push({ id: 'run', idle: true, type: 'run' });
      return acts;
    },
    apply(S, a, tools) {
      S.events = [];
      const [verb, lid] = a.id.split('-');
      const line = lid && lineOf(S, lid);
      if (verb === 'hang' || verb === 'chain') {
        const e = head(S);
        place(S, e, line, verb === 'hang' ? 'parallel' : 'series');
        S.events.push({ kind: 'place', at: e.id, line: line.id, mode: e.mode });
        S.coach = e.lantern ? (e.mode === 'series' ? 'lanternChain' : 'lanternHang')
          : (e.mode === 'series' ? 'chainDim' : 'placed');
      } else if (verb === 'swap') {
        const next = FUSES[FUSES.indexOf(line.fuse) + 1];
        line.fuse = next;
        S.events.push({ kind: 'swap', line: line.id, fuse: next });
        S.coach = next > line.max ? 'swapUnsafe' : 'swapSafe';
      } else if (verb === 'mend') {
        line.blown = false;
        S.events.push({ kind: 'mend', line: line.id });
        S.coach = 'mended';
      } else {
        runTick(S, tools);
        const ev = S.events.map((x) => x.kind);
        S.coach = S.status === 'won' ? 'won' : S.status === 'lost' ? (S.cause === 'fire' ? 'fire' : 'lost')
          : ev.includes('blow') ? 'blew' : ev.includes('trip') ? 'trip' : ev.includes('burnout') ? 'burnout'
            : ev.includes('open') ? 'lineOpen' : S.pending.length ? 'request' : 'quiet';
      }
      refresh(S);
    },
    status(S) { return S.status; },
    progress(S) {
      if (S.status === 'lost') return 0;
      if (S.status === 'won') return 1;
      const p = projectedPatience(S);
      if (p < 0) return 0.02 * (S.tick / T);
      return Math.max(0, Math.min(0.99, 0.75 * Math.min(1, p / S.patienceMax) + 0.2 * (S.tick / T)));
    },
    tags(S, a) {
      const [verb, lid] = a.id.split('-');
      const line = lid && lineOf(S, lid);
      const out = [];
      if (verb === 'hang' || verb === 'chain') {
        const e = head(S);
        const series = verb === 'chain';
        // K2: a chain shares the volts; side by side each gets the full 120 V.
        out.push(e.lantern ? (series ? 'K2:follow' : 'K2:violate') : (series ? 'K2:violate' : 'K2:follow'));
        // K1: Ohm's law and the current law: will this line's known peak stay inside its fuse?
        const trial = JSON.parse(JSON.stringify(S));
        place(trial, trial.els[e.id], lineOf(trial, lid), series ? 'series' : 'parallel');
        const peak = peakAmps(trial, lineOf(trial, lid), S.tick);
        out.push(peak > line.fuse + 1e-9 ? 'K1:violate' : 'K1:follow');
      } else if (verb === 'swap') {
        const next = FUSES[FUSES.indexOf(line.fuse) + 1];
        out.push(next > line.max ? 'K3:violate' : 'K3:follow');
      } else if (verb === 'run') {
        // K4 judges the loads the player can see before advancing the clock.
        // Let the same fuse and burnout rules decide what reaches the main.
        const trial = knownTick(S);
        if (!trial.fire) out.push(trial.events.some((ev) => ev.kind === 'trip') ? 'K4:violate' : 'K4:follow');
      }
      return out;
    },
    phase(S) {
      const t = Math.min(S.tick, T - 1);
      return t < 3 ? 'dusk' : t < 6 ? 'supper' : t < 9 ? 'peak' : 'finale';
    },
    // Helpers the view reads (pure).
    calc: { knownTick, lineCalc, lampState, peakAmps, clock, V, T, WIRE, FUSES, KINDS },
    env: {
      observe(S) {
        const els = Object.values(S.els).map((e) => ({
          id: e.id, kind: e.kind, status: e.status, line: e.line || '', mode: e.mode || '',
          ohms: e.lantern ? e.lantern.r : e.R, lamps: e.lantern ? e.lantern.n : 1, ratedVolts: e.lantern ? e.lantern.vr : V,
          applianceOhms: e.app ? e.app.R : 0, applianceFrom: e.app ? e.app.from : 0, applianceTo: e.app ? e.app.to : 0,
          volts: e.volts, glow: e.glow,
        }));
        return {
          tick: S.tick, ticks: T, patience: S.patience, main: S.main, totalAmps: S.totalAmps,
          lines: S.lines.map((l) => ({ id: l.id, open: l.open, opens: l.opens, wireMax: l.max, fuse: l.fuse,
            blown: l.blown, amps: l.amps, branches: l.branches.map((b) => b.slice()) })),
          elements: els, pending: S.pending.slice(),
        };
      },
      task({ difficulty }, random) {
        return makeSpec(difficulty, random);
      },
      setup(S, { spec }) {
        S.tick = 0; S.status = 'playing'; S.litTicks = 0; S.darkTicks = 0; S.blows = 0;
        build(S, spec);
      },
      verify(S) {
        const outcome = S.status;
        return { success: outcome === 'won', outcome, score: S.litTicks,
          metrics: { patience: Math.max(0, S.patience), blows: S.blows, fire: S.fire ? 1 : 0, lit: S.litTicks } };
      },
      counterfactual(S) {
        const future = (q) => q.tick > S.tick;
        const swap = { house: 'bakery', bakery: 'arcade', arcade: 'house', noodle: 'laundry', laundry: 'noodle',
          karaoke: 'teahouse', teahouse: 'karaoke', lantern: 'lantern' };
        const variants = [
          { ...S, _rng: (S._rng ^ 1) >>> 0 },
          { ...S, seed: (S.seed ^ 1) >>> 0 },
          { ...S, surprises: S.surprises.map((x) => (x.tick > S.tick ? { ...x, u: 1 - x.u, tick: Math.min(T - 1, x.tick + 1) } : x)) },
          { ...S, schedule: S.schedule.map((q) => (future(q) && q.kind !== 'lantern'
            ? { ...q, kind: swap[q.kind], R: KINDS[swap[q.kind]].R } : q)) },
        ];
        // keep only variants that really change private state (e.g. night 1 has no surprise plug-ins)
        const same = JSON.stringify(S);
        return variants.filter((v) => JSON.stringify(v) !== same);
      },
    },
  };
})();
