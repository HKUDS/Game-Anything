import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reviewedPolicy, policyDigest } from '../../../.github/verify-games.mjs';
import { resolvePolicyTrust } from '../lib/policy-trust.mjs';

test('CI pins the reviewed entry and every dependency independent of enumeration order', () => {
  const hash = (hashes) => policyDigest({ file: 'agent.mjs', hashes });
  assert.equal(hash({ a: '1', b: '2' }), hash({ b: '2', a: '1' }));
  assert.notEqual(hash({ a: '1', b: '2' }), hash({ a: '1', b: '3' }));
  assert.notEqual(hash({ a: '1' }), hash({ a: '1', b: '2' }));
});

test('CI admits only the exact reviewed policy and rechecks it at use', async t => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'ga-ci-review-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const root = path.join(tmp, 'candidate');
  const original = fileURLToPath(new URL('../../../games/ecology/', import.meta.url));
  await mkdir(path.join(root, 'agents'), { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(original, 'ga.json')));
  const save = (data) => writeFile(path.join(root, 'ga.json'), JSON.stringify(data));
  const entry = manifest.baselines.informed;
  await copyFile(path.join(original, entry), path.join(root, entry));
  await save({ ...manifest, id: 'different-game' });
  assert.equal(await reviewedPolicy(root), undefined);
  await save(manifest);
  const review = await reviewedPolicy(root);
  assert.ok(review);
  const store = path.join(tmp, 'review.json');
  await writeFile(store, JSON.stringify(review), { mode: 0o600 });
  const previous = { ...process.env };
  t.after(() => {
    for (const key of ['GA_TRUST_STORE', 'GA_DISABLE_POLICY_TRUST']) {
      if (key in previous) process.env[key] = previous[key];
      else delete process.env[key];
    }
  });
  process.env.GA_TRUST_STORE = store;
  process.env.GA_DISABLE_POLICY_TRUST = '0';
  const inspect = () => resolvePolicyTrust({ root }, manifest, ['informed'], false);
  assert.ok((await inspect()).allowed.get('informed').files.has(entry));
  await writeFile(path.join(root, 'package.json'), '{}');
  assert.equal(await reviewedPolicy(root), undefined);
  assert.equal((await inspect()).allowed.size, 0);
  await rm(path.join(root, 'package.json'));
  await writeFile(path.join(root, entry), 'throw new Error("unexpected execution")');
  assert.equal(await reviewedPolicy(root), undefined);
  assert.equal((await inspect()).allowed.size, 0);
  await save({ ...manifest, baselines: { informed: 'agents/replacement.mjs' } });
  assert.equal(await reviewedPolicy(root), undefined);
});
