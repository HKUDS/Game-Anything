import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { rig } from '../../../integrations/skills/ga-threejs/references/rig.mjs';
const setup = () => { const scene = new T.Scene(); return { scene, stage: rig(T, { scene }) }; };
const near = (a, b, tolerance = 1e-5) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);

test('five full-size forms sit on ground, expose proportional top and retain explicit centre', () => {
  const { scene, stage } = setup();
  for (const profile of ['wide', 'faceted', 'round', 'tall', 'shell']) {
    const g = stage.form(profile, { profile, size: [2, 3, 1] });
    assert.equal(g.parent, scene); near(g.position.y, -.14); near(g.top.position.y, 1.5);
    const box = new T.Box3().setFromObject(g); near(box.min.y, -1.64, .005); near(box.max.y, 1.36, .005);
  }
  assert.deepEqual(stage.form('explicit', { at: [1, 0, 3] }).position.toArray(), [1, 0, 3]);
});
test('support follows world anchor without parenting or moving explicit positions', () => {
  const { scene, stage } = setup(), base = stage.form('base', { size: [2, 1, 2] });
  const child = stage.form('child', { size: [1, 2, 1], support: base.top });
  const explicit = stage.form('fixed', { support: base.top, at: [8, 9, 10] });
  base.position.x = 4; stage.tick(0, 0);
  assert.equal(child.parent, scene); near(child.position.x, 4); near(child.position.y, base.position.y + 1.5);
  assert.deepEqual(explicit.position.toArray(), [8, 9, 10]);
});
test('two weight-normalized bones reach rotated roots in world space and contact once across a dropped frame', () => {
  const { stage } = setup(), base = stage.form('base'); base.rotation.y = 1;
  const arm = stage.chain('arm', { root: base.top, segments: [3, 2], length: 5 });
  assert.deepEqual(arm.lengths, [3, 2]);
  const target = base.top.getWorldPosition(new T.Vector3()).add(new T.Vector3(2, 1, 1));
  let count = 0, snapshot;
  const event = arm.act({ target, weight: 'heavy', contact(p, e) {
    count++; snapshot = p; near(arm.tip.getWorldPosition(new T.Vector3()).distanceTo(p), 0); assert.equal(e, event);
  } });
  target.set(100, 100, 100); assert.equal(arm.act({ target }), false);
  stage.tick(2, 2); stage.tick(3, 1);
  assert.equal(count, 1); near(snapshot.distanceTo(event.requested), 0); assert.equal(arm.busy, false); near(event.contactAt, .58);
});
test('inner and outer unreachable targets report real endpoints and preserve both lengths', () => {
  for (const distance of [0, .1, 10]) {
    const { stage } = setup(), base = stage.form('base'), arm = stage.chain('arm', { root: base.top, length: 5 });
    const origin = base.top.getWorldPosition(new T.Vector3()), target = origin.clone().add(new T.Vector3(distance, -1.1, 0));
    arm.act({ target, contact(p) {
      near(p.clone().add(new T.Vector3(0, 1.1, 0)).distanceTo(origin), Math.max(1, Math.min(5, distance)));
      const rods = arm.group.children.slice(0, 2);
      for (let i = 0; i < 2; i++) {
        const y = arm.lengths[i] / 2, a = rods[i].localToWorld(new T.Vector3(0, -y, 0)), b = rods[i].localToWorld(new T.Vector3(0, y, 0));
        near(a.distanceTo(b), arm.lengths[i]);
      }
    } }); stage.tick(.24, .24);
    assert.equal(stage.issues[0].code, 'unreachable'); near(stage.issues[0].gap, Math.abs(distance - Math.max(1, Math.min(5, distance))));
  }
});
test('reset, cancel and callback reentry prevent stale contact events', () => {
  const { stage } = setup(), base = stage.form('base'), arm = stage.chain('arm', { root: base.top });
  const target = new T.Vector3(1, 0, 0); let calls = 0;
  const old = arm.act({ target, contact() { calls++; } }); stage.reset(); stage.tick(2, 2);
  assert.equal(calls, 0); assert.equal(old.cancelled, true);
  arm.act({ target, contact() { calls++; stage.reset(); arm.act({ target, contact() { calls++; } }); } });
  stage.tick(3, 1); assert.equal(calls, 1); assert.equal(arm.busy, true);
  arm.cancel(); stage.tick(4, 1); assert.equal(calls, 1);
});
test('invalid IDs, sizes, roots and nonuniform ancestor transforms reject with structured issues', () => {
  const { stage, scene } = setup(), base = stage.form('base');
  assert.throws(() => stage.form('base')); assert.throws(() => stage.form('bad', { size: [0, 1, 1] }));
  assert.throws(() => stage.form('missing', { support: new T.Group() }));
  base.scale.set(1, 2, 1); assert.throws(() => stage.chain('bad-chain', { root: base.top }));
  base.scale.setScalar(2); const arm = stage.chain('valid', { root: base.top });
  assert.throws(() => arm.act({ target: new T.Vector3(NaN, 0, 0) }));
  scene.scale.set(2, 1, 1); assert.throws(() => stage.tick(1, .1));
  assert.ok(stage.issues.every(i => i.code && i.path && i.message));
});
test('uniform scene scaling preserves world lengths and disposal releases only owned resources', () => {
  const { scene, stage } = setup(); scene.scale.setScalar(2);
  const foreign = new T.Group(); scene.add(foreign);
  const base = stage.form('base'), arm = stage.chain('arm', { root: base.top, end: 'hammer' });
  const target = base.top.getWorldPosition(new T.Vector3()).add(new T.Vector3(2, 0, 0));
  arm.act({ target, contact(p) { near(p.distanceTo(target), 0); } }); stage.tick(.24, .24);
  let disposed = 0; base.children[0].geometry.addEventListener('dispose', () => disposed++);
  stage.dispose(); stage.dispose(); stage.tick(3, 3);
  assert.equal(disposed, 1); assert.deepEqual(scene.children, [foreign]); assert.equal(arm.busy, false);
  assert.throws(() => stage.form('later'));
});
test('elbow limits constrain actual contact without stretching or moving the target', () => {
  const { stage } = setup(), base = stage.form('base');
  const arm = stage.chain('limited', { root: base.top, length: 5, elbow: [Math.PI / 2, Math.PI] });
  const origin = base.top.getWorldPosition(new T.Vector3());
  const target = origin.clone().add(new T.Vector3(5, -1.1, 0));
  arm.act({ target, contact(p) { near(p.clone().add(new T.Vector3(0, 1.1, 0)).distanceTo(origin), Math.sqrt(13)); } });
  stage.tick(.24, .24); assert.equal(stage.issues[0].code, 'unreachable');
  assert.throws(() => stage.chain('bad-limit', { root: base.top, elbow: [2, 1] }));
});
