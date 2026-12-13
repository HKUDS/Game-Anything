import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { processVideo } from '../lib/video-process.mjs';

const skip = spawnSync('ffmpeg', ['-version']).status === 0 ? false : 'ffmpeg is not on PATH';
function scratch(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga video-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return (name) => path.join(root, name);
}
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', ...args]);

test('the video processor rejects invalid paths, frame counts and sizes before invoking ffmpeg', async (t) => {
  const file = scratch(t);
  const input = file('in.mp4');
  writeFileSync(input, 'not a clip');
  for (const opts of [{ width: 0 }, { frames: -1 }, { fps: 3.2 }, { width: 4096, frames: 256 },
    { out: input }, { out: 'relative.png' }, { out: file('bad.gif') }, { out: file('odd.mp4'), width: 31 }]) {
    await assert.rejects(processVideo({ input, out: file('out.png'), ...opts }), /width|frames|fps|already exists|absolute/);
  }
});

test('a real clip yields distinct cells, transparent unused space and a playable MP4 with audio', { skip }, async (t) => {
  const file = scratch(t);
  const input = file('test source.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=20:d=1', '-f', 'lavfi', '-i', 'sine=duration=1',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', input);
  const out = file('frames.png');
  const sheet = await processVideo({ input, out, width: 128, frames: 5 });
  assert.deepEqual([sheet.columns, sheet.rows, sheet.frames, sheet.fps, sheet.frameWidth, sheet.frameHeight],
    [3, 2, 5, 8, 128, 72]);
  const cell = (col, row) => sharp(out).extract({ left: col * 128, top: row * 72, width: 128, height: 72 }).raw().toBuffer();
  assert.notDeepEqual(await cell(0, 0), await cell(1, 1));
  assert.ok((await cell(2, 1)).every((b) => b === 0));
  const clip = await processVideo({ input, out: file('out.mp4'), width: 128 });
  assert.equal(clip.fps, 24);
  const decoded = ffmpeg('-i', clip.file, '-map', '0:v:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1');
  assert.equal(decoded.length, 24 * 128 * 72 * 3);
  assert.ok(ffmpeg('-i', clip.file, '-map', '0:a:0', '-f', 's16le', 'pipe:1').length > 0);
  const short = await processVideo({ input, out: file('short.png') });
  assert.equal(short.frames, 8);
  assert.equal(short.frameWidth, 256);
});

test('silent clips transcode, damaged clips leave no output or staging directory', { skip }, async (t) => {
  const file = scratch(t);
  const input = file('silent.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'color=c=blue:s=160x90:r=10:d=0.2', '-c:v', 'libx264', input);
  const clip = await processVideo({ input, out: file('out.mp4') });
  assert.ok(clip.bytes > 0);
  writeFileSync(input, 'invalid');
  await assert.rejects(processVideo({ input, out: file('bad.png') }), /ffmpeg failed/);
  assert.deepEqual(readdirSync(file('.')).sort(), ['out.mp4', 'silent.mp4']);
});
