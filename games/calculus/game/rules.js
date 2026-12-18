// Pencil Line Express — pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
//
// The player draws a speed-time line in four-second columns. Each column is a straight segment from
// the current speed v0 to the chosen speed v1, so the distance covered in it is the area of the
// trapezoid under the segment: (v0 + v1) / 2 * 4 metres (net change theorem: position = start +
// integral of speed). The slope of the segment is the acceleration (a = dv/dt): the motor allows at
// most +1 m/s², the service brake -1 m/s², and anything steeper than that, down to -2 m/s², is an
// emergency stop that spills the tea.
(() => {
  const DT = 4;            // seconds per column
  const ACC = 4;           // most speed gained in one column (1 m/s² × 4 s)
  const BRAKE = 4;         // most speed shed in one column at the service brake (1 m/s²)
  const EMERGENCY = 8;     // most speed shed with the emergency brake (2 m/s²)
  const STEP = 2;          // speeds are drawn in whole steps of 2 m/s
  const OVERDUE = 40;      // seconds after the due time when control cancels an unfinished leg
  const STATIONS = ['maple', 'mill', 'ash', 'lantern', 'orchard', 'clock'];

  // Live rule inputs, one slot per knowledge rule. Every reset restores these defaults; a rule
  // replay may change one scalar to show what the rule decides (see design/knowledge.json ruleCases).
  const DEFAULTS = {
    K1: { area: 'trapezoid' },   // distance per column: trapezoid under the segment (or 'top-speed' rectangle)
    K2: { serviceBrake: BRAKE }, // speed shed per column without spilling: b = 1 m/s²
    K3: { motor: ACC },          // speed gained per column: the motor's slope cap, 1 m/s²
    K4: { enforced: true },      // a red signal passed before its clear time is a SPAD
    K5: { enforced: true },      // the restriction limits speed by position
  };
  let P = JSON.parse(JSON.stringify(DEFAULTS));
  function setStructureParameter(slot, key, value) {
    if (!P[slot] || !Object.hasOwn(P[slot], key) || typeof value !== typeof DEFAULTS[slot][key]) return false;
    P[slot][key] = value;
    return true;
  }

  const area = (v0, v1) => P.K1.area === 'top-speed' ? Math.max(v0, v1) * DT : (v0 + v1) * DT / 2;
  // Distance the train needs to stop from v using steps of at most `step` per column.
  function stopDistance(v, step = P.K2.serviceBrake) {
    let d = 0;
    while (v > 0) { const n = Math.max(0, v - step); d += area(v, n); v = n; }
    return d;
  }
  // Position reached tau seconds into a segment from v0 to v1 that starts at s0.
  const posAt = (s0, v0, v1, tau) => s0 + v0 * tau + (v1 - v0) * tau * tau / (2 * DT);
  const speedAt = (v0, v1, tau) => v0 + (v1 - v0) * tau / DT;
  // Time into the segment when the (non-decreasing) position first reaches x.
  function reach(s0, v0, v1, x) {
    if (x <= s0) return 0;
    let lo = 0, hi = DT;
    for (let i = 0; i < 48; i += 1) {
      const mid = (lo + hi) / 2;
      if (posAt(s0, v0, v1, mid) >= x) hi = mid; else lo = mid;
    }
    return hi;
  }

  // Everything one column does, judged against the leg's limits. Used by the rules, the planner and tags.
  function judge(L, t0, s0, v0, v1) {
    const s1 = s0 + area(v0, v1);
    const t1 = t0 + DT;
    const out = { s1, t1, spill: v0 - v1 > P.K2.serviceBrake, speeding: false, spad: false, overrun: s1 > L.mark + L.tol.ok };
    if (P.K4.enforced && L.signal && s0 <= L.signal.at && s1 > L.signal.at) {
      out.spad = t0 + reach(s0, v0, v1, L.signal.at) < L.signal.clear;
    }
    if (P.K5.enforced && L.zone && s1 >= L.zone.from && s0 <= L.zone.to) {
      const ta = reach(s0, v0, v1, L.zone.from);
      const tb = s1 <= L.zone.to ? DT : reach(s0, v0, v1, L.zone.to);
      const fastest = Math.max(speedAt(v0, v1, ta), speedAt(v0, v1, tb));
      out.speeding = fastest > L.zone.limit + 1e-9;
    }
    return out;
  }

  // True when, after a column ending at (t, s, v), even emergency braking would carry the train
  // past the red signal before its clear time: the signal is passed at danger whatever comes next.
  function committedToRed(L, t, s, v) {
    if (!L.signal || s > L.signal.at) return false;
    while (v > 0) {
      const n = Math.max(0, v - EMERGENCY);
      if (s + area(v, n) > L.signal.at) return t + reach(s, v, n, L.signal.at) < L.signal.clear;
      s += area(v, n); v = n; t += DT;
    }
    return false;
  }

  function speeds(L, v) {
    const lo = Math.max(0, v - EMERGENCY), hi = Math.min(L.vmax, v + P.K3.motor);
    const list = [];
    for (let n = lo; n <= hi; n += STEP) list.push(n);
    return list;
  }

  // Breadth-first search over columns for the earliest clean stop on the chalk mark (no spill,
  // no violation). Time only matters while the signal is still red, so states are keyed by
  // (position, speed) once the signal has cleared and by (position, speed, column) before that.
  function plan(L, start = { t: 0, s: 0, v: 0 }, maxCols = 80) {
    const clearCol = L.signal ? Math.ceil(L.signal.clear / DT) : 0;
    const t0col = Math.round(start.t / DT);
    const seen = new Set();
    let layer = [{ s: start.s, v: start.v, prev: null, n: null }];
    for (let c = 0; c < maxCols && layer.length; c += 1) {
      const col = t0col + c;
      const next = [];
      for (const node of layer) {
        for (const n of speeds(L, node.v)) {
          if (node.v - n > P.K2.serviceBrake) continue;
          const j = judge(L, col * DT, node.s, node.v, n);
          if (j.spad || j.speeding || j.s1 > L.mark + L.tol.gold) continue;
          const key = `${j.s1}|${n}|${col + 1 < clearCol ? col + 1 : -1}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const child = { s: j.s1, v: n, prev: node, n };
          if (n === 0 && Math.abs(j.s1 - L.mark) <= L.tol.gold && j.s1 !== start.s) {
            const path = [];
            for (let x = child; x.prev; x = x.prev) path.unshift(x.n);
            return { cols: c + 1, path };
          }
          next.push(child);
        }
      }
      layer = next;
    }
    return null;
  }

  const TIERS = {
    campaign: { tickets: 3, target: 9, tol: { gold: 3, silver: 8, ok: 16 } },
    1: { tickets: 2, target: 0, tol: { gold: 4, silver: 10, ok: 18 }, slack: 1.6 },
    2: { tickets: 3, target: 3, tol: { gold: 3, silver: 8, ok: 16 }, slack: 1.8 },
    3: { tickets: 2, target: 6, tol: { gold: 2, silver: 5, ok: 10 }, slack: 1.35 },
  };

  // Build one leg from a random source. `kind` picks which hazards the leg carries.
  function makeLeg(int, kind, opts) {
    const even = (lo, hi) => 2 * int(Math.ceil(lo / 2), Math.floor(hi / 2));
    const quad = (lo, hi) => 4 * int(Math.ceil(lo / 4), Math.floor(hi / 4));
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const [lo, hi] = opts.dist;
      const mark = quad(lo, hi);
      const L = { kind, mark, vmax: opts.vmax ?? 20, tol: opts.tol, zone: null, signal: null };
      if (kind === 'zone' || kind === 'both') {
        // On a combined leg the signal comes first and the restriction after it.
        const from = kind === 'both' ? even(mark * 0.48, mark * 0.58) : even(mark * 0.3, mark * 0.42);
        L.zone = { from, to: from + even(mark * 0.18, mark * 0.26), limit: int(opts.limit?.[0] ?? 7, opts.limit?.[1] ?? 10) };
      }
      if (kind === 'signal' || kind === 'both') {
        const at = even(mark * (kind === 'both' ? 0.22 : 0.28), mark * (kind === 'both' ? 0.32 : 0.4));
        const free = plan({ ...L, signal: null, tol: { ...L.tol, gold: L.tol.gold } });
        if (!free) continue;
        // The signal clears some time after the fastest clean run would reach it.
        let s = 0, v = 0, tReach = 0;
        for (const n of free.path) {
          const j = judge(L, tReach, s, v, n);
          if (j.s1 > at) { tReach += reach(s, v, n, at); break; }
          s = j.s1; v = n; tReach += DT;
        }
        L.signal = { at, clear: 4 * Math.ceil((tReach + int(opts.hold?.[0] ?? 8, opts.hold?.[1] ?? 20)) / 4) };
      }
      const best = plan(L);
      if (!best) continue;
      L.best = best.cols * DT;
      L.due = DT * Math.ceil(best.cols * opts.slack);
      return L;
    }
    throw new Error('no feasible leg');
  }

  function campaignLegs(int) {
    const tol = TIERS.campaign.tol;
    return [
      makeLeg(int, 'open', { dist: [330, 400], tol, slack: 1.4 }),
      makeLeg(int, 'zone', { dist: [460, 560], tol, slack: 1.35, limit: [12, 14] }),
      makeLeg(int, 'signal', { dist: [460, 560], tol, slack: 1.3, hold: [16, 28] }),
      makeLeg(int, 'both', { dist: [600, 720], tol, slack: 1.25, limit: [7, 9], hold: [16, 28] }),
      makeLeg(int, 'both', { dist: [720, 860], tol, slack: 1.2, limit: [6, 8], hold: [16, 32] }),
    ].map((L, i) => ({ ...L, id: `leg-${i + 1}`, from: STATIONS[i], to: STATIONS[i + 1] }));
  }

  // Each station issues a fresh book of tickets: a leg is lost only if every ticket in it is torn.
  function startLeg(S) {
    S.t = 0; S.pos = 0; S.v = 0;
    S.tickets = S.ticketBook;
    S.trace = [{ t: 0, v: 0, s: 0 }];
    S.flags = { late: false, spad: false, speeding: false, spill: false };
  }
  const leg = (S) => S.legs[Math.min(S.leg, S.legs.length - 1)];

  function loseTicket(S, cause) {
    S.tickets = Math.max(0, S.tickets - 1);
    S.ev.push({ kind: 'ticket', cause, left: S.tickets });
    S.rw -= 0.3;
    if (S.tickets === 0 && !S.out) { S.out = 'lost'; S.cause = cause; }
  }

  function finishLeg(S, result) {
    const L = leg(S);
    const record = { id: L.id, from: L.from, to: L.to, mark: L.mark, ...result, time: S.t, due: L.due, ...S.flags };
    S.done.push(record);
    S.legsDone = S.done.length;
    S.stopError = record.error; S.stopSpill = record.spill;
    S.lastLeg = { leg: L, trace: S.trace, record };
    S.points += record.points;
    S.rw += record.points * 0.1;
    S.ev.push({ kind: 'leg', record });
    if (S.out) return;
    if (S.done.length >= S.legs.length) {
      // The terminus only honours the run if the stars earned for precise stops reach the target.
      if (S.points >= S.target) { S.out = 'won'; S.ev.push({ kind: 'won' }); }
      else { S.out = 'lost'; S.cause = 'stars'; S.ev.push({ kind: 'short', need: S.target, got: S.points }); }
      return;
    }
    S.leg += 1;
    startLeg(S);
  }

  const MEDAL_POINTS = { gold: 3, silver: 2, bronze: 1, none: 0 };
  function medalFor(L, error) {
    const e = Math.abs(error);
    return e <= L.tol.gold ? 'gold' : e <= L.tol.silver ? 'silver' : 'bronze';
  }

  window.GAME_RULES = {
    consts: { DT, ACC, BRAKE, EMERGENCY, OVERDUE, STEP, STATIONS },
    mech: { EMERGENCY, area, stopDistance, judge, committedToRed, plan, speeds, posAt, speedAt, reach, medalFor, MEDAL_POINTS },
    structureParameters: () => JSON.parse(JSON.stringify(P)),
    setStructureParameter,
    init(seed, t) {
      P = JSON.parse(JSON.stringify(DEFAULTS));
      const S = {
        mode: 'campaign', legs: campaignLegs(t.int), leg: 0, ticketBook: TIERS.campaign.tickets, tickets: TIERS.campaign.tickets,
        target: TIERS.campaign.target, legsDone: 0, stopError: null, stopSpill: null,
        done: [], points: 0, out: null, cause: null, ev: [], rw: 0, lastLeg: null, last: null,
      };
      startLeg(S);
      return S;
    },
    actions(S) {
      const L = leg(S);
      return speeds(L, S.v).map((n) => {
        const type = n > S.v ? 'accelerate' : n === S.v ? 'hold' : S.v - n > P.K2.serviceBrake ? 'emergency' : 'brake';
        const a = { id: `speed-${n}`, type };
        if (n === S.v) { a.idle = true; a.input = { kind: 'key', key: 'Space' }; }
        return a;
      });
    },
    apply(S, a) {
      S.ev = [];
      S.rw = 0;
      const L = leg(S);
      const v0 = S.v, v1 = Number(a.id.slice(6));
      const j = judge(L, S.t, S.pos, v0, v1);
      S.last = { v0, v1, s0: S.pos, t0: S.t, legIndex: S.leg, ...j };
      S.ev.push({ kind: 'segment', v0, v1, metres: j.s1 - S.pos });
      S.t = j.t1;
      if (j.spill && !S.flags.spill) { S.flags.spill = true; S.ev.push({ kind: 'spill' }); }
      else if (j.spill) S.ev.push({ kind: 'spill' });
      if (j.overrun) {
        // The train runs off the end of the platform into the buffer stop.
        S.pos = L.mark + L.tol.ok + 6;
        S.v = 0;
        S.trace.push({ t: S.t, v: v1, s: j.s1 });
        S.ev.push({ kind: 'overrun', by: j.s1 - (L.mark + L.tol.ok) });
        loseTicket(S, 'overrun');
        finishLeg(S, { error: j.s1 - L.mark, medal: 'none', points: 0, overrun: true });
        return;
      }
      S.pos = j.s1;
      S.v = v1;
      S.trace.push({ t: S.t, v: v1, s: j.s1 });
      if (j.spad && !S.flags.spad) {
        // A signal passed at danger takes the train out of service: every ticket on the leg is torn.
        S.flags.spad = true; S.ev.push({ kind: 'spad' });
        while (S.tickets > 0 && !S.out) loseTicket(S, 'spad');
      }
      if (j.speeding && !S.flags.speeding) { S.flags.speeding = true; S.ev.push({ kind: 'speeding' }); loseTicket(S, 'speeding'); }
      const arrived = v1 === 0 && S.pos >= L.mark - L.tol.ok && S.pos !== S.last.s0;
      if (S.t > L.due && !S.flags.late) { S.flags.late = true; S.ev.push({ kind: 'late' }); loseTicket(S, 'late'); }
      if (arrived) {
        const error = S.pos - L.mark;
        let medal = medalFor(L, error);
        if (S.flags.spill) medal = medal === 'gold' ? 'silver' : 'bronze';
        // A late arrival is still an arrival, but it cannot be gold.
        if (S.flags.late && medal === 'gold') medal = 'silver';
        // A red signal passed at danger or speeding in the restriction voids the leg's medal.
        const voided = S.flags.spad || S.flags.speeding;
        if (voided) medal = 'none';
        finishLeg(S, { error, medal, points: MEDAL_POINTS[medal], overrun: false, voided });
        return;
      }
      if (S.t >= L.due + OVERDUE) {
        S.ev.push({ kind: 'cancelled' });
        loseTicket(S, 'cancelled');
        finishLeg(S, { error: S.pos - L.mark, medal: 'none', points: 0, overrun: false, cancelled: true });
        return;
      }
      if (S.out) finishLeg(S, { error: S.pos - L.mark, medal: 'none', points: 0, overrun: false });
    },
    status(S) { return S.out || 'playing'; },
    progress(S) {
      if (S.out === 'won') return 1;
      if (S.out === 'lost') return 0;
      const L = leg(S);
      const along = Math.max(0, Math.min(1, S.pos / L.mark));
      const safe = S.pos + stopDistance(S.v) <= L.mark + L.tol.ok ? 1 : 0.4;
      const run = (S.done.length + 0.9 * along * safe) / S.legs.length;
      // Stars decide the terminus, so precise stops count alongside distance covered.
      const stars = Math.min(1, S.points / (3 * S.legs.length));
      const clean = S.flags.spad || S.flags.speeding ? 0 : 1;
      return 0.55 * run + 0.35 * stars + 0.1 * clean * (S.tickets / S.ticketBook);
    },
    phase(S) { return leg(S).id; },
    // Knowledge tags: K1 area = distance, K2 braking area grows with v², K3 slope = acceleration,
    // K4 position at the signal's clear time, K5 a speed limit that applies by position.
    tags(S, a) {
      const L = leg(S);
      const v1 = Number(a.id.slice(6));
      const j = judge(L, S.t, S.pos, S.v, v1);
      const left = L.mark + L.tol.ok - j.s1;
      const tags = [];
      if (j.overrun || stopDistance(v1, EMERGENCY) > left) tags.push('K1:violate');
      else if (v1 > 0 || S.pos > 0) tags.push('K1:follow');
      if (!j.overrun) {
        if (stopDistance(v1) > left && stopDistance(v1, EMERGENCY) <= left) tags.push('K2:violate');
        else if (v1 < S.v && stopDistance(S.v) >= L.mark - S.pos - 2 * DT * S.v) tags.push('K2:follow');
      }
      if (j.spill) tags.push('K3:violate');
      else if (v1 < S.v) tags.push('K3:follow');
      if (L.signal && S.pos <= L.signal.at && S.t < L.signal.clear) {
        // Committing to the red: after this column not even the emergency brake keeps the train
        // short of the signal before its clear time.
        tags.push(j.spad || committedToRed(L, j.t1, j.s1, v1) ? 'K4:violate' : 'K4:follow');
      }
      if (L.zone && S.pos <= L.zone.to) {
        const before = j.s1 < L.zone.from;
        const tooFast = before ? stopDistance(v1) - stopDistance(Math.min(v1, L.zone.limit)) > L.zone.from - j.s1 : v1 > L.zone.limit;
        tags.push(j.speeding || tooFast ? 'K5:violate' : 'K5:follow');
      }
      return tags;
    },
    env: {
      observe(S) {
        const L = leg(S);
        return {
          leg: S.leg + 1, legs: S.legs.length, time: S.t, due: L.due, position: S.pos, speed: S.v,
          mark: L.mark, vmax: L.vmax, tolGold: L.tol.gold, tolSilver: L.tol.silver, tolPlatform: L.tol.ok,
          hasZone: Boolean(L.zone), zoneFrom: L.zone?.from ?? 0, zoneTo: L.zone?.to ?? 0, zoneLimit: L.zone?.limit ?? 0,
          hasSignal: Boolean(L.signal), signalAt: L.signal?.at ?? 0, signalClear: L.signal?.clear ?? 0,
          tickets: S.tickets, points: S.points, target: S.target, spilled: S.flags.spill, late: S.flags.late,
        };
      },
      reward(S) {
        if (S.out === 'won') return 1;
        if (S.out === 'lost') return -1;
        return S.rw;
      },
      task({ difficulty }, random) {
        const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
        const T = TIERS[difficulty];
        const base = { tol: T.tol, slack: T.slack };
        const legs = difficulty === 1
          ? [makeLeg(int, 'open', { ...base, dist: [200, 280], vmax: 16 })]
          : difficulty === 2
            ? [makeLeg(int, 'zone', { ...base, dist: [360, 460], limit: [8, 10] }),
              makeLeg(int, 'signal', { ...base, dist: [360, 460], hold: [8, 16] })]
            : [makeLeg(int, 'zone', { ...base, dist: [460, 560], limit: [7, 9] }),
              makeLeg(int, 'signal', { ...base, dist: [460, 560], hold: [8, 16] }),
              makeLeg(int, 'both', { ...base, dist: [600, 760], limit: [7, 10], hold: [8, 20] })];
        return { tickets: T.tickets, target: T.target, legs: legs.map((L, i) => ({ ...L, id: `leg-${i + 1}`, from: STATIONS[i], to: STATIONS[i + 1] })) };
      },
      setup(S, { spec }) {
        S.mode = 'task';
        S.legs = spec.legs;
        S.ticketBook = spec.tickets;
        S.target = spec.target;
        S.leg = 0; S.done = []; S.legsDone = 0; S.stopError = null; S.stopSpill = null; S.points = 0; S.out = null; S.cause = null; S.ev = []; S.rw = 0; S.lastLeg = null; S.last = null;
        startLeg(S);
      },
      verify(S) {
        const outcome = S.out || 'lost';
        const golds = S.done.filter((r) => r.medal === 'gold').length;
        return {
          success: outcome === 'won', outcome, score: S.points * 10 + S.tickets,
          metrics: { legs: S.done.length, points: S.points, golds, tickets: S.tickets,
            meanError: S.done.length ? Math.round(S.done.reduce((sum, r) => sum + Math.abs(r.error), 0) / S.done.length) : 0 },
        };
      },
      counterfactual(S) {
        // Later legs are hidden until they start; changing them must not change what the driver sees now.
        const variants = [{ ...S, seed: (S.seed ^ 1) >>> 0 }, { ...S, _rng: (S._rng ^ 1) >>> 0 }];
        if (S.leg + 1 < S.legs.length) {
          variants.push({ ...S, legs: S.legs.map((L, i) => (i > S.leg ? { ...L, mark: L.mark + 40, due: L.due + 12 } : L)) });
        }
        return variants;
      },
    },
  };
})();
