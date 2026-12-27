import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { trace } from '../../reuse/community/prism-rose/index.mjs';
import { createPalace } from '../../reuse/community/disk-palace/index.mjs';
import { createAbbey } from '../../reuse/community/abbey-vault/index.mjs';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';

test('art scenes and their shared dependencies are editable and pinned', async () => {
  const root = new URL('../../reuse/community/', import.meta.url);
  const rows = JSON.parse(readFileSync(new URL('index.json', root))).modules;
  const ids =
    'cloud-scroll neon-express pulp-strike lantern-dragon prism-rose disk-palace wave-orchestra clay-maw abbey-vault paper-migration'.split(
      ' ',
    );
  const arts = rows.filter((m) => ids.includes(m.id));
  assert.equal(arts.length, 10);
  for (const row of arts) {
    const base = new URL(row.id + '/', root);
    const origin = JSON.parse(readFileSync(new URL('provenance.json', base)));
    assert.equal(origin.id, row.sourceId);
    assert.equal(origin.license, 'MIT');
    for (const [name, hash] of Object.entries(origin.files)) {
      assert.equal(
        createHash('sha256')
          .update(readFileSync(new URL(name, base)))
          .digest('hex'),
        hash,
        row.id + '/' + name,
      );
    }
    const lib = await import(new URL('index.mjs', base));
    assert.equal(typeof lib[row.exampleCall[0]], 'function');
  }
});

test('a mirror turn reroutes the beam through all six mirrors to the receiver', () => {
  const mirrors = [
    [277, 510, -1],
    [277, 211, -1],
    [600, 211, 1],
    [600, 510, -1],
    [924, 510, -1],
    [924, 211, -1],
  ];
  assert.equal(trace(mirrors).lit, false);
  mirrors[3][2] = 1;
  const beam = trace(mirrors);
  assert.ok(beam.lit);
  assert.deepEqual(beam.points, [[56, 510], ...mirrors.map(([x, y]) => [x, y]), [1144, 211]]);
  for (let mask = 0; mask < 64; mask++) {
    const result = trace(mirrors.map(([x, y], i) => [x, y, (mask >> i) & 1 ? 1 : -1]));
    assert.ok(result.points.length <= 26);
    assert.ok(result.points.flat().every(Number.isFinite));
  }
});

test('hyperbolic focus remains strictly inside the disk and taps cycle the motif', () => {
  const palace = createPalace(T);
  palace.input('down', 0, 0);
  palace.input('drag', 1200, 720);
  palace.input('up', 1200, 720);
  palace.update(1, 1);
  assert.ok(palace.object.material.uniforms.focus.value.length() < 1);
  assert.equal(palace.pattern, 0);
  for (const pattern of [1, 2, 0]) {
    palace.input('action');
    assert.equal(palace.pattern, pattern);
  }
  palace.dispose();
});

test('the nave moves the camera and the vault resizes without rebuilding its ribs', () => {
  const abbey = createAbbey(T);
  const size = abbey.scene.children[0].children.length;
  abbey.input('down', 300, 18);
  for (let i = 0; i < 4; i++) abbey.input('action');
  abbey.update(2, 2);
  assert.equal(abbey.bay, 4);
  assert.ok(abbey.camera.position.z < -13);
  assert.equal(abbey.scene.children[0].children.length, size);
  abbey.input('action');
  assert.equal(abbey.bay, 0);
  abbey.dispose();
});
