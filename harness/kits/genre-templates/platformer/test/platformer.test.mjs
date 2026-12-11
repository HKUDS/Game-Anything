import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { platformerFiles } from '../materialize.mjs';
import { chooseAction } from '../agents/policy.mjs';
import { requirements, withPlatformerRoles } from '../game/look-roles.mjs';
import { coverage, role } from '../../../style-packs/_shared/look/index.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const fills = ['default', 'quarry', 'printworks'];
const { looks } = read('template.json');

function build(fill, options) {
  const theme = read(fill === 'default' ? 'theme.json' : 'themes/' + fill + '/theme.json');
  return platformerFiles(root, read('rules/' + fill + '.json'), theme, options);
}

function engineFor(files) {
  const context = { window: {} };
  runInNewContext(files['game/ga-kernel.js'] + files['game/rules.js'], context);
  return context.window.GAKernel(context.window.GAME_RULES);
}

for (const pack of looks) test(pack + ' registers each role/state and compiles the same rules', async () => {
  const directory = '../../../style-packs/' + pack;
  const { pack: base } = await import(directory + '/look.mjs');
  const { painters } = await import(directory + '/look/platformer.mjs');
  assert.deepEqual(coverage(withPlatformerRoles(base, painters, role), requirements),
    { covered: requirements.length, total: requirements.length, missing: [] });

  const files = build('default', { pack });
  const manifest = JSON.parse(files['ga.json']);
  assert.equal(manifest.templateStyle.pack, pack);
  assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
  assert.equal(files['game/rules.js'], build('default')['game/rules.js']);
  assert.match(files['game/art-look.js'], new RegExp('/' + pack + '/look/platformer.mjs'));
  for (const locale of ['zh-CN', 'en']) {
    const copy = JSON.parse(files['game/i18n/' + locale + '.json']);
    assert.deepEqual([copy.title, copy.subtitle], ['XXX', 'XXX']);
  }
});

for (const fill of fills) test(fill + ' has a stock win and paired rule branches in every room', () => {
  const files = build(fill);
  const engine = engineFor(files);
  const G = engine.api;
  const play = (actions) => {
    for (const action of actions) assert.equal(G.step(action), true, action);
    return G.state();
  };
  const { seed, actions, cases } = JSON.parse(files['game/structure-witness.json']).routes[0];
  assert.equal(cases.length, 10);
  G.reset(seed);
  assert.equal(play(actions).outcome, 'won');
  for (const { id, room, phase, at, actions: branch, misread, control, effectPath, aggregate, flip } of cases) {
    G.reset(seed);
    const fork = play(actions.slice(0, at));
    assert.equal(fork.round, room);
    assert.equal(G.phase(), phase);
    const shipped = engine.def.structureParameters(engine.S);
    function measure(moves) {
      const values = moves.map((move) => play([move])[effectPath[0]]);
      return aggregate === 'peak' ? Math.max(...values) : values.at(-1);
    }
    const accepts = (state) => id === 'K1' ? state.events.includes('land') : state.vx < fork.vx && state.ground === 1;
    const correct = measure(branch);
    assert.equal(accepts(G.state()), true, room + '/' + id + '/correct');
    G.restore(fork);
    const incorrect = measure(misread);
    assert.equal(accepts(G.state()), false, room + '/' + id + '/misread');
    assert.notEqual(correct, incorrect);
    G.restore(fork);
    const independent = play(control);
    G.restore(fork);
    assert.equal(engine.def.setStructureParameter(id, flip.key, flip.value), true);
    assert.deepEqual(G.state(), fork);
    assert.deepEqual(engine.def.structureParameters(engine.S)[id === 'K1' ? 'K2' : 'K1'], shipped[id === 'K1' ? 'K2' : 'K1']);
    assert.deepEqual(play(control), independent);
    G.restore(fork);
    const ablated = measure(branch);
    assert.equal(accepts(G.state()), false, room + '/' + id + '/flip');
    assert.notEqual(correct, ablated);
    G.reset(seed);
    play(actions.slice(0, at));
    assert.deepEqual(engine.def.structureParameters(engine.S), shipped);
  }
});

test('default course permits an earlier or a later first launch', () => {
  const engine = engineFor(build('default'));
  const G = engine.api;
  for (const approach of [['run', 'jump'], ['run', 'run', 'jump']]) {
    G.reset(1);
    for (const action of approach) assert.equal(G.step(action), true);
    for (let i = 0; i < 120 && G.status() === 'playing'; i++) {
      G.step(chooseAction({ observation: engine.def.env.observe(engine.S), legal: G.legalActions() }));
    }
    assert.equal(G.status(), 'won', approach.join('/'));
  }
});

test('authored titles override material placeholders and clear the material marker', () => {
  const files = build('default', { title: 'Author Title', titleZh: '作者标题' });
  assert.equal(JSON.parse(files['ga.json']).material, undefined);
  assert.equal(JSON.parse(files['game/i18n/en.json']).title, 'Author Title');
  assert.equal(JSON.parse(files['game/i18n/zh-CN.json']).title, '作者标题');
});
