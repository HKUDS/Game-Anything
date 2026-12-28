import fs from 'node:fs';
import path from 'node:path';
import { objectSchema as obj, requireThat as check, digest } from '../core/contracts.mjs';

export { obj, check, digest };
export const str = { type: 'string' };
export const id = { ...str, pattern: '^[A-Za-z][A-Za-z0-9_-]{0,63}$' };
export const num = (minimum = -1e6, maximum = 1e6) => ({ type: 'number', minimum, maximum });
export const int = (min = 0, max = 1e9) => ({ ...num(min, max), type: 'integer' });
export const list = (items, minItems = 0, maxItems = 10000) => ({ type: 'array', items, minItems, maxItems });
export const vec = list(num(), 3, 3);
export const json = value => JSON.stringify(value, null, 2) + '\n';
export const template = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
export function unique(items, label) {
  const seen = new Set();
  for (const key of items) {
    check(!seen.has(key), 'Duplicate ' + label + ': ' + key);
    seen.add(key);
  }
}

export function plugin(name, operation, fields, produce) {
  const manifest = { schema: 'ga.plugin/1', slot: name, id: name, version: '1.0.0' };
  return { manifest, operations: { [operation]: {
    input: obj(fields),
    output: obj({ tool: id, toolVersion: str, inputDigest: str, buildDigest: str,
      files: list(obj({ name: str, content: str }), 1), warnings: list(str) }),
    handle(input) {
      const { assets, warnings = [] } = produce(input);
      const files = Object.entries(assets).map(([name, content]) => ({ name, content }));
      return { tool: name, toolVersion: manifest.version, inputDigest: digest(input), buildDigest: digest(files), files, warnings };
    },
  } } };
}

// Only create new directories. Keep hand-edited copies outside the generated bundle.
export function writeBundle(dir, { files, ...receipt }) {
  check(Array.isArray(files) && files.length, 'Operation does not produce a bundle');
  for (const file of files) {
    check(typeof file?.name === 'string' && typeof file.content === 'string' && file.content.isWellFormed(), 'Invalid asset');
    check(/^[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(file.name) || /^(model|low)\.glb\.import$/.test(file.name) ||
      file.name === 'editable.blend.import', 'Unsafe asset path');
  }
  unique(files.map(f => f.name.toLowerCase()), 'asset');
  if (Object.hasOwn(receipt, 'buildDigest')) check(receipt.buildDigest === digest(files), 'Bundle digest mismatch');
  check(!fs.existsSync(dir), 'Output already exists', 4);
  fs.mkdirSync(dir);
  const changed = [];
  try {
    for (const { name, content } of files) {
      fs.writeFileSync(path.join(dir, name), content, { flag: 'wx' });
      changed.push(name);
    }
  } catch (error) {
    throw Object.assign(new Error('Incomplete bundle in ' + dir + ': ' + error.message), { exit: 6 });
  }
  return { ...receipt, changed, directory: path.resolve(dir) };
}

export function studio(name,slot,...args) {
  const tool = plugin(name,...args);
  tool.manifest.slot = slot;
  return tool;
}
