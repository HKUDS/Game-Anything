import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { LOOKS, PALETTE } from '../../tools/art-kits/diorama/looks.js';
import { addProps } from '../../tools/art-kits/diorama/props.js';

for (const [name, look] of Object.entries(LOOKS)) {
  test(`observatory props stand on the floor and respect reduced motion in ${name}`, () => {
    const lod = (n) => Math.max(look.minSegments, Math.round(n * look.segments));
    const scene = new THREE.Scene();
    const kit = addProps({
      THREE, C: PALETTE, scene, lod, geo: look.geometry(THREE, lod),
      part: (geometry, color) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })),
      register() {},
    }, look);
    for (const kind of ['observatory', 'telescope', 'orrery']) {
      assert.ok(kit.PROP_KINDS.includes(kind));
      const group = kit.prop(kind, { scale: 0.75 });
      const bounds = new THREE.Box3().setFromObject(group, true);
      assert.ok(Math.abs(bounds.min.y) < 0.001, `${kind} base ${bounds.min.y}`);
      assert.ok(Math.abs(bounds.max.y - group.userData.height) < 0.1, `${kind} top ${bounds.max.y}`);
      assert.ok(bounds.getSize(new THREE.Vector3()).toArray().every(n => n > 0 && n < 5));
    }
    const arms = scene.children.at(-1).children.filter(child => child.userData.live);
    assert.equal(arms.length, 2);
    const angles = (t, reduced) => {
      kit.animate(t, 1 / 60, reduced);
      return arms.map(arm => arm.rotation.y);
    };
    assert.deepEqual(angles(1, true), angles(10, true));
    assert.notDeepEqual(angles(1, false), angles(10, false));
  });
}
