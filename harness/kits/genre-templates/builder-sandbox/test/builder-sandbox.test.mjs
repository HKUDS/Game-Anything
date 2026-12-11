import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { templateThemeFiles } from '../../build.mjs';
import { boardAudio } from '../game/audio-events.mjs';

const packages = templateThemeFiles('builder-sandbox');
const scalar = (state, path) => path.reduce((value, key) => value[key], state);

for (const { theme, files } of packages) {
  test(theme + ': each authored phase has independent live rule witnesses', () => {
    const window = {};
    runInNewContext(String(files['game/ga-kernel.js']), { window });
    runInNewContext(String(files['game/rules.js']), { window });
    const { api: game, def } = window.GAKernel(window.GAME_RULES);
    const { seed, actions, cases } = JSON.parse(files['game/data/route-witness.json']);
    game.reset(seed);
    const parameters = def.structureParameters();
    const play = (moves) => {
      for (const move of moves) assert.equal(game.step(move), true, move);
      return game.state();
    };
    assert.equal(cases.length, 6);
    assert.equal(new Set(cases.map(({ phase, id }) => phase + id)).size, 6);
    for (const row of cases) {
      game.reset(seed);
      const before = play(actions.slice(0, row.at));
      assert.equal(game.phase(), row.phase);
      const correct = play(row.correct);
      assert.equal(scalar(correct, row.accept.path), row.accept.equals);
      game.restore(before);
      const misread = play(row.misread);
      assert.notEqual(scalar(misread, row.accept.path), row.accept.equals);
      assert.notEqual(scalar(misread, row.effectPath), scalar(correct, row.effectPath));
      game.restore(before);
      const control = play(row.control);
      game.restore(before);
      const legal = game.legalActions();
      def.setStructureParameter(row.id, row.flip.key, row.flip.value);
      assert.deepEqual(game.state(), before);
      assert.deepEqual(game.legalActions(), legal);
      assert.equal(def.structureParameters()[row.id][row.flip.key], row.flip.value);
      assert.notDeepEqual(def.structureParameters()[row.id], parameters[row.id]);
      const peer = row.id === 'K1' ? 'K2' : 'K1';
      assert.deepEqual(def.structureParameters()[peer], parameters[peer]);
      const altered = play(row.correct);
      assert.notEqual(scalar(altered, row.accept.path), row.accept.equals);
      assert.notEqual(scalar(altered, row.effectPath), scalar(correct, row.effectPath));
      game.restore(before);
      assert.deepEqual(play(row.control), control);
    }
    game.reset(seed);
    assert.deepEqual(def.structureParameters(), parameters);
    play(actions);
    assert.equal(game.status(), 'won');
  });
}

test('audio emits placement, danger, failure and terminal roles from the committed move', () => {
  const before = { round: 4, budget: 10, cost: 5 };
  const after = { ...before, cost: 6, ok: true };
  const cues = (state, id, status) => boardAudio(before, state, id, status, [1, 5]).map(({ role }) => role);
  assert.deepEqual(cues(after, 'place-1-0', 'playing'), ['contact', 'pressure']);
  assert.deepEqual(cues({ ...after, ok: false }, 'place-1-0', 'playing'), ['contact', 'mistake', 'pressure']);
  assert.deepEqual(cues({ ...after, round: 5 }, 'test', 'playing'), ['success']);
  assert.deepEqual(cues({ ...after, round: 5, ok: false }, 'test', 'playing'), ['mistake']);
  assert.deepEqual(cues({ ...after, round: 5, ok: false }, 'test', 'won'), ['win']);
  assert.deepEqual(cues({ ...after, round: 5 }, 'test', 'lost'), ['loss']);
  assert.deepEqual(cues(after, 'undo', 'playing'), []);
  assert.deepEqual(cues(after, 'wait', 'playing'), []);
});

test('saving material and reinforcing to the budget both win the default route', () => {
  const { files } = packages.find(({ theme }) => theme === 'default');
  const window = {};
  runInNewContext(String(files['game/ga-kernel.js']), { window });
  runInNewContext(String(files['game/rules.js']), { window });
  const { api: game, def: { config } } = window.GAKernel(window.GAME_RULES);
  const { seed, actions } = JSON.parse(files['game/data/route-witness.json']);
  game.reset(seed);
  let spent = 0;
  for (const action of actions) {
    if (action === 'test') spent += game.state().cost;
    assert.ok(game.step(action));
  }
  assert.equal(game.status(), 'won');
  game.reset(seed);
  let reinforcedCost = 0;
  while (game.status() === 'playing') {
    const s = game.state();
    const first = new Set(game.legalActions().map(({ id }) => id));
    let best = { cost: -1, route: [] };
    function build(col, previous, cost, route) {
      if (col === s.board.length) {
        if (cost > best.cost) best = { cost, route };
        return;
      }
      for (const [row, marked] of s.board[col].entries()) for (const kind of [0, 1]) {
        const action = `place-${row}-${kind}`, nextCost = cost + config.cost[kind];
        if (nextCost > s.budget || marked && !kind) continue;
        if (col === 0 ? !first.has(action) : Math.abs(row - previous) > 1) continue;
        build(col + 1, row, nextCost, [...route, action]);
      }
    }
    build(0, 1, 0, []);
    assert.equal(best.route.length, config.length);
    for (const action of [...best.route, 'test']) assert.ok(game.step(action));
    reinforcedCost += best.cost;
    if (game.status() === 'playing') assert.ok(game.step('next'));
  }
  assert.equal(game.status(), 'won');
  assert.ok(reinforcedCost > spent);
});
