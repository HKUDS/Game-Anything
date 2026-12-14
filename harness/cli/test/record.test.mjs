import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { record } from '../../feedback/record.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { sha256 } from '../lib/encoding.mjs';
import { checkArtifacts, reference, starter } from './record-fixture.mjs';

test('records the plain starter on both devices and includes the optional loss and supplied reference folder', { timeout: 420000, concurrency: true }, async (t) => {
  const ctx = await starter(t, 'plain');
  const refs = path.join(ctx.temp, 'review references');
  await mkdir(refs);
  await writeFile(path.join(refs, 'opening & owner.svg'), reference);
  const ffmpeg = process.env.GA_RECORD_TEST_FFMPEG || 'ffmpeg';
  const hasFfmpeg = spawnSync(ffmpeg, ['-version']).status === 0;
  const result = await record(ctx, { seed: 1000, losing: true, refs, ffmpeg });
  assert.equal(result.dir, path.join('qa', 'video'));
  assert.deepEqual(result.clips.map(({ file }) => file), ['win-desktop.webm', 'win-phone.webm', 'loss-desktop.webm', 'loss-phone.webm']);
  assert.equal(result.game, ctx.pkg.manifest.id);
  assert.equal(result.buildDigest, playableIdentity(ctx.pkg.root, ctx.pkg.manifest).digest);
  for (const clip of result.clips) {
    assert.equal(clip.input, 'api');
    assert.equal(clip.locale, ctx.pkg.languages.default);
    for (const file of [clip.file, clip.mp4, ...clip.samples.map(({ file }) => file)].filter(Boolean)) {
      assert.equal(result.media[file], sha256(await readFile(ctx.pkg.path(result.dir, file))));
    }
  }
  await checkArtifacts(t, ctx, result, 'harvest', 1, hasFfmpeg);
});
