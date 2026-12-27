import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { actionRpgFiles } from '../materialize.mjs';

const structureBytes = readFileSync(new URL('../../../../../integrations/skills/ga-game-design/structures/action-rpg.json', import.meta.url));
const digest = createHash('sha256').update(structureBytes).digest('hex');

for (const fill of ['default', 'area']) {
  function runtime() {
    const files = actionRpgFiles('default', { fill });
    const context = createContext({ window: {} });
    for (const file of ['game/ga-kernel.js', 'game/rules.js']) runInContext(files[file], context);
    const { GAKernel, GAME_RULES: rules } = context.window;
    return {
      api: GAKernel(rules).api,
      rules,
      witness: JSON.parse(files['game/structure-witness.json']),
      plan: JSON.parse(files['design/levels.json']),
    };
  }

  test(fill + ' ships two legal routes bound to the exact installed structure', () => {
    const { api, witness, plan } = runtime();
    assert.deepEqual(witness.structure, plan.structure);
    assert.equal(plan.structure.sha256, digest);
    assert.equal(new Set(witness.routes.map((route) => route.seed)).size, 2);
    for (const route of witness.routes) {
      const phases = new Set();
      api.reset(route.seed);
      for (const action of route.actions) {
        phases.add(api.phase());
        assert.equal(api.step(action), true, action);
      }
      assert.deepEqual([...phases], plan.beats.map(({ id }) => id));
      assert.equal(api.status(), 'won');
    }
  });

  test(fill + ' rejects the same hit when its frame turns or its release threshold rises', () => {
    const { api, rules, witness } = runtime();
    const [route] = witness.routes;
    for (const [phase, id] of [['l08', 'K2'], ['l10', 'K4']]) {
      const probe = route.cases.find((row) => row.phase === phase && row.id === id);
      const { at, flip } = probe;
      api.reset(route.seed);
      for (const action of route.actions.slice(0, at)) assert.equal(api.step(action), true);
      const fork = api.snapshot();
      const old = rules.config.slots[id][flip.key];
      const branch = (actions) => {
        api.restore(fork);
        for (const action of actions) assert.equal(api.step(action), true, action);
        return api.state();
      };
      const correct = branch([route.actions[at]]);
      const wrong = branch(probe.misread);
      const neutral = branch(probe.control);
      rules.changeSlot(id, flip.key, flip.value);
      const flipped = branch([route.actions[at]]);
      assert.equal(correct.notice, 'released');
      assert.notEqual(wrong.notice, 'released');
      assert.notEqual(flipped.notice, 'released');
      assert.deepEqual(branch(probe.control), neutral);
      if (id === 'K2') assert.notEqual(flipped.torque, correct.torque);
      else {
        assert.equal(flipped.torque, correct.torque);
        assert.equal(flipped.enemy.left, correct.enemy.left + 1);
      }
      rules.changeSlot(id, flip.key, old);
      assert.deepEqual(branch([route.actions[at]]), correct);
    }
  });
}
