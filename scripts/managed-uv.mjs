import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { runTool } from './run-tool.mjs';

// SHA-256 digests of the official release assets. Never run a downloaded shell installer.
const version = '0.11.8';
const archives = {
  'darwin-arm64': ['aarch64-apple-darwin.tar.gz', 'c729adb365114e844dd7f9316313a7ed6443b89bb5681d409eebac78b0bd06c8'],
  'darwin-x64': ['x86_64-apple-darwin.tar.gz', 'c59d73bf34b58bc8e33a11629f7a255c11789fd00f03cd3e68ab2d1603645de9'],
  'linux-arm64': ['aarch64-unknown-linux-gnu.tar.gz', 'eee8dd658d20e5ac85fec9c2326b6cbc9d83a1eef09ef07433e58698ac849591'],
  'linux-x64': ['x86_64-unknown-linux-gnu.tar.gz', '56dd1b66701ecb62fe896abb919444e4b83c5e8645cca953e6ddd496ff8a0feb'],
  'win32-arm64': ['aarch64-pc-windows-msvc.zip', 'bb48716e74e4998993f15bc57a55e4d0d73ccbd27a66d7cbed37605f7c67d747'],
  'win32-x64': ['x86_64-pc-windows-msvc.zip', 'c84629a56e0706b69a47ea35862208af827cb6fbfa1d0ca763c52c67594637e8'],
};

export async function findUv(dir) {
  if (spawnSync('uv', ['--version'], { timeout: 5000 }).status === 0) return 'uv';
  const exe = process.platform === 'win32' ? 'uv.exe' : 'uv';
  const target = path.join(dir, version + '-' + exe);
  if (existsSync(target)) return target;
  const platform = process.platform + '-' + process.arch;
  if (!archives[platform]) throw Error('Install uv on PATH for ' + platform + ' and rerun init.');
  const [file, digest] = archives[platform];
  console.log('Downloading uv ' + version);
  const response = await fetch('https://github.com/astral-sh/uv/releases/download/' + version + '/uv-' + file,
    { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw Error('uv download failed (HTTP ' + response.status + '). Install uv on PATH and retry.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('uv archive checksum mismatch.');
  const tmp = mkdtempSync(path.join(dir, 'download-'));
  try {
    writeFileSync(path.join(tmp, file), bytes);
    runTool('tar', ['-xf', file], { cwd: tmp });
    renameSync(path.join(tmp, file.endsWith('.zip') ? '' : 'uv-' + file.slice(0, -7), exe), target);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return target;
}
