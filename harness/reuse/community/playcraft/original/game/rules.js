// Clinic Scheduler (门诊调度室) — pure deterministic OS process simulation rules.
// No DOM, no Math.random, no Date: only S and kernel tools.
// Models Jobs vs. Processes (PCB), 1-CPU Concurrency vs. 2-CPU Parallelism,
// Preemption (context save in PCB), I/O Blocking, and the Seven-State Process Model
// (Silberschatz 10th ed. Ch. 3; Stallings 9th ed. Ch. 3 Fig. 3.9).
(() => {
  const BEATS = ['concurrency', 'parallelism', 'suspend', 'seven-state'];
  const NAME_COUNT = 16;

  // Difficulty recipes: the first shift starts at tier 1.
  // Archetypes:
  //   L  = Initial consult (2 ticks), lab, then a one-tick follow-up.
  //   R  = Light routine (work1=2, no lab)
  //   H  = Heavy routine (work1=8, no lab)
  //   U  = Urgent walk-in (work1=1, no lab, urgent=true)
  //   UL = Urgent + Lab (work1=2, lab=3, work2=1, urgent=true)
  const RECIPES = {
    1: {
      memInit: 4, memTight: 3, maxBad: 2, maxTicks: 140,
      beat2At: { done: 1, tick: 4 },
      beat3At: { done: 2, tick: 9 },
      beat4At: { done: 5, tick: 15 },
      waves: [
        { items: [{ a: 'L', t: 0, pat: 12 }, { a: 'H', t: 0 }] },
        { items: [{ a: 'H', t: 3 }, { a: 'U', t: 6, pat: 3 }] },
        { items: [{ a: 'L', t: 9 }, { a: 'L', t: 9 }, { a: 'L', t: 10 }, { a: 'U', t: 14 }] },
        // Late arrivals vary so the player must re-check who is waiting.
        { items: [{ a: 'R', t: 22 }, { a: 'L', t: 24, alternate: 'H' }] },
      ],
      patRoutine: [12, 16], patUrgent: [3, 4], labDur: [6, 7],
    },
    2: {
      memInit: 4, memTight: 3, maxBad: 2, maxTicks: 145,
      beat2At: { done: 1, tick: 4 },
      beat3At: { done: 2, tick: 8 },
      beat4At: { done: 5, tick: 18 },
      waves: [
        { items: [{ a: 'L', t: 0 }, { a: 'H', t: 0 }] },
        { items: [{ a: 'H', t: 3 }, { a: 'U', t: 6 }] },
        { items: [{ a: 'L', t: 9 }, { a: 'L', t: 9 }, { a: 'L', t: 10 }, { a: 'U', t: 14 }] },
        { items: [{ a: 'UL', t: 21 }, { a: 'H', t: 23 }, { a: 'R', t: 26 }] },
      ],
      patRoutine: [12, 15], patUrgent: [3, 4], labDur: [6, 7],
    },
    3: {
      memInit: 4, memTight: 3, maxBad: 2, maxTicks: 150,
      beat2At: { done: 1, tick: 4 },
      beat3At: { done: 2, tick: 9 },
      beat4At: { done: 5, tick: 18 },
      waves: [
        // Teach the consult/lab cycle first. Two long consultations then
        // overlap when the urgent walk-in arrives, making preemption useful.
        { items: [{ a: 'L', t: 0, pat: 12 }, { a: 'H', t: 0 }] },
        { items: [{ a: 'H', t: 3, pat: 12 }, { a: 'U', t: 6, pat: 2 }] },
        { items: [{ a: 'L', t: 9, pat: 10 }, { a: 'L', t: 9, pat: 10 }, { a: 'L', t: 10, pat: 10 }, { a: 'R', t: 13, pat: 7 }, { a: 'U', t: 14, pat: 5 }] },
        { items: [{ a: 'H', t: 20 }, { a: 'H', t: 21 }, { a: 'U', t: 24, pat: 2 }] },
      ],
      patRoutine: [12, 14], patUrgent: [7, 9], labDur: [6, 7],
    },
    4: {
      memInit: 3, memTight: 3, maxBad: 2, maxTicks: 160,
      beat2At: { done: 1, tick: 4 },
      beat3At: { done: 2, tick: 9 },
      beat4At: { done: 6, tick: 19 },
      waves: [
        { items: [{ a: 'L', t: 0 }, { a: 'H', t: 0 }] },
        { items: [{ a: 'H', t: 3 }, { a: 'U', t: 6, pat: 3 }, { a: 'R', t: 8 }] },
        { items: [{ a: 'L', t: 10, pat: 10 }, { a: 'L', t: 10, pat: 10 }, { a: 'L', t: 11, pat: 10 }, { a: 'R', t: 13, pat: 5 }, { a: 'U', t: 14, pat: 4 }] },
        // Let the lab reports start returning before the final rush.
        { items: [{ a: 'H', t: 25 }, { a: 'H', t: 26 }, { a: 'U', t: 30, pat: 2 }, { a: 'UL', t: 32, pat: 5 }] },
      ],
      patRoutine: [10, 12], patUrgent: [5, 7], labDur: [6, 7],
    },
  };

  function makePatient(t, id, arch, arrive, r, fixedPat) {
    const urgent = arch === 'U' || arch === 'UL';
    const needLab = arch === 'L' || arch === 'UL';
    const heavy = arch === 'H';
    // Dispatch consumes a tick. Keep the patient in the room until the doctor
    // finishes the second tick and can order a lab test.
    const work1 = needLab ? 2 : (heavy ? 8 : (urgent ? 1 : 2));
    const work2 = needLab ? 1 : 0;
    const labTotal = needLab ? (id === 0 ? 2 : (urgent ? 3 : t.int(r.labDur[0], r.labDur[1]))) : 0;
    const patRange = urgent ? r.patUrgent : r.patRoutine;
    const maxPatience = fixedPat ?? (id === 0 ? Math.max(12, patRange[1]) : t.int(patRange[0], patRange[1]));
    return {
      id,
      pid: null,
      nameIdx: (t.int(0, NAME_COUNT - 1) + id * 3) % NAME_COUNT,
      skin: t.int(0, 3),
      hair: t.int(0, 4),
      coat: urgent ? 5 : t.int(0, 4),
      urgent,
      st: arrive === 0 ? 'job' : 'future',
      arrive,
      work1,
      work2,
      workTotal: work1 + work2,
      prog: 0,
      needLab,
      labTotal,
      labRem: 0,
      labDone: false,
      room: -1,
      patience: maxPatience,
      maxPatience,
      wasPreempted: false,
      wasSuspended: false,
      pcbFreed: false,
      enteredBeat: 0,
    };
  }

  function buildShift(t, difficulty) {
    const tier = RECIPES[difficulty] ? difficulty : 3;
    const r = RECIPES[tier];
    const patients = [];
    let idx = 0;
    for (let w = 0; w < r.waves.length; w++) {
      const wave = r.waves[w];
      const jitter = w === 0 || w === 1 ? 0 : t.int(0, 1);
      for (const spec of wave.items) {
        const arrive = spec.t === 0 ? 0 : spec.t + jitter;
        const arch = spec.alternate && t.chance(0.5) ? spec.alternate : spec.a;
        patients.push(makePatient(t, idx, arch, arrive, r, spec.pat));
        idx++;
      }
    }
    return {
      difficulty: tier,
      lessons: [],
      tick: 0,
      beatIdx: 0,
      beat: BEATS[0],
      cpus: 1,
      memCap: r.memInit,
      memTight: r.memTight,
      beat2At: { ...r.beat2At },
      beat3At: { ...r.beat3At },
      beat4At: { ...r.beat4At },
      rooms: [-1, -1],
      nextPid: 101,
      patients,
      good: 0,
      bad: 0,
      urgentWait: null,
      strikes: 0,
      maxBad: r.maxBad,
      maxTicks: r.maxTicks,
      target: patients.length,
      total: patients.length,
      mem: 0,
      pcbCreated: 0,
      pcbFreed: 0,
      parallelTicks: 0,
      concurrentTicks: 0,
      swaps: 0,
      preempts: 0,
      lastAction: null,
      lastTransition: null,
      lastReward: 0,
      events: [],
    };
  }

  // ---- Helpers ----------------------------------------------------------------------------------
  const residentList = (S) => S.patients.filter((p) => p.st === 'ready' || p.st === 'running' || p.st === 'blocked');
  const residentCount = (S) => residentList(S).length;
  const byState = (S, st) => S.patients.filter((p) => p.st === st);
  const workRem = (p) => Math.max(0, p.workTotal - p.prog);

  // Priority ordering for selecting who is acted on in each zone:
  // Urgent first, then lowest remaining patience, then shortest remaining work (finished lab report first), then id.
  function sortForService(list) {
    return list.slice().sort((a, b) =>
      (b.urgent - a.urgent) ||
      (a.patience - b.patience) ||
      (workRem(a) - workRem(b)) ||
      (a.id - b.id));
  }

  function sortForSuspendBlocked(list) {
    // Suspend longest remaining lab wait first (keeps soon-to-finish lab patients inside).
    return list.slice().sort((a, b) =>
      (b.labRem - a.labRem) ||
      (a.urgent - b.urgent) ||
      (b.patience - a.patience) ||
      (a.id - b.id));
  }

  function sortForSuspendReady(list) {
    // Suspend lowest-priority routine patient with highest patience.
    return list.slice().sort((a, b) =>
      (a.urgent - b.urgent) ||
      (b.patience - a.patience) ||
      (workRem(b) - workRem(a)) ||
      (a.id - b.id));
  }

  function sortForActivateBlocked(list) {
    return list.slice().sort((a, b) =>
      (a.labRem - b.labRem) ||
      (b.urgent - a.urgent) ||
      (a.id - b.id));
  }

  function findPreemptCandidate(S) {
    // Must have all active CPUs occupied.
    for (let r = 0; r < S.cpus; r++) {
      if (S.rooms[r] === -1) return null;
    }
    const ready = sortForService(byState(S, 'ready'));
    if (!ready.length) return null;
    const challenger = ready[0];

    // Find a running patient that is less urgent than challenger.
    let bestRoom = -1;
    let bestVictim = null;
    for (let r = 0; r < S.cpus; r++) {
      const p = S.patients[S.rooms[r]];
      const urgentOverRoutine = challenger.urgent && !p.urgent;
      const criticalOverCalm = !p.urgent && challenger.patience <= 4 && p.patience > challenger.patience + 2 && workRem(p) >= 2;
      if (urgentOverRoutine || criticalOverCalm) {
        if (!bestVictim || workRem(p) > workRem(bestVictim) || (workRem(p) === workRem(bestVictim) && p.patience > bestVictim.patience)) {
          bestVictim = p;
          bestRoom = r;
        }
      }
    }
    return bestVictim ? { room: bestRoom, victim: bestVictim, challenger } : null;
  }

  function freeRoomCount(S) {
    let n = 0;
    for (let r = 0; r < S.cpus; r++) if (S.rooms[r] === -1) n++;
    return n;
  }

  function missedUrgent(S) {
    return S.patients.some(p => p.urgent && p.st === 'left');
  }

  function status(S) {
    if (S.strikes >= S.maxBad) return 'lost';
    if (S.tick >= S.maxTicks) return 'lost';
    const remaining = S.patients.filter((p) => p.st !== 'done' && p.st !== 'left').length;
    if (remaining === 0) return 'won';
    return 'playing';
  }

  function actions(S) {
    if (status(S) !== 'playing') return [];
    const list = [];
    const res = residentCount(S);
    const jobs = byState(S, 'job');
    const ready = byState(S, 'ready');
    const blocked = byState(S, 'blocked');
    const suspBlocked = byState(S, 'susp-blocked');
    const suspReady = byState(S, 'susp-ready');

    if (jobs.length > 0 && res < S.memCap) {
      list.push({ id: 'admit', type: 'admit' });
    } else if (jobs.length > 0 && res >= S.memCap) {
      list.push({ id: 'admit-susp', type: 'admit' });
    }
    if (S.rooms[0] === -1 && ready.length > 0) {
      list.push({ id: 'dispatch-0', type: 'dispatch' });
    }
    if (S.cpus >= 2 && S.rooms[1] === -1 && ready.length > 0) {
      list.push({ id: 'dispatch-1', type: 'dispatch' });
    }
    if (findPreemptCandidate(S)) {
      list.push({ id: 'preempt', type: 'preempt' });
    }
    if (blocked.length > 0) {
      list.push({ id: 'suspend-blocked', type: 'suspend-blocked' });
    }
    if (ready.length > 0) {
      list.push({ id: 'suspend-ready', type: 'suspend-ready' });
    }
    if (suspReady.length > 0 && res < S.memCap) {
      list.push({ id: 'activate-ready', type: 'activate-ready' });
    }
    if (suspBlocked.length > 0 && res < S.memCap) {
      list.push({ id: 'activate-blocked', type: 'activate-blocked' });
    }
    list.push({ id: 'tick', type: 'tick', idle: true });
    return list;
  }

  function tags(S, act) {
    const id = typeof act === 'string' ? act : act.id;
    const res = residentCount(S);
    const jobs = sortForService(byState(S, 'job'));
    const ready = sortForService(byState(S, 'ready'));
    const blocked = byState(S, 'blocked');
    const suspReady = sortForService(byState(S, 'susp-ready'));
    const free = freeRoomCount(S);
    const out = [];

    const candPreempt = findPreemptCandidate(S);
    const urgentPreempt = candPreempt && candPreempt.challenger.urgent;

    if (id === 'admit') {
      const topJob = jobs[0];
      const topSusp = suspReady[0];
      if (urgentPreempt) { out.push('K6:violate'); return out; }
      // Violating K5: admitting a routine new job while an outdoor Ready Suspended patient waits to be activated!
      if (topSusp && !topJob?.urgent) {
        out.push('K5:violate');
      } else {
        out.push('K1:follow');
      }
      return out;
    }

    if (id === 'admit-susp') {
      if (urgentPreempt) { out.push('K6:violate'); return out; }
      // Stallings Fig. 3.9 New -> Ready/Suspend branch: valid when RAM is full & no blocked patient to swap;
      // if an Active Blocked lab patient can free RAM instead, prefer K4 suspend-blocked.
      if (blocked.length > 0) {
        out.push('K4:violate');
      } else {
        out.push('K1:follow');
      }
      return out;
    }

    if (id === 'dispatch-0' || id === 'dispatch-1') {
      out.push('K2:follow');
      if (blocked.length > 0) out.push('K3:follow');
      return out;
    }

    if (id === 'preempt') {
      out.push('K6:follow');
      return out;
    }

    if (id === 'suspend-blocked') {
      if (urgentPreempt) { out.push('K6:violate'); return out; }
      const needSpace = res >= S.memCap && (jobs.length > 0 || suspReady.length > 0);
      out.push(needSpace ? 'K4:follow' : 'K4:violate');
      return out;
    }

    if (id === 'suspend-ready') {
      if (urgentPreempt) { out.push('K6:violate'); return out; }
      // Swapping out an Active Ready patient is only justified when memory is full, no Blocked exists, all CPUs are busy,
      // and an urgent job needs memory immediately.
      const urgentAtDoor = jobs.some((p) => p.urgent) || suspReady.some((p) => p.urgent);
      const justified = res >= S.memCap && blocked.length === 0 && free === 0 && urgentAtDoor && ready.some((p) => !p.urgent);
      out.push(justified ? 'K4:follow' : 'K4:violate');
      return out;
    }

    if (id === 'activate-ready') {
      out.push('K5:follow');
      return out;
    }

    if (id === 'activate-blocked') {
      // Bringing a still-blocked process back into RAM while ready work or jobs wait wastes memory.
      if (suspReady.length > 0 || jobs.length > 0 || res >= S.memCap - 1) {
        out.push('K5:violate');
      }
      return out;
    }

    if (id === 'tick') {
      if (free > 0 && ready.length > 0) {
        out.push('K2:violate', 'K3:violate');
      } else if (free > 0 && ready.length === 0 && res < S.memCap && jobs.length > 0) {
        out.push('K1:violate');
      }
      if (candPreempt) {
        out.push('K6:violate');
      }
      if (res >= S.memCap && blocked.length > 0 && (jobs.length > 0 || suspReady.length > 0)) {
        out.push('K4:violate');
      }
      if (res < S.memCap && suspReady.length > 0) {
        out.push('K5:violate');
      }
      return out;
    }

    return out;
  }

  // Retain first occurrences in the snapshot so replay and undo restore the same review.
  const lessonKeys = {
    admit: 'admit', dispatch: 'dispatch', 'io-block': 'io-block', 'io-wake': 'io-wake',
    parallel: 'parallel', preempt: 'preempt', done: 'done',
    'admit-susp': 'outside', 'suspend-ready': 'outside', 'suspend-blocked': 'outside',
    'activate-ready': 'return', 'activate-blocked': 'return',
  };

  function apply(S, act) {
    const id = typeof act === 'string' ? act : act.id;
    S.events = [];
    S.lastAction = id;
    S.lastTransition = null;
    let reward = 0;

    const recordTr = (from, to, p, kind) => {
      S.lastTransition = { from, to, pid: p.pid, id: p.id, kind };
      S.events.push({ kind, from, to, id: p.id, pid: p.pid, urgent: p.urgent });
    };

    const actedIds = new Set();

    // 1. Apply the player's scheduling decision.
    if (id === 'admit') {
      const target = sortForService(byState(S, 'job'))[0];
      if (target && residentCount(S) < S.memCap) {
        target.pid = S.nextPid++;
        target.st = 'ready';
        S.pcbCreated += 1;
        actedIds.add(target.id);
        recordTr('new', 'ready', target, 'admit');
        S.lastTransition.pcbOp = 'alloc';
        S.events.push({ kind: 'pcb-alloc', pid: target.pid, id: target.id, to: 'ready' });
        reward += 0.08;
      }
    } else if (id === 'admit-susp') {
      const target = sortForService(byState(S, 'job'))[0];
      if (target && residentCount(S) >= S.memCap) {
        target.pid = S.nextPid++;
        target.st = 'susp-ready';
        target.wasSuspended = true;
        S.pcbCreated += 1;
        S.swaps += 1;
        actedIds.add(target.id);
        recordTr('new', 'susp-ready', target, 'admit-susp');
        S.lastTransition.pcbOp = 'alloc';
        S.events.push({ kind: 'pcb-alloc', pid: target.pid, id: target.id, to: 'susp-ready' });
        reward += byState(S, 'blocked').length === 0 ? 0.06 : -0.04;
      }
    } else if (id === 'dispatch-0' || id === 'dispatch-1') {
      const room = id === 'dispatch-0' ? 0 : 1;
      const target = sortForService(byState(S, 'ready'))[0];
      if (target && room < S.cpus && S.rooms[room] === -1) {
        target.st = 'running';
        target.room = room;
        S.rooms[room] = target.id;
        actedIds.add(target.id);
        recordTr('ready', 'running', target, 'dispatch');
        reward += 0.1;
      }
    } else if (id === 'preempt') {
      const cand = findPreemptCandidate(S);
      if (cand) {
        const { room, victim, challenger } = cand;
        victim.st = 'ready';
        victim.room = -1;
        victim.wasPreempted = true;
        challenger.st = 'running';
        challenger.room = room;
        S.rooms[room] = challenger.id;
        S.preempts += 1;
        actedIds.add(challenger.id);
        actedIds.add(victim.id);
        S.events.push({ kind: 'preempt-out', from: 'running', to: 'ready', id: victim.id, pid: victim.pid });
        recordTr('ready', 'running', challenger, 'preempt');
        reward += 0.14;
      }
    } else if (id === 'suspend-blocked') {
      const target = sortForSuspendBlocked(byState(S, 'blocked'))[0];
      if (target) {
        const needed = residentCount(S) >= S.memCap && (byState(S, 'job').length > 0 || byState(S, 'susp-ready').length > 0);
        target.st = 'susp-blocked';
        target.wasSuspended = true;
        S.swaps += 1;
        actedIds.add(target.id);
        recordTr('blocked', 'susp-blocked', target, 'suspend-blocked');
        reward += needed ? 0.12 : -0.06;
      }
    } else if (id === 'suspend-ready') {
      const target = sortForSuspendReady(byState(S, 'ready'))[0];
      if (target) {
        target.st = 'susp-ready';
        target.wasSuspended = true;
        S.swaps += 1;
        actedIds.add(target.id);
        recordTr('ready', 'susp-ready', target, 'suspend-ready');
        reward -= 0.05;
      }
    } else if (id === 'activate-ready') {
      const target = sortForService(byState(S, 'susp-ready'))[0];
      if (target && residentCount(S) < S.memCap) {
        target.st = 'ready';
        actedIds.add(target.id);
        recordTr('susp-ready', 'ready', target, 'activate-ready');
        reward += 0.12;
      }
    } else if (id === 'activate-blocked') {
      const target = sortForActivateBlocked(byState(S, 'susp-blocked'))[0];
      if (target && residentCount(S) < S.memCap) {
        target.st = 'blocked';
        actedIds.add(target.id);
        recordTr('susp-blocked', 'blocked', target, 'activate-blocked');
        reward -= 0.06;
      }
    }

    // 2. Advance CPU execution (1 doctor = concurrency; 2 doctors = true parallelism!).
    const busyRooms = [];
    for (let r = 0; r < S.cpus; r++) {
      if (S.rooms[r] !== -1) busyRooms.push(r);
    }
    if (busyRooms.length === 2) {
      S.parallelTicks += 1;
      S.events.push({ kind: 'parallel', rooms: [S.rooms[0], S.rooms[1]] });
      reward += 0.06;
    } else if (busyRooms.length === 1 && (byState(S, 'blocked').length > 0 || byState(S, 'ready').length > 0)) {
      S.concurrentTicks += 1;
    }

    const justBlocked = new Set();
    for (const r of busyRooms) {
      const p = S.patients[S.rooms[r]];
      p.prog += 1;
      if (p.needLab && !p.labDone && p.prog === p.work1) {
        p.st = 'blocked';
        p.room = -1;
        p.labRem = p.labTotal;
        S.rooms[r] = -1;
        justBlocked.add(p.id);
        S.events.push({ kind: 'io-block', from: 'running', to: 'blocked', id: p.id, pid: p.pid });
        S.lastTransition = { from: 'running', to: 'blocked', pid: p.pid, id: p.id, kind: 'io-block' };
      } else if (p.prog >= p.workTotal) {
        p.st = 'done';
        p.room = -1;
        p.pcbFreed = true;
        S.rooms[r] = -1;
        S.good += 1;
        S.pcbFreed += 1;
        S.events.push({ kind: 'done', from: 'running', to: 'done', id: p.id, pid: p.pid, room: r, pcbOp: 'free' });
        S.events.push({ kind: 'pcb-free', pid: p.pid, id: p.id, room: r });
        S.lastTransition = { from: 'running', to: 'done', pid: p.pid, id: p.id, kind: 'done', pcbOp: 'free' };
        reward += 0.35;
      }
    }

    // 3. Advance Lab I/O timers for both Active Blocked and Blocked Suspended patients.
    for (const p of S.patients) {
      if (justBlocked.has(p.id)) continue;
      if (p.st === 'blocked' || p.st === 'susp-blocked') {
        p.labRem -= 1;
        if (p.labRem <= 0) {
          p.labRem = 0;
          p.labDone = true;
          if (p.st === 'blocked') {
            p.st = 'ready';
            S.events.push({ kind: 'io-wake', from: 'blocked', to: 'ready', id: p.id, pid: p.pid });
            S.lastTransition = { from: 'blocked', to: 'ready', pid: p.pid, id: p.id, kind: 'io-wake' };
          } else {
            // Core 7-state rule (K5): Blocked Suspended -> Ready Suspended (must still Activate!).
            p.st = 'susp-ready';
            S.events.push({ kind: 'susp-wake', from: 'susp-blocked', to: 'susp-ready', id: p.id, pid: p.pid });
            S.lastTransition = { from: 'susp-blocked', to: 'susp-ready', pid: p.pid, id: p.id, kind: 'susp-wake' };
          }
          actedIds.add(p.id); // Grace on the exact tick their report arrives.
        }
      }
    }

    // 4. Advance waiting patience (job, ready, susp-ready).
    for (const p of S.patients) {
      if (p.st === 'job' || p.st === 'ready' || p.st === 'susp-ready') {
        // Moving the same urgent case between waiting areas cannot buy time.
        const moved = S.events.some(e => e.id === p.id && (e.kind === 'suspend-ready' || e.kind === 'activate-ready'));
        if (actedIds.has(p.id) && !(p.urgent && moved)) continue;
        p.patience -= 1;
        if (p.patience <= 0) {
          p.patience = 0;
          const prev = p.st;
          p.st = 'left';
          if (p.pid !== null && !p.pcbFreed) {
            p.pcbFreed = true;
            S.pcbFreed += 1;
          }
          S.bad += 1;
          // Each routine walkout fills one warning box. An urgent one fills both.
          S.strikes = Math.min(S.maxBad, S.strikes + (p.urgent ? 2 : 1));
          S.events.push({ kind: 'walkout', from: prev, to: 'left', id: p.id, pid: p.pid });
          reward -= 0.7;
        }
      }
    }

    // 5. Advance shift clock & admit newly arrived walk-ins to the Job Pool.
    S.tick += 1;
    for (const p of S.patients) {
      if (p.st === 'future' && p.arrive <= S.tick) {
        p.st = 'job';
        S.events.push({ kind: 'arrive', from: 'future', to: 'job', id: p.id, urgent: p.urgent });
      }
    }

    // 6. Progressive Beat Unlocks (1 CPU -> 2 CPUs -> Tight RAM Suspend -> 7-State Climax).
    const resolved = S.good + S.bad;
    if (S.beatIdx === 0 && (resolved >= S.beat2At.done || S.tick >= S.beat2At.tick)) {
      S.beatIdx = 1;
      S.beat = BEATS[1];
      S.cpus = 2;
      S.events.push({ kind: 'beat', beat: S.beat });
    }
    if (S.beatIdx === 1 && (resolved >= S.beat3At.done || S.tick >= S.beat3At.tick)) {
      S.beatIdx = 2;
      S.beat = BEATS[2];
      S.memCap = S.memTight;
      S.events.push({ kind: 'beat', beat: S.beat });
    }
    if (S.beatIdx === 2 && (resolved >= S.beat4At.done || S.tick >= S.beat4At.tick)) {
      S.beatIdx = 3;
      S.beat = BEATS[3];
      S.events.push({ kind: 'beat', beat: S.beat });
    }

    for (const event of S.events) {
      const key = lessonKeys[event.kind];
      if (key && !S.lessons.some(row => row.key === key)) {
        S.lessons.push({ key, tick: S.tick, pid: event.pid ?? null });
      }
    }
    // Show the shortest outstanding urgent deadline. No countdown during lab work.
    const waiting = S.patients.filter(p => p.urgent && ['job', 'ready', 'susp-ready', 'left'].includes(p.st));
    S.urgentWait = waiting.length ? Math.min(...waiting.map(p => p.patience)) : null;
    S.mem = residentCount(S);
    const st = status(S);
    if (st === 'won') reward += 1.0;
    else if (st === 'lost') reward -= 1.0;
    S.lastReward = Math.round(reward * 1000) / 1000;
  }

  function preview(S, actId) {
    const sim = {
      ...S,
      lessons: S.lessons.slice(),
      rooms: S.rooms.slice(),
      events: [],
      patients: S.patients.map((p) => ({ ...p })),
    };
    apply(sim, actId);
    return {
      mem: sim.mem - (Number.isFinite(S.mem) ? S.mem : residentCount(S)),
      strikes: sim.strikes - S.strikes,
    };
  }

  // ---- Headless / Agent API Hooks ---------------------------------------------------------------
  function observe(S) {
    const rooms = [];
    for (let r = 0; r < 2; r++) {
      const idx = r < S.cpus ? S.rooms[r] : -1;
      if (idx >= 0) {
        const p = S.patients[idx];
        rooms.push({ occupied: true, urgent: p.urgent, prog: p.prog, workTotal: p.workTotal, needLab: p.needLab && !p.labDone });
      } else {
        rooms.push({ occupied: false, urgent: false, prog: 0, workTotal: 0, needLab: false });
      }
    }
    return {
      tick: S.tick,
      beat: S.beat,
      cpus: S.cpus,
      memCap: S.memCap,
      resident: residentCount(S),
      good: S.good,
      bad: S.bad,
      urgentWaiting: S.urgentWait !== null,
      maxBad: S.maxBad,
      total: S.total,
      rooms,
      jobs: sortForService(byState(S, 'job')).map((p) => ({
        urgent: p.urgent, patience: p.patience, needLab: p.needLab, workTotal: p.workTotal,
      })),
      ready: sortForService(byState(S, 'ready')).map((p) => ({
        urgent: p.urgent, patience: p.patience, workRem: workRem(p), labDone: p.labDone,
      })),
      blocked: sortForSuspendBlocked(byState(S, 'blocked')).map((p) => ({
        urgent: p.urgent, labRem: p.labRem, patience: p.patience,
      })),
      suspBlocked: sortForActivateBlocked(byState(S, 'susp-blocked')).map((p) => ({
        urgent: p.urgent, labRem: p.labRem, patience: p.patience,
      })),
      suspReady: sortForService(byState(S, 'susp-ready')).map((p) => ({
        urgent: p.urgent, patience: p.patience, workRem: workRem(p), labDone: p.labDone,
      })),
    };
  }

  function toText(obs) {
    return [
      `Tick ${obs.tick} (${obs.beat}) | CPUs: ${obs.cpus} | Memory: ${obs.resident}/${obs.memCap} | Cured: ${obs.good}/${obs.total} | Walkouts: ${obs.bad}/${obs.maxBad}`,
      `Rooms: ${obs.rooms.slice(0, obs.cpus).map((r, i) => `R${i + 1}:${r.occupied ? `${r.urgent ? 'URG' : 'REG'}(${r.prog}/${r.workTotal})` : 'FREE'}`).join(' ')}`,
      `Gate(Job): ${obs.jobs.length} | ActiveReady: ${obs.ready.length} | ActiveBlocked(Lab): ${obs.blocked.length} | SuspBlocked: ${obs.suspBlocked.length} | SuspReady: ${obs.suspReady.length}`,
    ].join('\n');
  }

  function makeTask(descriptor, random) {
    return {
      difficulty: descriptor.difficulty,
      salt: Math.floor(random() * 0x7fffffff),
    };
  }

  function setupTask(S, task) {
    // Re-seed deterministically from task descriptor so each difficulty rung produces distinct shift pressure.
    let rng = ((task.seed ^ ((task.spec?.salt || 0) + task.difficulty * 7919)) >>> 0) || 1;
    const rand = () => {
      rng = (rng + 0x6d2b79f5) >>> 0;
      let m = Math.imul(rng ^ (rng >>> 15), rng | 1);
      m ^= m + Math.imul(m ^ (m >>> 7), m | 61);
      return ((m ^ (m >>> 14)) >>> 0) / 4294967296;
    };
    const tools = {
      rand,
      int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(rand() * arr.length)],
      chance: (p) => rand() < p,
    };
    const fresh = buildShift(tools, task.difficulty);
    Object.assign(S, fresh);
    S._rng = rng;
  }

  function verify(S) {
    const st = status(S);
    if (st === 'playing') return null;
    const score = Math.round((S.good * 10 - S.bad * 18 + S.parallelTicks * 1.5 - S.tick * 0.25) * 100) / 100;
    return {
      success: st === 'won',
      outcome: st,
      score,
      metrics: {
        good: S.good,
        bad: S.bad,
        parallelTicks: S.parallelTicks,
        swaps: S.swaps,
      },
    };
  }

  function counterfactual(S) {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const v1 = clone(S);
    const v2 = clone(S);
    v1._rng = (S._rng ^ 0x5a5a5a5a) >>> 0;
    v2._rng = (S._rng ^ 0xa5a5a5a5) >>> 0;
    for (const p of v1.patients) {
      if (p.st === 'future') {
        p.urgent = !p.urgent;
        p.needLab = !p.needLab;
        p.arrive += 2;
      }
    }
    for (const p of v2.patients) {
      if (p.st === 'future') {
        p.work1 = p.work1 === 1 ? 2 : 1;
        p.workTotal = p.work1 + p.work2;
        p.arrive += 4;
      }
    }
    return [v1, v2];
  }

  // ---- Deterministic Verification Helpers for Requirements R4, R5, R6 ---------------------------
  function makeStubTools() {
    let x = 1234567;
    const rand = () => { x = (x + 0x6d2b79f5) >>> 0; return (x % 1000) / 1000; };
    return { rand, int: (a, b) => a + Math.floor(rand() * (b - a + 1)), pick: (arr) => arr[0], chance: () => false };
  }

  function verifyParallelism() {
    const S = buildShift(makeStubTools(), 3);
    if (S.cpus !== 1) return false;
    // Simulate Beat 2 unlock (2 CPUs) with 2 ready patients simultaneously dispatched.
    S.beatIdx = 1; S.beat = 'parallelism'; S.cpus = 2;
    S.patients[0].st = 'ready'; S.patients[0].pid = 101; S.patients[0].urgent = false; S.patients[0].patience = 5; S.patients[0].needLab = false; S.patients[0].work1 = 2; S.patients[0].work2 = 0; S.patients[0].workTotal = 2; S.patients[0].prog = 0;
    S.patients[1].st = 'ready'; S.patients[1].pid = 102; S.patients[1].urgent = false; S.patients[1].patience = 10; S.patients[1].needLab = false; S.patients[1].work1 = 2; S.patients[1].work2 = 0; S.patients[1].workTotal = 2; S.patients[1].prog = 0;
    apply(S, 'dispatch-0');
    const before = S.parallelTicks;
    apply(S, 'dispatch-1');
    return S.parallelTicks === before + 1 && S.patients[0].prog === 2 && S.patients[1].prog === 1;
  }

  function verifySevenStateLoop() {
    const S = buildShift(makeStubTools(), 3);
    S.memCap = 2; S.cpus = 1;
    // Occupy both memory slots: P0 in Lab (Active Blocked), P1 in Room 0 (Running).
    S.patients[0].st = 'blocked'; S.patients[0].pid = 101; S.patients[0].needLab = true; S.patients[0].labRem = 2; S.patients[0].prog = 1; S.patients[0].work1 = 1; S.patients[0].work2 = 1; S.patients[0].workTotal = 2;
    S.patients[1].st = 'running'; S.patients[1].pid = 102; S.patients[1].room = 0; S.patients[1].needLab = false; S.patients[1].work1 = 4; S.patients[1].workTotal = 4; S.patients[1].prog = 0;
    S.rooms[0] = 1;
    if (residentCount(S) !== 2) return false;
    // Step 1: Suspend P0 (Active Blocked -> Blocked Suspended), freeing 1 memory slot.
    apply(S, 'suspend-blocked');
    if (S.patients[0].st !== 'susp-blocked' || residentCount(S) !== 1) return false;
    // Step 2: Advance lab outdoors -> Blocked Suspended automatically becomes Ready Suspended.
    apply(S, 'tick');
    if (S.patients[0].st !== 'susp-ready' || !S.patients[0].labDone) return false;
    // Step 3: Verify Ready Suspended CANNOT be dispatched directly (no dispatch-0 legal).
    S.patients[1].st = 'done'; S.rooms[0] = -1;
    const actsBeforeActivate = actions(S).map((a) => a.id);
    if (actsBeforeActivate.includes('dispatch-0')) return false;
    // Step 4: Activate Ready Suspended -> Active Ready, then dispatch-0 -> Running -> Done!
    apply(S, 'activate-ready');
    if (S.patients[0].st !== 'ready') return false;
    apply(S, 'dispatch-0');
    return S.patients[0].st === 'done';
  }

  function verifyPreemption() {
    const S = buildShift(makeStubTools(), 3);
    S.cpus = 1; S.memCap = 4;
    S.patients[0].st = 'running'; S.patients[0].pid = 101; S.patients[0].room = 0; S.patients[0].urgent = false; S.patients[0].needLab = false; S.patients[0].work1 = 3; S.patients[0].work2 = 0; S.patients[0].workTotal = 3; S.patients[0].prog = 1;
    S.rooms[0] = 0;
    S.patients[1].st = 'ready'; S.patients[1].pid = 102; S.patients[1].urgent = true; S.patients[1].needLab = false; S.patients[1].work1 = 2; S.patients[1].work2 = 0; S.patients[1].workTotal = 2; S.patients[1].prog = 0;
    apply(S, 'preempt');
    return S.patients[0].st === 'ready' && S.patients[0].prog === 1 && S.patients[0].wasPreempted === true && S.patients[1].st === 'running' && S.patients[1].prog === 1;
  }

  window.GAME_RULES = {
    BEATS,
    RECIPES,
    sortForService,
    residentCount,
    workRem,
    verifyParallelism,
    verifySevenStateLoop,
    verifyPreemption,
    missedUrgent,
    init(seed, tools, tier = 1) {
      return buildShift(tools, tier);
    },
    status,
    actions,
    apply,
    preview,
    tags,
    phase: (S) => S.beat,
    progress: (S) => Math.max(0, Math.min(1, S.good / Math.max(1, S.total))),
    env: {
      observe,
      toText,
      reward: (S) => S.lastReward || 0,
      task: makeTask,
      setup: setupTask,
      verify,
      counterfactual,
    },
  };
})();
