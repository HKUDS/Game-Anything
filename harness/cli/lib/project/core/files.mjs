import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { digest, requireThat } from './contracts.mjs';

export function file(root, relative) {
  let current = root;
  for (const part of relative.split('/')) {
    requireThat(/^[^./\\:*?"<>|\x00-\x1f][^/\\:*?"<>|\x00-\x1f]*$/u.test(part) && !/[. ]$/.test(part), 'Unsafe path');
    requireThat(fs.readdirSync(current).includes(part), 'Missing or aliased path ' + relative, 4);
    current = path.join(current, part);
    requireThat(!fs.lstatSync(current).isSymbolicLink(), 'Symlink ' + relative, 4);
  }
  const stat = fs.statSync(current);
  requireThat(stat.isFile() && stat.nlink === 1, 'Expected private regular file ' + relative, 4);
  return current;
}

// Keep read-only dependencies and large export binaries out of the edit cache.
export function fileDigest(filename) {
  const buffer = Buffer.allocUnsafe(Math.min(1024 * 1024, Math.max(1, fs.statSync(filename).size)));
  const hash = createHash('sha256');
  const fd = fs.openSync(filename, 'r');
  try {
    let n;
    while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, n));
    return hash.digest('hex');
  } finally { fs.closeSync(fd); }
}

export function snapshot(root, name) {
  const filename = file(root, name);
  const bytes = fs.readFileSync(filename);
  return { path: name, digest: digest(bytes), bytes, mode: fs.statSync(filename).mode & 0o777 };
}

export function atomic(target, bytes, mode = 0o600, beforeReplace = () => {}) {
  const tmp = path.join(path.dirname(target), '.ga-' + randomUUID());
  try {
    fs.writeFileSync(tmp, bytes, { flag: 'wx', mode, flush: true });
    fs.chmodSync(tmp, mode);
    beforeReplace();
    fs.renameSync(tmp, target);
  } finally { fs.rmSync(tmp, { force: true }); }
}

export function store(root, directory) {
  const base = path.resolve(directory ?? path.join(os.homedir(), '.ga', 'changes'));
  let ancestor = base;
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  const resolved = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, base));
  const relative = path.relative(root, resolved);
  requireThat(relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative),
    'Evidence must live outside the project');
  const folder = path.join(resolved, digest(root));
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  requireThat(fs.realpathSync(folder) === folder, 'Aliased evidence directory');
  function record(id) {
    requireThat(typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id), 'Invalid change ID');
    return path.join(folder, id + '.json');
  }
  function load(id) {
    const filename = record(id);
    requireThat(fs.existsSync(filename), 'No local preview for this project', 4);
    return JSON.parse(fs.readFileSync(filename, 'utf8'));
  }
  function save(entry) {
    atomic(record(entry.plan.id), JSON.stringify(entry, null, 2));
  }
  function locked(fn) {
    const lock = path.join(folder, 'writer');
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 }); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      requireThat(false, 'Writer lock held. Check owner before clearing ' + lock, 4);
    }
    try { return fn(); } finally { fs.unlinkSync(lock); }
  }
  return { folder, record, save, load, locked };
}
