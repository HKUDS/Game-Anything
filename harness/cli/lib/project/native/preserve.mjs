import { requireThat } from '../core/index.mjs';

// ResourceSaver in --script mode can omit editor-only UIDs. Preserve the original
// identifiers only for the same scene or an unchanged external type/path pair.
// Never copy a UID to a newly introduced resource or guess one from a path.
const header = /^\[(gd_scene|ext_resource) [^\r\n]+\]$/gm;
function identity(kind, line) {
  if (kind === 'gd_scene') return kind;
  const type = line.match(/ type="([^"]+)"/)?.[1];
  const name = line.match(/ path="((?:[^"\\]|\\.)*)"/)?.[1];
  requireThat(type && name, 'Unrecognised external resource header', 5);
  return JSON.stringify([type, name]);
}

export function preserveUIDs(before, saved) {
  const ids = new Map();
  const uid = / uid="(uid:\/\/[a-z0-9]+)"/;
  for (const [line, kind] of before.matchAll(header)) {
    const ref = line.match(uid)?.[1];
    if (!ref) continue;
    const key = identity(kind, line);
    requireThat(!ids.has(key) || ids.get(key) === ref, 'Ambiguous original UID', 4);
    ids.set(key, ref);
  }
  return saved.replace(header, (line, kind) => {
    const ref = ids.get(identity(kind, line));
    if (!ref) return line;
    const actual = line.match(uid)?.[1];
    requireThat(!actual || actual === ref, 'Existing UID changed', 5);
    if (actual) return line;
    return line.slice(0, -1) + ' uid="' + ref + '"]';
  });
}
