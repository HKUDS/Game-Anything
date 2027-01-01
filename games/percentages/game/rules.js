// Percentages, Decimals and Discounts — pure rules. No DOM, no Math.random, no clock:
// only S and the kernel tools.
//
// The learning goal is decimal/percentage fluency:
//   K1  a percent IS a decimal (20% = 0.2)
//   K2  percent-of-base (x% of y)
//   K4  a discount's BASE is the ORIGINAL price, not the reduced one
//   K3  chaining a discount and a tax — the SECOND rate applies to the price
//       as it stands AFTER the first
//   K5  a tax applies to the price as it stands when it is applied
//
// HOW A QUESTION IS ANSWERED
// Each question offers a small set of CANDIDATE amounts, one of which is
// right. The candidates are not random: they are built from the mistakes a
// learner makes — computing the right percentage of the wrong base, taking
// a percentage of the original after chaining, and so on. So a wrong pick
// names the misconception in the feedback, and the right pick names none.
//
// Candidates are ACTIONS (answer-1 .. answer-4), not params. That is the
// house pattern and it is also what the harness's agents can play: a policy
// chooses among legal actions, so a typed-value action would be unwinnable
// for the harness's own informed agent. The player picks by clicking a
// candidate OR by typing its amount into the input and checking it — the
// input is a shortcut onto the same four actions, not a second channel.
(() => {
  // Short enough that a full run reaches a terminal state within the
  // harness's episode budget, and long enough to teach: one of each kind.
  // 8 rounds. Enough that a random player (right about 1 time in
  // CANDIDATES) cannot reach the 60% pass mark, and a win is a real
  // achievement rather than a coin flip; short enough that a run still
  // finishes inside the harness's episode budget.
  const ROUNDS = { 1: 8, 2: 8, 3: 8 };
  const PASS_RATE = 0.6;          // you must get at least 60% right to win
  const CANDIDATES = 4;   // no more than four choices at the very start

  const pct = (n, d = 100) => ({ n, d });
  const asDecimal = (p) => p.n / p.d;
  const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  function fmtPct(p) {
    const v = asDecimal(p) * 100;
    return (Number.isInteger(v) ? String(v) : String(round2(v))) + '%';
  }
  const fmtMoney = (x) => '£' + round2(x).toFixed(2);

  // ---- candidate generation -------------------------------------------------
  // Each candidate is { value, error } where `error` names the misconception
  // that produces it, or null for the right one. Distinct values only.
  function dedupe(list) {
    // Collapse candidates whose ROUNDED values coincide, keeping the right
    // answer (error === null) whenever a value collides.
    const byKey = new Map();
    for (const c of list) {
      const key = round2(c.value);
      const existing = byKey.get(key);
      if (!existing || (existing.error !== null && c.error === null)) {
        byKey.set(key, { ...c, value: key });
      }
    }
    return [...byKey.values()];
  }

  function shuffle(list, random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Percentile of a percent: 25% of 80 = 20. The classic mistakes are taking
  // a FIXED amount (25 dollars) and flipping the decimal (0.25 of nothing).
  function ofTask(random) {
    const bases = [200, 250, 400, 60, 80, 120, 500, 25];
    const rates = [pct(50), pct(25), pct(40), pct(10), pct(75), pct(20), pct(5), pct(30)];
    const base = bases[Math.floor(random() * bases.length)];
    const rate = rates[Math.floor(random() * rates.length)];
    const right = (base * rate.n) / rate.d;
    const candidates = dedupe([
      { value: right, error: null },
      { value: round2(rate.n), error: 'the rate as an amount of money' },
      { value: round2(right * 10), error: 'the decimal moved one place' },
      { value: round2(base - right), error: "the complement (100% minus the rate)" },
      { value: round2(base * (1 - asDecimal(rate)) * 10), error: 'the complement, ten times too big' },
    ]);
    return {
      kind: 'of',
      base,
      rate,
      target: round2(right),
      prompt: `${fmtPct(rate)} of ${fmtMoney(base)} is how much?`,
      hint: `${fmtPct(rate)} is ${asDecimal(rate)} — multiply ${fmtMoney(base)} by it.`,
      candidates: offer(candidates, random),
    };
  }

  // The discount is a percentage of the ORIGINAL price (K4). The classic
  // mistake is a percentage of the REDUCED price, which is what applying the
  // discount twice produces.
  function discountTask(random) {
    const prices = [40, 60, 80, 120, 200, 250];
    const rates = [pct(10), pct(20), pct(25), pct(50), pct(15), pct(30)];
    const price = prices[Math.floor(random() * prices.length)];
    const rate = rates[Math.floor(random() * rates.length)];
    const discAmount = (price * rate.n) / rate.d;
    const right = price - discAmount;
    const wrongBase = price - (discAmount * rate.n) / rate.d;   // discounting the discount

    const candidates = dedupe([
      { value: right, error: null },
      { value: round2(wrongBase), error: "the discount taken off the REDUCED price" },
      { value: round2(discAmount), error: 'the amount of the discount, not the price you pay' },
      { value: round2(price + discAmount), error: 'the discount added instead of taken off' },
      { value: round2(price * (rate.n / 10)), error: 'the rate moved one place' },
    ]);
    return {
      kind: 'discount',
      base: price,
      rate,
      target: round2(right),
      prompt: `A jacket costs ${fmtMoney(price)}. It is ${fmtPct(rate)} off. What do you pay?`,
      hint: `The discount is ${fmtPct(rate)} of ${fmtMoney(price)} — the ORIGINAL price.`,
      candidates: offer(candidates, random),
    };
  }

  // Discount then tax (or the reverse), in a stated order (K3/K5). The
  // classic mistake is BOTH rates applied to the original price, which reads
  // as "25% off and 10% tax, on 100" = 85. The other is forgetting the
  // second step entirely.
  function chainTask(random) {
    const bases = [100, 200, 50, 400, 80];
    const discRates = [pct(10), pct(20), pct(25), pct(50)];
    const taxRates = [pct(5), pct(8), pct(10)];
    const base = bases[Math.floor(random() * bases.length)];
    const disc = discRates[Math.floor(random() * discRates.length)];
    const tax = taxRates[Math.floor(random() * taxRates.length)];
    const taxFirst = random() < 0.5;

    const d = asDecimal(disc);
    const t = asDecimal(tax);
    const right = taxFirst ? base * (1 + t) * (1 - d) : base * (1 - d) * (1 + t);
    // The classic wrong method: both rates taken off the ORIGINAL price.
    const bothOriginal = taxFirst
      ? base + base * t - base * d
      : base - base * d + base * t;
    // Forgetting the second step.
    const oneStep = taxFirst ? base * (1 + t) : base * (1 - d);
    // Adding both rates together.
    const summed = base * (1 + t - d);

    const candidates = dedupe([
      { value: right, error: null },
      { value: round2(bothOriginal), error: 'both rates taken on the ORIGINAL price' },
      { value: round2(oneStep), error: 'only the first step applied' },
      { value: round2(summed), error: 'the two rates added together and applied once' },
      { value: round2(base * (1 - d) * (1 + t) * 1.1), error: 'the right order, ten percent too much tax' },
    ]);
    return {
      kind: 'chain',
      base,
      disc,
      tax,
      taxFirst,
      target: round2(right),
      prompt: taxFirst
        ? `${fmtPct(tax)} tax, then ${fmtPct(disc)} off, on ${fmtMoney(base)}. Total?`
        : `${fmtPct(disc)} off, then ${fmtPct(tax)} tax, on ${fmtMoney(base)}. Total?`,
      hint: taxFirst
        ? `Tax first: ${fmtMoney(base)} x ${1 + t} = ${fmtMoney(base * (1 + t))}, then x ${1 - d}.`
        : `Discount first: ${fmtMoney(base)} x ${1 - d} = ${fmtMoney(base * (1 - d))}, then x ${1 + t}.`,
      candidates: offer(candidates, random),
    };
  }

  // The offered set: the right answer plus the named mistakes, shuffled, so
  // position never leaks which one is right.
  function offer(candidates, random) {
    const rights = candidates.filter((c) => c.error === null);
    const wrongs = candidates.filter((c) => c.error !== null);
    const picked = [...rights, ...wrongs.slice(0, Math.max(0, CANDIDATES - rights.length))];
    return shuffle(picked, random);
  }

  function buildTask(difficulty, random) {
    if (difficulty === 1) return ofTask(random);
    if (difficulty === 2) return discountTask(random);
    return chainTask(random);
  }

  // Browser campaign progression: percent-of first, then discounts, then
  // chained discount+tax, so one human run reaches the tax questions.
  // Episode mode (env.setup) sets total=1 and replaces the task wholesale,
  // so this never affects harness episodes, which pin one difficulty.
  function campaignDifficulty(round) {
    if (round < 3) return 1;
    if (round < 5) return 2;
    return 3;
  }

  // ---- state ----------------------------------------------------------------
  function freshState(difficulty, tools) {
    const random = tools && tools.rand ? tools.rand : Math.random;
    const task = buildTask(difficulty, random);
    return {
      mode: 'campaign',
      difficulty,
      round: 0,
      total: ROUNDS[difficulty] || 3,
      task,
      candidates: task.candidates,
      answered: false,
      lastAnswer: null,
      lastCorrect: null,
      lastError: null,
      streak: 0,
      bestStreak: 0,
      correctCount: 0,
      wrongCount: 0,
      out: null,
      cause: null,
      ev: [],
      log: [],
    };
  }

  function lose(S, cause) {
    S.out = 'lost';
    S.cause = cause;
    S.ev.push({ kind: 'lost', cause });
  }
  function win(S) {
    S.out = 'won';
    S.ev.push({ kind: 'won' });
  }

  // Which knowledge rule each named mistake breaks. This is what lets the
  // harness measure the misconception: it is offered (a legal candidate),
  // chosen (this tag), and punished (the round is wrong).
  const ERROR_RULE = {
    // ofTask
    'the rate as an amount of money': 'K1',
    'the decimal moved one place': 'K1',
    'the complement (100% minus the rate)': 'K2',
    'the complement, ten times too big': 'K2',
    // discountTask (K4: the base is the ORIGINAL price)
    'the discount taken off the REDUCED price': 'K4',
    'the amount of the discount, not the price you pay': 'K4',
    'the discount added instead of taken off': 'K2',
    'the rate moved one place': 'K2',
    // chainTask (K3: the second rate takes the REDUCED price as its base;
    // K5: the tax takes the price as it stands)
    'both rates taken on the ORIGINAL price': 'K3',
    'only the first step applied': 'K3',
    'the two rates added together and applied once': 'K3',
    'the right order, ten percent too much tax': 'K5',
  };

  window.GAME_RULES = {
    consts: {
      ROUNDS,
      PASS_RATE,
      CANDIDATES,
      PCTS: { half: pct(50), quarter: pct(25), tenth: pct(10), fifth: pct(20) },
    },

    mech: {
      asDecimal,
      fmtPct,
      fmtMoney,
      round2,
      buildTask,
    },

    init(seed, tools, difficulty) {
      const S = freshState(difficulty || 1, tools);
      S.seed = seed;
      // The browser boot passes no difficulty and gets the progressing
      // campaign; an explicit difficulty pins it (harness/test episodes).
      if (difficulty !== undefined && difficulty !== null) S._pinnedDifficulty = true;
      return S;
    },

    actions(S) {
      if (S.out) return [];
      // Exactly one idle action at the start: the harness checks idle === 1.
      if (S.answered) {
        // 'answer' is NOT legal any more, so nobody can re-answer a round
        // forever -- which would keep the run from ever ending.
        const acts = [{ id: 'pass', idle: true }];
        if (S.round + 1 < S.total) acts.push({ id: 'next', type: 'next' });
        else acts.push({ id: 'finish', type: 'finish' });
        return acts;
      }
      const acts = [{ id: 'pass', idle: true }];
      S.candidates.forEach((c, i) => {
        acts.push({ id: `answer-${i + 1}`, type: 'answer' });
      });
      return acts;
    },

    apply(S, a, tools) {
      S.ev = [];
      const rnd = (tools && tools.rand) || S._rnd || (() => 0.5);
      if (!S._rnd) S._rnd = rnd;

      if (a.id === 'finish') {
        // A guesser does not pass.
        if (S.correctCount / Math.max(1, S.total) >= PASS_RATE) win(S);
        else lose(S, 'accuracy');
        return;
      }
      if (a.id === 'pass') {
        S.ev.push({ kind: 'pass', round: S.round });
        return;
      }
      if (a.id === 'next') {
        S.round += 1;
        const nextDifficulty = S.mode === 'campaign' && !S._pinnedDifficulty
          ? campaignDifficulty(S.round)
          : S.difficulty;
        S.difficulty = nextDifficulty;
        S.task = buildTask(nextDifficulty, rnd);
        S.candidates = S.task.candidates;
        S.answered = false;
        S.lastAnswer = null;
        S.lastCorrect = null;
        S.lastError = null;
        return;
      }
      if (a.id.startsWith('answer')) {
        const index = Number(a.id.split('-')[1]) - 1;
        const chosen = S.candidates[index];
        if (!chosen) return;
        const ok = chosen.error === null;
        S.answered = true;
        S.lastAnswer = round2(chosen.value);
        S.lastCorrect = ok;
        S.lastError = chosen.error;
        if (ok) {
          S.correctCount += 1;
          S.streak += 1;
          S.bestStreak = Math.max(S.bestStreak, S.streak);
          S.ev.push({ kind: 'correct', round: S.round, answer: S.lastAnswer, target: S.task.target });
        } else {
          S.wrongCount += 1;
          S.streak = 0;
          S.ev.push({
            kind: 'wrong',
            round: S.round,
            answer: S.lastAnswer,
            target: S.task.target,
            error: chosen.error,
            hint: S.task.hint,
          });
        }
        S.log.push({
          round: S.round, kind: S.task.kind, ok,
          answer: S.lastAnswer, target: S.task.target, error: chosen.error,
        });
      }
    },

    status(S) {
      return S.out || 'playing';
    },

    progress(S) {
      if (S.out === 'won') return 1;
      if (S.out === 'lost') return 0;
      return S.correctCount / Math.max(1, S.total);
    },

    // Tagging. The RIGHT candidate follows the rules its round exercises;
    // a WRONG one VIOLATES the rule its error maps to, so the harness can
    // measure both that the misconception is offered and that acting it out
    // loses.
    //
    // The error strings are the candidate's own `error` field (see `dedupe`
    // and the task builders); the mapping below is the knowledge rule each
    // mistake breaks.
    tags(S, a) {
      const k = S.task.kind;
      const follow = k === 'of' ? ['K1:follow', 'K2:follow']
        : k === 'discount' ? ['K1:follow', 'K2:follow', 'K4:follow']
        : [...(S.task.taxFirst ? ['K5:follow', 'K3:follow'] : ['K3:follow', 'K5:follow']),
           'K1:follow', 'K2:follow'];
      if (!a.id.startsWith('answer')) return follow;
      const index = Number(a.id.split('-')[1]) - 1;
      const chosen = S.candidates[index];
      if (!chosen || chosen.error === null) return follow;
      return [...follow, `${ERROR_RULE[chosen.error] || 'K2'}:violate`];
    },

    phase(S) {
      return S.task.kind;
    },

    env: {
      observe(S) {
        return {
          round: S.round,
          rounds: S.total,
          kind: S.task.kind,
          prompt: S.task.prompt,
          candidates: S.candidates.map((c) => round2(c.value)),
          answered: S.answered,
          correct: S.lastCorrect === null ? false : S.lastCorrect,
          streak: S.streak,
          correctCount: S.correctCount,
          wrongCount: S.wrongCount,
        };
      },

      reward(S) {
        if (S.out === 'won') return 1;
        if (S.out === 'lost') return -1;
        if (S.lastCorrect) return 0.2;
        if (S.answered) return -0.2;
        return 0;
      },

      task(descriptor, random) {
        const difficulty = (descriptor && descriptor.difficulty) || 1;
        return { task: buildTask(difficulty, random) };
      },

      setup(S, { spec }) {
        S.mode = 'task';
        S.task = spec.task;
        S.candidates = spec.task.candidates;
        S.total = 1;
        S.round = 0;
        S.answered = false;
        S.lastAnswer = null;
        S.lastCorrect = null;
        S.lastError = null;
        S.out = null;
        S.cause = null;
        S.ev = [];
        S.log = [];
      },

      verify(S) {
        const outcome = S.out || 'lost';
        return {
          success: outcome === 'won',
          outcome,
          score: S.out === 'won'
            ? 100
            : Math.round((100 * S.correctCount) / Math.max(1, S.total)),
          metrics: {
            correct: S.correctCount,
            wrong: S.wrongCount,
            rounds: S.total,
            bestStreak: S.bestStreak,
          },
        };
      },

      counterfactual(S) {
        return [
          { ...S, seed: (S.seed ^ 1) >>> 0 },
          { ...S, _rng: (S._rng ^ 1) >>> 0 },
        ];
      },
    },
  };
})();
