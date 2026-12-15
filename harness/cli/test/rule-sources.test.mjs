import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { playableIdentity } from '../lib/blind.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { checkRuleSources, inspectBuildSourceReview, inspectSourcePassage, ruleSourceProblems, SOURCE_REVIEW } from '../../../modes/guided/skills/ga-domain/rule-sources.mjs';

const tool = fileURLToPath(new URL('../../../modes/guided/skills/ga-domain/rule-sources.mjs', import.meta.url));

const privateTable = {
  id: 'shift-limits', publisher: 'Fixture owner', file: 'design/limits.csv', version: '8',
  summary: 'Number of slots by shift', scope: 'private',
};
const publicManual = {
  id: 'manual', publisher: 'Fixture author', url: 'https://example.org/manual', date: '2026-02-09',
  summary: 'Asset card cutoffs', scope: 'public',
};
const knowledge = { rules: [{ sourceId: 'shift-limits', section: 'Column slots' }, { sourceId: 'manual', section: '§4' }] };

test('versioned citations resolve to a readable private table without disclosing it to release checks', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'ga-rule-sources-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'design'));
  await writeFile(path.join(root, privateTable.file), 'shift,slots\nmorning,32\n');
  const contract = { ruleSources: [privateTable, publicManual] };
  assert.deepEqual(await checkRuleSources(root, contract, { knowledge }), []);
  assert.deepEqual(await checkRuleSources(root, contract, { knowledge, publicRelease: true }),
    ['ruleSources[0] is private and cannot be distributed']);
  await symlink('limits.csv', path.join(root, 'design/alias.csv'));
  const linked = { ruleSources: [{ ...privateTable, file: 'design/alias.csv' }, publicManual] };
  assert.match((await checkRuleSources(root, linked, { knowledge })).join(), /readable, nonempty package file/);
});

test('rejects broken citation IDs, duplicate sources and unsafe or ambiguous locations', () => {
  const problems = ruleSourceProblems({ ruleSources: [publicManual,
    { ...publicManual, date: '2026-02-30', file: '../limits.csv' },
    { ...privateTable, file: 'game/limits.csv' },
  ] }, { knowledge: { rules: [{ sourceId: 'unknown', section: '' }] } });
  for (const expected of [/unique slug ID/, /valid date/, /one HTTP/, /is private/, /registered sourceId/]) {
    assert.match(problems.join('\n'), expected);
  }
});

test('located evidence must match the registered revision and exact source text', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'ga-source-passage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'design/sources'), { recursive: true });
  const table = 'shift,slots\r\nmorning,32\r\nevening,16\r\n';
  await writeFile(path.join(root, privateTable.file), table);
  const contract = { ruleSources: [privateTable, publicManual] };
  const local = { sourceId: privateTable.id, section: 'morning row', revision: privateTable.version, lines: [2, 2], quote: 'morning,32' };
  const captured = inspectSourcePassage(root, contract, local);
  assert.match(captured.digest, /^[a-f0-9]{64}$/u);
  assert.match(inspectSourcePassage(root, contract, local, { publicRelease: true }).problem, /private/);
  for (const [override, pattern] of [[{ sourceId: 'unknown' }, /registered/], [{ revision: '7' }, /version or date/],
    [{ section: ' ' }, /section/], [{ lines: [3, 3] }, /does not match/], [{ quote: 'morning,24' }, /does not match/]]) {
    assert.match(inspectSourcePassage(root, contract, { ...local, ...override }).problem, pattern);
  }
  const remote = { ...local, sourceId: publicManual.id, revision: publicManual.date, section: '§4' };
  assert.match(inspectSourcePassage(root, contract, remote).problem, /readable URL snapshot/);
  const snapshot = 'design/sources/manual.txt';
  await symlink('../limits.csv', path.join(root, snapshot));
  assert.match(inspectSourcePassage(root, contract, { ...remote, snapshot }).problem, /regular package file/);
  await rm(path.join(root, snapshot));
  await writeFile(path.join(root, snapshot), table);
  assert.match(inspectSourcePassage(root, { ruleSources: [publicManual] }, { ...remote, snapshot },
    { publicRelease: true }).digest, /^[a-f0-9]{64}$/u);
  await writeFile(path.join(root, privateTable.file), table.replace('16', '15'));
  assert.notEqual(inspectSourcePassage(root, contract, local).digest, captured.digest);
});

test('the CLI checks a current independent build review and refuses stale or unsupported claims', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'ga-source-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const put = async (name, data) => {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), typeof data === 'string' ? data : JSON.stringify(data));
  };
  const manifest = { id: 'shift', title: 'Shift', version: '0.1.0', entry: 'game/index.html' };
  const spec = { ...privateTable, scope: 'public' };
  const contract = { ruleSources: [spec] };
  const passage = { sourceId: spec.id, revision: spec.version, section: 'Evening capacity', lines: [3, 3], quote: 'evening,16' };
  const knowledge = { rules: [{ id: 'K1', role: 'deciding', kind: 'skill', sourceId: spec.id, section: passage.section,
    statement: 'Evening shift admits at most 16 crates', boundary: 'exact' }] };
  await put('ga.json', manifest);
  await put('requirements.json', contract);
  await put('design/knowledge.json', knowledge);
  await put(spec.file, 'shift,slots\nmorning,32\nevening,16\n');
  await put(manifest.entry, '<main>Open an evening slot.</main>');
  const current = { buildDigest: playableIdentity(root, manifest).digest, runtimeDigest: runtimeDigest(manifest) };
  const run = () => spawnSync(process.execPath, [tool, root, '--public'], { encoding: 'utf8' });
  const unsigned = run();
  assert.equal(unsigned.status, 0, unsigned.stderr);
  assert.match(unsigned.stdout, /Independent source support remains unverified/);
  const review = { builder: 'shift author', reviewer: 'shift auditor', verdict: 'supports', reason: 'The evening row sets the capacity at sixteen.' };
  const receipt = { version: 1, ...current, rules: [{ ruleId: 'K1', passage, review }] };
  await put(SOURCE_REVIEW, receipt);
  const missing = run();
  assert.equal(missing.status, 1);
  review.digest = missing.stderr.match(/record digest ([a-f0-9]{64}) after review/u)[1];
  await put(SOURCE_REVIEW, receipt);
  const signed = run();
  assert.equal(signed.status, 0, signed.stderr);
  assert.match(signed.stdout, /Current-build independent source review recorded/);
  assert.match(inspectBuildSourceReview(root, contract, knowledge, { ...receipt, rules: [null] }, current).problem, /match the rule's sourceId/);
  review.reviewer = ' Shift  Author ';
  await put(SOURCE_REVIEW, receipt);
  assert.match(run().stderr, /separate source reviewer/);
  review.reviewer = 'shift auditor';
  review.verdict = 'disputed';
  await put(SOURCE_REVIEW, receipt);
  assert.match(run().stderr, /reviewer must explain how the passage supports/);
  review.verdict = 'supports';
  await put(SOURCE_REVIEW, receipt);
  await put(manifest.entry, '<main>A different playable build.</main>');
  const stale = run();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /the current playable build and runtime/);
});
