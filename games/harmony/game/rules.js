// Street Band — pure rules. No DOM, no Math.random, no Date: only S and the kernel tools.
// One step = one bar. The singer's melody note for the bar is known (the lead sheet shows the
// next bars); the player picks the chord (and its bass) that the band plays under it.
// Every outcome is decided by the functional-harmony rules in design/knowledge.json (K1..K7),
// computed on scale degrees, so the judgement is independent of key, tempo and audio.
(() => {
  // ---- Chord vocabulary (major key, scale degrees 0=do .. 6=ti) ----------------------------
  const CHORDS = {
    I: { deg: 0, inv: 0, fn: 'T' },
    I6: { deg: 0, inv: 1, fn: 'T' },
    ii: { deg: 1, inv: 0, fn: 'PD' },
    ii6: { deg: 1, inv: 1, fn: 'PD' },
    iii: { deg: 2, inv: 0, fn: 'T' },
    IV: { deg: 3, inv: 0, fn: 'PD' },
    V: { deg: 4, inv: 0, fn: 'D' },
    V6: { deg: 4, inv: 1, fn: 'D' },
    V7: { deg: 4, inv: 0, fn: 'D', seventh: true },
    vi: { deg: 5, inv: 0, fn: 'T' },
    viio6: { deg: 6, inv: 1, fn: 'D' },
  };
  const CHORD_IDS = Object.keys(CHORDS);
  const mod7 = (n) => ((n % 7) + 7) % 7;
  const tones = (id) => {
    const c = CHORDS[id];
    const t = [c.deg, mod7(c.deg + 2), mod7(c.deg + 4)];
    if (c.seventh) t.push(mod7(c.deg + 6));
    return t;
  };
  const bassDeg = (id) => mod7(CHORDS[id].deg + (CHORDS[id].inv ? 2 : 0));
  // Bass register: diatonic steps relative to the melody's do (0). Bass lives in [-13, -5] and
  // moves to the nearest placement of its new degree (ties go down). Deterministic.
  function bassPitch(id, prev) {
    const d = bassDeg(id);
    let best = null;
    for (let p = -13; p <= -5; p++) {
      if (mod7(p) !== d) continue;
      if (best === null || Math.abs(p - prev) < Math.abs(best - prev)) best = p;
    }
    return best;
  }
  // Perfect interval class between soprano and bass (diatonic): 0 = unison/octave, 4 = fifth.
  // ti–fa (bass on ti, fifth above) is a diminished fifth, not perfect.
  function perfect(sop, bass) {
    const ic = mod7(sop - bass);
    if (ic === 0) return 'octave';
    if (ic === 4 && mod7(bass) !== 6) return 'fifth';
    return null;
  }

  // ---- Song sections ------------------------------------------------------------------------
  // Each section is a list of 4-bar phrases; each phrase is a list of bar roles.
  //   open: phrase begins (tonic expected)   free: anything that flows
  //   pre: bar before the cadence             end: authentic cadence wanted (PAC)
  //   half: half cadence wanted (rest on V)   encore flag on an end bar: crowd chants for more
  const PALETTES = {
    warmup: ['I', 'IV', 'V'],
    verse: ['I', 'ii', 'IV', 'V', 'V7', 'vi'],
    bridge: ['I', 'I6', 'ii', 'ii6', 'iii', 'IV', 'V', 'V6', 'V7', 'vi', 'viio6'],
    finale: ['I', 'I6', 'ii', 'ii6', 'iii', 'IV', 'V', 'V6', 'V7', 'vi', 'viio6'],
  };
  const SECTION_PHRASES = {
    warmup: [['open', 'free', 'pre', 'end'], ['open', 'free', 'pre', 'end']],
    verse: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end']],
    bridge: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end']],
    finale: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end!']],
  };
  // Browser gig: three songs, each in its own key; hype carries over the whole gig.
  // The browser set: three 32-bar tunes, about five minutes of music at these tempos.
  const GIG = [
    { key: 0, tempo: 72, sections: ['warmup', 'warmup', 'verse', 'verse'] },
    { key: 7, tempo: 80, sections: ['verse', 'verse', 'bridge', 'bridge'] },
    { key: 5, tempo: 86, sections: ['bridge', 'bridge', 'finale', 'finale'] },
  ];
  const GIG_TARGET = 450;
  // RL tiers: one song each, rising vocabulary and pressure.
  const TIERS = [
    { key: 0, tempo: 72, sections: ['warmup'], hype: 5, target: 1, mercy: true },
    { key: 7, tempo: 80, sections: ['verse', 'verse'], hype: 5, target: 20 },
    { key: 5, tempo: 86, sections: ['verse', 'bridge'], hype: 4, target: 22 },
    { key: 2, tempo: 92, sections: ['bridge', 'finale'], hype: 3, target: 26 },
  ];
  const HYPE_MAX = 10;
  // Crowd patience grows thinner as the night goes on. cap: most hype one faulty bar can cost;
  // gain: hype for a clean bar; vamp: hype a held bar costs; floor: hype cannot fall below it
  // (during the warm-up the crowd is still gathering and nobody walks off yet).
  const PATIENCE = {
    warmup: { cap: 1, gain: 1, vamp: 0, floor: 1 },
    verse: { cap: 1, gain: 2, vamp: 0, floor: 0 },
    bridge: { cap: 3, gain: 1, vamp: 1, floor: 0 },
    finale: { cap: 4, gain: 1, vamp: 1, floor: 0 },
  };
  // The easiest RL tier keeps every section at the warm-up's cost, without the floor.
  const MERCY = { cap: 1, gain: 1, vamp: 0, floor: 0 };
  const patience = (S, sec) => (S.mercy ? MERCY : PATIENCE[sec]);
  // Tips per clean bar: 1, plus 1 for every four bars of unbroken groove, up to +3 (x4).
  const STREAK_CAP = 3;
  // The hat goes round on a deceptive encore.
  const ENCORE_TIPS = 50;
  const RESOLVE_TIPS = 2;
  const LOOKAHEAD = 3; // current bar + the next two on the lead sheet

  // ---- Judging one bar ----------------------------------------------------------------------
  // ctx: { prev, prevSop, prevBass, sop, role, encore, extUsed }  ->  { faults, follows, cadence }
  function judge(ctx, id) {
    const c = CHORDS[id], p = CHORDS[ctx.prev];
    const faults = [], follows = [];
    let cadence = null;
    const sopDeg = mod7(ctx.sop);
    // K1: the melody note on the downbeat must belong to the chord.
    if (!tones(id).includes(sopDeg)) faults.push('K1'); else follows.push('K1');
    // K2: functions flow tonic -> predominant -> dominant -> tonic; phrases start on tonic.
    let flow = true;
    if (ctx.role === 'open') {
      if (id !== 'I' && id !== 'I6') flow = false;
    } else if (p && ctx.prev !== id && CHORDS[ctx.prev].deg !== c.deg) {
      if (p.fn === 'D' && c.fn === 'PD') flow = false;                       // retrogression
      if (ctx.prev.startsWith('ii') && id === 'IV') flow = false;            // ii before IV
      if (p.fn === 'PD' && c.fn === 'T' && !(ctx.prev === 'IV' && id === 'I')) flow = false; // only IV–I (plagal)
      if (p.fn === 'D' && id === 'iii') flow = false;
      if (ctx.prev === 'viio6' && !(id === 'I' || id === 'I6')) flow = false;
      if (ctx.prev !== 'V' && ctx.prev !== 'V7' && p.fn === 'D' && id === 'vi') flow = false; // only V(7)–vi
    }
    if (!flow) faults.push('K2'); else if (ctx.role !== 'open' && p && p.fn !== c.fn) follows.push('K2');
    // K6: tendency tones. V7's seventh (fa) must fall to mi (I, I6 or vi); V6 puts ti in the bass,
    // which must rise to do (I in root position) unless the dominant continues.
    if (ctx.prev === 'V7') {
      if (['I', 'I6', 'vi'].includes(id)) follows.push('K6'); else faults.push('K6');
    } else if (ctx.prev === 'V6') {
      // ti in the bass rises to do, unless the dominant simply continues (V6–V, V6–V7).
      if (id === 'I') follows.push('K6'); else if (id !== 'V' && id !== 'V7') faults.push('K6');
    }
    // K5: no parallel perfect fifths/octaves between the outer voices (melody and bass).
    const bass = bassPitch(id, ctx.prevBass);
    if (ctx.prevSop !== null && ctx.prevSop !== undefined) {
      const a = perfect(ctx.prevSop, ctx.prevBass), b = perfect(ctx.sop, bass);
      const ds = Math.sign(ctx.sop - ctx.prevSop), db = Math.sign(bass - ctx.prevBass);
      if (a && a === b && ds !== 0 && ds === db) faults.push('K5');
      else if (a && ds !== 0 && db !== 0) follows.push('K5');
    }
    // Cadences.
    const base = ctx.role.replace('!', '');
    if (base === 'end') {
      const dom = ctx.prev === 'V' || ctx.prev === 'V7';
      // The crowd chants for more on an encore bar: the phrase must go on, so V–I there closes
      // the song too soon (K7). One extension per phrase: a second V–vi treats vi as an ending.
      if (dom && id === 'I' && ctx.role === 'end!' && !ctx.extUsed) faults.push('K7');
      else if (dom && id === 'I') { cadence = 'pac'; follows.push('K3'); }
      else if (dom && id === 'vi' && !ctx.extUsed) { cadence = 'deceptive'; follows.push('K7'); }
      else { faults.push('K3'); if (dom && id === 'vi') faults.push('K7'); }
    } else if (base === 'half') {
      if (id === 'V') { cadence = 'half'; follows.push('K4'); } else faults.push('K4');
    }
    return { faults: [...new Set(faults)], follows: [...new Set(follows)].filter((k) => !faults.includes(k)), cadence, bass };
  }

  // ---- Song generation ----------------------------------------------------------------------
  // A reference progression is grown from the rules, then the melody is drawn from its chord
  // tones with a smooth line. The reference itself is never shown: any rule-abiding answer counts.
  function refChoices(role, prev, palette) {
    const has = (id) => palette.includes(id);
    const base = role.replace('!', '');
    let pool;
    if (base === 'open') pool = ['I', 'I', has('I6') ? 'I6' : 'I'];
    else if (role === 'end!') pool = ['vi'];
    else if (base === 'end') pool = ['I'];
    else if (base === 'half') pool = ['V'];
    else if (base === 'pre') pool = ['V', 'V', 'V7'];
    else pool = ['IV', 'ii', 'ii6', 'vi', 'IV', 'iii', 'I6', 'V6'];
    return pool.filter((id) => has(id) || id === 'I' || id === 'V');
  }
  // A phrase is fair when the lead sheet never corners a careful player: from every way the
  // previous phrase could have been played cleanly, any clean chord that still has a clean way
  // through the bars on screen (LOOKAHEAD) also has a clean way to the end of the phrase.
  // Returns the clean end states (the next phrase's starts), or null when such a trap exists.
  function cleanEnds(starts, bars, palette) {
    const ends = new Map(), memo = new Map(), seen = new Map();
    const moves = (st, i) => palette.map((id) => {
      const r = judge({ ...st, sop: bars[i].sop, role: bars[i].role, extUsed: false }, id);
      return { id, r, next: { prev: id, prevSop: bars[i].sop, prevBass: r.bass } };
    }).filter(({ r }) => !r.faults.length);
    // A clean path exists from bar i up to (not including) bar `to`.
    const reach = (st, i, to) => {
      if (i >= to) return true;
      const key = `${st.prev}|${st.prevBass}|${i}|${to}`;
      if (!seen.has(key)) seen.set(key, moves(st, i).some(({ r, next }) => r.cadence === 'deceptive' || reach(next, i + 1, to)));
      return seen.get(key);
    };
    const safe = (st, i) => {
      if (i === bars.length) { ends.set(`${st.prev}|${st.prevBass}`, st); return true; }
      const key = `${st.prev}|${st.prevBass}|${i}`;
      if (memo.has(key)) return memo.get(key);
      const to = Math.min(bars.length, i + LOOKAHEAD);
      let ok = false;
      for (const { r, next } of moves(st, i)) {
        // A deceptive cadence inserts its own extension, built with a guaranteed clean path.
        if (r.cadence === 'deceptive') { ok = true; continue; }
        if (!reach(next, i + 1, to)) continue;
        if (!safe(next, i + 1)) { ok = false; break; }
        ok = true;
      }
      memo.set(key, ok);
      return ok;
    };
    return starts.every((st) => safe(st, 0)) ? [...ends.values()] : null;
  }
  function genPhrase(rand, roles, palette, starts) {
    const start = starts[0];
    let fallback = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      let prev = start.prev, prevSop = start.prevSop, prevBass = start.prevBass;
      const bars = [];
      let ok = true;
      for (let i = 0; i < roles.length; i++) {
        const role = roles[i];
        const next = roles[i + 1] && roles[i + 1].replace('!', '');
        let pool = refChoices(role, prev, palette);
        // A pre-cadence bar before a half cadence wants a predominant; before an end, a dominant.
        if (role === 'pre' && next === 'half') pool = ['IV', 'ii', 'ii6', 'I'].filter((id) => palette.includes(id));
        let placed = false;
        for (let tries = 0; tries < 12 && !placed; tries++) {
          const id = pool[Math.floor(rand() * pool.length)];
          const ts = tones(id).filter((d) => !(CHORDS[id].seventh && d === 3 && rand() < 0.5));
          // Melody range: do4 (0) .. mi5 (9); prefer steps, sometimes a leap.
          const cands = [];
          for (let p = 0; p <= 9; p++) if (ts.includes(mod7(p))) cands.push(p);
          let wanted = role.startsWith('end') ? cands.filter((p) => mod7(p) === 0) : cands;
          if (!wanted.length) continue;
          const ref = prevSop === null ? 4 : prevSop;
          wanted = [...wanted].sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref) || a - b);
          const pick = wanted[Math.min(wanted.length - 1, rand() < 0.7 ? 0 : 1 + Math.floor(rand() * Math.min(2, wanted.length - 1)))];
          const res = judge({ prev, prevSop, prevBass, sop: pick, role, extUsed: false }, id);
          if (res.faults.length) continue;
          bars.push({ sop: pick, role });
          prev = id; prevSop = pick; prevBass = res.bass;
          placed = true;
        }
        if (!placed) { ok = false; break; }
      }
      if (!ok) continue;
      const end = { prev, prevSop, prevBass };
      const ends = cleanEnds(starts, bars, palette);
      if (ends) return { bars, ends: ends.length ? ends : [end] };
      fallback = fallback || { bars, ends: [end] };
    }
    if (fallback) return fallback;
    // Unreachable in practice: fall back to a plain I–IV–V–I.
    const sops = { open: 2, free: 3, pre: 1, end: 0, 'end!': 0, half: 1 };
    return { bars: roles.map((role) => ({ sop: sops[role] ?? 2, role })), ends: starts };
  }
  function genSong(rand, sections) {
    const bars = [];
    let starts = [{ prev: 'I', prevSop: null, prevBass: -7 }];
    sections.forEach((sec) => {
      for (const roles of SECTION_PHRASES[sec]) {
        const res = genPhrase(rand, roles, PALETTES[sec], starts);
        res.bars.forEach((b) => bars.push({ sop: b.sop, role: b.role.replace('!', ''), encore: b.role === 'end!', sec }));
        starts = res.ends;
      }
    });
    return bars;
  }
  function buildGig(rand, songs, hype, target) {
    const bars = [];
    songs.forEach((song, si) => genSong(rand, song.sections).forEach((b, i) => bars.push({ ...b, song: si, first: i === 0 })));
    return {
      bars, songs: songs.map((s) => ({ key: s.key, tempo: s.tempo })), hype, target,
    };
  }

  // ---- State --------------------------------------------------------------------------------
  function fresh(seed, gig) {
    return {
      bars: gig.bars, songs: gig.songs, target: gig.target, mercy: !!gig.mercy,
      bar: 0, hype: gig.hype, tips: 0, streak: 0, best: 0,
      prev: 'I', prevSop: null, prevBass: -7, extUsed: false,
      played: [], events: [], counts: { clean: 0, faults: 0, pac: 0, half: 0, deceptive: 0 },
      lastFaults: [], over: null, reward: 0,
    };
  }
  const cur = (S) => S.bars[S.bar];
  const palette = (S) => (cur(S) ? PALETTES[cur(S).sec] : []);

  function ctxOf(S) {
    const b = cur(S);
    return { prev: S.prev, prevSop: S.prevSop, prevBass: S.prevBass, sop: b.sop, role: b.encore ? 'end!' : b.role, encore: b.encore, extUsed: S.extUsed };
  }

  function apply(S, a, t) {
    S.events = [];
    const b = cur(S);
    const vamp = a.id === 'vamp';
    const id = vamp ? S.prev : a.chord;
    const res = judge(ctxOf(S), id);
    let dHype = 0, dTips = 0;
    const pat = patience(S, b.sec);
    if (res.faults.length) {
      dHype -= Math.min(pat.cap, res.faults.reduce((n, k) => n + (k === 'K1' ? 3 : 2), 0));
      S.streak = 0;
      S.counts.faults += 1;
    } else if (vamp) {
      dHype -= pat.vamp; S.streak = 0;
    } else {
      S.streak += 1; S.best = Math.max(S.best, S.streak);
      dHype += pat.gain; dTips += 1 + Math.min(STREAK_CAP, Math.floor(S.streak / 4));
      S.counts.clean += 1;
    }
    // V7 resolved by the rule (fa falls to mi): the strongest pull home earns a little extra.
    if (!res.faults.length && !vamp && S.prev === 'V7') dTips += RESOLVE_TIPS;
    if (!res.faults.length && res.cadence === 'pac') { dHype += 2; dTips += 4; S.counts.pac += 1; }
    if (!res.faults.length && res.cadence === 'half') { dHype += 1; dTips += 2; S.counts.half += 1; }
    if (!res.faults.length && res.cadence === 'deceptive') {
      S.counts.deceptive += 1;
      if (b.encore) { dHype += 2; dTips += ENCORE_TIPS; }
    }
    S.hype = Math.max(pat.floor, Math.min(HYPE_MAX, S.hype + dHype));
    S.tips += dTips;
    S.reward = dTips / S.target + dHype / 20;
    S.played.push({ bar: S.bar, chord: id, vamp, faults: res.faults, cadence: res.cadence, sop: b.sop, bass: res.bass, song: b.song });
    if (S.played.length > 64) S.played.shift();
    S.lastFaults = res.faults;
    S.events.push({ kind: res.faults.length ? 'clash' : vamp ? 'vamp' : 'groove', chord: id, faults: res.faults, cadence: res.cadence, hype: dHype, tips: dTips, bar: S.bar });
    if (res.cadence && !res.faults.length) S.events.push({ kind: res.cadence, bar: S.bar, encore: !!b.encore });
    // Deceptive motion avoids the cadence: the phrase is extended by a predominant, a dominant
    // and a second try at the authentic cadence.
    if (res.cadence === 'deceptive' && !res.faults.length) {
      S.extUsed = true;
      // Sung notes: a tone of ii or IV, a tone of V, then do. Only melodies that leave at least
      // one fault-free chord path from this exact bass and soprano are offered.
      const pal = PALETTES[b.sec];
      const roles = ['free', 'pre', 'end'];
      const playable = (ctx, sops, i) => i >= sops.length || pal.some((id) => {
        const r = judge({ ...ctx, sop: sops[i], role: roles[i], extUsed: true }, id);
        return !r.faults.length && playable({ prev: id, prevSop: sops[i], prevBass: r.bass }, sops, i + 1);
      });
      const at = (deg) => [deg, deg + 7].filter((p) => p >= 0 && p <= 9);
      const options = [];
      for (const p1 of [1, 3, 5].flatMap(at)) {
        for (const p2 of [1, 4, 6].flatMap(at)) {
          for (const p3 of at(0)) {
            if (Math.abs(p1 - b.sop) > 4 || Math.abs(p2 - p1) > 4 || Math.abs(p3 - p2) > 4) continue;
            if (playable({ prev: id, prevSop: b.sop, prevBass: res.bass }, [p1, p2, p3], 0)) options.push([p1, p2, p3]);
          }
        }
      }
      const [p1, p2, p3] = options.length ? t.pick(options) : [3, 1, 0];
      S.bars.splice(S.bar + 1, 0,
        { sop: p1, role: 'free', encore: false, sec: b.sec, song: b.song, ext: true },
        { sop: p2, role: 'pre', encore: false, sec: b.sec, song: b.song, ext: true },
        { sop: p3, role: 'end', encore: false, sec: b.sec, song: b.song, ext: true });
    }
    if (b.role === 'end' && res.cadence !== 'deceptive') S.extUsed = false;
    S.prev = id; S.prevSop = b.sop; S.prevBass = res.bass;
    S.bar += 1;
    if (S.hype <= 0) S.over = 'lost';
    else if (S.bar >= S.bars.length) S.over = S.tips >= S.target ? 'won' : 'lost';
    if (S.over) S.events.push({ kind: S.over });
    else if (cur(S).first) { S.prev = 'I'; S.prevSop = null; S.prevBass = -7; S.events.push({ kind: 'newSong', song: cur(S).song }); }
    if (!S.over && cur(S).sec !== b.sec) S.events.push({ kind: 'unlock', sec: cur(S).sec });
  }

  // Upper bound on the tips the remaining bars can still pay: a full streak on every bar plus every
  // cadence, V7 resolution and encore bonus (with its three extension bars) still ahead.
  function maxTipsLeft(S, from = S.bar) {
    let sum = 0;
    for (let i = from; i < S.bars.length; i++) {
      const b = S.bars[i];
      sum += 1 + STREAK_CAP;
      if (b.role === 'end') sum += 4 + RESOLVE_TIPS;
      if (b.role === 'half') sum += 2;
      if (b.encore) sum += ENCORE_TIPS + 3 * (1 + STREAK_CAP) + 4 + RESOLVE_TIPS;
    }
    return sum;
  }

  const rules = {
    CHORDS, CHORD_IDS, PALETTES, LOOKAHEAD, HYPE_MAX, tones, bassDeg, bassPitch, judge, ctxOf, maxTipsLeft, patience,
    init(seed, t) {
      return fresh(seed, buildGig(t.rand, GIG, 7, GIG_TARGET));
    },
    actions(S) {
      if (S.over) return [];
      return [
        ...palette(S).map((id) => ({ id: `play-${id}`, chord: id, type: 'play', label: id })),
        { id: 'vamp', idle: true, label: 'vamp' },
      ];
    },
    apply,
    status(S) { return S.over || 'playing'; },
    progress(S) { return Math.min(1, (S.bar / S.bars.length) * 0.5 + (S.tips / S.target) * 0.5); },
    phase(S) { const b = cur(S) || S.bars[S.bars.length - 1]; return b.sec; },
    tags(S, a) {
      if (S.over) return [];
      const res = judge(ctxOf(S), a.id === 'vamp' ? S.prev : a.chord);
      return [...res.faults.map((k) => `${k}:violate`), ...res.follows.map((k) => `${k}:follow`)];
    },
    env: {
      observe(S) {
        const ahead = [], roles = [];
        for (let i = 0; i < LOOKAHEAD; i++) {
          const b = S.bars[S.bar + i];
          ahead.push(b ? b.sop : -1);
          roles.push(b ? (b.encore ? 'encore' : b.role) : 'none');
        }
        return {
          bar: S.bar, barsLeft: S.bars.length - S.bar, hype: S.hype, tips: S.tips, target: S.target, streak: S.streak,
          prev: S.prev, prevSop: S.prevSop === null ? -1 : S.prevSop, prevBass: S.prevBass,
          extUsed: S.extUsed, melody: ahead, roles,
        };
      },
      task({ difficulty }, random) {
        const tier = TIERS[Math.max(0, Math.min(TIERS.length - 1, difficulty))];
        const gig = buildGig(random, [tier], tier.hype, tier.target);
        return { difficulty, bars: gig.bars, songs: gig.songs, hype: gig.hype, target: gig.target, mercy: !!tier.mercy };
      },
      setup(S, { spec }) {
        Object.assign(S, fresh(S.seed, { bars: spec.bars, songs: spec.songs, hype: spec.hype, target: spec.target, mercy: spec.mercy }));
      },
      reward(S) {
        return (S.reward || 0) + (S.over === 'won' ? 1 : S.over === 'lost' ? -1 : 0);
      },
      verify(S) {
        const outcome = S.over || 'playing';
        if (outcome === 'playing') return null;
        return { success: outcome === 'won', outcome, score: S.tips,
          metrics: { tips: S.tips, hype: S.hype, cleanBars: S.counts.clean, faultBars: S.counts.faults, cadences: S.counts.pac + S.counts.half, bestStreak: S.best } };
      },
      counterfactual(S) {
        const variants = [{ ...S, _rng: (S._rng ^ 0x5bd1e995) >>> 0 }];
        // Bars beyond the visible lead sheet can change without changing what the player knows.
        if (S.bar + LOOKAHEAD < S.bars.length) {
          variants.push({ ...S, bars: S.bars.map((b, i) => (i < S.bar + LOOKAHEAD ? b : { ...b, sop: b.sop === 0 ? 7 : b.sop === 7 ? 0 : (b.sop + 2) % 10 })) });
        }
        return variants;
      },
    },
  };
  window.GAME_RULES = rules;
})();
