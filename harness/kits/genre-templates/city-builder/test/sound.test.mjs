import assert from 'node:assert/strict';
import test from 'node:test';
import { actionCues } from '../game/sound.js';

const before = { round: 0 };
const beats = [{ act: 1, tension: .5 }, { act: 2, tension: .75 }];
const service = { round: 0, ok: true, lastRun: { served: 3 } };

test('a successful final delivery uses the campaign win cue', () => {
  assert.deepEqual(actionCues('won', 'wait', service, before, beats), [{ role: 'win' }]);
});

test('a successful final delivery still uses the campaign loss cue when a district fell short', () => {
  assert.deepEqual(actionCues('lost', 'wait', service, before, beats), [{ role: 'loss' }]);
  assert.deepEqual(actionCues('playing', 'wait', { round: 0, ok: false }, before, beats), [{ role: 'mistake' }]);
});

test('live placement, flood warning and arrival use distinct semantic roles', () => {
  assert.deepEqual(actionCues('playing', 'road-low', { round: 0, ok: true }, before, beats),
    [{ role: 'contact', material: 'builder-placement' }]);
  assert.deepEqual(actionCues('playing', 'zone-homes', { round: 0, ok: false, current: { low: false } }, before, beats),
    [{ role: 'pressure', material: 'builder-flood' }]);
  assert.deepEqual(actionCues('playing', 'wait', { ...service, round: 1 }, before, beats), [
    { role: 'success', material: 'builder-arrival', revealMs: 336 }, { role: 'pressure', intensity: .75 },
  ]);
  assert.deepEqual(actionCues('playing', 'preview', { round: 0, ok: true }, before, beats), []);
});
