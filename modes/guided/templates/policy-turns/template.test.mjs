import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { loadEnv } from '../../../../harness/cli/lib/env.mjs';
import { act } from './agents/informed.mjs';
import { compileRules, validateRules } from './build-rules.mjs';
import { materialize, policyFiles } from './materialize.mjs';

const source = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const domain = source('rules/domain.js');
const configs = Object.fromEntries(['default', 'kiln', 'observatory'].map((name) => [name, JSON.parse(source('rules/' + name + '.json'))]));

function machine(config, seed = 17) {
  const context = createContext({ window: {} });
  runInContext(source('../_shared/ga-kernel.js') + '\n' + compileRules(config, domain), context);
  const { GAKernel, GAME_RULES } = context.window;
  const engine = GAKernel(GAME_RULES);
  engine.api.reset(seed);
  return { G: engine.api, rules: GAME_RULES };
}

function take(G, ...ids) {
  for (const id of ids) assert.equal(G.step(id), true, id);
  return G.state();
}

test('an order uses its phase, quarter-step cap and instrument bounds; settling advances the shift', () => {
  const { G } = machine(configs.default);
  const initial = G.state();
  assert.deepEqual([...G.legalActions()].map(({ id }) => id), ['cut-25', 'hold', 'hike-25']);
  assert.equal(G.step('say-steady'), false);
  assert.equal(G.step('hike-50'), false);
  const queued = take(G, 'hike-25');
  assert.equal(queued.stage, 'press');
  assert.equal(queued.period, 1);
  assert.equal(queued.instrument, initial.instrument + 0.25);
  assert.equal(queued.reading, initial.reading);
  assert.equal(queued.reward, 0);
  assert.equal(queued.history.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(queued.orders)), [{ period: 1, move: 0.25 }]);

  const settled = take(G, 'say-tighten');
  assert.equal(settled.stage, 'decide');
  assert.equal(settled.period, 2);
  assert.equal(settled.promise, 'tighten');
  assert.equal(settled.history.length, 2);
  G.restore({ ...settled, period: 3, instrument: configs.default.instrument.max });
  assert.equal(G.legalActions().some(({ id }) => id.startsWith('hike')), false);
  assert.equal(G.legalActions().some(({ id }) => id === 'cut-50'), true);
});

function lagDifferences(config) {
  const higher = machine(config).G, idle = machine(config).G;
  for (const G of [higher, idle]) {
    const S = G.state();
    G.restore({ ...S, core: config.dynamics.target, reading: config.dynamics.target,
      activity: 0, expectations: config.dynamics.target, settings: S.settings.map(() => 0),
      instrument: config.instrument.neutral, shocks: S.shocks.map(() => ({ load: 0, pulse: 0, news: 'quiet' })) });
  }
  return Array.from({ length: config.dynamics.lag.at(-1).turns + 1 }, (_, i) => {
    const raised = take(higher, i ? 'hold' : 'hike-25', 'no-comment');
    const held = take(idle, 'hold', 'no-comment');
    return raised.activity - held.activity;
  });
}

test('changing only the authored lag moves the first affected settlement', () => {
  const original = configs.default;
  const changed = structuredClone(original);
  changed.dynamics.lag[0].turns = 1;
  for (const config of [original, changed, configs.kiln, configs.observatory]) {
    const first = config.dynamics.lag[0].turns;
    const trace = lagDifferences(config);
    assert.deepEqual(trace.slice(0, first), Array(first).fill(0), config.domain);
    assert.ok(trace[first] < 0, config.domain);
  }
  const invalid = structuredClone(original);
  invalid.dynamics.lag[0].weight = 0.9;
  assert.throws(() => validateRules(invalid), /weights must sum to one/);
});

test('signals move expectations immediately and matching the next order preserves trust', () => {
  const config = configs.default;
  const { G } = machine(config);
  const beforeSignal = take(G, 'hold');
  const told = take(G, 'say-tighten');
  G.restore(beforeSignal);
  const silent = take(G, 'no-comment');
  assert.ok(told.expectations < silent.expectations);
  assert.equal(told.promise, 'tighten');
  G.restore(told);
  const followed = take(G, 'hike-25');
  G.restore(told);
  const broken = take(G, 'cut-25');
  const { kept, broken: penalty } = config.guidance.promiseTrust;
  assert.equal(followed.credibility, Math.min(100, told.credibility + kept));
  assert.equal(broken.credibility, told.credibility + penalty);
  assert.equal(followed.kept, 1);
  assert.equal(broken.broken, 1);
});

test('a transient pulse decays and contributes to headline independently of core', () => {
  const config = configs.default;
  const { G } = machine(config);
  const S = G.state();
  const shocks = S.shocks.map((_, i) => ({ load: 0, pulse: i === 0 ? 2 : 0, news: 'quiet' }));
  G.restore({ ...S, shocks });
  const peaked = take(G, 'hold', 'no-comment');
  const after = take(G, 'hold', 'no-comment');
  assert.equal(peaked.pulse, 2);
  assert.equal(after.pulse, 2 * config.dynamics.pulsePersistence);
  assert.ok(Math.abs(peaked.reading - peaked.core - 2) < 0.011);
});

test('a live result accounts for the outlook and the terminal reward bonus', () => {
  const config = configs.default;
  const { G, rules } = machine(config);
  const D = config.dynamics;
  const S = G.state();
  const prepared = { ...S, period: S.periods, pulse: 0, activity: 0, core: D.target, reading: D.target,
    instrument: config.instrument.neutral, expectations: D.target, settings: S.settings.map(() => 0),
    credibility: 100, shocks: S.shocks.map(() => ({ load: 0, pulse: 0, news: 'quiet' })) };
  G.restore(prepared);
  assert.equal(rules.env.verify(G.state()), null);
  const won = take(G, 'hold', 'no-comment');
  assert.equal(won.reward, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(rules.env.verify(won))),
    { success: true, outcome: 'won', score: 100, metrics: { reading: D.target, strain: D.strainTarget, credibility: 100, broken: 0 } });
  G.restore({ ...prepared, instrument: config.instrument.max, settings: [0, 0, 0] });
  const lost = take(G, 'hold', 'no-comment');
  assert.equal(lost.reading, D.target);
  assert.ok(lost.review.strain > lost.strainCap);
  assert.equal(lost.cause, 'strain');
  assert.equal(lost.reward, -1);
  assert.equal(G.legalActions().length, 0);
});

test('higher-tier closing pulses do not replace the introductory closing incident', () => {
  const incidents = { kiln: ['fuel-gap', 'firebox-flare'], observatory: ['quiet-dome', 'catwalk-ring'] };
  for (const [theme, [intro, advanced]] of Object.entries(incidents)) {
    const config = configs[theme];
    const introductory = machine({ ...config, defaultTier: 0 }).G.state().shocks.map(({ news }) => news);
    const defaultRun = machine(config).G.state().shocks.map(({ news }) => news);
    assert.ok(introductory.includes(intro) && !introductory.includes(advanced), theme);
    assert.ok(defaultRun.includes(advanced) && !defaultRun.includes(intro), theme);
  }
});

test('each theme has independent compile inputs and complete observation/news locale parity', () => {
  const scenes = new Set(), packs = new Set(), sources = new Set();
  for (const name of Object.keys(configs)) {
    const files = policyFiles(name);
    const manifest = JSON.parse(files['ga.json']);
    const theme = JSON.parse(files['theme.json']);
    const allowedNews = manifest.env.observationSpace.properties.news.enum.sort();
    for (const locale of ['en', 'zh-CN']) {
      assert.deepEqual(Object.keys(JSON.parse(files['game/i18n/' + locale + '.json']).news).sort(), allowedNews);
    }
    assert.equal(manifest.domain, configs[name].domain);
    assert.equal(manifest.template, 'policy-turns');
    assert.equal(files['game/rules.js'], compileRules(configs[name], domain));
    scenes.add(theme.art.scene);
    packs.add(theme.pack);
    sources.add(files['game/data/domain.source.txt']);
  }
  assert.equal(scenes.size, 3);
  assert.equal(packs.size, 3);
  assert.equal(sources.size, 1);
});

test('all three standalone packages replay and restore exactly through the headless env', async () => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'ga-policy-test-'));
  try {
    for (const name of Object.keys(configs)) {
      const pkg = materialize(name, path.join(scratch, name));
      const env = await loadEnv(pkg);
      try {
        for (const descriptor of [{ seed: 17 }, { seed: 100013, split: 'train', difficulty: 0 },
          { seed: 427373, split: 'heldout', difficulty: 2 }, { seed: 427373, split: 'heldout', difficulty: 3 }]) {
          const start = env.reset(descriptor);
          const startHash = env.hash();
          assert.equal(env.leakCheck().pass, true);
          assert.equal(env.verify(), null);
          const play = (firstView) => {
            let view = firstView;
            const frames = [];
            while (view.active.length) {
              const action = act(view);
              assert.ok(view.legal.some(({ id }) => id === action));
              view = env.step({ action });
              assert.ok(Number.isFinite(view.rewards.player));
              frames.push({ view, hash: env.hash() });
              assert.ok(frames.length <= 2 * start.observation.periods);
            }
            return frames;
          };
          const saved = env.snapshot();
          const firstAction = act(start);
          const first = env.step({ action: firstAction });
          const continuation = env.snapshot();
          const expected = play(first);
          assert.deepEqual(play(env.restore(continuation)), expected, name);
          const terminal = env.verify();
          assert.ok(terminal && Number.isFinite(terminal.score));
          assert.equal(env.leakCheck().pass, true);
          assert.deepEqual(env.restore(saved), start);
          assert.equal(env.hash(), startHash);
          assert.deepEqual(env.step({ action: firstAction }), first);
          assert.deepEqual(env.reset(descriptor), start);
          assert.equal(env.hash(), startHash);
        }
        assert.throws(() => env.reset({ seed: 100013, split: 'heldout', difficulty: 2 }), /outside split/);
      } finally { env.close(); }
    }
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});

test('existing phases replay legal rule forks and two winning routes per theme', () => {
  for (const [name, config] of Object.entries(configs)) {
    const { G, rules } = machine(config);
    const { cases, wins } = JSON.parse(policyFiles(name)['game/data/phase-witnesses.json']);
    assert.deepEqual([...new Set(cases.map(({ phase }) => phase))].sort(), [...config.phases].sort());
    for (const { phase, rule, seed, prefix, metric, correct, misconception } of cases) {
      G.reset(seed);
      if (prefix.length) take(G, ...prefix);
      assert.equal(G.phase(), phase);
      const fork = G.snapshot();
      for (const [{ actions, value }, tag] of [[correct, 'follow'], [misconception, 'violate']]) {
        G.restore(fork);
        assert.ok(G.actionTags(actions[0]).includes(rule + ':' + tag));
        const after = take(G, ...actions);
        assert.equal(metric === 'projected' ? rules.forecast(after).reading : after[metric], value);
      }
      assert.ok(metric === 'credibility' ? correct.value > misconception.value
        : Math.abs(correct.value - config.dynamics.target) < Math.abs(misconception.value - config.dynamics.target));
    }
    assert.equal(wins.length, 2);
    assert.notDeepEqual(wins[0].actions.slice(0, 2), wins[1].actions.slice(0, 2));
    for (const { seed, actions } of wins) {
      G.reset(seed);
      take(G, ...actions);
      assert.equal(G.status(), 'won');
    }
  }
});

test('named looks resolve every registered policy painter without changing the rules', async () => {
  const { lookRoles } = await import('./game/look-roles.mjs');
  const looks = JSON.parse(source('template.json')).looks;
  const scratch = mkdtempSync(path.join(tmpdir(), 'ga-policy-look-'));
  try {
    const baseline = policyFiles();
    for (const pack of looks) {
      const output = materialize('default', path.join(scratch, pack), { pack });
      const { newLook } = await import(path.join(output, 'game/art-look.js'));
      const { coverage, packForLook } = await import(path.join(output, 'game/look-packs/_shared/look/index.mjs'));
      const requested = Object.entries(lookRoles).flatMap(([method, entries]) =>
        Object.entries(entries).map(([role, states]) => ({ method, role, states })));
      requested.push(
        { method: 'hint', role: 'control', states: ['ready', 'primary'] },
        { method: 'hint', role: 'label', states: ['normal', 'warning'] },
        { method: 'hint', role: 'policy-label' },
        { method: 'meter', role: 'readout', states: ['normal', 'warning'] },
        { method: 'surface', role: 'panel' },
      );
      assert.deepEqual(coverage(packForLook(newLook()), requested),
        { covered: requested.length, total: requested.length, missing: [] });
      for (const file of ['game/rules.js', 'game/data/rules.json', 'design/levels.json', 'game/i18n/en.json', 'game/i18n/zh-CN.json']) {
        assert.equal(readFileSync(path.join(output, file), 'utf8'), baseline[file], file);
      }
    }
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});
