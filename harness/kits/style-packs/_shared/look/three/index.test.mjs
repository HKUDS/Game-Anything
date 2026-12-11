import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../../../../engine-templates/3d/renderer-min/three.module.js';
import { coverage, methods, packForLook } from '../index.mjs';
import { createThreeLook } from './index.mjs';
import clay from '../../../clay-stopmotion/look.mjs';
import lowPoly from '../../../low-poly-diorama/look.mjs';
import toon from '../../../toon-3d/look.mjs';
import voxel from '../../../voxel-workshop/look.mjs';

for (const pack of [clay, lowPoly, toon, voxel]) {
  test(pack.id + ' resolves all host methods and retains stable mesh and effect instances', () => {
    const scene = new THREE.Scene();
    const look = createThreeLook(pack, { THREE, scene });
    assert.equal(packForLook(look), pack);
    const requests = Object.entries({
      background: 'world', entity: 'cargo', tile: 'terrain', link: 'track', surface: 'fixture',
      meter: 'dial', hint: 'signal', effect: 'contact',
    }).map(([method, role]) => ({ method, role, states: ['active'] }));
    assert.equal(coverage(pack, requests).covered, methods.length);
    assert.match(look.background({ role: 'world', recipe: true }).sky, /^#/);

    for (const { method, role } of requests.slice(1)) {
      const descriptor = { id: role, role, form: 'box', color: 0xcca074, at: [0, 1, 2] };
      if (method === 'effect') descriptor.capacity = 1;
      const first = look[method](descriptor);
      const updated = look[method]({
        ...descriptor, at: [2, 1, 0],
        ...(method === 'effect' && { instances: [
          { at: [1, 2, 3], size: [1, 1, 1] }, { at: [4, 5, 6], size: [1, 1, 1] },
        ] }),
      });
      assert.equal(updated, first);
      assert.deepEqual(updated.position.toArray(), [2, 1, 0]);
      if (method === 'effect') {
        assert.equal(updated.count, 1);
        const transform = new THREE.Matrix4();
        updated.getMatrixAt(0, transform);
        assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(transform).toArray(), [1, 2, 3]);
      }
    }
    assert.equal(scene.children.length, 7);
    look.dispose();
    assert.equal(scene.children.length, 0);
  });
}
