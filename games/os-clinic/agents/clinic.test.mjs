import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { act } from './informed.mjs';

const window = {};
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
for (const name of ['ga-kernel', 'rules', 'lessons']) {
  runInNewContext(read('game/' + name + '.js'), { window });
}
const rules = window.GAME_RULES;
const manifest = JSON.parse(read('ga.json'));

function shift(seed, tier) {
  const kernel = window.GAKernel({ ...rules, init: (s, tools) => rules.init(s, tools, tier) });
  kernel.api.reset(seed);
  return kernel;
}

test('the opening teaches the lab handoff without recording previews as real moves', () => {
  for (const seed of [1, 2, 3, 42, 1000]) {
    const { api } = shift(seed);
    assert.equal(api.state().difficulty, 1);
    assert.equal(api.state().total, 10);
    for (const id of ['admit', 'dispatch-0', 'admit']) {
      const before = api.snapshot();
      rules.preview(before, id);
      assert.deepEqual(before, api.snapshot());
      assert.ok(api.step(id));
    }
    const saved = api.snapshot();
    assert.equal(saved.patients[0].st, 'blocked');
    assert.equal(saved.lessons.map(x => x.key).join(), 'admit,dispatch,io-block');
    assert.ok(api.step('dispatch-0'));
    assert.ok(api.step('tick'));
    assert.ok(api.state().lessons.some(x => x.key === 'io-wake'));
    api.restore(saved);
    assert.deepEqual(api.snapshot(), saved);
    api.reset(seed);
    assert.equal(api.state().lessons.length, 0);
  }
});

test('all four shifts are winnable and each event has one bilingual lesson', () => {
  const covered = new Set();
  for (const tier of manifest.env.tasks.difficulties) {
    const k = shift(1000, tier);
    assert.equal(k.S.difficulty, tier);
    while (k.api.status() === 'playing') {
      const action = act({ observation: rules.env.observe(k.S), legal: k.api.legalActions() });
      assert.ok(k.api.step(action));
    }
    assert.equal(k.api.status(), 'won');
    assert.equal(k.S.lessons.length, new Set(k.S.lessons.map(x => x.key)).size);
    for (const row of k.S.lessons) {
      assert.ok(row.tick > 0 && row.tick <= k.S.tick);
      covered.add(row.key);
      for (const lang of ['zh-CN', 'en']) {
        const pair = window.ClinicLessons[row.key][lang];
        assert.equal(pair.length, 3);
        assert.ok(pair.every(line => line.trim().length > 0));
      }
    }
  }
  assert.deepEqual(covered, new Set(Object.keys(window.ClinicLessons)));
});

test('animation scripts still reach the advertised phase or outcome on the guided shift', () => {
  for (const c of manifest.anim.cases) {
    const k = shift(c.seed);
    for (const id of c.prefix) assert.ok(k.api.step(id), c.id);
    if (!c.terminal) assert.equal(k.api.phase() + '-' + c.action, c.id);
    assert.ok(k.api.step(c.action), c.id);
    if (c.terminal) assert.equal(k.api.status(), c.terminal);
    if (c.nextAction) assert.ok(k.api.step(c.nextAction));
  }
});

test('an urgent patient needs a room before the deadline, even when both rooms are full', () => {
  const k = shift(1000, 1);
  for (const id of ['admit', 'dispatch-0', 'admit', 'dispatch-0', 'admit', 'dispatch-1', 'dispatch-1', 'admit']) {
    assert.ok(k.api.step(id));
  }
  const before = k.api.snapshot();
  assert.equal(before.urgentWait, 2);
  const urgent = k.S.patients.find(p => p.urgent && p.st === 'ready');
  assert.ok(urgent && k.S.rooms.every(id => id >= 0));
  assert.ok(k.api.step('preempt'));
  assert.equal(urgent.st, 'done');
  assert.equal(k.S.urgentWait, null);
  const paused = k.S.patients.find(p => p.wasPreempted);
  assert.equal(paused.prog, before.patients[paused.id].prog);
  assert.ok(k.api.step('dispatch-1'));
  assert.equal(paused.prog, before.patients[paused.id].prog + 1);
  k.api.restore(before);
  assert.ok(k.api.step('tick'));
  assert.equal(k.S.urgentWait, 1);
  assert.ok(k.api.step('tick'));
  assert.equal(k.S.urgentWait, 0);
  assert.equal(k.S.bad, 1);
  assert.equal(k.S.strikes, 2);
  assert.equal(k.api.status(), 'lost');
  assert.equal(rules.missedUrgent(k.S), true);
  k.api.restore(before);
  assert.ok(k.api.step('suspend-ready'));
  assert.ok(k.api.step('activate-ready'));
  assert.equal(k.api.status(), 'lost');
});

test('routine walkouts use the visible limit and the first warning is recoverable', () => {
  const k = shift(1, 1);
  const script = JSON.parse(read('requirements.json')).requirements.find(r => r.id === 'R7').check.script;
  let warned = false;
  for (const id of script) {
    assert.equal(k.api.status(), 'playing');
    if (k.S.bad === 1) warned = true;
    assert.ok(k.api.step(id));
  }
  assert.ok(warned);
  assert.equal(k.api.status(), 'lost');
  assert.equal(k.S.bad, k.S.maxBad);
  assert.equal(rules.missedUrgent(k.S), false);
});
