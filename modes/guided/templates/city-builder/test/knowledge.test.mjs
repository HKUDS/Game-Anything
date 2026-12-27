import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { materializeTemplate } from '../../build.mjs';
import { checkRuleSources } from '../../../../../integrations/skills/ga-domain/rule-sources.mjs';
import { loadEnv } from '../../../../../harness/cli/lib/env.mjs';

const readDesign = (file) => JSON.parse(readFileSync(new URL('../design/' + file + '.json', import.meta.url)));
const step = (api, id) => assert.ok(api.step(id), id);

test('both city models link every rule to their own versioned source and amount unit', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'ga-city-knowledge-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const ids = new Set(), units = new Set(), charters = new Set();
  for (const fill of ['default', 'settling']) {
    const dir = materializeTemplate('city-builder', join(tmp, fill), { theme: fill });
    const read = (file) => readFileSync(join(dir, file), 'utf8');
    const req = JSON.parse(read('requirements.json'));
    const knowledge = JSON.parse(read('design/knowledge.json'));
    const { source } = knowledge;
    ids.add(source.id);
    units.add(knowledge.units.amount);
    charters.add(source.file);
    assert.deepEqual(req.ruleSources, [source]);
    assert.deepEqual(await checkRuleSources(dir, req, { knowledge, publicRelease: true }), []);
    const charter = read(source.file);
    assert.ok(charter.includes('Model: ' + source.id + '@' + source.version));
    assert.ok(charter.includes('Amount unit: ' + knowledge.units.amount));
    for (const { id, statement, sourceId, section } of knowledge.rules) {
      assert.equal(knowledge.slots[id].claim, statement);
      assert.equal(sourceId, source.id);
      assert.ok(charter.includes('## ' + section + '\n'));
    }
  }
  assert.equal(ids.size, 2);
  assert.equal(units.size, 2);
  assert.equal(charters.size, 2);
});

test('materialization rejects a drainage declaration, section or unit passed as the settling model', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'ga-city-wrong-model-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const drainage = readDesign('knowledge');
  const settling = readDesign('knowledge-settling');
  const witness = readDesign('witness-settling');
  const materialize = (knowledge) => materializeTemplate('city-builder', join(tmp, 'city'), {
    content: { fill: 'settling', knowledge, witness },
  });
  assert.throws(() => materialize(drainage), /K1–K4.*settling charter/);
  assert.throws(() => materialize({ ...settling, source: { ...settling.source, id: drainage.source.id } }),
    /K1–K4.*settling charter/);
  assert.throws(() => materialize({ ...settling, source: { ...settling.source, version: '2.1' } }),
    /K1–K4.*settling charter/);
  assert.throws(() => materialize({ ...settling, units: drainage.units }), /K1–K4.*amount unit/);
  const wrongSection = structuredClone(settling);
  wrongSection.rules[2].section = wrongSection.rules[1].section;
  assert.throws(() => materialize(wrongSection), /K3 needs a section/);
  assert.ok(materialize(settling));
});

for (const fill of ['default', 'settling']) {
  test(fill + ' runs the same legal final plan to a win or loss when only the cutoff changes', (t) => {
    const tmp = mkdtempSync(join(tmpdir(), 'ga-city-cutoff-'));
    t.after(() => rmSync(tmp, { recursive: true, force: true }));
    const dir = materializeTemplate('city-builder', join(tmp, 'city'), { theme: fill });
    const read = (file) => readFileSync(join(dir, file), 'utf8');
    const window = {};
    runInNewContext(read('game/ga-kernel.js') + '\n' + read('game/rules.js'), { window });
    const rules = window.GAME_RULES;
    const api = window.GAKernel(rules).api;
    const [{ seed, actions }] = readDesign('witness-' + fill);
    api.reset(seed);
    const fork = actions.findIndex((id) => {
      if (api.state().round === 9) return true;
      step(api, id);
      return false;
    });
    assert.ok(fork > 0);
    const initial = api.snapshot();
    const run = (expected) => {
      for (const id of actions.slice(fork)) {
        const state = api.state();
        const profile = rules.config.permits[rules.config.districts[state.round].permits[state.window]];
        step(api, id);
        if (id !== 'wait') continue;
        const { bursts, served, low } = api.state().lastRun;
        const peak = Math.max(...bursts.map(({ volume, captured, diverted, duration }) =>
          (volume - captured - diverted) / duration));
        const limit = rules.structureParameters().K4.rateLimit * profile.limit * rules.config.tiers[state.tier].headroom;
        assert.equal(low, peak <= limit);
        assert.equal(Boolean(served), expected);
      }
    };
    run(true);
    assert.equal(api.status(), 'won');
    api.restore(initial);
    rules.setStructureParameter('K4', 'rateLimit', .1);
    assert.deepEqual(api.snapshot(), initial);
    run(false);
    assert.equal(api.status(), 'lost');
    for (const scenario of JSON.parse(read('ga.json')).anim.cases.filter(({ target }) => target)) {
      api.reset(scenario.seed);
      for (const id of [...scenario.prefix, scenario.action]) step(api, id);
      assert.equal(api.status(), scenario.terminal ?? 'playing', scenario.id);
      if (scenario.nextAction) {
        assert.ok(api.legalActions().some(({ id, idle }) => id === scenario.nextAction && !idle), scenario.id);
        step(api, scenario.nextAction);
      }
    }
  });
}

test('the real headless environment accepts the disclosed policy inputs and rejects a seeded observation', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'ga-city-observation-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  for (const fill of ['default', 'settling']) {
    const dir = materializeTemplate('city-builder', join(tmp, fill), { theme: fill });
    const task = { seed: 400000, split: 'heldout', difficulty: 2, scenario: 'solo' };
    const env = await loadEnv(dir);
    try {
      const initial = env.reset(task);
      assert.equal('seed' in initial.observation, false);
      assert.equal(initial.observation.tier, task.difficulty);
      for (const id of ['road-low', 'zone-homes']) env.step({ action: id });
      const settled = env.step({ action: 'wait' });
      assert.deepEqual(settled.observation.lots[0][0], {
        road: 'road-low', plan: 'zone-homes', served: 3, low: true, ridge: true, households: 3,
      });
    } finally { await env.close(); }
    const file = join(dir, 'game/rules.js');
    const source = readFileSync(file, 'utf8');
    writeFileSync(file, source.replace('const observe = ({ round', 'const observe = ({ seed, round')
      .replace('clone({ round, window, good', 'clone({ seed, round, window, good'));
    const leaked = await loadEnv(dir);
    try { assert.throws(() => leaked.reset(task), /undeclared field seed/); }
    finally { await leaked.close(); }
  }
});
