import test from 'node:test';
import assert from 'node:assert/strict';
import { providers, sample } from './fixtures.mjs';

const { manual: m, court, flash } = sample('baseline');
test('manual rule replay distinguishes route, intervention and restoration', () => {
  function replay(route, enabled) {
    const jars = [...m.initial];
    let queue = 0;
    for (const [a,b] of route) {
      const n = Math.min(jars[a-1], m.capacities[b-1] - jars[b-1]);
      assert.ok(n > 0);
      jars[a-1] -= n;
      jars[b-1] += n;
      if (enabled) queue = Math.max(0, queue + n*m.multiplier - m.service);
      if (queue > m.limit) return { blocked: queue };
    }
    return jars;
  }
  assert.deepEqual(replay(m.route, false), [2,2,2]);
  assert.deepEqual(replay(m.route, true), { blocked: 6 });
  assert.deepEqual(replay(m.alternate, true), [2,2,2]);
  assert.deepEqual(replay(m.route, false), [2,2,2]);
});
test('unchanged court path and test-only provider grant no credit', async () => {
  assert.equal(court.control.length, 14);
  assert.deepEqual(court.variant, court.control);
  assert.equal(flash.license, 'MIT');
  assert.equal((await providers.extractMechanic()).code, 'NO_SOURCE');
  assert.equal((await providers.evaluateInheritance()).level, 0);
});
test('test providers keep plans separate and source identity exact', async () => {
  const plan = await providers.composeMechanics();
  assert.equal(plan.status, 'planned');
  assert.deepEqual(plan.nodes[1], (await providers.describeMechanics())[0].identity);
  assert.notDeepEqual({...plan.nodes[1], catalogRevision: '0'.repeat(64)}, plan.nodes[1]);
});
