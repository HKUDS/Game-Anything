import test from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { serve } from '../lib/workshop/backend.mjs';
import { client } from '../lib/workshop/client.mjs';
import * as game from '../lib/author/turn.mjs';
import { Player } from '../lib/author/online/client.mjs';
function privateDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-ga-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const account = (user) => ({ user, password: randomBytes(20).toString('hex') });
test(
  'independent processes, conflicting writes, rollback, duplicate acceptance and hard restart',
  { timeout: 40000 },
  async (t) => {
    const dir = privateDir(t),
      children = new Set();
    t.after(async () => {
      await Promise.all([...children].map(stop));
    });
    async function stop(proc) {
      if (!children.delete(proc) || proc.exitCode !== null || proc.signalCode) return;
      const done = once(proc, 'exit');
      proc.kill('SIGKILL');
      await done;
    }
    async function start() {
      const proc = spawn(
        process.execPath,
        ['harness/cli/ga.mjs', 'backend', 'serve', '--dir', dir, '--json'],
        { stdio: ['ignore', 'pipe', 'inherit'] },
      );
      children.add(proc);
      const line = await createInterface({ input: proc.stdout })[Symbol.asyncIterator]().next();
      const { url } = JSON.parse(line.value);
      assert.match(url, /^http:\/\/127\.0\.0\.1:/);
      return { url, proc };
    }
    const moduleUrl = new URL('../lib/workshop/client.mjs', import.meta.url).href;
    const runner = path.join(dir, 'caller.mjs');
    fs.writeFileSync(
      runner,
      `import {client} from '${moduleUrl}';
 const c=client(process.argv[2]);
 process.on('message',async ([op,p])=>{try{process.send({data:await c.call(op,p)})}catch(e){process.send({error:e.message,status:e.status})}})`,
    );
    function caller(url) {
      const proc = fork(runner, [url], { execArgv: [] });
      children.add(proc);
      return async (op, p) => {
        const answer = once(proc, 'message');
        proc.send([op, p]);
        const [r] = await answer;
        if (r.error) throw Object.assign(Error(r.error), { status: r.status });
        return r.data;
      };
    }
    const { url, proc } = await start();
    const a = caller(url),
      b = caller(url),
      other = caller(url);
    const A = account('alice'),
      B = account('bob');
    await Promise.all([a('register', A), b('register', B)]);
    await other('login', A);
    const slot = 'one';
    const results = await Promise.allSettled([
      a('save', { slot, base: 0, data: 1 }),
      other('save', { slot, base: 0, data: 2 }),
    ]);
    assert.deepEqual(results.map((r) => r.reason?.status ?? 200).sort(), [200, 409]);
    const saved = await a('load', { slot });
    assert.equal((await b('load', { slot })).data, null);
    await assert.rejects(b('load', { slot, user: A.user }), /scoped/);
    await a('save', { slot, base: 1, data: 3 });
    assert.equal((await a('load', { slot, revision: 1 })).data, saved.data);
    await a('found', { guild: 'red' });
    await assert.rejects(b('join', { guild: 'red' }), /Invitation/);
    await a('invite', { guild: 'red', member: 'bob' });
    assert.deepEqual((await b('join', { guild: 'red' })).members, ['alice', 'bob']);
    await assert.rejects(b('remove', { guild: 'red', member: 'alice' }), /Owner/);
    await a('submit', { board: 'race', score: 20 });
    await a('submit', { board: 'race', score: 10 });
    assert.equal((await b('submit', { board: 'race', score: 21 })).entries[1].best, 20);
    await a('submit', { board: 'warehouse', score: 9.95 });
    await b('submit', { board: 'warehouse', score: -0.4 });
    for (const score of ['10', null, 1e20])
      await assert.rejects(a('submit', { board: 'warehouse', score }), /Invalid personal score/);
    const offer = {
      request: 'deal',
      recipient: 'bob',
      give: { item: 'coin', qty: 30 },
      want: { item: 'ore', qty: 2 },
    };
    const bad = await a('offer', { ...offer, request: 'bad', want: { item: 'ore', qty: 11 } });
    await assert.rejects(b('accept', bad), /Insufficient/);
    assert.deepEqual(await a('inventory'), { coin: 100, ore: 10 });
    await a('cancel', bad);
    await assert.rejects(b('accept', bad), /closed/);
    const deal = await a('offer', offer);
    assert.deepEqual(await a('offer', offer), deal);
    await assert.rejects(a('accept', deal), /authorized/);
    await assert.rejects(a('offer', { ...offer, give: { item: 'coin', qty: 31 } }), /reused/);
    await other('login', B);
    const receipts = await Promise.all([b('accept', deal), other('accept', deal)]);
    assert.deepEqual(receipts[0], receipts[1]);
    await stop(proc);
    const reopened = await start();
    const x = caller(reopened.url),
      y = caller(reopened.url);
    await assert.rejects(x('login', account('alice')), /credentials/);
    await x('login', A);
    await y('login', B);
    assert.deepEqual(await y('accept', deal), receipts[0]);
    assert.deepEqual(await x('inventory'), { coin: 70, ore: 12 });
    assert.deepEqual(await y('inventory'), { coin: 130, ore: 8 });
    assert.equal((await x('load', { slot })).data, 3);
    assert.deepEqual(
      (await x('leaders', { board: 'warehouse' })).entries.map((r) => r.best),
      [9.95, -0.4],
    );
    await x('logout');
    await assert.rejects(x('inventory'), /Login/);
  },
);
test('existing online Player frames are bound to authenticated accounts', async (t) => {
  const server = await serve(privateDir(t), { game });
  t.after(() => server.close());
  const a = client(server.url),
    b = client(server.url);
  await a.call('register', account('one'));
  await b.call('register', account('two'));
  const x = new Player(a.online, game.version),
    y = new Player(b.online, game.version);
  await x.call('match');
  await y.call('match');
  await assert.rejects(b.online({ op: 'sync', v: 1, game: game.version, ...x.session }), /Seat/);
  await x.call('sync');
  assert.equal((await x.input(2)).view.pile, 5);
  assert.equal((await y.call('sync')).view.pile, 5);
});

test('loopback writes retire sockets before a long synchronous simulation', async (t) => {
  const server = await serve(privateDir(t));
  t.after(() => server.close());
  const res = await fetch(server.url + '/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'register', ...account('worker') }),
  });
  await res.json();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('connection'), 'close');
});
