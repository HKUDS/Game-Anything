import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readZip } from './art-family.mjs';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
// The component installation tree has separate source identities, even
// when those exact files were also shipped inside the starter ZIP.
export const componentPath = file => typeof file === 'string' && file.startsWith('game/reuse/');

// A starter's bundled dependencies can also run in unrelated games.
export const vendorPath = file => typeof file === 'string' && file.startsWith('game/vendor/');

export function safeRelative(name) {
  return typeof name === 'string' && name.length > 0 && name.split('/').every((part) =>
    part && part !== '.' && part !== '..' && !/[\\:\x00-\x1f]/u.test(part));
}

export function regularFile(root, name) {
  if (!safeRelative(name)) throw new Error(`Invalid reusable file path: ${name}`);
  if (!lstatSync(root).isDirectory()) throw new Error('Reusable root must be a real directory');
  let current = root;
  for (const part of name.split('/')) {
    current = path.join(current, part);
    const stat = lstatSync(current);
    if (stat.isSymbolicLink() || !stat.isFile() && !stat.isDirectory()) throw new Error(`Not a regular reusable path: ${name}`);
  }
  if (!lstatSync(current).isFile()) throw new Error(`Missing reusable file: ${name}`);
  return current;
}

// Same byte identity as the reviewed library's code-to-anything tree(), with
// portable separators so an installed snapshot keeps its identity on Windows.
export function moduleFiles(root) {
  const files = Object.create(null);
  function visit(directory, prefix = '') {
    if (!lstatSync(directory).isDirectory()) throw new Error('Reusable packages require real directories');
    for (const name of readdirSync(directory).sort()) {
      const relative = prefix + name;
      if (!safeRelative(relative)) throw new Error(`Invalid reusable file: ${relative}`);
      const file = path.join(directory, name);
      const stat = lstatSync(file);
      if (stat.isDirectory()) visit(file, relative + '/');
      else if (stat.isFile()) files[relative] = sha256(readFileSync(file));
      else throw new Error(`Reusable packages refuse links and special files: ${relative}`);
    }
  }
  visit(root);
  return files;
}
export const moduleTree = (root) => sha256(JSON.stringify(moduleFiles(root)));

export function unpackReuseArchive(bytes, destination) {
  // The shared ZIP reader bounds expansion. Inspect attributes and names too:
  // a code package must not normalize duplicate paths or accept linked files.
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 65535); at--) {
    if (bytes.readUInt32LE(at) === 0x06054b50) { end = at; break; }
  }
  if (end < 0) throw new Error('Invalid reusable ZIP');
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  const names = new Set();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || bytes.readUInt32LE(at) !== 0x02014b50) throw new Error('Invalid reusable ZIP directory');
    const length = bytes.readUInt16LE(at + 28);
    const raw = bytes.toString('utf8', at + 46, at + 46 + length);
    const name = raw.replace(/\/$/, '');
    const mode = bytes.readUInt32LE(at + 38) >>> 16;
    if (!safeRelative(name) || names.has(name) || ![0, 0x4000, 0x8000].includes(mode & 0xf000)) throw new Error(`Unsafe reusable ZIP member: ${raw}`);
    names.add(name);
    at += 46 + length + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  const members = readZip(bytes);
  const contents = [...members].map(([name, member]) => [name, member.read()]);
  for (const [name, body] of contents) {
    const file = path.join(destination, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body, { flag: 'wx' });
  }
}
