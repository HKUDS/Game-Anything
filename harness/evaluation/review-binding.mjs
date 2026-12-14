import { sha256 } from '../cli/lib/encoding.mjs';

// Bind each review to its own requirement so unrelated edits can keep their verdicts.
export const requirementDigest = row => sha256(JSON.stringify(row));
export const requirementPins = contract => Object.fromEntries((contract?.requirements ?? [])
  .filter(row => row.check.kind !== 'state').map(row => [row.id, requirementDigest(row)]));
export const evidenceMatches = (row, bytes) => Boolean(bytes?.length && row.evidenceDigest === sha256(bytes));
