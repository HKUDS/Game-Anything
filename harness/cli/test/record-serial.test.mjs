import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { record } from '../../feedback/record.mjs';
import { sha256 } from '../lib/encoding.mjs';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { starter } from './record-fixture.mjs';

const serialFFmpeg = process.env.GA_RECORD_TEST_FFMPEG || 'ffmpeg';
test('serial fixed-timestep recording tracks each device and logical tick', {
  timeout: 300000,
  skip: spawnSync(serialFFmpeg, ['-version']).status !== 0 && 'requires FFmpeg for the paired serial integration run',
}, async (t) => {
  const ctx = await starter(t, 'plain');
  await assert.rejects(record(ctx, { tickMs: 0 }), /tick-ms must be an integer/);
  const progress = [];
  const result = await record({ ...ctx, progress: (message) => progress.push(message) },
    { seed: 1000, round: 8, ffmpeg: serialFFmpeg, serial: true, tickMs: 950 });
  assert.ok(progress.indexOf('record: win-desktop preparing highlight') >= 0);
  assert.ok(progress.indexOf('record: win-desktop preparing highlight') < progress.findIndex((message) => message.startsWith('record: phone capturing')));
  const persisted = JSON.parse(await readFile(ctx.pkg.path(result.manifest), 'utf8'));
  assert.deepEqual(persisted, result);
  assert.deepEqual(result.clips.map(({ device }) => device), ['desktop', 'phone']);
  for (const clip of result.clips) {
    assert.equal(clip.pacing.mode, 'fixed');
    assert.equal(clip.pacing.tickMs, 950);
    assert.ok(clip.duration >= 30 && clip.duration <= 60);
    assert.ok((await stat(ctx.pkg.path(result.dir, clip.file))).size > 10000);
    assert.deepEqual(clip.pacing.tickToSourceSeconds, clip.timeline.map(({ time }) => time));
    assert.equal(clip.pacing.tickToSourceSeconds.length, clip.steps);
    assert.ok(clip.timeline.some(({ events }) => events.includes('harvest')));
    assert.ok(clip.pacing.tickToSourceSeconds.every((time, i, times) => i === 0 || time > times[i - 1]));
    t.diagnostic(`${clip.file}: ${clip.steps} mapped ticks and ${clip.duration}s highlight`);
  }
});

test('loss-only uses trusted input on a build without a winning route and refuses blocked or changed replays', { timeout: 240_000 }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-record-loss-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const toy = new URL('./fixtures/toy/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('ga.json', toy), 'utf8'));
  const file = path.join(root, manifest.entry);
  const source = (await readFile(new URL(manifest.entry, toy), 'utf8'))
    .replace('<html>', '<html lang="en">')
    .replace("if(MUT!=='nowinter'", "if(MUT==='winter'")
    .replace(/else if\(S\.day>=20\).*/, "else if(S.day>=42)S.status='lost';")
    .replace('if(id)step(id)', 'if(id && e.isTrusted)step(id)');
  await mkdir(path.join(root, 'game'));
  await writeFile(path.join(root, 'ga.json'), JSON.stringify({ ...manifest, platforms: ['desktop'] }));
  await writeFile(file, source);
  const server = await serve(root), browser = await openBrowser();
  t.after(() => server.close());
  t.after(() => browser.close());
  const ctx = { pkg: loadPackage(root), base: server.base, browser };
  const options = { seed: 1000, serial: true, trustedInput: true,
    ffmpeg: spawnSync(serialFFmpeg, ['-version']).status === 0 ? serialFFmpeg : false };
  await assert.rejects(record(ctx, options), /No won trace/);
  const progress = [];
  const result = await record({ ...ctx, progress: (message) => progress.push(message) }, { ...options, outcome: 'loss' });
  assert.deepEqual(result.clips.map(({ file }) => file), ['loss-desktop.webm']);
  assert.match(progress[1], /lost seed 1000 \(42 steps\)/);
  const [clip] = result.clips;
  assert.equal(clip.locale, 'en');
  assert.equal(clip.input, 'trusted');
  assert.equal(clip.outcome, 'lost');
  assert.match(clip.terminal.hash, /^[0-9a-f]+$/);
  assert.ok(clip.terminal.sourceTime >= clip.timeline.at(-1).time);
  assert.ok(clip.terminal.at > 0 && clip.terminal.at < clip.duration);
  assert.ok(clip.cuts.length > 1 && clip.duration >= 30 && clip.duration <= 60);
  const original = await readFile(ctx.pkg.path(result.manifest));
  assert.equal(result.media[clip.file], sha256(await readFile(ctx.pkg.path(result.dir, clip.file))));
  t.diagnostic(`${clip.file}: ${clip.steps} trusted actions, terminal ${clip.terminal.hash} at ${clip.terminal.at}s, ${clip.sourceDuration}s → ${clip.duration}s`);

  await writeFile(file, source.replace('id && e.isTrusted', 'id && !e.isTrusted'));
  await assert.rejects(record(ctx, { ...options, outcome: 'loss' }), /Action rest at step 1/);
  assert.deepEqual(await readFile(ctx.pkg.path(result.manifest)), original);

  await writeFile(file, source.replace('S.day>=42', 'S.day>=1'));
  const mutating = { ...ctx, progress: (message) => {
    if (message === 'record: loss-desktop preparing highlight') appendFileSync(file, '\n<!-- build changed -->');
  } };
  await assert.rejects(record(mutating, { ...options, round: 9, outcome: 'loss' }), /Playable build changed during recording/);
  await assert.rejects(access(ctx.pkg.path('qa', 'video', 'r09', 'recording.json')), { code: 'ENOENT' });
});
