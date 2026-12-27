import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

export function requireValue(ok, message = 'Invalid input', status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const name = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v);
export const hash = (data) => createHash('sha256').update(data).digest('hex');
export function open(dir, file) {
  requireValue(dir, 'Supply --dir pointing to a private data directory');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(dir);
  requireValue(
    stat.isDirectory() && (process.platform === 'win32' || !(stat.mode & 0o077)),
    'Use a dedicated private directory (mode 700)',
  );
  const filename = path.join(dir, file);
  const existing = fs.lstatSync(filename, { throwIfNoEntry: false });
  if (existing) requireValue(existing.isFile() && existing.nlink === 1, 'Invalid database file');
  else fs.closeSync(fs.openSync(filename, 'wx', 0o600));
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
  return db;
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
