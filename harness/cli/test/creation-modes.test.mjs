import '../../../eval/native/authoring.mjs';
import '../../../eval/guided/authoring.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creationMode } from '../../core/mode.mjs';

test('only the configured model opts in automatically and project mode persists', () => {
  assert.equal(creationMode({ env: {} }), 'guided');
  assert.equal(creationMode({ model: 'other' }), 'guided');
  assert.equal(creationMode({ env: { GA_MODEL: '6.3 Astra' } }), 'native');
  assert.equal(creationMode({ previous: 'guided', model: 'gpt-6.3-astra' }), 'guided');
  assert.equal(creationMode({ model: 'other', mode: 'native' }), 'native');
  assert.throws(() => creationMode({ mode: 'typo' }), /--mode/);
});

test('installation exposes one source for all projects', async t => {
  const { mkdtempSync, rmSync, readdirSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { installSkills } = await import('../../../scripts/install-skills.mjs');
  const { skillInventory } = await import('../lib/doctor.mjs');
  const root = mkdtempSync(path.join(tmpdir(), 'ga-native-host-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  installSkills(root, { log() {} });
  const { source, skills } = skillInventory(root);
  const names = readdirSync(source.path).sort();
  assert.equal(source.count, names.length);
  assert.ok(names.includes('ga-threejs') && names.includes('ga-engine-godot'));
  assert.deepEqual(readdirSync(skills.codex.root).sort(), names);
  assert.ok(Object.values(skills).every(skill => skill.ok && skill.workingEntry));
});
