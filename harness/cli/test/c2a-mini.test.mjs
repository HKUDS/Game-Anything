import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import { buildBoard } from '../../../integrations/skills/ga-threejs/references/pieces.mjs';
import { workshop } from '../../../integrations/skills/ga-threejs/references/details.mjs';
import { createRules } from '../../../integrations/skills/ga-threejs/references/rules.mjs';
const setup = (mode) => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  camera.rotation.set(-0.3, 0.4, 0, 'YXZ');
  return {
    scene,
    camera,
    board: buildBoard({
      T,
      kit: { scene, camera },
      stage: { track() {} },
      plan: { mode, token: 'mote' },
      shot: {
        layout: mode === 'route' ? 'trail' : 'arc',
        scenery: 'canopy',
        slots: Array.from({ length: 5 }, () => [0, 0, 0]),
      },
    }),
  };
};
test('a three-line kit drawing fits every reward, preserves front-facing pickup clones and reacts to actual consumption', () => {
  for (const mode of ['timing', 'route']) {
    const { scene, camera, board } = setup(mode),
      kit = workshop(T),
      seen = [];
    const result = board.model((group, i) => {
      seen.push(i);
      kit.oval(group, kit.finish(0x72d5cd), [2, 0, 0], [4, 2, 0.8]);
      kit.solid(group, new T.ConeGeometry(1, 1, 10), kit.finish(0xe9bb6d), [2, 1, 0], [1, 2, 1]);
    });
    assert.deepEqual(seen, [0, 1, 2, 3, 4]);
    assert.equal(result.count, 5);
    for (const root of board.roots) {
      const model = root.getObjectByName('user-reward'),
        size = new T.Box3().setFromObject(model).getSize(new T.Vector3());
      assert.ok(size.x <= 0.660001 && size.y <= 0.700001 && size.z <= 0.600001);
      assert.doesNotThrow(() => root.getObjectByName('reward').clone(true));
    }
    const rules = createRules({ mode, count: 5 });
    board.tick(0, 0, rules.state);
    assert.ok(Math.abs(board.roots[0].getObjectByName('reward').quaternion.dot(camera.quaternion)) > 0.99);
    if (mode === 'route') rules.press(2);
    else {
      rules.tick(0.8);
      rules.press(1);
    }
    board.tick(0.1, 0.1, rules.state);
    assert.equal(board.roots[mode === 'route' ? 2 : 1].getObjectByName('reward').visible, false);
    board.dispose();
    assert.equal(scene.children.length, 0);
  }
});
test('failed replacement keeps the old models and shared author resources survive board disposal', () => {
  const { board } = setup('timing'),
    geometry = new T.BoxGeometry(),
    material = new T.MeshStandardMaterial();
  let disposed = 0;
  geometry.addEventListener('dispose', () => disposed++);
  material.addEventListener('dispose', () => disposed++);
  board.model((g) => g.add(new T.Mesh(geometry, material)));
  const first = board.roots.map((r) => r.getObjectByName('user-reward'));
  assert.throws(() =>
    board.model((g, i) => {
      if (i === 2) throw Error('incomplete');
      g.add(new T.Mesh(geometry, material));
    })
  );
  assert.deepEqual(
    board.roots.map((r) => r.getObjectByName('user-reward')),
    first
  );
  assert.throws(() => board.model(() => {}));
  assert.throws(() => board.model(async () => {}));
  board.dispose();
  assert.equal(disposed, 0);
});
test('queue and switch retain their own visual systems', () => {
  for (const mode of ['queue', 'switch']) {
    const { board } = setup(mode);
    assert.throws(() => board.model(() => {}), /timing or route/);
    board.dispose();
  }
});
