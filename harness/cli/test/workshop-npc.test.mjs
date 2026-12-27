import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { find, recipe } from '../lib/workshop/knowledge.mjs';
import { run, execute, step } from '../lib/workshop/npc.mjs';

test('traceable recipes, adaptive grid path and shared objective', () => {
  for (const item of find())
    for (const src of item.sources)
      assert.ok(fs.existsSync(new URL('../../../' + src, import.meta.url)), src);
  const [item] = find({ type: 'grid', stage: 'proto', fault: '堵路', constraint: 'four' });
  const input = recipe(item);
  const result = run(input);
  assert.deepEqual(result.state.fired, ['ready']);
  assert.equal(execute('replay', result).verified, true);
  result.trace[3].facts = { altered: true };
  assert.throws(() => execute('replay', result), /tick 4/);
});
test('obstacles reroute, a closed corridor triggers fallback, open corridor restores movement', () => {
  const world = {
    grid: ['.....', '.....', '.....'],
    actors: [{ id: 'a', at: [0, 1], goal: [4, 1], tree: 'go' }],
    trees: { go: { selector: [{ sequence: [{ when: { go: true } }, { move: 'goal' }] }, { move: 'home' }] } },
  };
  const { state, trace } = run({
    world,
    frames: [
      { facts: { go: true } },
      { blocked: [[2, 1]] },
      {
        blocked: [
          [2, 0],
          [2, 1],
          [2, 2],
        ],
      },
    ],
  });
  assert.deepEqual(trace[1].decisions[0].at, [1, 2]);
  assert.equal(
    trace[2].decisions[0].trace.some((t) => t.reason === 'unreachable'),
    true,
  );
  assert.deepEqual(
    run({ world, initial: state, frames: [{ blocked: [] }, {}, {}, {}, {}, {}] }).state.actors[0].at,
    [4, 1],
  );
  assert.throws(() => step(world, state, { blocked: [state.actors[0].at] }), /overlaps/);
});
test('story conditions and saves survive a fresh interpreter', () => {
  const input = recipe({ id: 'branching-story-production' });
  const save = run({ ...input, frames: input.frames.slice(0, 1) }).state;
  assert.deepEqual(save.fired, []);
  const resumed = run({ ...input, initial: JSON.parse(JSON.stringify(save)), frames: input.frames.slice(1) });
  assert.deepEqual(resumed.state, run(input).state);
  assert.deepEqual(
    resumed.trace.map((t) => t.cues.length),
    [1, 0],
  );
});
test('formation order, contested crossing and joint trigger after reopening', () => {
  const world = {
    grid: ['.....', '.....', '.....'],
    actors: [0, 2].map((y) => ({ id: 'u' + y, at: [0, y], goal: [0, y], group: 'g', tree: 'move' })),
    trees: { move: { selector: [{ move: 'goal' }, { wait: true }] } },
    story: [{ id: 'joined', group: 'g', cue: 'advance', set: { together: true } }],
  };
  const order = {
    group: 'g',
    anchor: [4, 1],
    offsets: [
      [0, -1],
      [0, 1],
    ],
  };
  const { trace, state } = run({
    world,
    frames: [
      {
        orders: [order],
        blocked: [
          [2, 0],
          [2, 2],
        ],
      },
      {},
      {},
      { blocked: [] },
      {},
      {},
      {},
      {},
    ],
  });
  assert.ok(trace.every((t) => new Set(t.decisions.map((d) => String(d.at))).size === 2));
  assert.equal(state.facts.together, true);
  assert.deepEqual(
    state.actors.map((a) => a.at),
    [
      [4, 0],
      [4, 2],
    ],
  );
});
