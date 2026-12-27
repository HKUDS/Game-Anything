import { readFileSync } from 'node:fs';
import { regularFile, safeRelative, sha256 } from '../reuse-files.mjs';

export function fail(code, reason) {
  throw Object.assign(new Error(reason), { code });
}

export function identityKey(identity) {
  const { catalogRevision, kind, id, source } = identity ?? {};
  const hashes = [catalogRevision, source?.revision, source?.fileDigest];
  if (!hashes.every(x => typeof x === 'string' && /^(sha256:)?[a-f0-9]{64}$/.test(x)) ||
      typeof kind !== 'string' || !kind.trim() || typeof id !== 'string' || !id.trim() || !safeRelative(source.entry)) fail('INVALID_SOURCE', 'Incomplete source identity');
  return JSON.stringify([catalogRevision, kind, id, source.revision, source.entry, source.fileDigest]);
}

export function sourceLocation(root, rule) {
  const { file, digest, line, symbol } = rule;
  if (sha256(readFileSync(regularFile(root, file))) !== digest) fail('INVALID_SOURCE', 'Stale source map');
  return { file, line, symbol, digest, identity: rule.identity };
}
