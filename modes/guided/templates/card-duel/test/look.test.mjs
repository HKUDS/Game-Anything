import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test, { after } from 'node:test';
import { templatePackage } from '../../../../../harness/cli/test/fixtures/template-package.mjs';
import { coverage, methods, role } from '../../../style-packs/_shared/look/index.mjs';
import { requirements, withCardDuelRoles } from '../game/look-roles.mjs';
import { cardDuelFiles } from '../materialize.mjs';

const { looks } = JSON.parse(readFileSync(new URL('../template.json', import.meta.url), 'utf8'));
const baseline = cardDuelFiles();
const gameplay = [
  'game/calibration.mjs', 'game/data/domain.source.txt', 'game/data/rules.json', 'game/duel.mjs',
  'game/env-runtime.mjs', 'game/ga-kernel.js', 'game/policy.mjs', 'game/rules.js', 'agents/informed.mjs',
  'game/i18n/en.json', 'game/i18n/zh-CN.json', 'design/knowledge.json', 'design/levels.json', 'requirements.json',
];

for (const id of looks) {
  test(id + ' provides every Card Duel role and packages the selected look', async () => {
    const { pack } = await import('../../../style-packs/' + id + '/look.mjs');
    const { painters } = await import('../../../style-packs/' + id + '/look/card-duel.mjs');
    const duel = withCardDuelRoles(pack, painters, role);
    assert.deepEqual(coverage(duel, requirements), { covered: requirements.length, total: requirements.length, missing: [] });
    for (const { method, role: name } of requirements) {
      assert.equal(Object.hasOwn(pack[method].roles, name), false);
      assert.equal(duel[method].roles[name].paint, painters[name]);
    }

    const files = cardDuelFiles('default', { pack: id });
    assert.equal(JSON.parse(files['ga.json']).templateStyle.pack, id);
    assert.match(files['game/art-look.js'], new RegExp(id + '/look/card-duel\\.mjs'));
    assert.ok(files['game/look-packs/' + id + '/look/card-duel.mjs']);
    assert.ok(!Object.hasOwn(files, 'game/default-look.mjs'));
    for (const name of gameplay) assert.equal(files[name], baseline[name], name);
  });
}

test('unknown explicit looks are rejected and the default pack has a complete look host', async () => {
  assert.throws(() => cardDuelFiles('default', { pack: 'flat-vector' }), /Choose a Card Duel look pack/);
  assert.equal(JSON.parse(baseline['ga.json']).templateStyle.pack, 'flat-vector');
  assert.ok(baseline['game/default-look.mjs']);
  const dir = templatePackage('card-duel', after);
  const { content, newLook, presentation } = await import(pathToFileURL(join(dir, 'game/art-look.js')));
  assert.deepEqual(Object.keys(newLook()), [...methods, 'frame']);
  assert.equal(content.require('duel-card').noun.en, 'Series');
  const event = presentation.event({ id: 'placement', kind: 'transfer', objectRole: 'duel-terminal',
    sourceRole: 'duel-card', at: { x: 10, y: 20 }, deltas: { transfer: -3 } });
  const cue = presentation.sample(event, 1, true);
  assert.equal(cue.deltas.transfer.value, -3);
  assert.equal(cue.phase, 1);
  assert.equal(cue.particleCount, 0);
  assert.equal(presentation.sample(event, cue.durationMs, true), null);
});

test('both topic bindings supply localized parts and distinct symbols under the same look', () => {
  const pool = JSON.parse(readFileSync(new URL('../design/pooling.json', import.meta.url), 'utf8'));
  const reads = (options) => JSON.parse(cardDuelFiles('default', { pack: looks[0], ...options })['game/data/content.json']).roles;
  const circuit = reads({}), estimates = reads({ knowledge: pool });
  assert.deepEqual(Object.keys(circuit), Object.keys(estimates));
  assert.notEqual(circuit['duel-card-k2'].noun['zh-CN'], estimates['duel-card-k2'].noun['zh-CN']);
  assert.notEqual(circuit['duel-terminal'].visual.symbol, estimates['duel-terminal'].visual.symbol);
});
