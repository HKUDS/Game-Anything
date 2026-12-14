import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { flowStatus, newProject, STAGES } from '../../harness/cli/lib/flow.mjs';

test('Guided keeps its checkpoints and preserves existing owner files', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-guided-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const options = { mode: 'guided', model: 'gpt-6.3-astra', again: true };
  newProject(root, 'Build a garden', options);
  assert.deepEqual(flowStatus(root).stages.map(s => s.id), STAGES.map(s => s.id));
  assert.throws(() => newProject(root, 'change', { mode: 'native' }), /uses guided/);
  const file = path.join(root, 'design/requirements.json');
  writeFileSync(file, 'owner');
  assert.throws(() => newProject(path.dirname(file), 'other', options), /already holds/);
  assert.equal(readFileSync(file, 'utf8'), 'owner');
});
