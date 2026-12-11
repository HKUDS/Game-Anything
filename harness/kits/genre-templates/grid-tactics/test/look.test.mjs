import assert from 'node:assert/strict';
import test from 'node:test';
import { coverage } from '../../../style-packs/_shared/look/index.mjs';
import { createContentBindings } from '../../../style-packs/_shared/look/content.mjs';
import { adaptLook, painterStates } from '../game/look-roles.mjs';
import { gridTacticsFiles } from '../materialize.mjs';
import template from '../template.json' with { type: 'json' };

test('each grid look handles all surveyed roles and preserves playable inputs', async () => {
  const unstyled = gridTacticsFiles('default');
  const required = Object.entries(painterStates).flatMap(([method, roles]) =>
    Object.entries(roles).map(([role, states]) => ({ method, role, states })));
  const shots = [];
  for (const id of template.looks) {
    const dir = new URL('../../../style-packs/' + id + '/', import.meta.url);
    const { pack } = await import(new URL('look.mjs', dir));
    const { painters } = await import(new URL('look/grid-tactics.mjs', dir));
    const adapted = adaptLook(pack, painters);
    assert.deepEqual(coverage(adapted, required).missing, []);
    shots.push(adapted.entity.roles['site-rover'].paint, adapted.tile.roles['site-tile'].paint,
      adapted.effect.roles.presentation.paint);

    const files = gridTacticsFiles('default', { pack: id });
    for (const path of ['game/rules.js', 'game/data/rules.json', 'design/levels.json',
      'requirements.json', 'agents/policy.mjs', 'agents/informed.mjs', 'game/presentation.js']) {
      assert.equal(files[path], unstyled[path], id + '/' + path);
    }
    const { title, material, templateStyle } = JSON.parse(files['ga.json']);
    assert.equal(title, 'XXX');
    assert.deepEqual(material, { version: 1, kind: 'template' });
    assert.equal(templateStyle.pack, id);
    for (const lang of ['en', 'zh-CN']) {
      const { title, subtitle, site } = JSON.parse(files['game/i18n/' + lang + '.json']);
      assert.deepEqual([title, subtitle, site], ['XXX', 'XXX', 'XXX']);
    }
    assert.ok(files['game/audio/cues.mjs']);
    assert.ok(files['game/audio/mixer.mjs']);
  }
  assert.equal(new Set(shots).size, shots.length);
});

test('theme content binds the marker independently of the selected look and honours supplied titles', () => {
  const files = gridTacticsFiles('night-archive', { pack: 'ink-and-paper', id: 'field-guide',
    title: 'Field guide', titleZh: '测量手册' });
  const topic = JSON.parse(files['game/data/content.json']);
  const content = createContentBindings(topic, { required: ['site-marker'] });
  assert.deepEqual(content.require('site-marker').visual, { symbol: 'fiducial' });
  assert.equal(content.require('site-marker').noun.en, 'Shelf fiducial');
  assert.equal(JSON.parse(files['ga.json']).id, 'field-guide');
  assert.equal(JSON.parse(files['ga.json']).material, undefined);
  assert.equal(JSON.parse(files['game/i18n/en.json']).title, 'Field guide');
  assert.equal(JSON.parse(files['game/i18n/zh-CN.json']).title, '测量手册');
  assert.throws(() => createContentBindings({ roles: {} }, { required: ['site-marker'] }), /Missing content binding/);
});
