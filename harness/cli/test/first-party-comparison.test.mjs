import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareReports } from '../../../.github/verify-games.mjs';

test('comparison keeps same-status failures, missing checks and fixes visible', () => {
  const ok = { status: 'PASS' }, failed = { status: 'FAIL', summary: 'phone' };
  const before = { game: 'a', suites: { launch: ok, input: failed, copy: failed, controls: ok } };
  const after = { game: 'a', suites: { launch: ok, input: { ...failed, summary: 'desktop' }, copy: ok } };
  const delta = compareReports(before, after);
  assert.deepEqual(Object.keys(delta), ['input', 'copy', 'controls']);
  assert.equal(delta.input[1].summary, 'desktop');
  assert.equal(delta.controls[1], null);
  assert.throws(() => compareReports(before, { ...after, game: 'b' }));
  assert.throws(() => compareReports(before, { game: 'a' }));
});
