export { buildReuseCatalog as buildCapabilityCatalog } from '../reuse-catalog.mjs';
export { extractCapabilityCandidates, deduplicate } from './extract.mjs';
export { readMechanicDetails } from '../reuse-catalog.mjs';
export { locateRules, extractMechanic } from './extract.mjs';
export { playComposition } from './compositions.mjs';

import { describeMechanics } from '../../harness/cli/lib/capabilities/index.mjs';
import { identityKey } from '../../harness/cli/lib/capabilities/source-map.mjs';

export async function localCandidates(resources) {
  const candidates = new Map();
  for (const resource of resources) {
    for (const rule of await describeMechanics(resource)) {
      const key = JSON.stringify([identityKey(rule.identity), rule.file, rule.symbol, rule.line]);
      candidates.set(key, rule);
    }
  }
  return [...candidates.keys()].sort().map(key => candidates.get(key));
}
