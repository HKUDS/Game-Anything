import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const root = new URL('../../reuse/', import.meta.url);
const readJSON = url => JSON.parse(readFileSync(url, 'utf8'));
const {modules} = readJSON(new URL('community/index.json', root));

test('Folio scenes, illustrations and effects include a working entry, preview and verified local dependencies', async () => {
  const scenes = modules.filter(row => ['scene', 'illustration', 'effect'].includes(row.kind) && row.id.startsWith('folio-'));
  assert.ok(scenes.length);
  for (const row of scenes) {
    const receipt = new URL(row.provenance, root);
    const {files, sha256, license} = readJSON(receipt);
    assert.equal(license, row.license);
    assert.equal(sha256, files['index.mjs']);
    const verified = new Set();
    for (const [name, expected] of Object.entries(files)) {
      const url = new URL(name, receipt);
      assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex'), expected, url.href);
      verified.add(url.href);
    }
    for (const path of [row.entry, row.demo, ...row.dependencies.filter(d => d.startsWith('community/'))]) {
      assert.ok(verified.has(new URL(path, root).href), path);
    }
    assert.equal(typeof (await import(new URL(row.entry, root))).create, 'function', row.id);
    const preview = readFileSync(new URL('community/previews/' + row.id + '.jpg', root));
    assert.equal(preview.readUInt16BE(), 0xffd8, row.id);
  }
});
