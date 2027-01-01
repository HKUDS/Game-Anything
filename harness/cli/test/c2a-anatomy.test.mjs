import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { anatomy } from '../../../integrations/skills/ga-threejs/references/anatomy.mjs';
const near = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
for (const build of ['runner', 'glider', 'crawler']) {
  test(`${build}: real geometry, ground origin, distinct topology and finite animated bounds`, () => {
    const scene = new T.Scene(), a = anatomy(T, { scene }, { build, at: [0, 0, 0] });
    assert.equal(a.root.parent, scene); assert.equal(a.eyes.length, 2); assert.ok(a.head.isObject3D);
    assert.equal(a.feet.length, build === 'runner' ? 4 : build === 'glider' ? 2 : 6);
    for (let i = 0; i < 90; i++) {
      if (i === 10) a.act(-1); if (i === 45) a.act(1);
      a.tick(i / 60, 1 / 60, i > 60 ? 'won' : 'playing');
      a.root.updateWorldMatrix(true, true);
      const box = new T.Box3().setFromObject(a.root);
      assert.ok(box.min.y >= -1e-5, `${build} penetrates ground: ${box.min.y}`);
      a.root.traverse(n => { assert.ok(n.matrixWorld.elements.every(Number.isFinite)); });
      for (const foot of a.feet) assert.ok(foot.position.y >= .08 - 1e-6);
    }
  });
}
test('silhouette metrics separate long runner, wide glider and low crawler under same palette', () => {
  const spans = {};
  for (const build of ['runner', 'glider', 'crawler']) {
    const a = anatomy(T, { scene: new T.Scene() }, { build, coat: 0x888888 });
    spans[build] = new T.Box3().setFromObject(a.root).getSize(new T.Vector3());
  }
  assert.ok(spans.glider.x > spans.runner.x * 2);
  assert.ok(spans.runner.y > spans.crawler.y * 1.4);
  assert.ok(spans.crawler.x > spans.runner.x * 1.25);
});
test('proportions stay connected and grounded at extremes; root scale is applied once', () => {
  for (const build of ['runner', 'glider', 'crawler']) for (const factor of [.6, 1.6]) {
    const scene = new T.Scene(), a = anatomy(T, { scene }, { build, size: 2, at: [3, 0, 4],
      proportions: { length: factor, width: factor, leg: factor, head: factor, span: factor } });
    a.tick(1, .1); a.act(0); a.tick(1.2, .2);
    const box = new T.Box3().setFromObject(a.root); assert.ok(box.min.y >= -1e-5, `${build}/${factor}: ${box.min.y}`);
    assert.deepEqual(a.root.position.toArray(), [3, 0, 4]); near(a.root.scale.x, 2);
  }
});
test('idle feet remain planted, action lifts requested side, outcome modifies expression', () => {
  const a = anatomy(T, { scene: new T.Scene() }, { build: 'runner' });
  const before = a.feet.map(f => f.position.clone()); a.tick(1.2, .1);
  a.feet.forEach((f, i) => near(f.position.distanceTo(before[i]), 0));
  a.act(1); a.tick(1.3, .35, 'lost');
  a.feet.forEach((f, i) => f.position.x > 0 ? assert.ok(f.position.y > before[i].y) : near(f.position.distanceTo(before[i]), 0));
  assert.ok(a.head.rotation.x > 0);
  a.tick(9, 8); a.feet.forEach((f, i) => near(f.position.distanceTo(before[i]), 0));
});
test('invalid inputs do not attach partial objects; dispose releases resources exactly once', () => {
  const scene = new T.Scene();
  for (const opts of [{ build: 'human' }, { size: -1 }, { at: [NaN, 0, 0] }, { coat: 'bad' }, { proportions: { leg: 0 } }]) {
    assert.throws(() => anatomy(T, { scene }, opts)); assert.equal(scene.children.length, 0);
  }
  const external = new T.Group(); scene.add(external); const a = anatomy(T, { scene });
  const geometries = new Set(), materials = new Set(); a.root.traverse(n => { if (n.isMesh) { geometries.add(n.geometry); materials.add(n.material); } });
  let freed = 0; for (const r of [...geometries, ...materials]) r.addEventListener('dispose', () => freed++);
  a.dispose(); a.dispose(); a.tick(1, 1); assert.equal(a.act(1), false);
  assert.equal(freed, geometries.size + materials.size); assert.deepEqual(scene.children, [external]);
});

function localPose(root) {
  const result = [];
  root.traverse(n => {
    if (n !== root) result.push([...n.position.toArray(), ...n.quaternion.toArray(), ...n.scale.toArray()]);
  });
  return result;
}
function samePose(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((values, i) => values.forEach((v, j) => near(v, expected[i][j], 1e-10)));
}
for (const build of ['runner', 'glider', 'crawler']) {
  test(`${build}: reset immediately clears action and outcome, preserving author root transforms`, () => {
    const a = anatomy(T, { scene: new T.Scene() }, { build });
    const idle = localPose(a.root);
    a.root.position.set(8, 2, -4); a.root.rotation.set(.1, .7, -.2); a.root.scale.setScalar(1.7);
    const rootTransform = [...a.root.position.toArray(), ...a.root.quaternion.toArray(), ...a.root.scale.toArray()];
    for (const outcome of ['won', 'lost']) {
      a.act(-1); a.tick(4.2, .35, outcome); // Includes a blink and maximum step.
      assert.notDeepEqual(localPose(a.root), idle);
      assert.equal(a.reset(), true);
      samePose(localPose(a.root), idle);
      a.feet.forEach(f => near(f.position.y, .08));
      assert.deepEqual([...a.root.position.toArray(), ...a.root.quaternion.toArray(), ...a.root.scale.toArray()], rootTransform);
      a.reset(); samePose(localPose(a.root), idle);
    }
    a.dispose(); const released = localPose(a.root);
    assert.equal(a.reset(), false); samePose(localPose(a.root), released);
    assert.equal(a.root.parent, null);
  });
}
test('rapid retries and dropped frames cannot revive a cancelled gesture', () => {
  for (const build of ['runner', 'glider', 'crawler']) {
    const a = anatomy(T, { scene: new T.Scene() }, { build });
    const fresh = anatomy(T, { scene: new T.Scene() }, { build });
    for (let i = 0; i < 20; i++) {
      a.act(i % 2 ? 1 : -1); a.tick(i + .3, .3, i % 2 ? 'won' : 'lost');
      a.reset(); a.act(1); a.reset(); // Retry again before rendering the new gesture.
      a.tick(100 + i, i % 2 ? 5 : 0, 'playing');
      fresh.tick(100 + i, 0, 'playing');
      samePose(localPose(a.root), localPose(fresh.root));
    }
    a.act(-1); fresh.act(-1);
    a.tick(121, .35, 'playing'); fresh.tick(121, .35, 'playing');
    samePose(localPose(a.root), localPose(fresh.root));
    a.reset(); fresh.reset(); a.tick(150, 30); fresh.tick(150, 30);
    samePose(localPose(a.root), localPose(fresh.root));
    a.dispose(); fresh.dispose();
  }
});
test('eye clearance changes preserve vertical hat clearance and rounded limb geometry', () => {
  for (const build of ['runner','glider','crawler']) {
    const a=anatomy(T,{scene:new T.Scene()},{build});
    const sockets=[]; a.head.traverse(n=>{if(n.name==='eye')sockets.push(n);});
    assert.equal(sockets.length,2);
    sockets.forEach(n=>near(n.position.y,build==='crawler'?.22:.15));
    let capsules=0;a.root.traverse(n=>{if(n.geometry?.type==='CapsuleGeometry')capsules++;});
    assert.equal(capsules,a.feet.length*2);a.dispose();
  }
});
