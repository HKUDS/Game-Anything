import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bindCatalogFeedback } from '../../../gamehub/reuse-catalog.mjs';
import { discoverCapabilities, adoptCapability, inspectArchive } from '../lib/discovery/index.mjs';
import { loadReuseCatalog, inspectReuse } from '../lib/reuse.mjs';

test('the offline package resolves and runs pinned standalone code without granting review credit', async t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-offline-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  writeFileSync(path.join(root, 'ga.json'), '{"id":"local-rescue"}');
  const catalog = await loadReuseCatalog(undefined, {env:{},offline:true,siteFile:path.join(root,'missing')});
  const results = await discoverCapabilities('expedition dispatch', {catalog,limit:100});
  const candidate = results.candidates.find(c => c.id === 'expedition-dispatch');
  const source = catalog.index.capabilities.find(c => c.id === candidate.id);
  assert.ok((await inspectArchive(catalog,source)).entry.endsWith('queue.mjs'));
  await assert.rejects(adoptCapability(root,candidate,{catalog:structuredClone(catalog)}),/pinned/);
  const installed = await adoptCapability(root,candidate,{catalog,catalogRevision:results.catalogRevision});
  const { dispatch } = await import(path.join(root,installed.installedEntry));
  assert.equal(dispatch('rescue').step(65).success,true);
  assert.equal(inspectReuse(root).modules[0].reviewed,false);
});

test('feedback changes the catalog pin, excludes local lessons and rejects tampered supply', () => {
  const original = bindCatalogFeedback({version:1,modules:[],capabilities:[],starters:[]});
  const changed = bindCatalogFeedback(original,{uses:[],experiences:[{scope:'local'}]});
  assert.notEqual(changed.revision,original.revision);
  assert.deepEqual(changed.feedback.experiences,[]);
  assert.throws(() => bindCatalogFeedback({...changed,modules:[{}]}, {uses:[]}),/revision mismatch/);
});

test('Chinese traffic jam and water delivery requests reach mechanism terms', async () => {
  const {tokens} = await import('../lib/discovery/search.mjs');
  const words = tokens('给温室送水，赶在堵车前完成配送');
  for (const word of ['queue','traffic','water']) assert.ok(words.has(word));
  assert.ok(!tokens('运输花瓶').has('queue'));
});
