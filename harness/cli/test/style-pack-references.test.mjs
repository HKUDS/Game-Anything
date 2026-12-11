import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listStylePacks } from '../lib/styles.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

test('shipped packs carry no sample game title and no store page', () => {
  for (const pack of listStylePacks(repo)) {
    assert.deepEqual(Object.values(pack.sampleTitle), ['XXX', 'XXX'], pack.id);
    for (const { page } of pack.references) assert.doesNotMatch(page ?? '', /steampowered|shinen\.com/, pack.id);
  }
});

test('a reference may omit its page but a present page must be https', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-pack-refs-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const packs = path.join(root, 'harness/kits/style-packs');
  await cp(path.join(repo, 'harness/kits/style-packs/cozy-pixel'), path.join(packs, 'cozy-pixel'), { recursive: true });
  const file = path.join(packs, 'cozy-pixel/pack.json');
  const pack = JSON.parse(await readFile(file, 'utf8'));
  const write = (references) => writeFile(file, JSON.stringify({ ...pack, references }));
  const [reference] = pack.references;
  const { page, ...withoutPage } = reference;
  await write([withoutPage]);
  assert.equal(listStylePacks(root)[0].id, 'cozy-pixel');
  for (const bad of ['http://example.com/page', 'not a url', '']) {
    await write([{ ...withoutPage, page: bad }]);
    assert.throws(() => listStylePacks(root), undefined, bad);
  }
  await write([{ ...withoutPage, screenshot: undefined }]);
  assert.throws(() => listStylePacks(root));
});
