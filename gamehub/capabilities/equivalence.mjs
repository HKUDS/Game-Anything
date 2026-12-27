import { isDeepStrictEqual } from 'node:util';
import { sha256 } from '../../harness/cli/lib/reuse-files.mjs';

function differences(a, b, path = '') {
  if (isDeepStrictEqual(a, b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    const children = [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(key =>
      differences(a[key], b[key], path + '/' + key));
    if (children.length) return children;
  }
  return [{ path, original: a, derived: b }];
}

// Explicit replay by the caller, never during inventory or build.
export async function compareRules(original, derived, cases) {
  const runs = [];
  for (const input of cases) {
    const before = structuredClone(await original(structuredClone(input)));
    const after = await derived(structuredClone(input));
    if (before === undefined || after === undefined) throw Error('Missing replay result');
    runs.push({ input, before, after, differences: differences(before, after) });
  }
  return { runs, equivalence: !runs.length ? 'unknown' : runs.some(r => r.differences.length) ? 'failed' : 'passed',
    evidence: runs.map(run => sha256(JSON.stringify(run))) };
}
