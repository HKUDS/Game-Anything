import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sha256, unpackReuseArchive } from '../../harness/cli/lib/reuse-files.mjs';
import { inspectCapability, resolveCapabilitySource, deriveIdentity } from '../../harness/cli/lib/capabilities/index.mjs';
import { buildCapabilityCatalog } from './index.mjs';
import { openBrowser, serve } from '../../harness/core/runtime.mjs';

test('real catalog round trip and isolated game, actor, audio and simulation execution', async t => {
  const repo = path.resolve(import.meta.dirname, '../..');
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'supply-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'catalog');
  const packageDir = path.join(repo, 'games/objection');
  const manifest = JSON.parse(readFileSync(path.join(packageDir, 'ga.json')));
  const { schemaVersion, revision, ...payload } = await buildCapabilityCatalog({ repo, out, games: [{ manifest, packageDir }] });
  assert.equal(schemaVersion, 1);
  assert.equal(revision, 'sha256:' + sha256(JSON.stringify(payload)));
  assert.deepEqual(payload.skipped, []);
  for (const id of ['objection','traffic-queues','reef-fish-school','bridge-chip-score']) {
    const capability = payload.capabilities.find(c => c.id === id);
    const bytes = readFileSync(path.join(out, capability.archive.url));
    assert.equal(bytes.length, capability.archive.bytes);
    assert.equal(sha256(bytes), capability.archive.sha256);
    const root = path.join(tmp, id);
    unpackReuseArchive(bytes, root);
    assert.equal((await inspectCapability({ root, capability })).id, id);
    await assert.rejects(resolveCapabilitySource({ root, capability: { ...capability, source: { ...capability.source, entry: '../x' } } }));
  }
  const traffic = payload.capabilities.find(c => c.id === 'traffic-queues');
  const root = path.join(tmp, traffic.id);
  const { entry } = await resolveCapabilitySource({ root, capability: traffic });
  const sim = (await import(entry)).create();
  assert.ok(sim.approach({cycle:90,junctions:[{queues:[2]}]},0,0,1800,10).q1 > 2);
  writeFileSync(entry, '// changed');
  await assert.rejects(inspectCapability({ root, capability: traffic }), /revision/);
  assert.equal(deriveIdentity(traffic, sha256('changed')).lineage[0].revision, traffic.source.revision);
  const server = await serve(tmp);
  t.after(() => server.close());
  const browser = await openBrowser(undefined, { manifest });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', r => new URL(r.request().url()).origin === server.base ? r.continue() : r.abort());
  await page.goto(server.base + '/objection/game/index.html');
  await page.waitForFunction(() => window.__GA__);
  const result = await page.evaluate(async () => {
    const THREE = await import('./vendor/three/three.module.js');
    const scene = new THREE.Scene();
    const fish = (await import('/reef-fish-school/index.mjs')).create({ THREE, scene });
    const x = fish.root.children[0].position.x;
    fish.update(2);
    const moved = x !== fish.root.children[0].position.x;
    fish.dispose();
    const audio = new OfflineAudioContext(1, 22050, 44100);
    const score = (await import('/bridge-chip-score/index.mjs')).create({ audio });
    score.play('coin');
    const samples = await audio.startRendering();
    score.dispose();
    return [moved, scene.children.length, samples.getChannelData(0).some(x => Math.abs(x) > .001)];
  });
  assert.deepEqual(result, [true, 0, true]);
});

import { buildStarterGuide } from '../../harness/cli/lib/capabilities/index.mjs';
import { captureRoute, mechanicCard } from './previews.mjs';

test('trace a pass decision to its original input and visible ruling', async t => {
  const out = mkdtempSync(path.join(os.tmpdir(), 'route-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const game = path.resolve(import.meta.dirname, '../../games/objection');
  const guide = await buildStarterGuide(game, { action: 'passBtn' });
  assert.ok(guide.calls.some(c => c.file === 'game/main.js'));
  assert.ok(guide.edges.some(e => e.target === 'game/main.js'));
  const route = await captureRoute(game, out, [
    { selector: '#start', phase: 'actcard' }, { selector: '#actGo', phase: 'decide' },
    { selector: '#passBtn', phase: 'ruling', expected: { jury: 21 } },
  ]);
  const { decisions } = mechanicCard(guide, route);
  assert.equal(decisions.at(-1).result.jury, 21);
  assert.equal(decisions.at(-1).observedBefore.jury, 20);
});

import { extractCapabilityCandidates, deduplicate } from './index.mjs';
import { cpSync } from 'node:fs';

test('new licensed implementation stays local, retaining exact duplicates and edit ancestry', async t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'candidate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(path.resolve(import.meta.dirname, '../../games/objection'),root,{recursive:true});
  const manifest = JSON.parse(readFileSync(path.join(root,'ga.json')));
  const original = await buildStarterGuide(root);
  const derivedFrom = { id: original.id, buildDigest: original.revision };
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({ ...manifest, id:'new-hearing', derivedFrom }));
  const file = path.join(root,'game/bonus.js');
  const bonus = async () => (await extractCapabilityCandidates(root)).find(c => c.source.entry === 'game/bonus.js');
  writeFileSync(file,'export function points(n){return n*3}');
  const before = await bonus();
  writeFileSync(file,'export function points(n){return n*4}');
  const after = await bonus();
  assert.equal(after.lineage[0].revision, original.revision);
  assert.notEqual(before.source.revision, after.source.revision);
  const groups = deduplicate([before,before,after]);
  assert.equal(groups.length,2);
  assert.equal(groups[0].origins.length,2);
  assert.deepEqual(groups[1].reviewSimilar,[before.source.fileDigest]);
  await inspectCapability({root,capability:after});
  await assert.rejects(inspectCapability({root,capability:before}));
});
