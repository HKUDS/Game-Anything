import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { coverage } from '../../../style-packs/_shared/look/index.mjs';
import { materializeTemplate } from '../../build.mjs';
import { autoBattlerFiles } from '../materialize.mjs';

const { looks } = JSON.parse(readFileSync(new URL('../template.json', import.meta.url), 'utf8'));
const poses = ['idle', 'work', 'celebrate', 'fail'];
const sceneRoles = [
  ['background', 'dispatch-hall'],
  ['surface', 'line-board'],
  ['surface', 'dispatch-ledger'],
  ['tile', 'station-footing', ['idle', 'active']],
  ['link', 'conveyor'],
  ['entity', 'machine', poses],
  ['entity', 'line-worker', poses],
  ['entity', 'dispatcher', [...poses, 'walk', 'react']],
  ['entity', 'shipment'],
  ['entity', 'handoff-bay', ['clear', 'blocked']],
  ['entity', 'dispatch-gate'],
  ['entity', 'worker-portrait'],
  ['meter', 'heat-seal', ['won', 'lost', 'draw']],
  ['hint', 'queue-warning', ['blocked']],
  ['effect', 'arrival-light'],
  ['effect', 'dispatch-response', ['animated', 'still']],
];
const overlays = [
  ['surface', 'mast'],
  ['surface', 'plate'],
  ['surface', 'panel'],
  ['meter', 'readout', ['normal', 'warning']],
  ['hint', 'label', ['normal']],
  ['hint', 'control', ['ready', 'primary']],
  ['hint', 'delta', ['gain', 'cost']],
];
const roles = [...sceneRoles, ...overlays].map(([method, role, states]) => ({ method, role, states }));
const gameplay = [
  'game/data/rules.json', 'game/data/environment.source.txt', 'game/data/domain.source.txt',
  'game/rules.js', 'game/ga-kernel.js', 'game/presentation.js', 'game/i18n/en.json', 'game/i18n/zh-CN.json',
  'agents/informed.mjs', 'agents/policy.mjs', 'design/levels.json', 'design/knowledge.json', 'requirements.json',
];

for (const id of looks) {
  test(id + ' packages every auto-battler role and keeps the default simulation', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'ga-auto-look-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const pkg = materializeTemplate('auto-battler', join(dir, 'game'), { pack: id });
    const { pack } = await import(pathToFileURL(join(pkg, 'game/art-look.js')));
    const { roles: authored } = await import('../../../style-packs/' + id + '/look/auto-battler.mjs');
    assert.deepEqual(coverage(pack, roles), { covered: roles.length, total: roles.length, missing: [] });
    for (const [method, name] of sceneRoles) assert.equal(pack[method].roles[name].paint.toString(), authored[method][name].paint.toString());
    const baseline = autoBattlerFiles();
    const files = autoBattlerFiles('default', { pack: id });
    assert.equal(JSON.parse(files['ga.json']).templateStyle.pack, id);
    assert.ok(files['game/look-packs/' + id + '/look/auto-battler.mjs']);
    for (const name of gameplay) assert.equal(files[name], baseline[name], name);
  });
}

test('an explicit look and title can be supplied for an existing theme', () => {
  assert.throws(() => autoBattlerFiles('default', { pack: 'flat-vector' }), /Choose an auto-battler look/);
  const files = autoBattlerFiles('mill', { pack: 'cozy-pixel', title: 'Mill', titleZh: '磨坊' });
  assert.equal(JSON.parse(files['game/data/rules.json']).family, 'auto-battler');
  assert.equal(files['game/rules.js'], autoBattlerFiles('mill')['game/rules.js']);
  assert.equal(JSON.parse(files['game/i18n/en.json']).title, 'Mill');
  assert.equal(JSON.parse(files['game/i18n/zh-CN.json']).title, '磨坊');
});
