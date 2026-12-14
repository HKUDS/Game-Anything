import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function runtimePaths(workspace) {
  const dir = path.join(workspace, '.ga-tmp', 'runtime');
  const venv = path.join(dir, 'python');
  const windows = process.platform === 'win32';
  const python = path.join(venv, windows ? 'Scripts/python.exe' : 'bin/python');
  const ffmpeg = path.join(dir, windows ? 'ffmpeg.exe' : 'ffmpeg');
  return { dir, venv, python, ffmpeg };
}

// Only use the environment next to this installed package, even from a nested game.
export function useManagedRuntime() {
  const pkg = fileURLToPath(new URL('../../', import.meta.url));
  if (path.basename(path.dirname(pkg)) !== 'node_modules') return;
  const { python, ffmpeg } = runtimePaths(path.resolve(pkg, '../..'));
  if (existsSync(python)) process.env.GA_PYTHON ||= python;
  if (existsSync(ffmpeg)) {
    // Video extraction and speech conversion also invoke ffmpeg by name.
    const paths = (process.env.PATH || '').split(path.delimiter);
    if (!paths.includes(path.dirname(ffmpeg))) process.env.PATH = [...paths, path.dirname(ffmpeg)].join(path.delimiter);
    process.env.GA_FFMPEG ||= ffmpeg;
    process.env.GA_ASSET_FFMPEG ||= process.env.GA_FFMPEG;
  }
}
