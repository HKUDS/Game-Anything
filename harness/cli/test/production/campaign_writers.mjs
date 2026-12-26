import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export async function exerciseWriters(godot, project, home, count) {
  const probe = fileURLToPath(new URL('./campaign_writers.gd', import.meta.url));
  const env = { ...process.env, HOME: home, APPDATA: home, XDG_DATA_HOME: home };
  const start = (role) => {
    const child = spawn(
      godot,
      ['--headless', '--path', project, '--script', probe, '--quit-after', '3000', '--', role, String(count)],
      { env, timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let log = '';
    for (const pipe of [child.stdout, child.stderr])
      pipe.on('data', (chunk) => {
        log += chunk;
      });
    const closed = once(child, 'close');
    return {
      child,
      closed,
      log: () => log,
      async finish() {
        const [status] = await closed;
        fs.writeFileSync(path.join(home, role + '.log'), log);
        assert.equal(status, 0, log.slice(-800));
        assert.doesNotMatch(log, /ERROR:|leaked/);
        assert.ok(log.includes('WRITER_OK ' + role), log.slice(-800));
        return log;
      },
    };
  };
  await start('init').finish();
  const results = await Promise.all(['rescue', 'pursue'].map((role) => start(role).finish()));
  const saved = await start('read').finish();
  const rows = results.map((log) => [...log.matchAll(/^OUT (\d+) (\w+) (true|false)/gm)]);
  const reads = [...saved.matchAll(/^SAVED (\d+) (\w+)/gm)];
  for (const table of [...rows, reads]) assert.equal(table.length, count);
  for (let i = 0; i < count; i++) {
    const wins = rows.map((table) => table[i]).filter((r) => r[3] === 'true');
    assert.equal(wins.length, 1, 'writers for slot ' + i);
    assert.deepEqual(wins[0].slice(1, 3), reads[i].slice(1, 3));
  }
  const held = start('hold');
  let slot, owner, banks;
  const repair = (code, ...args) => {
    const r = spawnSync(process.execPath, [path.join(project, 'story', 'recover-slot.mjs'), slot, ...args], {
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(r.status, code, r.stdout + r.stderr);
    return code === 0 ? JSON.parse(r.stdout) : r.stderr;
  };
  const snapshot = () => [0, 1].map((i) => fs.readFileSync(path.join(slot, i + '.save')));
  try {
    for (let i = 0; i < 500 && !held.log().includes('HELD ') && held.child.exitCode === null; i++)
      await delay(20);
    const match = held.log().match(/^HELD (.+)$/m);
    assert.ok(match, held.log().slice(-800));
    slot = match[1].trim();
    const active = repair(0);
    assert.equal(active.status, 'active');
    owner = active.owner;
    banks = snapshot();
    assert.match(repair(4, '--release', owner), /still active/);
    await start('busy').finish();
  } finally {
    if (held.child.exitCode === null) held.child.kill('SIGKILL');
    await held.closed;
  }
  assert.equal(repair(0).status, 'abandoned');
  assert.match(repair(4, '--release', 'wrong'), /changed/);
  const restored = repair(0, '--release', owner);
  assert.equal(restored.status, 'released');
  assert.equal(fs.readFileSync(path.join(restored.archive, '1.save.tmp'), 'utf8'), 'unfinished payment');
  assert.deepEqual(snapshot(), banks);
  assert.equal(repair(0).status, 'unlocked');
  await start('recovered').finish();
  return { races: count, slots: reads.length, crashRecovery: restored.status };
}
