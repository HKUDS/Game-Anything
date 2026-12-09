// Percentages, Decimals and Discounts — pure rules. No DOM, no Math.random, no clock:
// only S and the kernel tools.
//
// The learning goal is decimal/percentage fluency:
//   K1  a percent IS a decimal (20% = 0.2)
//   K2  percent-of-base (x% of y)
//   K4  a discount's BASE is the ORIGINAL price, not the reduced one
//   K5  tax applies to the price as it stands when the tax is applied
//   K3  chaining a discount and a tax — the base for the SECOND one is the
//       price AFTER the first
//
// Round 1 (tutorial): one percentage of one amount.
// Round 2: the same skill in a shop frame (a discount off a listed price).
// Round 3: discount + tax, with the order stated, and the second rate
//           applied to the ALREADY-REDUCED price.
//
// The learner types a number; the answer travels on the action's `params`
// (the kernel copies them across — see game/ga-kernel.js).
(() => {
  // Three rounds per difficulty. Long enough to teach (difficulty 3 covers
  // every question kind) and SHORT enough that a full run reaches a
  // terminal state inside the harness's episode budget — the restart check
  // needs a run that actually ends.
  const ROUNDS = { 1: 3, 2: 3, 3: 3 };
  const PASS_RATE = 0.6;          // you must get at least 60% right to win
  const TOLERANCE = 0.005;        // half a cent: rounding, not a wrong method

  // ---- exact rate arithmetic ------------------------------------------------
  // A rate is a fraction of 100: {n: 20, d: 100} is 20%. Keeping it exact
  // means the comparison against a typed answer is exact, not float-approximate.
  const pct = (n, d = 100) => ({ n, d });
  const asDecimal = (p) => p.n / p.d;
  const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  function fmtPct(p) {
    const v = asDecimal(p) * 100;
    return (Number.isInteger(v) ? String(v) : String(round2(v))) + '%';
  }
  const fmtMoney = (x) => '$' + round2(x).toFixed(2);

  function isCorrect(answer, target) {
    if (typeof answer !== 'number' || !Number.isFinite(answer)) return false;
    return Math.abs(answer - target) < TOLERANCE;
  }

  // ---- the question builders ------------------------------------------------
  function tutorialTask(random) {
    // Clean numbers so the first round is about the IDEA, not the arithmetic.
    const bases = [200, 250, 400, 80, 120, 60, 500, 25];
    const rates = [pct(50), pct(25), pct(40), pct(10), pct(75), pct(20), pct(5), pct(30)];
    const base = bases[Math.floor(random() * bases.length)];
    const rate = rates[Math.floor(random() * rates.length)];
    return {
      kind: 'of',
      base,
      rate,
      target: round2((base * rate.n) / rate.d),
      prompt: `${fmtPct(rate)} of ${fmtMoney(base)} is how much?`,
      hint: `${fmtPct(rate)} is ${asDecimal(rate)} — multiply ${fmtMoney(base)} by it.`,
    };
  }

  function appliedTask(random) {
    // K4: the discount is a percentage of the ORIGINAL price.
    const prices = [40, 60, 80, 120, 200, 250];
    const rates = [pct(10), pct(20), pct(25), pct(50), pct(15), pct(30)];
    const price = prices[Math.floor(random() * prices.length)];
    const rate = rates[Math.floor(random() * rates.length)];
    const discount = (price * rate.n) / rate.d;
    return {
      kind: 'discount',
      base: price,
      rate,
      target: round2(price - discount),
      prompt: `A jacket costs ${fmtMoney(price)}. It is ${fmtPct(rate)} off. What do you pay?`,
      hint: `The discount is ${fmtPct(rate)} of ${fmtMoney(price)} — the ORIGINAL price.`,
    };
  }

  function chainedTask(random) {
    // K3 + K5: the SECOND rate applies to the price as it stands after the
    // FIRST. Discount then tax, or tax then discount — the order is stated.
    const bases = [100, 200, 50, 400, 80];
    const discRates = [pct(10), pct(20), pct(25), pct(50)];
    const taxRates = [pct(5), pct(8), pct(10)];
    const base = bases[Math.floor(random() * bases.length)];
    const disc = discRates[Math.floor(random() * discRates.length)];
    const tax = taxRates[Math.floor(random() * taxRates.length)];
    const taxFirst = random() < 0.5;

    const afterTax = base * (1 + asDecimal(tax));
    const afterDiscount = base * (1 - asDecimal(disc));
    const target = round2(taxFirst ? afterTax * (1 - asDecimal(disc)) : afterDiscount * (1 + asDecimal(tax)));

    return {
      kind: 'chain',
      base,
      disc,
      tax,
      taxFirst,
      target,
      prompt: taxFirst
        ? `${fmtPct(tax)} tax, then ${fmtPct(disc)} off, on ${fmtMoney(base)}. Total?`
        : `${fmtPct(disc)} off, then ${fmtPct(tax)} tax, on ${fmtMoney(base)}. Total?`,
      hint: taxFirst
        ? `Tax first: ${fmtMoney(base)} x ${1 + asDecimal(tax)} = ${fmtMoney(afterTax)}, then x ${1 - asDecimal(disc)}.`
        : `Discount first: ${fmtMoney(base)} x ${1 - asDecimal(disc)} = ${fmtMoney(afterDiscount)}, then x ${1 + asDecimal(tax)}.`,
    };
  }

  function buildTask(difficulty, random) {
    if (difficulty === 1) return tutorialTask(random);
    if (difficulty === 2) return appliedTask(random);
    return chainedTask(random);
  }

  // ---- state ----------------------------------------------------------------
  function freshState(difficulty, tools) {
    const random = tools && tools.rand ? tools.rand : Math.random;
    return {
      mode: 'campaign',
      difficulty,
      round: 0,
      total: ROUNDS[difficulty] || 3,
      task: buildTask(difficulty, random),
      answered: false,
      lastAnswer: null,
      lastCorrect: null,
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

  window.GAME_RULES = {
    consts: {
      ROUNDS,
      PASS_RATE,
      TOLERANCE,
      PCTS: { half: pct(50), quarter: pct(25), tenth: pct(10), fifth: pct(20) },
    },

    mech: {
      asDecimal,
      fmtPct,
      fmtMoney,
      isCorrect,
      round2,
      buildTask,
    },

    init(seed, tools, difficulty) {
      const S = freshState(difficulty || 1, tools);
      S.seed = seed;
      return S;
    },

    actions(S) {
      if (S.out) return [];
      // Exactly one idle action must exist at the start of a run: the pass /
      // "think about it" move. The harness checks `idle === 1`.
      if (S.answered) {
        // A round is answered once. 'answer' is NOT legal any more, so a
        // player (or the harness's search) cannot re-answer the same round
        // forever — which would keep the run from ever ending.
        const acts = [{ id: 'pass', idle: true }];
        if (S.round + 1 < S.total) acts.push({ id: 'next', type: 'next' });
        else acts.push({ id: 'finish', type: 'finish' });
        return acts;
      }
      return [{ id: 'pass', idle: true }, { id: 'answer', type: 'answer' }];
    },

    apply(S, a, tools) {
      S.ev = [];
      // The kernel passes tools; a direct caller may not. Keep the next
      // round deterministic either way — never Math.random.
      const rnd = (tools && tools.rand) || S._rnd || (() => 0.5);
      if (!S._rnd) S._rnd = rnd;

      if (a.id === 'answer') {
        // The typed number travels in params.value — the harness builds the
        // legal action's params from the manifest's actionSpace, and the
        // kernel copies the caller's params across.
        const raw = a.params && 'value' in a.params ? a.params.value : a.value;
        const answer = typeof raw === 'number' ? raw : Number(raw);
        const ok = isCorrect(answer, S.task.target);
        S.answered = true;
        S.lastAnswer = Number.isFinite(answer) ? round2(answer) : null;
        S.lastCorrect = ok;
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
            hint: S.task.hint,
          });
        }
        S.log.push({ round: S.round, kind: S.task.kind, ok, answer: S.lastAnswer, target: S.task.target });
        return;
      }
      if (a.id === 'finish') {
        // The last round is done: grade the run. A guesser does not pass.
        if (S.correctCount / Math.max(1, S.total) >= PASS_RATE) win(S);
        else lose(S, 'accuracy');
        return;
      }
      if (a.id === 'pass') {
        // The idle move: no state changes except that a turn was spent.
        S.ev.push({ kind: 'pass', round: S.round });
        return;
      }
      if (a.id === 'next') {
        S.round += 1;
        S.task = buildTask(S.difficulty, rnd);
        S.answered = false;
        S.lastAnswer = null;
        S.lastCorrect = null;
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

    tags(S, a) {
      const k = S.task.kind;
      if (k === 'of') return ['K1:follow', 'K2:follow'];
      if (k === 'discount') return ['K1:follow', 'K2:follow', 'K4:follow'];
      if (k === 'chain') {
        const order = S.task.taxFirst
          ? ['K5:follow', 'K3:follow']
          : ['K3:follow', 'K5:follow'];
        return [...order, 'K1:follow', 'K2:follow'];
      }
      return [];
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
          answered: S.answered,
          correct: S.lastCorrect,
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

      // The harness calls this as task(descriptor, random), where descriptor
      // carries { seed, split, difficulty, scenario }. The returned spec is
      // what env.setup receives, so it must carry the task itself.
      task(descriptor, random) {
        const difficulty = (descriptor && descriptor.difficulty) || 1;
        return { task: buildTask(difficulty, random) };
      },

      setup(S, { spec }) {
        S.mode = 'task';
        S.task = spec.task;
        S.total = 1;
        S.round = 0;
        S.answered = false;
        S.lastAnswer = null;
        S.lastCorrect = null;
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
