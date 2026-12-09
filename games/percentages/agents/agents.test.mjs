// The agent baselines must actually differ, or the environment teaches nothing.
//
// An agent that knows the rules (informed) should score far above one that
// does not (ablated). This file asserts that gap, so a future edit that makes
// the ablated agent accidentally correct fails here rather than silently
// making the game unmeasurable.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import * as informed from './informed.mjs';
import * as ablated from './ablated.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(here, '..');

function loadRules() {
  const src = fs.readFileSync(path.join(gameDir, 'game', 'rules.js'), 'utf8');
  const context = { window: {}, Math, Number, JSON, console };
  vm.createContext(context);
  vm.runInContext(src, context);
  return context.window.GAME_RULES;
}

const R = loadRules();

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function questions(difficulty, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const random = seeded(i * 104729 + difficulty * 31 + 7);
    out.push(R.env.task({ difficulty }, random).task);
  }
  return out;
}

function valueOf(choice) {
  if (!choice || typeof choice !== 'object') return NaN;
  return choice.params && 'value' in choice.params ? choice.params.value : choice.value;
}

function score(agent, tasks) {
  let correct = 0;
  for (const task of tasks) {
    const observation = {
      prompt: task.prompt,
      answered: false,
      round: 0,
      rounds: 3,
      kind: task.kind,
      streak: 0,
      correctCount: 0,
      wrongCount: 0,
    };
    const choice = agent.act({ observation, legal: [{ id: 'answer' }] });
    const value = valueOf(choice);
    if (Number.isFinite(value) && Math.abs(value - task.target) < 0.005) correct += 1;
  }
  return correct;
}

test('the informed agent answers every question correctly', () => {
  for (const difficulty of [1, 2, 3]) {
    const tasks = questions(difficulty, 40);
    const correct = score(informed, tasks);
    assert.equal(
      correct,
      tasks.length,
      `difficulty ${difficulty}: informed agent got ${correct}/${tasks.length}`,
    );
  }
});

test('the ablated agent is measurably WORSE on the CHAIN round', () => {
  // Discrimination happens on the CHAIN round only, and that is correct:
  // a discount's base IS the original price (K4), so the single-rate
  // rounds do not separate the two baselines.
  const chainTasks = questions(3, 40);
  const i = score(informed, chainTasks);
  const a = score(ablated, chainTasks);
  assert.equal(i, chainTasks.length, 'the informed agent must solve every chain');
  assert.ok(
    a < chainTasks.length * 0.2,
    `the chained round must punish the wrong method (ablated ${a}/${chainTasks.length})`,
  );

  // On the single-rate rounds the two agree — and that is the point: the
  // ablation removes ONE rule, not the whole skill.
  for (const difficulty of [1, 2]) {
    const tasks = questions(difficulty, 40);
    assert.equal(
      score(ablated, tasks),
      score(informed, tasks),
      `difficulty ${difficulty}: the ablated agent should match the informed one`,
    );
  }
});

test('the informed agent handles each question kind', () => {
  const kinds = { of: 0, discount: 0, chain: 0 };
  for (const difficulty of [1, 2, 3]) {
    for (const task of questions(difficulty, 40)) {
      const observation = { prompt: task.prompt, answered: false, round: 0, rounds: 3, kind: task.kind, streak: 0, correctCount: 0, wrongCount: 0 };
      const choice = informed.act({ observation, legal: [{ id: 'answer' }] });
      const value = valueOf(choice);
      if (Number.isFinite(value) && Math.abs(value - task.target) < 0.005) kinds[task.kind] += 1;
    }
  }
  for (const [kind, n] of Object.entries(kinds)) {
    assert.ok(n > 0, `the informed agent must solve at least one ${kind} question`);
  }
});

test('the informed agent still advances the round', () => {
  const observation = { prompt: '25% of $80.00 is how much?', answered: true, round: 0, rounds: 3, kind: 'of', streak: 0, correctCount: 1, wrongCount: 0 };
  const choice = informed.act({ observation, legal: [{ id: 'answer' }, { id: 'next' }] });
  const id = typeof choice === 'string' ? choice : choice.id;
  assert.equal(id, 'next');
});
