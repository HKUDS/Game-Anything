import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { find, recipe } from '../lib/workshop/knowledge.mjs';
import { execute as ops } from '../lib/workshop/liveops.mjs';
import { execute as team } from '../lib/workshop/collab.mjs';
import { run } from '../lib/workshop/npc.mjs';
import { projectHost } from '../lib/project/index.mjs';
const local = (rel) => fileURLToPath(new URL(rel, import.meta.url));
function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-join-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('all curated recipes produce inputs their actual tools accept', (t) => {
  const root = workspace(t),
    host = projectHost();
  for (const item of find()) {
    const request = recipe(item);
    if (item.type === 'godot-3d') assert.equal(host.invoke('world', 'pier', request).widthM, 3);
    else if (item.stage === 'balance') {
      const bundle = host.invoke('economy', 'audit', request);
      const audit = JSON.parse(bundle.files.find((f) => f.name === 'audit.json').content);
      assert.ok(audit.differences.length);
    } else if (item.stage === 'playtest') {
      ops(
        'ingest',
        {
          origin: 'simulation',
          events: request.steps.map((event, i) => ({
            id: item.type + i,
            event,
            segment: item.type,
            user: item.type,
            at: new Date(1000 * i).toISOString(),
          })),
        },
        root,
      );
      const result = ops('report', { ...request, segment: item.type, asOf: '2026-01-01T00:00:00Z' }, root);
      assert.equal(result.segments[0].funnel.at(-1).count, 1);
    } else if (item.stage === 'release') {
      fs.cpSync(local('../../../modes/guided/templates/' + item.type + '/rules'), root + '/rules', {
        recursive: true,
      });
      assert.equal(team('build', request, root).rebuilt.length, 2);
    } else assert.ok(run(request).state.fired.length);
  }
});
test('five tools compose across an HTTP save, reprice, retry and release', (t) => {
  const result = execFileSync(
    process.execPath,
    [local('../lib/workshop/examples/combine.mjs'), workspace(t) + '/project'],
    { encoding: 'utf8' },
  );
  const { build, receipt } = JSON.parse(result);
  assert.equal(receipt.price, 5);
  assert.ok(fs.statSync(build.directory + '/trace.json').size > 0);
});
