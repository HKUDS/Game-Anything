import assert from 'node:assert/strict';
import test from 'node:test';
import { waitForOutcome } from '../lib/anim.mjs';
import { RESULT_PRESENTATION_MS } from '../../core/runtime.mjs';

function page(at = Infinity, status = 'lost') {
  let ms = 1008;
  return { clock: { runFor: step => { ms += step; } }, time: () => ms,
    evaluate: () => ms < at ? 'playing' : status };
}

test('late outcomes use equal elapsed time on the action and no-input pages', async () => {
  const pages = [page(1480), page()];
  const ms = await waitForOutcome(pages, 'lost', 1008);
  assert.deepEqual(pages.map(p => p.time()), [ms, ms]);
  assert.ok(ms >= 1480 && ms < 1512);
});

test('wrong, spontaneous and missing outcomes still fail', async () => {
  await assert.rejects(waitForOutcome([page(1200, 'won'), page()], 'lost', 1008), /got "won"/);
  await assert.rejects(waitForOutcome([page(1500), page(1200)], 'lost', 1008), /control "lost"/);
  const pages = [page(), page()];
  await assert.rejects(waitForOutcome(pages, 'lost', 1008), /got "playing"/);
  assert.deepEqual(pages.map(p => p.time()), [RESULT_PRESENTATION_MS, RESULT_PRESENTATION_MS]);
});
