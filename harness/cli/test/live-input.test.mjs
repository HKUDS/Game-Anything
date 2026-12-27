import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validIdleInput, validWitnessCase } from '../lib/live-input.mjs';
import { BROWSER_READY_MS } from '../../core/runtime.mjs';

const stateExpect = { source: 'state', path: ['score'], atLeast: 10 };
const keyEvent = { kind: 'key', key: 'Enter' };
const witnessCase = (overrides = {}) => ({ id: 'witness-1', expect: stateExpect, events: [keyEvent], ...overrides });
const valid = (item) => assert.ok(validWitnessCase(item), JSON.stringify(item));
const invalid = (item) => assert.ok(!validWitnessCase(item), JSON.stringify(item));

test('validIdleInput accepts bounded time and key or axis gestures', () => {
  assert.equal(validIdleInput({ kind: 'time', everyMs: 1 }), true);
  assert.equal(validIdleInput({ kind: 'time', everyMs: 10000 }), true);
  assert.equal(validIdleInput({ kind: 'key', key: 'Space' }), true);
  assert.equal(validIdleInput({ kind: 'key', key: 'Space', phase: 'down' }), true);
  assert.equal(validIdleInput({ kind: 'axis', x: 1, y: 2, toX: 3, toY: 4 }), true);
});

test('validIdleInput rejects out of range times and malformed gestures', () => {
  for (const input of [
    { kind: 'time', everyMs: 0 },
    { kind: 'time', everyMs: -5 },
    { kind: 'time', everyMs: 10001 },
    { kind: 'time', everyMs: '100' },
    { kind: 'time' },
    { kind: 'key', key: 'Space', phase: 'tap' },
    { kind: 'key', key: '  ' },
    { kind: 'key' },
    { kind: 'axis', x: 1, y: 2, toX: 3 },
    { kind: 'click', target: '#start' },
    { kind: 'key', key: 'Space', seat: ' ' },
    {}, null, undefined,
  ]) {
    assert.equal(validIdleInput(input), false, JSON.stringify(input));
  }
});

test('validWitnessCase accepts a state expectation with ordered gestures', () => {
  valid(witnessCase());
  valid(witnessCase({ expect: { source: 'state', path: ['score'], changes: true } }));
  valid(witnessCase({ expect: { source: 'state', path: ['score'], equals: 0 } }));
  valid(witnessCase({
    expect: { source: 'pointerLock', target: '#canvas', equals: true },
    events: [{ kind: 'click', target: '#start' }, { kind: 'axis', x: 0, y: 0, toX: 5, toY: 5, atMs: 10 }],
  }));
});

test('validWitnessCase requires an id, events and a decidable expectation', () => {
  for (const item of [
    witnessCase({ id: ' ' }),
    witnessCase({ id: 7 }),
    witnessCase({ events: [] }),
    witnessCase({ events: 'key' }),
    witnessCase({ expect: { source: 'dom', path: ['score'], atLeast: 1 } }),
    witnessCase({ expect: { source: 'state', atLeast: 1 } }),
    witnessCase({ expect: { source: 'state', path: [], atLeast: 1 } }),
    witnessCase({ expect: { source: 'state', path: [1], atLeast: 1 } }),
    witnessCase({ expect: { source: 'state', path: ['score'] } }),
    witnessCase({ expect: { source: 'state', path: ['score'], atLeast: Number.NaN } }),
    witnessCase({ expect: { source: 'pointerLock', target: '  ', equals: true } }),
    witnessCase({ expect: { source: 'pointerLock', target: '#canvas' } }),
    null, undefined,
  ]) {
    invalid(item);
  }
});

test('validWitnessCase bounds and orders event times, and gates events on readiness observations', () => {
  valid(witnessCase({
    events: [{ ...keyEvent, atMs: BROWSER_READY_MS }, { ...keyEvent, atMs: BROWSER_READY_MS }],
  }));
  for (const events of [
    [{ ...keyEvent, atMs: -1 }],
    [{ ...keyEvent, atMs: BROWSER_READY_MS + 1 }],
    [{ ...keyEvent, atMs: 5 }, { ...keyEvent, atMs: 3 }],
    [{ ...keyEvent, when: { source: 'state', path: ['ready'], changes: true } }],
    [{ ...keyEvent, when: { source: 'state', path: ['ready'] } }],
  ]) {
    invalid(witnessCase({ events }));
  }
  valid(witnessCase({
    events: [{ ...keyEvent, when: { source: 'state', path: ['ready'], equals: true } }],
  }));
});

test('validWitnessCase checks each gesture kind and joint seats', () => {
  valid(witnessCase({
    events: [{ kind: 'submit', target: '#name', text: '' }],
  }));
  valid(witnessCase({
    events: [{ kind: 'joint', inputs: [
      { kind: 'key', key: 'A', seat: 'one' },
      { kind: 'key', key: 'B', seat: 'two' },
    ] }],
  }));
  for (const events of [
    [{ kind: 'click' }],
    [{ kind: 'click', target: '#start', x: 1 }],
    [{ kind: 'pointer', x: 1 }],
    [{ kind: 'axis', x: 1, y: 2, toX: 3 }],
    [{ kind: 'key', key: 'Enter', phase: 'presses' }],
    [{ kind: 'submit', target: '#name' }],
    [{ kind: 'hover', target: '#start' }],
    [{ kind: 'joint', inputs: [{ kind: 'key', key: 'A', seat: 'one' }] }],
    [{ kind: 'joint', inputs: [
      { kind: 'key', key: 'A', seat: 'one' },
      { kind: 'key', key: 'B', seat: 'one' },
    ] }],
    [{ kind: 'joint', inputs: [
      { kind: 'key', key: 'A', seat: 'one' },
      { kind: 'click', seat: 'two' },
    ] }],
  ]) {
    invalid(witnessCase({ events }));
  }
});
