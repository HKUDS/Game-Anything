import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { workshop } from '../../../integrations/skills/ga-threejs/references/details.mjs';
import { spawnHero } from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make = (plan) =>
  spawnHero({ T, kit: { scene: new T.Scene(), ...workshop(T) }, stage: { track() {} }, plan });
test('fitted muzzle and recessed cavity respond and reset across structures', () => {
  for (const body of ['glider', 'runner', 'swimmer'])
    for (const face of ['wide', 'slender', 'bevel']) {
      const h = make({
          subject: '自拟角色',
          body,
          feature: body === 'glider' ? 'wings' : body === 'swimmer' ? 'fins' : 'ears',
          shape: { face, expression: 'bright' },
        }),
        volume = h.root.getObjectByName('mouth-volume'),
        bowl = h.root.getObjectByName('mouth-cavity');
      assert.ok(volume && bowl);
      assert.ok(volume.geometry.morphAttributes.position[0]);
      assert.ok(Array.from(volume.geometry.attributes.position.array).every(Number.isFinite));
      assert.equal(h.root.getObjectByName('legacy-muzzle'), undefined);
      const initial = volume.morphTargetInfluences[0];
      h.tick(0.2, 0.2, { outcome: 'won' });
      assert.ok(volume.morphTargetInfluences[0] > initial);
      h.reset();
      assert.equal(volume.morphTargetInfluences[0], initial);
      h.dispose();
    }
});
test('muzzle outer boundary sits on actual head and cavity is behind lip', () => {
  const h = make({ subject: '自拟角色', body: 'glider', feature: 'wings' }),
    face = h.root.getObjectByName('head'),
    head = face.getObjectByName('face-volume'),
    volume = face.getObjectByName('mouth-volume'),
    bowl = face.getObjectByName('mouth-cavity');
  head.updateMatrix();
  const proxy = new T.Mesh(head.geometry, head.material);
  proxy.matrixWorld.copy(head.matrix);
  const p = volume.geometry.attributes.position;
  for (let i = p.count - 40; i < p.count; i += 4) {
    const q = new T.Vector3().fromBufferAttribute(p, i),
      hit = new T.Raycaster(new T.Vector3(q.x, q.y, 3), new T.Vector3(0, 0, -1)).intersectObject(proxy, false)[0];
    assert.ok(hit);
    assert.ok(Math.abs(q.z - hit.point.z - 0.002) < 0.0001);
  }
  assert.ok(p.getZ(0) - bowl.geometry.attributes.position.getZ(0) > 0.06);
  h.dispose();
});
test('digital and beak structures retain mouth types and beak publishes real grip contact', () => {
  for (const plan of [
    { subject: '自拟角色', body: 'glider', feature: 'wings', shape: { gaze: 'display' } },
    { subject: '自拟角色', body: 'glider', feature: 'beak' },
    { subject: '自拟角色', body: 'machine', feature: 'visor' },
  ]) {
    const h = make(plan);
    assert.equal(h.root.getObjectByName('mouth-volume'), undefined);
    if (plan.feature === 'beak') {
      const grip = h.root.getObjectByName('grip-tip');
      assert.ok(grip);
      assert.equal(grip.children.length, 0);
      assert.ok(grip.position.z > 0.9);
      assert.ok(grip.position.y > -0.32 && grip.position.y < -0.18);
      h.act(1);
      h.tick(0.2, 0.2, {});
      assert.ok(grip.getWorldPosition(new T.Vector3()).toArray().every(Number.isFinite));
    }
    h.dispose();
  }
});
