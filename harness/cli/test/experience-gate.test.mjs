import assert from 'node:assert/strict';
import { test } from 'node:test';
import { experienceGate, experienceSignals } from '../lib/experience-gate.mjs';
import { PLAY_EXPERIENCE_MOMENTS, PLAY_EXPERIENCE_VERSION } from '../lib/play-experience.mjs';

test('experienceSignals finds review required notes in ux and art diagnostics', () => {
  assert.deepEqual(experienceSignals(undefined), []);
  assert.deepEqual(experienceSignals({}), []);
  assert.deepEqual(
    experienceSignals({ ux: { summary: 'Needs review required: check the text | all done' } }),
    ['Needs review required: check the text']);
  assert.deepEqual(
    experienceSignals({ art: { warnings: ['REVIEW REQUIRED for panels', 'fine'] } }),
    ['REVIEW REQUIRED for panels']);
  assert.deepEqual(
    experienceSignals({ ux: { details: { problems: ['first; Review Required here\nsecond'] } } }),
    ['Review Required here']);
  assert.deepEqual(
    experienceSignals({ ux: [{ message: 'review required in a list row' }] }),
    ['review required in a list row']);
});

test('experienceSignals ignores non diagnostic text and other suites, and dedupes sorted', () => {
  assert.deepEqual(experienceSignals({ ux: { status: 'review required' } }), []);
  assert.deepEqual(experienceSignals({ state: { summary: 'review required elsewhere' } }), []);
  assert.deepEqual(
    experienceSignals({
      ux: { summary: 'review required zebra' },
      art: { summary: 'review required zebra' },
    }),
    ['review required zebra']);
  assert.deepEqual(
    experienceSignals({
      ux: { summary: 'review required zebra | review required apple' },
    }),
    ['review required apple', 'review required zebra']);
});

const passingDetails = () => ({
  receiptDigest: 'receipt-1',
  reviewerBound: true,
  buildDigest: 'build-1',
  runtimeDigest: 'runtime-1',
  profile: { device: 'desktop' },
  version: PLAY_EXPERIENCE_VERSION,
  verdicts: Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((key) => [key, { status: 'PASS', reason: 'seen' }])),
  sceneVerdicts: {
    ...Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((key) => [key, { status: 'PASS', reason: 'seen' }])),
    ending: { status: 'PASS', reason: 'seen', branches: { a: { status: 'PASS', reason: 'seen' }, b: { status: 'FAIL', reason: 'seen' } } },
  },
  signals: [],
});
const gateArgs = { buildDigest: 'build-1', runtimeDigest: 'runtime-1', receiptDigest: 'receipt-1', device: 'desktop' };
const ask = (signal) => `Reviewer must answer “${signal}”: does play happen on objects or in panels, and what did you observe?`;

test('experienceGate asks for a fresh import when the receipt is stale', () => {
  const suite = { status: 'PASS', summary: 'Old run', details: { ...passingDetails(), receiptDigest: 'receipt-0' } };
  assert.deepEqual(experienceGate(suite, { ...gateArgs, signals: ['text over panels'] }), [
    'Old run. Run and import an independent play experience on the current runtime and declared profile, then run ga verify <dir> --only experience.',
    ask('text over panels'),
  ]);
  const unbound = { status: 'PASS', summary: 'Unbound', details: { ...passingDetails(), reviewerBound: false } };
  assert.deepEqual(experienceGate(unbound, gateArgs), [
    'Unbound. Run and import an independent play experience on the current runtime and declared profile, then run ga verify <dir> --only experience.',
  ]);
});

test('experienceGate passes a bound receipt whose moments and scene agree', () => {
  const suite = { status: 'PASS', summary: 'All seen', details: passingDetails() };
  assert.deepEqual(experienceGate(suite, gateArgs), []);
});

test('experienceGate names missing moment verdicts and unanswered signals', () => {
  const details = passingDetails();
  const [first] = PLAY_EXPERIENCE_MOMENTS;
  details.verdicts[first] = {};
  details.signals = [{ signal: 'text over panels', activity: 'panels', reason: 'looked' }];
  const suite = { status: 'FAIL', summary: 'Gaps remain', details };
  const problems = experienceGate(suite, { ...gateArgs, signals: ['text over panels', 'objects carry play'] });
  assert.ok(problems.includes(`Experience ${first}: observation missing`), problems.join('\n'));
  assert.ok(problems.includes(ask('objects carry play')), problems.join('\n'));
  assert.ok(!problems.includes(ask('text over panels')), problems.join('\n'));
});
