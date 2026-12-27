import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { playableIdentity } from '../cli/lib/blind.mjs';
import { moduleTree, sha256 } from '../cli/lib/reuse-files.mjs';
import { loadReuseCatalog, searchReuse } from '../cli/lib/reuse.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const file = name => fileURLToPath(new URL('examples/' + name + '.json', import.meta.url));
const read = name => JSON.parse(readFileSync(file(name)));
const catalog = read('catalog');

test('R1 keeps the reviewed source identities and licence files of the baseline', () => {
  const { schemaVersion, revision, ...payload } = catalog;
  assert.equal(schemaVersion, 1);
  assert.equal(revision, 'sha256:' + sha256(JSON.stringify(payload)));
  assert.deepEqual(catalog.capabilities.map(c=>c.domain).sort(), ['actor','audio','courtroom','simulation']);
  for (const c of catalog.capabilities) {
    const dir = path.dirname(path.join(root, c.source.entry));
    assert.ok(existsSync(path.join(root, c.source.entry)));
    assert.ok(readFileSync(path.join(root, c.license.file),'utf8').includes('MIT'));
    if (c.kind === 'game') {
      const game = path.join(root, 'games', c.source.game);
      assert.equal(playableIdentity(game, JSON.parse(readFileSync(path.join(game,'ga.json')))).digest, c.source.revision);
    } else assert.equal(moduleTree(dir), c.source.revision);
  }
});

test('the legacy reader and R1 round-trip real search identities', async () => {
  const loaded = await loadReuseCatalog(file('catalog'));
  const q = read('discovery');
  assert.deepEqual(loaded.index, catalog);
  assert.equal(q.catalogRevision, catalog.revision);
  const rows = searchReuse(loaded, q.request, {includeApi:false});
  assert.deepEqual(rows.map(r=>[r.id,r.source.buildDigest]), q.candidates.map(c=>[c.id,c.revision]));
  assert.ok(rows.some(r=>r.id === 'objection'));
});

test('the passing call and the failed input belong to distinct builds', () => {
  const call = read('execution'), failure = read('observation'), contribution = read('contribution');
  assert.equal(call.result, 'PASS');
  assert.equal(failure.result, 'FAIL');
  assert.ok(failure.errors.length);
  assert.notEqual(call.buildDigest, failure.buildDigest);
  assert.equal(call.buildDigest, contribution.derivativeBuild);
  assert.equal(call.resourceCalls[0].revision, contribution.revision);
  assert.equal(contribution.dimensions.mechanics, 'unverified');
});
