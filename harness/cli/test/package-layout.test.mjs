import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isPackageBodyPath, packageLayoutProblems } from '../lib/package-layout.mjs';
import { loadPackage } from '../../core/runtime.mjs';

const ga = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ga.mjs');

test('files the art commands write are package body; their neighbours are still process paths', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-layout-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'game');
  const init = spawnSync(process.execPath, [ga, 'init', dir, '--id', 't', '--title', 'T'], { encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const pkg = loadPackage(dir);
  assert.deepEqual(packageLayoutProblems(dir, pkg.manifest), []);

  // ga art bible writes its template (exit 1 until filled in); the others are written at the paths ga.mjs uses.
  const bible = spawnSync(process.execPath, [ga, 'art', 'bible', dir], { encoding: 'utf8' });
  assert.ok(existsSync(path.join(dir, 'design', 'art-bible.json')), bible.stdout + bible.stderr);
  const written = ['design/art-search.json', 'design/art-route.json', 'design/art-prompts/keyart.txt',
    'design/art-raw/keyart.png', 'design/art-raw/hero-cutout.png', 'design/art-raw/crate.glb', 'design/art-raw/door.mp3'];
  for (const rel of written) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), 'x');
  }
  assert.deepEqual(packageLayoutProblems(dir, pkg.manifest), []);
  for (const rel of ['design/art-bible.json', ...written]) assert.equal(isPackageBodyPath(rel), true, rel);

  // Mutation side: near misses stay outside the body.
  for (const rel of ['design/art-bible.yaml', 'design/art-search.txt', 'design/art-prompts/keyart.md',
    'design/art-prompts/sub/keyart.txt', 'design/art-raw/keyart.psd', 'design/art-raw/sub/keyart.png', 'design/notes.json']) {
    assert.equal(isPackageBodyPath(rel), false, rel);
  }
  writeFileSync(path.join(dir, 'design', 'art-prompts', 'notes.md'), 'x');
  assert.deepEqual(packageLayoutProblems(dir, pkg.manifest), ['design/art-prompts/notes.md']);

  // With separate evidence, art files still resolve inside the package.
  const withEvidence = loadPackage(dir, { evidenceDir: path.join(root, 'evidence') });
  assert.equal(withEvidence.path('design', 'art-bible.json'), path.join(withEvidence.root, 'design', 'art-bible.json'));
  assert.equal(withEvidence.path('design', 'art-prompts', 'keyart.txt'), path.join(withEvidence.root, 'design', 'art-prompts', 'keyart.txt'));
});
