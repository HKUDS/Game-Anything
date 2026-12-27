// Run in a fresh directory with the full package. No account credentials leave the process.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { find, recipe } from '../knowledge.mjs';
import { run } from '../npc.mjs';
import { execute as ops } from '../liveops.mjs';
import { serve } from '../backend.mjs';
import { client } from '../client.mjs';
import { execute as team } from '../collab.mjs';

const root = path.resolve(process.argv[2]);
fs.mkdirSync(root, { mode: 0o700 });
const dir = path.join(root, 'private');
const project = path.join(root, 'project');
fs.mkdirSync(project);
const live = (action, input) => ops(action, input, dir);
const sale = JSON.parse(fs.readFileSync(new URL('sale.json', import.meta.url)));
const at = sale.at;
live('apply', live('preview', sale));
const server = await serve(dir, { catalog: () => live('active', { segment: 'pad', at }) });
try {
  const { call } = client(server.url);
  await call('register', { user: 'tester', password: randomBytes(32).toString('hex') });
  const [match] = find({ type: 'grid-tactics', fault: 'blocked' });
  const scenario = recipe(match);
  const paused = run({ ...scenario, frames: scenario.frames.slice(0, 3) });
  await call('save', { slot: 'survey', base: 0, data: paused.state });
  const { data } = await call('load', { slot: 'survey' });
  const resumed = run({ ...scenario, frames: scenario.frames.slice(data.tick), initial: data });
  assert.deepEqual(resumed.state, run(scenario).state);
  assert.deepEqual(resumed.state.fired, ['ready']);
  const { version, prices } = await call('shop');
  const order = { item: 'fuel', price: prices.fuel, version, request: 'checkpoint' };
  assert.equal(order.price, 5);
  const receipt = await call('buy', order);
  live('rollback', live('preview', { at, base: 1, restore: 0 }));
  assert.deepEqual(await call('buy', order), receipt);
  await assert.rejects(call('buy', { ...order, request: 'other' }), /Refresh/);
  assert.deepEqual(await call('inventory'), { coin: 95, ore: 10, fuel: 1 });
  const origin = 'simulation',
    steps = ['save', 'ready', 'purchase'];
  const events = steps.map((event, i) => ({
    user: 'p1',
    segment: 'pad',
    id: 'session-' + i,
    event,
    at: new Date(Date.parse(at) + i * 1000).toISOString(),
  }));
  live('ingest', { origin, events });
  const report = live('report', { origin, steps, zone: 'UTC', asOf: '2027-01-10T00:00:00Z' });
  assert.deepEqual(
    report.segments[0].funnel.map((s) => s.count),
    [1, 1, 1],
  );
  fs.writeFileSync(path.join(project, 'scenario.json'), JSON.stringify(scenario, null, 2));
  fs.writeFileSync(path.join(project, 'trace.json'), JSON.stringify(resumed, null, 2));
  const build = team(
    'build',
    { assets: [{ path: 'scenario.json' }, { path: 'trace.json', deps: ['scenario.json'] }] },
    project,
  );
  const result = { recipe: match.id, origin, report, receipt, build };
  fs.writeFileSync(path.join(root, 'result.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await server.close();
}
