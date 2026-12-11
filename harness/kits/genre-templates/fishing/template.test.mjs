import assert from 'node:assert/strict';
import { compileRules } from '../_shared/build-rules.mjs';
import { test } from 'node:test';
import vm from 'node:vm';
import { filesForFishing } from './materialize.mjs';

const entry = ['cast', 'mend', 'wait', 'strike'];
const firstCatch = [...entry, 'yield', 'reel', 'reel'];
const copy = (value) => JSON.parse(JSON.stringify(value));
function boot(files, seed = 1) {
  const context = vm.createContext({ window: {} });
  vm.runInContext(files['game/ga-kernel.js'], context);
  vm.runInContext(files['game/rules.js'], context);
  const { GAKernel, GAME_RULES } = context.window;
  const G = GAKernel(GAME_RULES).api;
  G.reset(seed);
  return { G, rules: GAME_RULES, act: (...ids) => ids.forEach((id) => assert.equal(G.step(id), true, id)) };
}

for (const theme of ['default', 'spillway', 'lantern']) {
  const files = filesForFishing(theme);
  test(theme + ' seeded replay and private counterfactual', () => {
    const { G, act, rules } = boot(files);
    const start = copy(G.snapshot());
    act(...firstCatch);
    const first = copy(G.snapshot());
    G.reset(1);
    assert.deepEqual(copy(G.snapshot()), start);
    act(...entry);
    const midpoint = G.snapshot();
    act('yield', 'reel', 'reel');
    assert.deepEqual(copy(G.snapshot()), first);
    G.restore(midpoint);
    act('yield', 'reel', 'reel');
    assert.deepEqual(copy(G.snapshot()), first);
    const hidden = rules.env.counterfactual(G.snapshot())[0];
    assert.notDeepEqual(copy(hidden.future), first.future);
    assert.deepEqual(copy(rules.observe(hidden)), copy(rules.observe(first)));
    assert.equal(rules.env.reward(G.state()), .2);
  });

  test(theme + ' spot, bait and depth change the same encounter', () => {
    const { G, act, rules } = boot(files);
    act(...firstCatch);
    const goodSpot = rules.config.sites.indexOf(1);
    const here = G.snapshot();
    act('spot-' + goodSpot, 'bait-1', 'depth-1');
    const rig = G.snapshot();
    act('cast', 'wait', 'wait');
    assert.ok(['nibble', 'bite'].includes(G.state().mode));
    G.restore(rig);
    function failedDrift(...actions) {
      act(...actions, 'cast');
      for (let i = 0; i < 3 && G.state().mode === 'drift'; i++) act('wait');
      assert.equal(G.state().notice, 'noContact');
    }
    failedDrift('depth-0');
    G.restore(rig);
    failedDrift('bait-0');
    G.restore(here);
    failedDrift('bait-1', 'depth-1');
  });


  test(theme + ' straightening the float shortens the first drift', () => {
    const { G, act } = boot(files);
    act('cast');
    const laid = G.snapshot();
    act('wait');
    assert.equal(G.state().mode, 'drift');
    G.restore(laid);
    act('mend');
    assert.equal(G.state().mode, 'nibble');
  });

  test(theme + ' an early or late strike fails and reeling on a surge breaks the line', () => {
    const { G, act } = boot(files);
    act('cast', 'wait', 'strike');
    assert.equal(G.state().notice, 'pulledEarly');
    G.reset(1);
    act('cast', 'mend', 'wait', 'wait');
    assert.equal(G.state().notice, 'pulledLate');
    G.reset(1);
    act(...entry);
    assert.ok(G.actionTags('reel').includes('K3:violate'));
    act('reel');
    assert.equal(G.state().notice, 'snapped');
    assert.equal(G.state().good, 0);
    G.reset(1);
    act(...firstCatch);
    assert.equal(G.state().notice, 'landed');
    assert.equal(G.state().catchLog[0].fish, 0);
  });

  test(theme + ' trip expires and duplicate fish cannot fill the log', () => {
    const { G, act, rules } = boot(files);
    const state = G.snapshot();
    const singleSpecies = { ...state, round: rules.config.rounds,
      catchLog: Array.from({ length: state.target }, () => ({ fish: 0 })) };
    const verified = rules.env.verify(singleSpecies);
    assert.equal(verified.success, false);
    assert.equal(verified.score, state.target - 1);
    for (let i = 0; i < rules.config.rounds; i++) {
      assert.equal(G.legalActions().filter(({ idle }) => idle).length, 1);
      act('wait');
    }
    assert.equal(G.status(), 'lost');
    assert.equal(G.legalActions().length, 0);
  });
}

test('standalone rules are reproducible from the packaged rule inputs', () => {
  const files = filesForFishing('default');
  const data = JSON.parse(files['game/data/rules.json']);
  assert.equal(files['game/rules.js'], compileRules(data,
    files['game/data/environment.source.txt'], files['game/data/domain.source.txt']));
});

test('shared builder options keep the loaded theme and apply title overrides', () => {
  const files = filesForFishing('lantern', { theme: 'lantern', id: 'new-survey',
    title: 'New Survey', titleZh: '新调查' });
  const manifest = JSON.parse(files['ga.json']);
  assert.equal(manifest.id, 'new-survey');
  assert.equal(manifest.title, 'New Survey');
  assert.equal(manifest.style.pack, 'cozy-pixel');
  assert.equal(JSON.parse(files['game/i18n/zh-CN.json']).title, '新调查');
});

test('ports select the requested look and leave the compiled fishing environment byte-identical', () => {
  const defaults = filesForFishing('default');
  for (const pack of ['cozy-pixel', 'ink-and-paper', 'bold-comic']) {
    const files = filesForFishing('default', { pack });
    const manifest = JSON.parse(files['ga.json']);
    assert.equal(manifest.style.pack, pack);
    assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
    for (const locale of ['en', 'zh-CN']) {
      const copy = JSON.parse(files['game/i18n/' + locale + '.json']);
      assert.deepEqual([copy.title, copy.subtitle], ['XXX', 'XXX']);
    }
    for (const file of ['game/rules.js', 'game/data/rules.json', 'design/levels.json', 'design/knowledge.json', 'agents/informed.mjs']) {
      assert.equal(files[file], defaults[file], file);
    }
    assert.ok(files['game/look-packs/' + pack + '/look/fishing.mjs']);
    assert.equal(JSON.parse(files['game/audio/cues.mjs'].slice('export default '.length, -2)).pack, pack);
  }
  assert.throws(() => filesForFishing('default', { pack: 'flat-vector' }), /Unsupported Fishing look/);
});

test('each existing beat has paired decisions for the rules it promises', () => {
  const files = filesForFishing('default');
  const { G, act, rules } = boot(files);
  const plan = JSON.parse(files['design/levels.json']);
  const rounds = [0, ...rules.config.beats];
  const wait = (count) => Array(count).fill('wait');
  const witness = {
    K1: { setup: ['cast', 'recast'], follow: ['cast', 'mend'], violate: ['bait-1', 'cast', 'mend'],
      decisions: [1, 2], expected: ['nibble', 'noContact'] },
    K2: { setup: ['cast', 'mend', 'wait'], follow: ['strike'], violate: ['wait'],
      decisions: [1, 1], expected: ['hooked', 'pulledLate'] },
    K3: { setup: entry, follow: ['yield'], violate: ['reel'],
      decisions: [1, 1], expected: ['gaveLine', 'snapped'] },
  };
  for (const [index, beat] of plan.beats.entries()) {
    for (const id of beat.rules) {
      const { setup, follow, violate, decisions, expected } = witness[id];
      G.reset(8);
      act(...wait(rounds[index]), ...setup);
      assert.equal(G.phase(), beat.id);
      const start = G.snapshot();
      for (const [n, route] of [follow, violate].entries()) {
        G.restore(start);
        const branch = n === 0 ? 'follow' : 'violate';
        const pivot = decisions[n] - 1;
        act(...route.slice(0, pivot));
        assert.ok(G.actionTags(route[pivot]).includes(id + ':' + branch), beat.id + ' ' + id + ' ' + branch);
        act(...route.slice(pivot));
        if (id === 'K1' && G.state().mode === 'drift') act('wait');
        assert.equal(G.state().notice, expected[n]);
      }
    }
  }
});
