import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { actionRpgFiles } from '../materialize.mjs';
import { loadEnv } from '../../../../../harness/cli/lib/env.mjs';
import { templatePackage } from '../../../../../harness/cli/test/fixtures/template-package.mjs';

async function runtime(theme = 'default', fill = 'default') {
  const files = actionRpgFiles(theme, { fill });
  const context = createContext({ window: {} });
  for (const name of ['game/ga-kernel.js', 'game/rules.js']) runInContext(files[name], context);
  const rules = context.window.GAME_RULES;
  const api = context.window.GAKernel(rules).api;
  const moduleUrl = (text) => 'data:text/javascript,' + encodeURIComponent(text).replaceAll("'", '%27');
  const geometryURL = moduleUrl(files['agents/geometry.mjs']);
  const { resolve, walkable } = await import(geometryURL);
  const { chooseAction } = await import(moduleUrl(files['agents/policy.mjs'].replace('./geometry.mjs', geometryURL)));
  const act = (view) => chooseAction(rules.config, view);
  api.reset(1);
  return { api, rules, resolve, walkable, act };
}

function play(api, ...moves) {
  for (const move of moves) assert.equal(api.step(move), true, move);
  return api.state();
}

function informed({ api, rules, act }) {
  return act({ observation: rules.env.observe(api.state()), legal: api.legalActions() });
}

function reach(game, phase, condition = () => true) {
  for (let iteration = 0; iteration < 600 && game.api.status() === 'playing'; iteration++) {
    if (game.api.phase() === phase && condition(game.api.state())) return game.api.state();
    play(game.api, informed(game));
  }
  assert.fail('did not reach ' + phase);
}

for (const [fill, far, near] of [['default', 20, 10], ['area', 6, 3]]) {
  test(fill + ' resolves K1 from live distance and K4 excludes equality', async () => {
    const { api } = await runtime('default', fill);
    assert.equal(play(api, 'strike').torque, far);
    assert.equal(play(api, 'dodge').hp, api.state().hpMax);
    api.reset(1);
    const close = play(api, 'move-n', 'strike');
    assert.equal(close.torque, near);
    assert.equal(close.relay, 0);
    assert.equal(close.notice, 'glanced');

    const knowledge = JSON.parse(actionRpgFiles('default', { fill })['design/knowledge.json']);
    knowledge.calibration = { ...knowledge.calibration, l01: 1 };
    const K4 = knowledge.rules.find(({ id }) => id === 'K4').parameters;
    K4.limit = far;
    const exact = await runtime('default', knowledge);
    assert.equal(play(exact.api, 'strike').relay, 0);
    K4.comparison = '>=';
    const inclusive = await runtime('default', knowledge);
    assert.equal(play(inclusive.api, 'strike').relay, 1);
  });

  test(fill + ' resolves competing K2 aim lines and reverses a K3 input', async () => {
    const game = await runtime('default', fill);
    const { api, rules, resolve } = game;
    reach(game, 'l02', () => api.legalActions().some((action) => api.actionTags(action).includes('K2:violate')));
    const snapshot = api.snapshot();
    const left = play(api, 'strike').enemy.left;
    api.restore(snapshot);
    assert.notEqual(play(api, 'cross-strike').enemy.left, left);

    const room = reach(game, 'l03').enemy;
    const s = api.snapshot();
    const [x, y] = room.pad;
    const near = [x / 2, y / 2];
    const result = resolve(rules.config.slots, rules.config.gear.quick, room, ...near, 0);
    assert.equal(result.net, 0);
    assert.equal(result.release, false);
    api.restore({ ...s, x: -x, y: -y });
    const bad = play(api, 'strike');
    assert.ok(bad.reading.net < 0);
    assert.equal(bad.relay, 0);
    const rewound = play(api, 'rewind');
    assert.equal(rewound.x + 0, x + 0);
    assert.equal(rewound.y + 0, y + 0);
    assert.equal(play(api, 'strike').relay, 1);
  });

  test(fill + ' exercises shutter, fitting, bridge, live preview and climax', async () => {
    const game = await runtime('default', fill);
    const { api, rules, resolve, walkable } = game;
    const fifth = reach(game, 'l05');
    assert.equal(fifth.enemy.blocked, true);
    assert.equal(walkable(fifth.enemy, ...fifth.enemy.pad), false);
    const bench = reach(game, 'l05', ({ mode }) => mode === 'bench');
    assert.ok(bench.events.includes('partRecovered'));
    const fitted = play(api, 'fit-long');
    assert.equal(api.phase(), 'l06');
    assert.equal(fitted.gear, 'long');
    const { enemy } = fitted;
    const [x, y] = enemy.pad.map((coordinate) => coordinate / 3);
    const short = resolve(rules.config.slots, rules.config.gear.quick, enemy, x, y, 0);
    const long = resolve(rules.config.slots, rules.config.gear.long, enemy, x, y, 0);
    assert.ok(short.contact && long.contact);
    assert.equal(short.release, false);
    assert.equal(long.release, true);
    const seventh = reach(game, 'l07');
    assert.equal(seventh.ceremony.release, true);
    assert.ok(seventh.events.includes('netReleased'));
    const crossings = [-3, -2, -1, 0, 1, 2, 3].filter((x) => walkable(seventh.enemy, x, 0));
    assert.deepEqual(crossings, [seventh.enemy.bridge]);

    const eighth = reach(game, 'l08');
    const simulated = play(api, 'preview-strike');
    assert.equal(simulated.previewed, true);
    assert.equal(simulated.relay, eighth.relay);
    assert.ok(simulated.reading);
    assert.equal(play(api, 'rewind').reading, null);
    reach(game, 'l08', ({ relay }) => relay === 1);
    assert.notEqual(api.state().enemy.rotation, eighth.enemy.rotation);

    assert.equal(reach(game, 'l09').enemy.sign, -1);
    const final = reach(game, 'l10').enemy;
    assert.equal(final.attack, 'split');
    assert.ok(final.threshold > fifth.enemy.threshold);
    while (api.status() === 'playing') play(api, informed(game));
    assert.equal(api.status(), 'won');
    assert.equal(api.phase(), 'l10');
  });
}

for (const theme of ['default', 'kiln', 'clocktower']) {
  test(theme + ' runs a win, a loss, and an exact retry', async () => {
    const game = await runtime(theme);
    const { api, rules } = game;
    const initial = api.snapshot();
    const phases = [];
    while (api.status() === 'playing' && api.state().turn < 600) {
      const phase = api.phase();
      if (phase !== phases.at(-1)) phases.push(phase);
      assert.equal(api.legalActions().filter(({ idle }) => idle).length, 1);
      play(api, informed(game));
    }
    assert.equal(api.status(), 'won');
    assert.deepEqual(phases, Array.from({ length: 10 }, (_, i) => 'l' + String(i + 1).padStart(2, '0')));
    assert.equal(rules.env.verify(api.state()).score, 10);
    assert.equal(api.legalActions().length, 0);
    assert.equal(api.step('wait'), false);
    api.reset(1);
    assert.deepEqual(api.snapshot(), initial);
    while (api.status() === 'playing') play(api, 'wait');
    assert.equal(api.status(), 'lost');
    assert.equal(api.state().loss, 'timeOut');
  });
}

test('headless split and snapshot continuation reproduce hashes and terminal outcomes', async (t) => {
  const template = templatePackage('action-rpg', (fn) => t.after(fn));
  const a = await loadEnv(template);
  const b = await loadEnv(template);
  const { act } = await runtime();
  const descriptor = { seed: 401821, split: 'heldout', difficulty: 2, scenario: 'solo' };
  try {
    let view = a.reset(descriptor);
    assert.deepEqual(b.reset(descriptor), view);
    assert.equal(a.hash(), b.hash());
    assert.equal(a.leakCheck().pass, true);
    let previous;
    for (let i = 0; i < 600 && view.status === 'playing'; i++) {
      const move = act(view);
      const snapshot = b.snapshot();
      previous = a.hash();
      view = a.step({ action: move });
      assert.deepEqual(b.step({ action: move }), view);
      assert.equal(a.hash(), b.hash());
      b.restore(snapshot);
      assert.equal(b.hash(), previous);
      assert.deepEqual(b.step({ action: move }), view);
      assert.equal(a.hash(), b.hash());
    }
    assert.equal(view.status, 'won', JSON.stringify(a.snapshot().state));
    assert.equal(view.outcomes.player.score, 10);
    assert.throws(() => a.reset({ ...descriptor, split: 'train' }), /outside split/);
    console.log(`Seed ${descriptor.seed}, ${a.snapshot().state.turn} actions, final hash ${a.hash()}`);
  } finally {
    a.close();
    b.close();
  }
});
