import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { alpineTerrain } from '../../tools/art-kits/cinematic/alpine.js';

test('Alpine terrain has a real basin, visible ridgeline and planted banks on both detail levels', () => {
  const counts = [];
  for (const fine of [false,true]) {
    const { mountains, trees } = alpineTerrain(THREE,fine);
    for (const geo of [mountains,trees]) geo.computeBoundingBox();
    assert.ok(mountains.boundingBox.max.y>9 && mountains.boundingBox.max.y<14);
    assert.ok(mountains.boundingBox.min.y<0);
    assert.ok(trees.boundingBox.min.x<-10 && trees.boundingBox.max.x>10);
    assert.equal(trees.attributes.position.count,trees.attributes.shade.count);
    assert.ok(trees.attributes.shade.array.every(Number.isFinite));
    counts.push([mountains.attributes.position.count,trees.attributes.position.count]);
    mountains.dispose(); trees.dispose();
  }
  assert.ok(counts[1].every((n,i)=>n>counts[0][i]));
});
