import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execute } from '../lib/workshop/liveops.mjs';
function local(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return (op, input = {}) => execute(op, input, dir);
}
test('late events, exact retries, incomplete cohorts, DST and private segments', (t) => {
  const ops = local(t);
  const event = { id: 'a', user: 'u', event: 'run', segment: 'touch', at: '2026-03-07T23:58:00-08:00' };
  const next = { ...event, id: 'b', event: 'jump', at: '2026-03-08T23:45:00-07:00' };
  const origin = 'simulation';
  const events = [next, event, event, { ...event, id: 'c', user: 'v', segment: 'pad', event: 'jump' }];
  assert.deepEqual(ops('ingest', { origin, events }), { origin, added: 3, duplicates: 1 });
  assert.equal(ops('ingest', { origin, events }).added, 0);
  assert.throws(
    () =>
      ops('ingest', {
        origin,
        events: [
          { ...event, id: 'd', user: 'w' },
          { ...event, event: 'jump' },
        ],
      }),
    /Conflicting/,
  );
  const query = {
    origin,
    zone: 'America/Los_Angeles',
    steps: ['run', 'jump'],
    asOf: '2026-03-09T00:00:00-07:00',
  };
  const [a, b] = ops('report', query).segments;
  assert.equal(a.players, 1);
  assert.equal(a.cohorts[0].retention[0].rate, 1);
  assert.equal(a.cohorts[0].retention[1].rate, null);
  assert.equal(b.funnel[1].count, 0);
  assert.deepEqual(ops('report', { ...query, origin: 'live' }).segments, []);
  assert.equal(ops('report', { ...query, zone: 'UTC' }).segments[0].cohorts[0].date, '2026-03-08');
  assert.throws(() => ops('ingest', { origin, events: [{ ...event, at: '2026-02-30T23:00:00Z' }] }), /ISO/);
});
test('time bounds, audience, version compare and append-only rollback', (t) => {
  const ops = local(t),
    at = '2026-12-30T20:00:00Z',
    end = '2026-12-31T00:00:00Z';
  const sale = { id: 'sale', segment: 'pad', prices: { fuel: 5 }, start: at, end };
  const q = {
    at,
    base: 0,
    config: { prices: { fuel: 10 }, activities: [sale] },
    segment: 'pad',
    basket: ['fuel', 'fuel'],
  };
  const p = ops('preview', q);
  assert.equal(p.after.total, 10);
  assert.equal(ops('active').version, 0);
  assert.throws(() => ops('apply', { ...p, config: { ...p.config, prices: { fuel: 9 } } }), /Preview/);
  ops('apply', p);
  assert.throws(() => ops('apply', p), /Stale/);
  assert.equal(ops('active', { at: end, segment: 'pad' }).prices.fuel, 10);
  assert.equal(ops('active', { at }).prices.fuel, 10);
  assert.throws(
    () =>
      ops('preview', { ...q, base: 1, config: { prices: {}, activities: [sale, { ...sale, id: 'two' }] } }),
    /Overlapping/,
  );
  const v2 = ops('preview', { ...q, base: 1, config: { prices: { fuel: 8 }, activities: [] } });
  assert.equal(v2.after.total, 16);
  ops('apply', v2);
  assert.equal(ops('rollback', ops('preview', { at, base: 2, restore: 1 })).version, 3);
  assert.equal(ops('active', q).prices.fuel, 5);
  assert.equal(ops('history').length, 3);
});
test('a preview cannot silently overwrite a different calendar at the same revision', (t) => {
  const one = local(t),
    two = local(t),
    at = '2026-12-01T00:00:00Z';
  const change = (base, fuel) => ({ base, at, config: { prices: { fuel }, activities: [] } });
  one('apply', one('preview', change(0, 10)));
  two('apply', two('preview', change(0, 20)));
  const plan = one('preview', change(1, 8));
  assert.throws(() => two('apply', plan), /Preview/);
  assert.equal(two('active').prices.fuel, 20);
  one('apply', plan);
  assert.equal(one('active').prices.fuel, 8);
});
test('the same player and event keys stay independent across game projects', (t) => {
  const ops = local(t);
  const origin = 'simulation';
  const event = { id: 'e1', user: 'sim-2', segment: 'beginner', event: 'start', at: '2026-12-24T06:00:00Z' };
  for (const project of ['bridge', 'glider']) {
    const batch = {
      origin,
      project,
      events: [event, { ...event, id: 'e2', event: project === 'glider' ? 'won' : 'lost' }],
    };
    assert.equal(ops('ingest', batch).added, 2);
  }
  const query = { origin, zone: 'UTC', steps: ['start', 'won'], asOf: '2026-12-25T00:00:00Z' };
  assert.equal(ops('report', { ...query, project: 'bridge' }).segments[0].funnel[1].count, 0);
  assert.equal(ops('report', { ...query, project: 'glider' }).segments[0].funnel[1].count, 1);
  assert.deepEqual(ops('report', query).segments, []);
  assert.throws(
    () =>
      ops('ingest', {
        schema: 'ga.session/1',
        game: { id: 'bridge' },
        project: 'bridge',
        origin: 'live',
        events: [event],
      }),
    /simulation/,
  );
});
