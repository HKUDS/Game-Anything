import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { evidencePath } from '../lib/replay.mjs';

test('evidence paths use forward slashes on every platform', () => {
  const frame = 'qa/shots/0a1b2c3d-0000-4000-8000-0a1b2c3d4e5f/path-000.png';
  for (const [root, platform] of [['C:\\games\\my game', path.win32], ['/games/my game', path.posix]]) {
    const file = platform.join(root, ...frame.split('/'));
    assert.equal(evidencePath({ root }, file, platform), frame);
    assert.equal(evidencePath({ root: platform.join(root, 'elsewhere'), evidenceRoot: root }, file, platform), frame);
  }
});
