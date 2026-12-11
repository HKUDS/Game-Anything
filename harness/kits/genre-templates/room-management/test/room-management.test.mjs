import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { materializeTemplate, templateThemeFiles } from '../../build.mjs';
import { coverage } from '../../../style-packs/_shared/look/index.mjs';
import { roomLookRequirements } from '../game/look-roles.mjs';

function replay(files) {
  const window = {};
  runInNewContext(files['game/ga-kernel.js'] + '\n' + files['game/rules.js'], { window });
  return { rules: window.GAME_RULES, game: window.GAKernel(window.GAME_RULES).api };
}

test('the three named packs ship working room looks and use the same rule inputs', async (t) => {
  const workspace = await mkdtemp(path.join(tmpdir(), 'ga-room-looks-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const stock = templateThemeFiles('room-management').find(({ theme }) => theme === 'default').files;
  for (const pack of ['cozy-pixel', 'ink-and-paper', 'bold-comic']) {
    const target = materializeTemplate('room-management', path.join(workspace, pack), { pack });
    const read = (file) => readFile(path.join(target, 'game', file), 'utf8');
    for (const file of ['rules.js', 'data/rules.json', 'data/domain.source.txt', 'structure-witness.json']) {
      assert.equal(await read(file), stock['game/' + file], pack + '/' + file);
    }
    const [{ look, content }, contract] = await Promise.all([
      import(pathToFileURL(path.join(target, 'game/art-look.js'))),
      import(pathToFileURL(path.join(target, 'game/look-packs/_shared/look/index.mjs'))),
    ]);
    assert.deepEqual(coverage(contract.packForLook(look), roomLookRequirements),
      { covered: roomLookRequirements.length, total: roomLookRequirements.length, missing: [] });
    assert.equal(content.require('station-0').visual.symbol, 'bowl');
    const manifest = JSON.parse(await readFile(path.join(target, 'ga.json'), 'utf8'));
    assert.equal(manifest.templateStyle.pack, pack);
    assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
    for (const locale of ['en', 'zh-CN']) {
      const copy = JSON.parse(await read('i18n/' + locale + '.json'));
      assert.deepEqual([copy.title, copy.subtitle], ['XXX','XXX']);
    }
    console.log(pack + ' ' + roomLookRequirements.length + '/' + roomLookRequirements.length + ' declared roles');
  }
});

test('each shipped beat has a resettable live witness for the ordered ticket rule', () => {
  for (const { theme, files } of templateThemeFiles('room-management')) {
    const { game, rules } = replay(files);
    const witness = JSON.parse(files['game/structure-witness.json']);
    const { seed, actions, cases } = witness.routes[0];
    const stagedBeats = JSON.parse(files['design/levels.json']).beats.map(({ id }) => id);
    assert.deepEqual(cases.map(({ phase }) => phase), stagedBeats, theme);
    const reach = (index) => {
      game.reset(seed);
      for (const action of actions.slice(0, index)) assert.equal(game.step(action), true);
    };
    for (const { phase, at, control, misread, flip } of cases) {
      reach(at);
      assert.equal(game.phase(), phase);
      const start = game.snapshot();
      const correct = actions[at];
      const take = (action) => {
        assert.equal(game.step(action), true);
        const { ok, time, part, good } = game.state();
        return { ok, time, part, good };
      };
      assert.deepEqual([...game.actionTags(correct)], ['K1:follow']);
      const success = take(correct);
      game.restore(start);
      assert.deepEqual([...game.actionTags(misread[0])], ['K1:violate']);
      const rejected = take(misread[0]);
      game.restore(start);
      const neutral = take(control[0]);
      game.restore(start);
      rules.setStructureParameter('K1', flip.key, flip.value);
      assert.equal(rules.structureParameters().K1.stationOffset, 1);
      const flipped = take(correct);
      assert.equal(success.ok, true);
      assert.equal(rejected.ok, false);
      assert.equal(flipped.ok, false);
      assert.notEqual(success.part, flipped.part);
      game.restore(start);
      assert.deepEqual(take(control[0]), neutral);
      game.reset(seed);
      assert.equal(rules.structureParameters().K1.stationOffset, 0);
    }
    reach(actions.length);
    assert.equal(game.status(), 'won');
  }
});
