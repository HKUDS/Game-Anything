import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { materializeTemplate } from '../../../modes/guided/templates/build.mjs';
import { describeTasks, sampleTasks } from '../lib/arena.mjs';
import { loadEnv } from '../lib/env.mjs';
import { canonicalTaskFingerprint } from '../../evaluation/envgate.mjs';

const read = (dir, name) => JSON.parse(readFileSync(join(dir, name)));
const cardOperators = ['sum', 'reciprocal-sum', 'divide-by-count', 'scoped-zero'];
const cityOperators = ['scaled-amount', 'overflow', 'upstream-path', 'rate-exceeds'];
const fills = [
  ['card-duel', 'resistance', {}, cardOperators],
  ['card-duel', 'variance', { knowledge: JSON.parse(readFileSync(new URL(
    '../../../modes/guided/templates/card-duel/design/pooling.json', import.meta.url))) }, cardOperators],
  ['action-rpg', 'default', {}, ['multiply', 'cross-product', 'signed-sum', 'greater-than']],
  ['action-rpg', 'area', { fill: 'area' }, ['half-product', 'half-cross-product', 'signed-sum', 'greater-than']],
  ['city-builder', 'default', {}, cityOperators],
  ['city-builder', 'settling', { theme: 'settling' }, cityOperators],
];

for (const [pilot, model, options, operators] of fills) {
  test(pilot + ' / ' + model + ' binds authored rules and exposes disjoint family mechanics', async (t) => {
    const scratch = mkdtempSync(join(tmpdir(), 'ga-pilot-binding-'));
    t.after(() => rmSync(scratch, { recursive: true, force: true }));
    const pack = 'cozy-pixel';
    const base = materializeTemplate(pilot, join(scratch, 'base'), { ...options, pack });
    const { domain, knowledgeGoal } = read(base, 'ga.json');
    const { roles } = read(base, 'game/data/content.json');
    const knowledge = read(base, 'design/knowledge.json');
    const structureBytes = readFileSync(new URL('../../../modes/guided/skills/ga-game-design/structures/' + pilot + '.json', import.meta.url));
    const structure = { id: pilot, version: JSON.parse(structureBytes).version,
      sha256: createHash('sha256').update(structureBytes).digest('hex') };
    const source = pilot === 'card-duel' ? read(base, 'game/data/knowledge-input.json').slots :
      pilot === 'city-builder' ? knowledge.slots : Object.fromEntries(knowledge.rules.map((rule) => [rule.id, rule]));
    const slots = Object.fromEntries(operators.map((operator, i) => {
      const id = 'K' + (i + 1);
      const { parameters } = source[id];
      const unit = pilot === 'card-duel' ? source[id].unit :
        pilot === 'action-rpg' ? (model === 'area' ? 'square grid units' : 'N·m') :
          [knowledge.units.amount, knowledge.units.amount, '1', knowledge.units.amount + '/' + knowledge.units.time][i];
      return [id, { operator, unit, parameters }];
    }));
    // Exercise an authored number as well as a noun on the real materializer.
    const firstRole = Object.keys(roles)[0];
    roles[firstRole].noun.en = 'Test reading';
    if (pilot === 'card-duel') slots.K1.parameters.inputs[0] += .001;
    else slots.K1.parameters.input *= 1.000001;
    const binding = { version: 1, structure, domain, knowledgeGoal, model, slots, roles };
    const adopt = (payload, target) => materializeTemplate(pilot, join(scratch, target), {
      pack, contentSource: { bytes: Buffer.from(JSON.stringify(payload)), locale: 'en' },
    });
    const built = adopt(binding, 'bound');
    const compiled = read(built, 'game/data/rules.json').slots.K1;
    assert.deepEqual(compiled.parameters ?? compiled, slots.K1.parameters);
    assert.deepEqual(read(built, 'game/data/content.json').roles, roles);
    assert.equal(read(built, 'ga.json').contentBindingVersion, 1);
    assert.match(readFileSync(join(built, 'game/index.html'), 'utf8'), /<html lang="en"/);
    assert.throws(() => adopt({ ...binding, slots: { ...slots, K1: { ...slots.K1, unit: 'bogus' } } }, 'bad'),
      /incompatible unit/);
    if (pilot !== 'card-duel') {
      const impossible = structuredClone(binding);
      if (pilot === 'action-rpg') impossible.slots.K4.parameters.limit *= 1000;
      else impossible.slots.K4.parameters.rateLimit /= 1000;
      assert.throws(() => adopt(impossible, 'impossible'), /no longer solves the authored campaign route/);
    }

    const env = await loadEnv(built);
    try {
      const { benchmark: { familyFolds: folds }, tasks } = env.manifest.env;
      const named = [...folds.train, ...folds.validation, ...folds.heldout];
      assert.equal(new Set(named).size, 4);
      const bySeed = [...named, 'train', 'heldout'].map((name) => tasks.splits[name]).sort((a, b) => a.from - b.from);
      assert.ok(bySeed.every(({ from }, i) => !i || bySeed[i - 1].to < from));
      const signatures = new Map();
      const fingerprints = new Map();
      for (const split of named) {
        const family = new Set();
        const fingerprintsForSplit = new Set();
        for (const difficulty of tasks.difficulties) {
          const taskSet = sampleTasks(env, { split, difficulty, scenario: tasks.scenarios[0], sampleSeed: 349129, n: 48 });
          const signaturesForTier = new Set(describeTasks(env, taskSet).map(({ familySignature }) => familySignature));
          assert.equal(signaturesForTier.size, 1, split + ' must keep its mechanics within a tier');
          for (const value of signaturesForTier) family.add(value);
          const activeEntry = new Set();
          const tierTasks = new Set(taskSet.map((task) => {
            env.reset(task);
            const snapshot = env.snapshot();
            if (difficulty === 0) {
              const state = snapshot.state;
              const playable = pilot === 'card-duel' ? [state.series.deals, state.course] :
                pilot === 'action-rpg' ? [state.bay, state.enemy.contacts, state.enemy.rotation, state.x, state.y, state.time] :
                  [state.round, state._draws[state.round]];
              activeEntry.add(JSON.stringify(playable));
            }
            return canonicalTaskFingerprint(snapshot);
          }));
          assert.ok(tierTasks.size >= 8, split + ' needs distinct tasks at difficulty ' + difficulty);
          if (difficulty === 0) assert.ok(activeEntry.size >= 8, split + ' needs distinct playable entry tasks');
          for (const hash of tierTasks) fingerprintsForSplit.add(hash);
        }
        for (const [other, seen] of signatures) {
          assert.ok([...family].every((value) => !seen.has(value)), other + ' shares mechanics with ' + split);
          assert.ok([...fingerprintsForSplit].every((value) => !fingerprints.get(other).has(value)),
            other + ' shares tasks with ' + split);
        }
        signatures.set(split, family);
        fingerprints.set(split, fingerprintsForSplit);
      }
    } finally { await env.close(); }
  });
}
