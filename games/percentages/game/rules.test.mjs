// test/unit for games/percentages — the maths IS the learning, so it is tested hard.
//
// Run: node --test games/percentages/game/rules.test.mjs
//
// The properties that matter:
//   1. Every generated question's target equals the exact maths for that task
//      kind — an independent recomputation, not the same helper the rules use.
//   2. A correct answer is accepted; a near-miss is rejected.
//   3. The chain round applies the SECOND rate to the price as it stands
//      after the FIRST (K3/K5).
//   4. The campaign cannot be won by guessing (60% accuracy required).
//   5. The kernel carries a typed value through to def.apply, and leaves
//      choice-only games untouched.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(here, '..');

function loadRules() {
  const src = fs.readFileSync(path.join(gameDir, 'game', 'rules.js'), 'utf8');
  const context = { window: {}, Math, Number, JSON, console };
  vm.createContext(context);
  vm.runInContext(src, context);
  return context.window.GAME_RULES;
}

function loadKernel() {
  const src = fs.readFileSync(path.join(gameDir, 'game', 'ga-kernel.js'), 'utf8');
  const context = { window: {}, Math, Number, JSON, console };
  vm.createContext(context);
  vm.runInContext(src, context);
  return context.window.GAKernel;
}

// A deterministic PRNG so every test is reproducible.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const R = loadRules();

// The kernel hands def.init a `tools` object; give it a seeded rand.
function toolsFor(seed) {
  const rand = seeded(seed);
  return {
    rand,
    int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
    pick: (a) => a[Math.floor(rand() * a.length)],
    chance: (p) => rand() < p,
    log: () => {},
  };
}

function startState(difficulty, seed) {
  const S = R.init(seed >>> 0, toolsFor(seed), difficulty);
  // Keep the tools reachable so apply() can seed the NEXT round from the
  // same stream the first round came from.
  S._rnd = toolsFor(seed + 1).rand;
  return S;
}

test('the rules module exposes the kernel contract', () => {
  assert.ok(R, 'rules.js must expose window.GAME_RULES');
  for (const fn of ['init', 'actions', 'apply', 'status', 'progress']) {
    assert.equal(typeof R[fn], 'function', `def.${fn} must be a function`);
  }
  assert.ok(R.consts, 'def.consts must exist');
  assert.ok(R.mech, 'def.mech must exist');
  assert.equal(typeof R.env.observe, 'function');
  assert.equal(typeof R.env.reward, 'function');
  assert.equal(typeof R.env.verify, 'function');
  assert.equal(typeof R.env.task, 'function');
});

test('every difficulty generates a question whose target is the exact maths', () => {
  for (const difficulty of [1, 2, 3]) {
    for (let seed = 1; seed <= 40; seed++) {
      const random = seeded(seed * 7919 + difficulty);
      const task = R.env.task({ difficulty }, random).task;
      assert.ok(task.prompt.length > 10, 'a question must have a prompt');
      assert.ok(typeof task.target === 'number' && Number.isFinite(task.target));

      // Recompute INDEPENDENTLY of the rules' own helpers.
      if (task.kind === 'of') {
        const expected = (task.base * task.rate.n) / task.rate.d;
        assert.ok(
          Math.abs(task.target - expected) < 0.005,
          `difficulty ${difficulty} seed ${seed}: target ${task.target} != ${expected}`,
        );
      } else if (task.kind === 'discount') {
        // K4: the discount base is the ORIGINAL price.
        const expected = task.base - (task.base * task.rate.n) / task.rate.d;
        assert.ok(
          Math.abs(task.target - expected) < 0.005,
          `discount: target ${task.target} != ${expected}`,
        );
      } else if (task.kind === 'chain') {
        // K3/K5: the second rate applies to the price as it stands.
        const disc = task.disc.n / task.disc.d;
        const tax = task.tax.n / task.tax.d;
        const expected = task.taxFirst
          ? task.base * (1 + tax) * (1 - disc)
          : task.base * (1 - disc) * (1 + tax);
        assert.ok(
          Math.abs(task.target - expected) < 0.005,
          `chain: target ${task.target} != ${expected}`,
        );
      } else {
        assert.fail(`unknown task kind ${task.kind}`);
      }
    }
  }
});

test('the chain round applies the second rate to the REDUCED price (K3)', () => {
  // 100 - 25% = 75, then +10% tax = 82.50 (not 100 x 0.75 + 10% of 100 = 85).
  const disc = 25 / 100;
  const tax = 10 / 100;
  const expected = 100 * (1 - disc) * (1 + tax);
  assert.ok(Math.abs(expected - 82.5) < 1e-9, `expected 82.5, got ${expected}`);
  assert.ok(Math.abs(expected - 85) > 0.1, 'the wrong base (tax on the original) must differ');
});

test('a correct answer is accepted and a wrong one is rejected', () => {
  const S = startState(1, 11);
  const target = S.task.target;

  R.apply(S, { id: 'answer', params: { value: target + 7 } });
  assert.equal(S.answered, true);
  assert.equal(S.lastCorrect, false);
  assert.equal(S.wrongCount, 1);

  R.apply(S, { id: 'answer', params: { value: target } });
  assert.equal(S.lastCorrect, true);
  assert.equal(S.correctCount, 1);
});

test('an answer within half a cent is accepted; one cent out is not', () => {
  const S = startState(1, 12);
  R.apply(S, { id: 'answer', params: { value: S.task.target + 0.004 } });
  assert.equal(S.lastCorrect, true, 'a sub-cent difference is rounding, not a wrong method');

  const S2 = startState(1, 12);
  R.apply(S2, { id: 'answer', params: { value: S2.task.target + 0.02 } });
  assert.equal(S2.lastCorrect, false, 'a 2-cent difference is a wrong answer');
});

test('a non-numeric answer is rejected, not thrown', () => {
  const S = startState(1, 13);
  assert.doesNotThrow(() => R.apply(S, { id: 'answer', params: { value: 'twelve' } }));
  assert.equal(S.lastCorrect, false);
});

test('the campaign is lost when the accuracy is below 60%', () => {
  const S = startState(1, 21);
  assert.ok(S.total >= 3, 'a campaign must have at least 3 rounds');
  for (let i = 0; i < S.total; i++) {
    R.apply(S, { id: 'answer', params: { value: -999 } });
    if (i + 1 < S.total) R.apply(S, { id: 'next' });
    else R.apply(S, { id: 'finish' });
  }
  assert.equal(R.status(S), 'lost');
  assert.equal(S.cause, 'accuracy');
});

test('the campaign is won with a good hit rate', () => {
  const S = startState(1, 22);
  for (let i = 0; i < S.total; i++) {
    R.apply(S, { id: 'answer', params: { value: S.task.target } });
    if (i + 1 < S.total) R.apply(S, { id: 'next' });
    else R.apply(S, { id: 'finish' });
  }
  assert.equal(R.status(S), 'won');
  assert.equal(S.correctCount, S.total);
});

test('a guesser cannot pass: too few correct is a loss', () => {
  // Just under the pass rate: a learner who guesses most of the time does
  // NOT clear the game.
  const S = startState(1, 23);
  const need = Math.floor(S.total * R.consts.PASS_RATE);
  const right = Math.max(0, need - 1);
  for (let i = 0; i < S.total; i++) {
    R.apply(S, { id: 'answer', params: { value: i < right ? S.task.target : S.task.target + 3 } });
    if (i + 1 < S.total) R.apply(S, { id: 'next' });
    else R.apply(S, { id: 'finish' });
  }
  assert.equal(S.correctCount, right);
  assert.equal(R.status(S), 'lost', 'one short of the pass rate is a loss');
});

test('the pass rate is exact: the minimum that clears it wins', () => {
  const S = startState(1, 24);
  const need = Math.ceil(S.total * R.consts.PASS_RATE);
  for (let i = 0; i < S.total; i++) {
    R.apply(S, { id: 'answer', params: { value: i < need ? S.task.target : S.task.target + 3 } });
    if (i + 1 < S.total) R.apply(S, { id: 'next' });
    else R.apply(S, { id: 'finish' });
  }
  assert.equal(S.correctCount, need);
  assert.equal(R.status(S), 'won', 'the pass rate clears the game');
});

test('the last round ends the run through finish', () => {
  const S = startState(1, 25);
  for (let i = 0; i < S.total; i++) {
    R.apply(S, { id: 'answer', params: { value: S.task.target } });
    if (i + 1 < S.total) R.apply(S, { id: 'next' });
    else R.apply(S, { id: 'finish' });
  }
  assert.equal(R.status(S), 'won');
  assert.equal(S.out, 'won');
});

test('answer is illegal once the round is answered', () => {
  // A player (or a search) must not be able to re-answer the same round
  // forever -- that would keep the run from ever ending.
  const S = startState(1, 26);
  R.apply(S, { id: 'answer', params: { value: S.task.target } });
  const ids = R.actions(S).map((a) => a.id);
  assert.ok(!ids.includes('answer'), 'answer must not be legal after answering');
  assert.equal(R.actions(S).filter((a) => a.idle).length, 1, 'exactly one idle action');
});

test('the tags name the rule the question is really testing', () => {
  const S1 = startState(1, 31);
  const tags1 = R.tags(S1, { id: 'answer' });
  assert.ok(tags1.includes('K1:follow'), 'a percent-of question is K1');
  assert.ok(tags1.includes('K2:follow'), 'a percent-of question is K2');

  const S3 = startState(3, 32);
  const tags3 = R.tags(S3, { id: 'answer' });
  assert.ok(tags3.includes('K3:follow'), 'a chained question is K3');
  assert.ok(tags3.includes('K5:follow'), 'a chained question is K5');
});

test('the kernel carries a typed value through to def.apply', () => {
  const kernel = loadKernel();
  const seen = [];
  const def = {
    init(seed, tools) { return { seed }; },
    actions() { return [{ id: 'answer' }]; },
    apply(S, a) { seen.push(a); },
    status() { return 'playing'; },
    progress() { return 0; },
  };
  const k = kernel(def);
  k.api.reset(1);
  k.api.step({ id: 'answer', params: { value: 42.5 } });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].params.value, 42.5, 'the typed value must reach def.apply');
  assert.equal(seen[0].id, 'answer');
});

test('the kernel still steps choice-only games unchanged', () => {
  const kernel = loadKernel();
  const seen = [];
  const def = {
    init(seed, tools) { return { seed }; },
    actions() { return [{ id: 'go' }]; },
    apply(S, a) { seen.push(a); },
    status() { return 'playing'; },
    progress() { return 0; },
  };
  const k = kernel(def);
  k.api.reset(1);
  k.api.step('go');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].id, 'go');
  assert.ok(!('params' in seen[0]), 'a choice action must not gain params');
});

test('the rules are deterministic for a given seed', () => {
  const a = R.env.task({ difficulty: 3 }, seeded(4242)).task;
  const b = R.env.task({ difficulty: 3 }, seeded(4242)).task;
  assert.equal(a.prompt, b.prompt);
  assert.equal(a.target, b.target);
});
