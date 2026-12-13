// Local video preparation. The sheet retains the original background and uses row-major cells.
import { execFile } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { FILE_LIMIT } from './providers/media.mjs';

const run = promisify(execFile);

function checkInt(name, value, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw new Error(`${name} must be an integer from 1 to ${max}`);
}

async function makeSheet(dir, target) {
  const files = readdirSync(dir).filter((name) => /^frame-\d+\.png$/.test(name)).sort().map((name) => path.join(dir, name));
  if (!files.length) throw new Error('No frames sampled. Increase fps or use a longer clip.');
  const { default: sharp } = await import('sharp');
  const { width: frameWidth, height: frameHeight } = await sharp(files[0]).metadata();
  const columns = Math.ceil(Math.sqrt(files.length));
  const rows = Math.ceil(files.length / columns);
  const width = frameWidth * columns;
  const height = frameHeight * rows;
  if (width * height > 32 * 1024 * 1024 || Math.max(width, height) > 16384) {
    throw new Error('Sprite sheet too large. Reduce width or frames.');
  }
  const cells = files.map((input, i) => ({ input, left: i % columns * frameWidth, top: Math.floor(i / columns) * frameHeight }));
  await sharp({ create: { width, height, channels: 4, background: '#00000000' } }).composite(cells).png().toFile(target);
  return { width, height, frameWidth, frameHeight, columns, rows, frames: files.length };
}

/** Extract at most frames cells for a sheet, or transcode the entire clip with its first audio stream. */
export async function processVideo({ input, out, fps, frames, width }) {
  if (!input || !statSync(input, { throwIfNoEntry: false })?.isFile()) throw new Error('Select a local video file.');
  if (!out || !path.isAbsolute(out) || !/\.(mp4|png)$/i.test(out)) throw new Error('Choose an absolute .mp4 or .png output path.');
  if (existsSync(out)) throw new Error('Video output already exists.');
  const format = path.extname(out).slice(1).toLowerCase();
  const sheet = format === 'png';
  fps ??= sheet ? 8 : 24;
  width ??= sheet ? 256 : 720;
  frames ??= 16;
  checkInt('fps', fps, 60);
  checkInt('width', width, 4096);
  if (sheet) {
    checkInt('frames', frames, 256);
    if (width * width * frames > 64 * 1024 * 1024) throw new Error('Reduce width or frames to fit the sheet budget.');
  } else if (width % 2) throw new Error('MP4 width must be even.');
  mkdirSync(path.dirname(out), { recursive: true });
  const dir = mkdtempSync(path.join(path.dirname(out), '.video-'));
  const target = path.join(dir, 'result.' + format);
  try {
    // Restrict demuxers to local clips. Cap the long edge for extreme portrait inputs.
    const scale = `scale=${width}:${Math.min(width * 4, 4096)}:force_original_aspect_ratio=decrease:flags=lanczos`;
    const filter = [`fps=${fps}`, scale, 'setsar=1'];
    if (!sheet) filter.push('pad=ceil(iw/2)*2:ceil(ih/2)*2');
    const encode = sheet
      ? ['-an', '-frames:v', String(frames), 'frame-%04d.png']
      : ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', '96k', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        '-crf', '25', '-movflags', '+faststart', 'result.mp4'];
    await run('ffmpeg', ['-nostdin', '-loglevel', 'error', '-n', '-protocol_whitelist', 'file',
      '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm', '-i', path.resolve(input),
      '-map', '0:v:0', '-vf', filter.join(','), ...encode],
    { cwd: dir, timeout: 120000, killSignal: 'SIGKILL', windowsHide: true }).catch((error) => {
      if (error.code === 'ENOENT') throw new Error('Install ffmpeg on PATH for video processing.');
      throw new Error(`ffmpeg failed: ${error.killed ? 'time limit exceeded' : error.stderr?.trim() || error.message}`);
    });
    const layout = sheet ? await makeSheet(dir, target) : {};
    const bytes = statSync(target).size;
    if (!bytes || bytes > FILE_LIMIT) throw new Error('Output empty or over 64 MiB. Adjust fps and width.');
    linkSync(target, out);
    return { file: out, format, bytes, fps, ...layout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
