import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { regularFile, sha256 } from '../reuse-files.mjs';

export function cached(dir, key, limit) {
  if (!dir) return;
  try {
    const file = regularFile(dir, key);
    if (lstatSync(file).size <= limit) return readFileSync(file);
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export function save(dir, key, bytes) {
  if (!dir) return;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw Error('Unsafe cache');
  const temp = path.join(dir, randomUUID());
  writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 });
  try { renameSync(temp, path.join(dir, key)); }
  finally { rmSync(temp, {force:true}); }
}

export function revisionOf({schemaVersion, revision, ...payload}) {
  return 'sha256:' + sha256(JSON.stringify(payload));
}
